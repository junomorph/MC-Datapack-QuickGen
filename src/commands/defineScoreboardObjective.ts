import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import {
  getContainingWorkspaceRoot,
  getExtensionConfig,
  isMcfunctionDocument,
  resolveDatapackRoot,
} from '../config';
import { detectFolderConvention, resolveScoreboardTargetFile } from '../core/datapack';
import {
  STANDARD_CRITERIA,
  ScoreboardInsertPosition,
  buildScoreboardAddCommand,
  findObjectiveAtSelection,
  insertCommandLine,
  isObjectiveDefined,
} from '../core/scoreboardParser';
import { ensureAndCreateEmptyFile } from '../fileCreator';

export type ScoreboardCommandMode = 'dummy' | 'criteria';

async function promptCriteria(objectiveName: string): Promise<string | undefined> {
  return new Promise<string | undefined>((resolve) => {
    const qp = vscode.window.createQuickPick<vscode.QuickPickItem & { criteriaValue: string }>();
    qp.title = vscode.l10n.t('Select or type criteria for objective "{0}"', objectiveName);
    qp.placeholder = vscode.l10n.t(
      'Type to filter or enter a custom criteria (e.g. minecraft.used:minecraft.carrot_on_a_stick)'
    );
    qp.matchOnDescription = true;

    const baseItems = STANDARD_CRITERIA.map((c) => ({
      label: c.label,
      description: c.description,
      criteriaValue: c.label,
    }));

    const refreshItems = (value: string) => {
      const trimmed = value.trim();
      const hasExact = baseItems.some((item) => item.criteriaValue === trimmed);
      if (trimmed && !hasExact) {
        qp.items = [
          {
            label: vscode.l10n.t('Use custom criteria: {0}', trimmed),
            description: vscode.l10n.t('Custom criteria'),
            criteriaValue: trimmed,
            alwaysShow: true,
          },
          ...baseItems,
        ];
      } else {
        qp.items = baseItems;
      }
    };

    refreshItems('');

    let settled = false;
    const finish = (result: string | undefined) => {
      if (settled) return;
      settled = true;
      qp.dispose();
      resolve(result);
    };

    qp.onDidChangeValue((val) => refreshItems(val));
    qp.onDidAccept(() => {
      const selected = qp.selectedItems[0];
      const value = selected ? selected.criteriaValue : qp.value.trim();
      finish(value || undefined);
    });
    qp.onDidHide(() => finish(undefined));

    qp.show();
  });
}

function readTargetFileContent(filePath: string): { exists: boolean; content: string; openDoc?: vscode.TextDocument } {
  const normalizedTarget = path.resolve(filePath).toLowerCase();
  const openDoc = vscode.workspace.textDocuments.find(
    (d) => d.uri.scheme === 'file' && path.resolve(d.uri.fsPath).toLowerCase() === normalizedTarget
  );

  if (openDoc) {
    return { exists: true, content: openDoc.getText(), openDoc };
  }
  if (fs.existsSync(filePath)) {
    return { exists: true, content: fs.readFileSync(filePath, 'utf8') };
  }
  return { exists: false, content: '' };
}

async function writeCommandToTargetFile(
  filePath: string,
  commandLine: string,
  position: ScoreboardInsertPosition,
  lineNumber: number,
  openDoc?: vscode.TextDocument
): Promise<void> {
  if (openDoc) {
    const currentText = openDoc.getText();
    const updatedText = insertCommandLine(currentText, commandLine, position, lineNumber);
    const edit = new vscode.WorkspaceEdit();
    const fullRange = new vscode.Range(
      openDoc.positionAt(0),
      openDoc.positionAt(currentText.length)
    );
    edit.replace(openDoc.uri, fullRange, updatedText);
    await vscode.workspace.applyEdit(edit);
    await openDoc.save();
    return;
  }

  const currentText = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const updatedText = insertCommandLine(currentText, commandLine, position, lineNumber);
  fs.writeFileSync(filePath, updatedText, 'utf8');
}

export async function defineScoreboardObjectiveCommand(
  mode: ScoreboardCommandMode,
  preselectedObjective?: string
): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage(vscode.l10n.t('No active text editor.'));
    return;
  }

  const doc = editor.document;
  if (!isMcfunctionDocument(doc)) {
    vscode.window.showWarningMessage(
      vscode.l10n.t('This command is only available in .mcfunction files.')
    );
    return;
  }

  let objectiveName = typeof preselectedObjective === 'string' ? preselectedObjective : undefined;
  if (!objectiveName) {
    const sel = editor.selection;
    if (sel.start.line !== sel.end.line) {
      vscode.window.showWarningMessage(
        vscode.l10n.t(
          'Place the cursor on or select a valid scoreboard objective name (in scoreboard, execute, trigger, selector scores, or JSON score component).'
        )
      );
      return;
    }

    const lineText = doc.lineAt(sel.start.line).text;
    const match = findObjectiveAtSelection(lineText, sel.start.character, sel.end.character);
    if (!match) {
      vscode.window.showWarningMessage(
        vscode.l10n.t(
          'Place the cursor on or select a valid scoreboard objective name (in scoreboard, execute, trigger, selector scores, or JSON score component).'
        )
      );
      return;
    }
    objectiveName = match.name;
  }

  const config = getExtensionConfig(doc.uri);
  if (!config.scoreboardTargetFile) {
    const openSettingsBtn = vscode.l10n.t('Open Settings');
    const action = await vscode.window.showErrorMessage(
      vscode.l10n.t('Setting "mcDatapackQuickGen.scoreboardTargetFile" is not configured.'),
      openSettingsBtn
    );
    if (action === openSettingsBtn) {
      await vscode.commands.executeCommand(
        'workbench.action.openSettings',
        'mcDatapackQuickGen.scoreboardTargetFile'
      );
    }
    return;
  }

  const datapackRoot = await resolveDatapackRoot(doc, config, true);
  if (!datapackRoot) {
    vscode.window.showErrorMessage(
      vscode.l10n.t('Could not locate a Minecraft datapack root (pack.mcmeta or data/ folder).')
    );
    return;
  }

  const workspaceRoot = getContainingWorkspaceRoot(doc.uri);
  const convention = detectFolderConvention(datapackRoot, config.folderConvention, workspaceRoot);
  const targetResolved = resolveScoreboardTargetFile(
    config.scoreboardTargetFile,
    datapackRoot,
    workspaceRoot,
    convention
  );

  if (!targetResolved) {
    vscode.window.showErrorMessage(
      vscode.l10n.t(
        'Invalid "mcDatapackQuickGen.scoreboardTargetFile" value: {0}',
        config.scoreboardTargetFile
      )
    );
    return;
  }

  // Check duplicate before prompting user for criteria/displayName
  const existing = readTargetFileContent(targetResolved.filePath);
  if (existing.exists && isObjectiveDefined(existing.content, objectiveName)) {
    vscode.window.showWarningMessage(
      vscode.l10n.t(
        'Scoreboard objective "{0}" is already defined in {1}.',
        objectiveName,
        targetResolved.relativePath
      )
    );
    return;
  }

  let criteria = 'dummy';
  let displayName: string | undefined;

  if (mode === 'criteria') {
    const pickedCriteria = await promptCriteria(objectiveName);
    if (!pickedCriteria) {
      return;
    }
    criteria = pickedCriteria;

    const rawDisplayName = await vscode.window.showInputBox({
      prompt: vscode.l10n.t(
        'Enter optional displayName for objective "{0}" (press Enter to skip)',
        objectiveName
      ),
      placeHolder: vscode.l10n.t(
        'Plain text will be quoted automatically; JSON/SNBT starting with {, [, or " is used as-is.'
      ),
    });

    if (rawDisplayName === undefined) {
      // User pressed Escape
      return;
    }
    displayName = rawDisplayName;
  }

  // If the target mcfunction doesn't exist yet, run the standard namespace/directory confirmation flow
  if (!existing.exists) {
    const outcome = await ensureAndCreateEmptyFile(targetResolved, { warnIfExists: false });
    if (outcome !== 'created' && outcome !== 'exists') {
      return;
    }
  }

  const commandLine = buildScoreboardAddCommand(objectiveName, criteria, displayName);
  await writeCommandToTargetFile(
    targetResolved.filePath,
    commandLine,
    config.scoreboardInsertPosition,
    config.scoreboardInsertLine,
    existing.openDoc
  );

  vscode.window.showInformationMessage(
    vscode.l10n.t(
      'Defined scoreboard objective "{0}" ({1}) in {2}.',
      objectiveName,
      criteria,
      targetResolved.relativePath
    )
  );
}
