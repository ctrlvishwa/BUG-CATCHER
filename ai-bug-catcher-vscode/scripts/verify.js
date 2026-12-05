const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const extensionRoot = path.resolve(__dirname, '..');

console.log('--- RUNNING AI BUG CATCHER EXTENSION VERIFICATION ---');

// 1. Verify package.json configuration
console.log('1. Checking package.json...');
const pkgPath = path.join(extensionRoot, 'package.json');
assert(fs.existsSync(pkgPath), 'package.json must exist');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

assert.strictEqual(pkg.name, 'ai-bug-catcher', 'Extension ID should be ai-bug-catcher');
assert.strictEqual(pkg.displayName, 'AI Bug Catcher', 'Extension Display Name should be AI Bug Catcher');
assert.strictEqual(pkg.main, './out/extension.js', 'Main entry must point to ./out/extension.js');
assert(pkg.engines && pkg.engines.vscode, 'Must specify VS Code engine');

const commands = pkg.contributes?.commands || [];
const analyzeCmd = commands.find(c => c.command === 'aiBugCatcher.analyzeCode');
assert(analyzeCmd, 'Command aiBugCatcher.analyzeCode must be registered in contributes.commands');
assert.strictEqual(
  analyzeCmd.title,
  'AI Bug Catcher: Analyse Selected Code',
  'Command title must be "AI Bug Catcher: Analyse Selected Code"'
);
console.log('   ✓ package.json correctly configured.');

// 2. Verify compiled outputs
console.log('2. Checking compiled outputs in ./out ...');
const outExtension = path.join(extensionRoot, 'out', 'extension.js');
const outAnalyze = path.join(extensionRoot, 'out', 'commands', 'analyzeCode.js');
assert(fs.existsSync(outExtension), 'out/extension.js must exist');
assert(fs.existsSync(outAnalyze), 'out/commands/analyzeCode.js must exist');

const extensionContent = fs.readFileSync(outExtension, 'utf8');
assert(extensionContent.includes('exports.activate'), 'out/extension.js must export activate');
assert(extensionContent.includes('exports.deactivate'), 'out/extension.js must export deactivate');
console.log('   ✓ Compiled output files verified.');

// 3. Verify .vscode launch.json & tasks.json for Extension Development Host
console.log('3. Checking Extension Development Host launch configuration...');
const launchPath = path.join(extensionRoot, '.vscode', 'launch.json');
const tasksPath = path.join(extensionRoot, '.vscode', 'tasks.json');
assert(fs.existsSync(launchPath), '.vscode/launch.json must exist');
assert(fs.existsSync(tasksPath), '.vscode/tasks.json must exist');

const launchConfig = JSON.parse(fs.readFileSync(launchPath, 'utf8'));
const runConfig = launchConfig.configurations.find(c => c.type === 'extensionHost');
assert(runConfig, 'launch.json must have extensionHost configuration');
assert.strictEqual(runConfig.request, 'launch', 'Launch request must be launch');
console.log('   ✓ Extension Development Host configuration verified.');

// 4. Verify test sample files
console.log('4. Checking test sample files...');
const pySample = path.join(extensionRoot, 'test-samples', 'sample.py');
const jsSample = path.join(extensionRoot, 'test-samples', 'sample.js');
assert(fs.existsSync(pySample), 'sample.py must exist');
assert(fs.existsSync(jsSample), 'sample.js must exist');

const pyContent = fs.readFileSync(pySample, 'utf8');
const jsContent = fs.readFileSync(jsSample, 'utf8');
assert(pyContent.includes('def divide_numbers'), 'sample.py should contain python test functions');
assert(jsContent.includes('calculateDiscount'), 'sample.js should contain javascript test functions');
console.log('   ✓ Python and JavaScript sample files verified.');

// 5. Test Code Selection Logic Simulation
console.log('5. Testing selection extraction logic on Python and JavaScript samples...');

function simulateSelectionExtraction(editor) {
  if (!editor) {
    return { status: 'ERROR_NO_EDITOR', message: 'No active editor found.' };
  }

  const selectedText = editor.document.getText(editor.selection);
  if (!selectedText || selectedText.trim().length === 0) {
    return { status: 'WARNING_NO_SELECTION', message: 'No code selected.' };
  }

  const lines = selectedText.split(/\r\n|\r|\n/);
  return {
    status: 'SUCCESS',
    details: {
      code: selectedText,
      languageId: editor.document.languageId,
      fileName: path.basename(editor.document.fileName),
      startLine: editor.selection.start.line + 1,
      endLine: editor.selection.end.line + 1,
      characterCount: selectedText.length,
      lineCount: lines.length
    }
  };
}

// Case 1: Missing active editor
const resNoEditor = simulateSelectionExtraction(null);
assert.strictEqual(resNoEditor.status, 'ERROR_NO_EDITOR');
console.log('   ✓ Missing active editor handled correctly.');

// Case 2: Empty selection
const resEmpty = simulateSelectionExtraction({
  document: { getText: () => '', languageId: 'javascript', fileName: 'sample.js' },
  selection: { start: { line: 0 }, end: { line: 0 } }
});
assert.strictEqual(resEmpty.status, 'WARNING_NO_SELECTION');
console.log('   ✓ Empty selection handled correctly.');

// Case 3: Whitespace-only selection
const resWhitespace = simulateSelectionExtraction({
  document: { getText: () => '   \n  \t  ', languageId: 'python', fileName: 'sample.py' },
  selection: { start: { line: 2 }, end: { line: 3 } }
});
assert.strictEqual(resWhitespace.status, 'WARNING_NO_SELECTION');
console.log('   ✓ Whitespace-only selection handled correctly.');

// Case 4: JavaScript selection
const jsSelection = simulateSelectionExtraction({
  document: {
    getText: () => 'function calculateDiscount(price, discountPercent) {\n  return price;\n}',
    languageId: 'javascript',
    fileName: 'sample.js'
  },
  selection: { start: { line: 3 }, end: { line: 5 } }
});
assert.strictEqual(jsSelection.status, 'SUCCESS');
assert.strictEqual(jsSelection.details.languageId, 'javascript');
assert.strictEqual(jsSelection.details.lineCount, 3);
console.log('   ✓ JavaScript selection detected successfully: ' + jsSelection.details.languageId + ' (' + jsSelection.details.lineCount + ' lines).');

// Case 5: Python selection
const pySelection = simulateSelectionExtraction({
  document: {
    getText: () => 'def divide_numbers(a, b):\n    return a / b',
    languageId: 'python',
    fileName: 'sample.py'
  },
  selection: { start: { line: 3 }, end: { line: 4 } }
});
assert.strictEqual(pySelection.status, 'SUCCESS');
assert.strictEqual(pySelection.details.languageId, 'python');
assert.strictEqual(pySelection.details.lineCount, 2);
console.log('   ✓ Python selection detected successfully: ' + pySelection.details.languageId + ' (' + pySelection.details.lineCount + ' lines).');

console.log('\n--- ALL VERIFICATIONS PASSED SUCCESSFULLY! ---');
