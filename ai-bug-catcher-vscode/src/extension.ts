import * as vscode from 'vscode';
import { registerAnalyzeCodeCommand } from './commands/analyzeCode';

let outputChannel: vscode.OutputChannel;

/**
 * Extension activation callback called by VS Code when the extension is activated.
 */
export function activate(context: vscode.ExtensionContext): void {
  console.log('AI Bug Catcher extension is now active!');

  // Create dedicated output channel for AI Bug Catcher logs
  outputChannel = vscode.window.createOutputChannel('AI Bug Catcher');
  outputChannel.appendLine('[AI Bug Catcher] Extension activated successfully.');

  // Register command: aiBugCatcher.analyzeCode
  const analyzeCommandDisposable = registerAnalyzeCodeCommand(outputChannel);

  context.subscriptions.push(outputChannel, analyzeCommandDisposable);
}

/**
 * Extension deactivation callback.
 */
export function deactivate(): void {
  if (outputChannel) {
    outputChannel.dispose();
  }
}
