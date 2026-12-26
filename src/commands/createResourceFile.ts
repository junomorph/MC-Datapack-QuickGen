import * as vscode from 'vscode';
import {
  getContainingWorkspaceRoot,
  getExtensionConfig,
  isJsonDocument,
  isMcfunctionDocument,
  resolveDatapackRoot,
} from '../config';
import { detectFolderConvention } from '../core/datapack';
import {
  FolderConvention,
  RESOURCE_TYPES,
  ResourceTypeId,
  getResourceDirName,
  inferResourceTypeFromFilePath,
  resolveResourceFilePath,
} from '../core/registry';
import {
  ResourceReference,
  extractJsonResourceReferences,
  extractMcfunctionResourceReferences,
} from '../core/resourceParser';
import { ensureAndCreateEmptyFile } from '../fileCreator';

export interface CreateResourceCommandArg {
  readonly ref: ResourceReference;
  readonly datapackRoot?: string;
}

export function extractReferencesFromEditorRange(
  doc: vscode.TextDocument,
  selection: vscode.Range,
  datapackRoot: string
): ResourceReference[] {
  const isJson = isJsonDocument(doc);
  const isMcf = isMcfunctionDocument(doc);
  const currentFileType =
    isJson && doc.uri.scheme === 'file'
      ? inferResourceTypeFromFilePath(doc.uri.fsPath, datapackRoot)
      : undefined;
  const fullText = isJson ? doc.getText() : '';

  const startLine = selection.start.line;
  const endLine = selection.end.line;
  const isSingleLine = startLine === endLine;
  const hasSelection = !selection.isEmpty;

  const collected: ResourceReference[] = [];
  const seen = new Set<string>();

  for (let lineIdx = startLine; lineIdx <= endLine; lineIdx++) {
    const lineText = doc.lineAt(lineIdx).text;
    let selStart: number | undefined;
    let selEnd: number | undefined;

    if (hasSelection) {
      if (isSingleLine) {
        selStart = selection.start.character;
        selEnd = selection.end.character;
      } else if (lineIdx === startLine) {
        selStart = selection.start.character;
        selEnd = lineText.length;
      } else if (lineIdx === endLine) {
        selStart = 0;
        selEnd = selection.end.character;
        if (selEnd === 0) {
          continue;
        }
      }
    }

    let lineRefs: ResourceReference[];
    if (isJson) {
      lineRefs = extractJsonResourceReferences(fullText, lineIdx, selStart, selEnd, currentFileType);
    } else if (isMcf) {
      lineRefs = extractMcfunctionResourceReferences(lineText, selStart, selEnd);
    } else {
      // Fallback for unsaved/plaintext files: try mcfunction parser
      lineRefs = extractMcfunctionResourceReferences(lineText, selStart, selEnd);
    }

    for (const ref of lineRefs) {
      const key = `${ref.raw}|${ref.resourceType ?? ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        collected.push(ref);
      }
    }
  }

  return collected;
}

async function promptResourceType(
  ref: ResourceReference,
  convention: FolderConvention
): Promise<ResourceTypeId | undefined> {
  const candidates = RESOURCE_TYPES.filter((def) => def.isTag === ref.isTag);
  const items = candidates.map((def) => {
    const dirName = getResourceDirName(def.id, convention);
    return {
      label: dirName,
      description: def.extension,
      detail: `data/${ref.namespace}/${dirName}/${ref.path}${def.extension}`,
      typeId: def.id,
    };
  });

  const picked = await vscode.window.showQuickPick(items, {
    placeHolder: vscode.l10n.t('Select the resource type for "{0}"', ref.raw),
    matchOnDescription: true,
    matchOnDetail: true,
  });

  return picked?.typeId;
}

export async function createResourceFileCommand(arg?: CreateResourceCommandArg): Promise<void> {
  const validArg = arg && typeof arg === 'object' && 'ref' in arg ? arg : undefined;
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage(vscode.l10n.t('No active text editor.'));
    return;
  }

  const doc = editor.document;
  const config = getExtensionConfig(doc.uri);
  const datapackRoot = validArg?.datapackRoot ?? (await resolveDatapackRoot(doc, config, true));

  if (!datapackRoot) {
    vscode.window.showErrorMessage(
      vscode.l10n.t('Could not locate a Minecraft datapack root (pack.mcmeta or data/ folder).')
    );
    return;
  }

  const workspaceRoot = getContainingWorkspaceRoot(doc.uri);
  const convention = detectFolderConvention(datapackRoot, config.folderConvention, workspaceRoot);

  let targetRefs: ResourceReference[];
  if (validArg?.ref) {
    targetRefs = [validArg.ref];
  } else {
    const found = extractReferencesFromEditorRange(doc, editor.selection, datapackRoot);
    if (found.length === 0) {
      vscode.window.showWarningMessage(
        vscode.l10n.t('No resource reference found in the selection or current line.')
      );
      return;
    }

    if (found.length === 1) {
      targetRefs = found;
    } else {
      interface RefPickItem extends vscode.QuickPickItem {
        readonly all?: boolean;
        readonly ref?: ResourceReference;
      }

      const items: RefPickItem[] = [
        {
          label: `$(files) ${vscode.l10n.t('Create all ({0} files)', found.length)}`,
          all: true,
        },
        ...found.map((ref) => {
          const typeLabel = ref.resourceType
            ? getResourceDirName(ref.resourceType, convention)
            : '?';
          return {
            label: ref.raw,
            description: typeLabel,
            ref,
          };
        }),
      ];

      const picked = await vscode.window.showQuickPick(items, {
        placeHolder: vscode.l10n.t('Select the resource reference to create'),
      });
      if (!picked) {
        return;
      }
      targetRefs = picked.all ? found : picked.ref ? [picked.ref] : [];
    }
  }

  const createdPaths: string[] = [];
  const createdFullPaths: string[] = [];

  for (const ref of targetRefs) {
    const resourceType = ref.resourceType ?? (await promptResourceType(ref, convention));
    if (!resourceType) {
      continue;
    }

    const resolved = resolveResourceFilePath(datapackRoot, ref, resourceType, convention);
    const outcome = await ensureAndCreateEmptyFile(resolved, { warnIfExists: true });

    if (outcome === 'created') {
      createdPaths.push(resolved.relativePath);
      createdFullPaths.push(resolved.filePath);
    }
  }

  if (createdPaths.length === 1) {
    vscode.window.showInformationMessage(vscode.l10n.t('Created file: {0}', createdPaths[0]));
  } else if (createdPaths.length > 1) {
    vscode.window.showInformationMessage(vscode.l10n.t('Created {0} files.', createdPaths.length));
  }

  if (config.openCreatedFile && createdFullPaths.length > 0) {
    for (const fullPath of createdFullPaths) {
      const opened = await vscode.workspace.openTextDocument(vscode.Uri.file(fullPath));
      await vscode.window.showTextDocument(opened, { preview: false });
    }
  }
}
