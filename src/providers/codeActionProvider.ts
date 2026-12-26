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
import { resolveResourceFilePath } from '../core/registry';
import { findObjectiveAtSelection, isObjectiveDefined } from '../core/scoreboardParser';
import { extractReferencesFromEditorRange } from '../commands/createResourceFile';

function readTargetFileIfExists(filePath: string): string | undefined {
  const normalizedTarget = path.resolve(filePath).toLowerCase();
  const openDoc = vscode.workspace.textDocuments.find(
    (d) => d.uri.scheme === 'file' && path.resolve(d.uri.fsPath).toLowerCase() === normalizedTarget
  );
  if (openDoc) {
    return openDoc.getText();
  }
  if (fs.existsSync(filePath)) {
    try {
      return fs.readFileSync(filePath, 'utf8');
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export class DatapackCodeActionProvider implements vscode.CodeActionProvider {
  public static readonly providedCodeActionKinds = [vscode.CodeActionKind.QuickFix];

  public async provideCodeActions(
    document: vscode.TextDocument,
    range: vscode.Range | vscode.Selection
  ): Promise<vscode.CodeAction[]> {
    const actions: vscode.CodeAction[] = [];
    const config = getExtensionConfig(document.uri);
    const datapackRoot = await resolveDatapackRoot(document, config, false);

    if (!datapackRoot) {
      return actions;
    }

    const workspaceRoot = getContainingWorkspaceRoot(document.uri);
    const convention = detectFolderConvention(datapackRoot, config.folderConvention, workspaceRoot);

    // 1. Resource file creation Quick Fixes
    const refs = extractReferencesFromEditorRange(document, range, datapackRoot);
    for (const ref of refs) {
      if (ref.resourceType) {
        const resolved = resolveResourceFilePath(datapackRoot, ref, ref.resourceType, convention);
        if (fs.existsSync(resolved.filePath)) {
          continue;
        }
        const action = new vscode.CodeAction(
          vscode.l10n.t('[MC QuickGen] Create file: {0}', resolved.relativePath),
          vscode.CodeActionKind.QuickFix
        );
        action.command = {
          command: 'mcDatapackQuickGen.createResourceFile',
          title: action.title,
          arguments: [{ ref, datapackRoot }],
        };
        actions.push(action);
      } else {
        const action = new vscode.CodeAction(
          vscode.l10n.t('[MC QuickGen] Create resource file for "{0}"...', ref.raw),
          vscode.CodeActionKind.QuickFix
        );
        action.command = {
          command: 'mcDatapackQuickGen.createResourceFile',
          title: action.title,
          arguments: [{ ref, datapackRoot }],
        };
        actions.push(action);
      }
    }

    // 2. Scoreboard objective definition Quick Fixes (mcfunction only)
    if (isMcfunctionDocument(document) && range.start.line === range.end.line) {
      const lineText = document.lineAt(range.start.line).text;
      const objMatch = findObjectiveAtSelection(lineText, range.start.character, range.end.character);

      if (objMatch) {
        let alreadyDefined = false;
        if (config.scoreboardTargetFile) {
          const target = resolveScoreboardTargetFile(
            config.scoreboardTargetFile,
            datapackRoot,
            workspaceRoot,
            convention
          );
          if (target) {
            const content = readTargetFileIfExists(target.filePath);
            if (content !== undefined && isObjectiveDefined(content, objMatch.name)) {
              alreadyDefined = true;
            }
          }
        }

        if (!alreadyDefined) {
          const dummyAction = new vscode.CodeAction(
            vscode.l10n.t('[MC QuickGen] Define objective "{0}" (dummy)', objMatch.name),
            vscode.CodeActionKind.QuickFix
          );
          dummyAction.command = {
            command: 'mcDatapackQuickGen.defineScoreboardDummy',
            title: dummyAction.title,
            arguments: [objMatch.name],
          };
          actions.push(dummyAction);

          const criteriaAction = new vscode.CodeAction(
            vscode.l10n.t('[MC QuickGen] Define objective "{0}" (specify criteria)...', objMatch.name),
            vscode.CodeActionKind.QuickFix
          );
          criteriaAction.command = {
            command: 'mcDatapackQuickGen.defineScoreboardWithCriteria',
            title: criteriaAction.title,
            arguments: [objMatch.name],
          };
          actions.push(criteriaAction);
        }
      }
    }

    return actions;
  }
}
