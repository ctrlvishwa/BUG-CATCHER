import vm from 'node:vm';
import { spawnSync } from 'node:child_process';

/**
 * Validates Python syntax using the local Python AST compiler when available.
 */
function validatePythonAst(code) {
  const diagnostics = [];
  const pyScript = `
import ast, json, sys
src = sys.stdin.read()
try:
    ast.parse(src)
    print("[]")
except SyntaxError as e:
    print(json.dumps([{
        "line": e.lineno or 1,
        "col": e.offset or 1,
        "endLine": getattr(e, "end_lineno", None) or e.lineno or 1,
        "endCol": getattr(e, "end_offset", None) or (e.offset or 1) + 4,
        "msg": e.msg
    }]))
`;

  for (const cmd of ['python', 'python3']) {
    try {
      const res = spawnSync(cmd, ['-c', pyScript], {
        input: code,
        encoding: 'utf-8',
        timeout: 2000,
        maxBuffer: 1024 * 1024
      });
      if (res.error) continue;
      if (res.status === 0 && res.stdout) {
        const errors = JSON.parse(res.stdout.trim() || '[]');
        for (const e of errors) {
          diagnostics.push({
            id: `PY-AST-${e.line}-${e.col}`,
            file: 'source.py',
            startLine: Number(e.line) || 1,
            startColumn: Number(e.col) || 1,
            endLine: Number(e.endLine) || Number(e.line) || 1,
            endColumn: Number(e.endCol) || (Number(e.col) || 1) + 4,
            severity: 'critical',
            category: 'syntax_error',
            title: 'Python AST SyntaxError',
            message: e.msg || 'Invalid Python syntax.',
            rootCause: 'Token or indentation violates Python grammar.',
            suggestedFix: 'Correct the Python syntax or indentation at the indicated line.',
            confidence: 1.0,
            source: 'compiler_ast',
            verified: true
          });
        }
        return { executed: true, diagnostics };
      }
    } catch {
      // Fall back to delimiter parser if python binary unavailable
    }
  }
  return { executed: false, diagnostics };
}

/**
 * Runs deterministic syntax validation for supported languages
 */
export function validateSyntax(code, language) {
  const diagnostics = [];
  if (!code || typeof code !== 'string') return diagnostics;

  // 1. JavaScript syntax check using native Node VM compilation
  // Note: Skip vm.compileFunction for TypeScript since TS type annotations are invalid raw JS.
  if (language === 'javascript') {
    // Strip ESM import/export lines before Script compilation if needed, or catch only true syntax errors
    const hasEsmKeywords = /^\s*(import|export)\s/m.test(code);
    if (!hasEsmKeywords) {
      try {
        vm.compileFunction(code, [], {
          filename: 'source.js',
          lineOffset: 0,
          columnOffset: 0
        });
      } catch (err) {
        const match = err.stack?.match(/source\.js:(\d+)(?::(\d+))?/);
        const line = match ? parseInt(match[1], 10) : 1;
        const col = match && match[2] ? parseInt(match[2], 10) : 1;

        diagnostics.push({
          id: `SYNTAX-${Date.now()}-1`,
          file: 'source.js',
          startLine: line,
          startColumn: col,
          endLine: line,
          endColumn: col + 5,
          severity: 'critical',
          category: 'syntax_error',
          title: 'Compiler Syntax Error',
          message: err.message,
          rootCause: 'Invalid token, unexpected identifier, or missing delimiter.',
          suggestedFix: 'Fix the syntax error at the indicated line and column.',
          confidence: 1.0,
          source: 'compiler_ast',
          verified: true
        });
      }
    }
  }

  // 2. Python AST deterministic parser
  if (language === 'python') {
    const pyResult = validatePythonAst(code);
    if (pyResult.executed) {
      diagnostics.push(...pyResult.diagnostics);
    }
  }

  // 3. Bracket and parenthesis mismatch validator (skip HTML/SQL which may contain unmatched templates/angles)
  if (!['html', 'sql'].includes(language)) {
    const lines = code.split(/\r\n|\r|\n/);
    const stack = [];
    const pairs = { '(': ')', '{': '}', '[': ']' };
    const openers = new Set(['(', '{', '[']);
    const closers = new Set([')', '}', ']']);

    let inString = false;
    let stringChar = '';

    for (let l = 0; l < lines.length; l++) {
      const lineText = lines[l];
      const trimmed = lineText.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('#')) continue;

      for (let c = 0; c < lineText.length; c++) {
        const ch = lineText[c];

        if ((ch === '"' || ch === "'" || ch === '`') && (c === 0 || lineText[c - 1] !== '\\')) {
          if (!inString) {
            inString = true;
            stringChar = ch;
          } else if (stringChar === ch) {
            inString = false;
          }
          continue;
        }

        if (inString) continue;

        if (openers.has(ch)) {
          stack.push({ char: ch, line: l + 1, col: c + 1 });
        } else if (closers.has(ch)) {
          const last = stack.pop();
          if (!last || pairs[last.char] !== ch) {
            diagnostics.push({
              id: `DELIM-${l + 1}-${c + 1}`,
              file: 'source',
              startLine: l + 1,
              startColumn: c + 1,
              endLine: l + 1,
              endColumn: c + 2,
              severity: 'critical',
              category: 'syntax_error',
              title: 'Unmatched Closing Delimiter',
              message: `Unmatched closing '${ch}' without matching opening delimiter.`,
              rootCause: 'Extraneous delimiter or improperly closed code block.',
              suggestedFix: `Remove extraneous '${ch}' or add the matching opening bracket.`,
              confidence: 0.98,
              source: 'deterministic_parser',
              verified: true
            });
            break;
          }
        }
      }
    }

    if (stack.length > 0 && diagnostics.length === 0) {
      const unclosed = stack[stack.length - 1];
      diagnostics.push({
        id: `DELIM-UNCLOSED-${unclosed.line}`,
        file: 'source',
        startLine: unclosed.line,
        startColumn: unclosed.col,
        endLine: unclosed.line,
        endColumn: unclosed.col + 1,
        severity: 'critical',
        category: 'syntax_error',
        title: 'Unclosed Delimiter Block',
        message: `Opening '${unclosed.char}' was never closed before end of file.`,
        rootCause: `Missing closing '${pairs[unclosed.char]}' delimiter.`,
        suggestedFix: `Close the block by inserting '${pairs[unclosed.char]}'.`,
        confidence: 0.96,
        source: 'deterministic_parser',
        verified: true
      });
    }
  }

  return diagnostics;
}
