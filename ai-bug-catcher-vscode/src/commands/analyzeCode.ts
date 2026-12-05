import * as vscode from 'vscode';
import * as path from 'path';

/**
 * Result structure representing detected code selection details.
 */
export interface CodeSelectionDetails {
  code: string;
  languageId: string;
  fileName: string;
  startLine: number;
  endLine: number;
  characterCount: number;
  lineCount: number;
}

/**
 * Extracts and validates the code selection from the active text editor.
 * Returns CodeSelectionDetails if valid selection is found, or null otherwise.
 */
export function getActiveCodeSelection(): CodeSelectionDetails | null {
  const editor = vscode.window.activeTextEditor;

  if (!editor) {
    vscode.window.showWarningMessage('AI Bug Catcher: No active editor found. Please open a source file to analyze.');
    return null;
  }

  const selection = editor.selection;
  const selectedText = editor.document.getText(selection);

  if (!selectedText || selectedText.trim().length === 0) {
    vscode.window.showWarningMessage('AI Bug Catcher: No code selected. Please highlight a section of code to analyze.');
    return null;
  }

  const lines = selectedText.split(/\r\n|\r|\n/);
  const startLine = selection.start.line + 1; // 1-based line numbering for user display
  const endLine = selection.end.line + 1;

  return {
    code: selectedText,
    languageId: editor.document.languageId,
    fileName: path.basename(editor.document.fileName),
    startLine,
    endLine,
    characterCount: selectedText.length,
    lineCount: lines.length
  };
}

/**
 * Command handler for `aiBugCatcher.analyzeCode`
 *
 * Detects the active editor, extracts selected source code, identifies the language,
 * and notifies the user with confirmation of the detected selection.
 */
export function registerAnalyzeCodeCommand(
  outputChannel: vscode.OutputChannel
): vscode.Disposable {
  return vscode.commands.registerCommand('aiBugCatcher.analyzeCode', () => {
    const selectionDetails = getActiveCodeSelection();

    if (!selectionDetails) {
      return;
    }

    const { languageId, fileName, startLine, endLine, characterCount, lineCount } = selectionDetails;

    // Log detected selection to output channel for developer inspection
    outputChannel.appendLine(`[${new Date().toLocaleTimeString()}] Selection detected:`);
    outputChannel.appendLine(`  File: ${fileName}`);
    outputChannel.appendLine(`  Language: ${languageId}`);
    outputChannel.appendLine(`  Range: Lines ${startLine}-${endLine} (${lineCount} ${lineCount === 1 ? 'line' : 'lines'})`);
    outputChannel.appendLine(`  Characters: ${characterCount}`);
    outputChannel.appendLine('  Code Preview:');
    outputChannel.appendLine('  ----------------------------------------');
    outputChannel.appendLine(
      selectionDetails.code
        .split(/\r\n|\r|\n/)
        .map(l => `  | ${l}`)
        .join('\n')
    );
    outputChannel.appendLine('  ----------------------------------------\n');

    // Display confirmation message to the user
    vscode.window.showInformationMessage(
      `AI Bug Catcher: ${languageId.toUpperCase()} code detected (${lineCount} lines, ${characterCount} chars) in ${fileName}. Ready for analysis.`
    );
  });
}
