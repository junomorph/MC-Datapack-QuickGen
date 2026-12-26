import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { ResolvedResourceFile } from './core/registry';

export type FileCreationOutcome = 'created' | 'exists' | 'cancelled' | 'error';

export async function ensureAndCreateEmptyFile(
  resolved: ResolvedResourceFile,
  options: { warnIfExists: boolean }
): Promise<FileCreationOutcome> {
  if (fs.existsSync(resolved.filePath)) {
    if (options.warnIfExists) {
      vscode.window.showWarningMessage(
        vscode.l10n.t('File already exists: {0}', resolved.relativePath)
      );
    }
    return 'exists';
  }

  // 1. Check whether the namespace directory exists (`data/<namespace>`)
  if (resolved.namespaceDir && !fs.existsSync(resolved.namespaceDir)) {
    const continueBtn = vscode.l10n.t('Continue');
    const answer = await vscode.window.showWarningMessage(
      vscode.l10n.t(
        'Namespace "{0}" does not exist in this datapack. Do you want to create the namespace directory and continue?\n\nTarget: {1}',
        resolved.namespace,
        resolved.relativePath
      ),
      { modal: true },
      continueBtn
    );

    if (answer !== continueBtn) {
      return 'cancelled';
    }

    // Continuing after missing-namespace warning creates subdirectories too without a second prompt
    try {
      fs.mkdirSync(resolved.targetDir, { recursive: true });
      fs.writeFileSync(resolved.filePath, '', 'utf8');
      return 'created';
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      vscode.window.showErrorMessage(
        vscode.l10n.t('Failed to create file "{0}": {1}', resolved.relativePath, msg)
      );
      return 'error';
    }
  }

  // 2. Namespace exists (or target is outside `data/<ns>`): check subdirectories below namespace
  if (!fs.existsSync(resolved.targetDir)) {
    const createDirBtn = vscode.l10n.t('Create Directory & Continue');
    const displayDir =
      resolved.relativeDirUnderNamespace ||
      path.relative(resolved.datapackRoot, resolved.targetDir).replace(/\\/g, '/');
    const displayNamespace = resolved.namespace || path.basename(resolved.datapackRoot);

    const answer = await vscode.window.showWarningMessage(
      vscode.l10n.t(
        'Directory "{0}" does not exist under namespace "{1}". Do you want to create the directory and continue?\n\nTarget: {2}',
        displayDir,
        displayNamespace,
        resolved.relativePath
      ),
      { modal: true },
      createDirBtn
    );

    if (answer !== createDirBtn) {
      return 'cancelled';
    }

    try {
      fs.mkdirSync(resolved.targetDir, { recursive: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      vscode.window.showErrorMessage(
        vscode.l10n.t('Failed to create file "{0}": {1}', resolved.relativePath, msg)
      );
      return 'error';
    }
  }

  try {
    fs.writeFileSync(resolved.filePath, '', 'utf8');
    return 'created';
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(
      vscode.l10n.t('Failed to create file "{0}": {1}', resolved.relativePath, msg)
    );
    return 'error';
  }
}
