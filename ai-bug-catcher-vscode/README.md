# AI Bug Catcher – VS Code Extension (Stage 1)

**AI Bug Catcher** is a Visual Studio Code extension that allows developers to detect programming errors, logical bugs, and potential vulnerabilities directly within their editor.

This project represents **Stage 1: Extension Initialization and Basic Functionality**.

---

## Features (Stage 1)

- **Command Palette Integration**: Registered `AI Bug Catcher: Analyse Selected Code` (`aiBugCatcher.analyzeCode`).
- **Editor & Selection Detection**:
  - Validates active text editor.
  - Extracts highlighted code snippet.
  - Automatically identifies programming language (`python`, `javascript`, `typescript`, etc.).
  - Calculates line range and character metrics.
- **Safety & Validation**:
  - Warns if no editor is active.
  - Warns if no code is highlighted.
  - Confirmation message displayed upon successful selection detection.
- **Modular TypeScript Architecture**: Ready for Stage 2 backend integration.

---

## Project Structure

```text
ai-bug-catcher-vscode/
├── .vscode/
│   ├── launch.json       # F5 Launch configuration (Extension Development Host)
│   └── tasks.json        # Build and watch tasks
├── src/
│   ├── extension.ts      # Extension lifecycle and activation
│   └── commands/
│       └── analyzeCode.ts# Code selection and command handler
├── test-samples/
│   ├── sample.js         # JavaScript sample file for testing
│   └── sample.py         # Python sample file for testing
├── .gitignore
├── .vscodeignore
├── package.json          # Extension manifest & command registration
├── tsconfig.json         # TypeScript configuration
└── README.md
```

---

## Getting Started & Development

### 1. Install Dependencies

Open a terminal in the extension folder:

```bash
cd ai-bug-catcher-vscode
npm install
```

### 2. Compile TypeScript

To compile the TypeScript source files once:

```bash
npm run compile
```

To run the TypeScript compiler in watch mode (auto-recompiles on edit):

```bash
npm run watch
```

---

## Testing in Extension Development Host

1. Open the `ai-bug-catcher-vscode` directory in VS Code.
2. Press `F5` (or go to **Run and Debug** -> select **Run Extension** -> click Start Debugging).
3. A new **Extension Development Host** window will open.
4. In the Extension Development Host window:
   - Open a code file (e.g., `test-samples/sample.js` or `test-samples/sample.py`).
   - Select a snippet of code.
   - Press `Ctrl+Shift+P` (or `Cmd+Shift+P` on macOS) to open the Command Palette.
   - Type and select: `AI Bug Catcher: Analyse Selected Code`.
   - Observe the confirmation notification at the bottom right showing language, line count, and character count.
   - Open the **Output** panel (`Ctrl+Shift+U`) and switch to the **AI Bug Catcher** channel to view the structured debug log.

### Edge Case Verification:
- **Empty Selection**: Place the cursor without highlighting any text and run the command. A warning notification appears: `AI Bug Catcher: No code selected. Please highlight a section of code to analyze.`
- **No Active Editor**: Close all editor tabs and run the command. A warning notification appears: `AI Bug Catcher: No active editor found. Please open a source file to analyze.`
