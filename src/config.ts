import * as path from 'path';
import * as vscode from 'vscode';
import { findDatapackRoots } from './core/datapack';
import { FolderConventionSetting } from './core/registry';
import { ScoreboardInsertPosition } from './core/scoreboardParser';

export interface ExtensionConfig {
  readonly datapackRoot: string;
  readonly folderConvention: FolderConventionSetting;
  readonly openCreatedFile: boolean;
  readonly scoreboardTargetFile: string;
  readonly scoreboardInsertPosition: ScoreboardInsertPosition;
  readonly scoreboardInsertLine: number;
}

export function getExtensionConfig(scope?: vscode.ConfigurationScope): ExtensionConfig {
  const cfg = vscode.workspace.getConfiguration('mcDatapackQuickGen', scope);
  const rawConvention = cfg.get<string>('folderConvention', 'auto');
  const folderConvention: FolderConventionSetting =
    rawConvention === 'singular' || rawConvention === 'plural' ? rawConvention : 'auto';

  const rawInsertPos = cfg.get<string>('scoreboardInsertPosition', 'end');
  const scoreboardInsertPosition: ScoreboardInsertPosition =
    rawInsertPos === 'start' || rawInsertPos === 'line' ? rawInsertPos : 'end';

  const rawInsertLine = cfg.get<number>('scoreboardInsertLine', 1);
  const scoreboardInsertLine =
    typeof rawInsertLine === 'number' && Number.isFinite(rawInsertLine) && rawInsertLine >= 1
      ? Math.floor(rawInsertLine)
      : 1;

  return {
    datapackRoot: cfg.get<string>('datapackRoot', '').trim(),
    folderConvention,
    openCreatedFile: cfg.get<boolean>('openCreatedFile', false),
    scoreboardTargetFile: cfg.get<string>('scoreboardTargetFile', '').trim(),
    scoreboardInsertPosition,
    scoreboardInsertLine,
  };
}

export function isMcfunctionDocument(doc: vscode.TextDocument): boolean {
  return (
    doc.languageId === 'mcfunction' ||
    path.extname(doc.uri.fsPath).toLowerCase() === '.mcfunction'
  );
}

export function isJsonDocument(doc: vscode.TextDocument): boolean {
  const ext = path.extname(doc.uri.fsPath).toLowerCase();
  return (
    doc.languageId === 'json' ||
    doc.languageId === 'jsonc' ||
    ext === '.json' ||
    ext === '.mcmeta'
  );
}

export function getWorkspaceFolderPaths(): string[] {
  return (vscode.workspace.workspaceFolders ?? []).map((wf) => wf.uri.fsPath);
}

export function getContainingWorkspaceRoot(uri: vscode.Uri): string | undefined {
  return vscode.workspace.getWorkspaceFolder(uri)?.uri.fsPath ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

export async function resolveDatapackRoot(
  doc: vscode.TextDocument,
  config: ExtensionConfig,
  interactive: boolean
): Promise<string | undefined> {
  const activeFilePath = doc.uri.scheme === 'file' ? doc.uri.fsPath : undefined;
  const workspaceFolders = getWorkspaceFolderPaths();
  const candidates = findDatapackRoots(activeFilePath, workspaceFolders, config.datapackRoot);

  if (candidates.length === 0) {
    return undefined;
  }
  if (candidates.length === 1 || !interactive) {
    return candidates[0];
  }

  const picked = await vscode.window.showQuickPick(
    candidates.map((c) => ({
      label: path.basename(c) || c,
      description: c,
      rootPath: c,
    })),
    {
      placeHolder: vscode.l10n.t('Select datapack root'),
    }
  );
  return picked?.rootPath;
}
