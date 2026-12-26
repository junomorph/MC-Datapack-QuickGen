import * as vscode from 'vscode';
import { CreateResourceCommandArg, createResourceFileCommand } from './commands/createResourceFile';
import { defineScoreboardObjectiveCommand } from './commands/defineScoreboardObjective';
import { DatapackCodeActionProvider } from './providers/codeActionProvider';

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'mcDatapackQuickGen.createResourceFile',
      (arg?: unknown) =>
        createResourceFileCommand(
          arg && typeof arg === 'object' && 'ref' in arg ? (arg as CreateResourceCommandArg) : undefined
        )
    ),
    vscode.commands.registerCommand(
      'mcDatapackQuickGen.defineScoreboardDummy',
      (arg?: unknown) =>
        defineScoreboardObjectiveCommand('dummy', typeof arg === 'string' ? arg : undefined)
    ),
    vscode.commands.registerCommand(
      'mcDatapackQuickGen.defineScoreboardWithCriteria',
      (arg?: unknown) =>
        defineScoreboardObjectiveCommand('criteria', typeof arg === 'string' ? arg : undefined)
    ),
    vscode.languages.registerCodeActionsProvider(
      [
        { scheme: 'file', pattern: '**/*.mcfunction' },
        { scheme: 'file', language: 'mcfunction' },
        { scheme: 'file', language: 'json' },
        { scheme: 'file', language: 'jsonc' },
        { scheme: 'file', pattern: '**/*.json' },
      ],
      new DatapackCodeActionProvider(),
      {
        providedCodeActionKinds: DatapackCodeActionProvider.providedCodeActionKinds,
      }
    )
  );
}

export function deactivate(): void {
  // Nothing to clean up
}
