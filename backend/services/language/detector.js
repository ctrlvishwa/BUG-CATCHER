const EXTENSION_MAP = {
  '.py': 'python',
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.jsx': 'javascript',
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.java': 'java',
  '.c': 'c',
  '.h': 'c',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.cxx': 'cpp',
  '.hpp': 'cpp',
  '.html': 'html',
  '.htm': 'html',
  '.css': 'css',
  '.php': 'php',
  '.go': 'go',
  '.cs': 'csharp'
};

const LANGUAGE_SIGNATURES = [
  {
    language: 'python',
    patterns: [
      /^\s*def\s+[a-zA-Z_]\w*\s*\(/m,
      /^\s*import\s+[a-zA-Z_]\w*/m,
      /^\s*from\s+[a-zA-Z_]\w*\s+import/m,
      /^\s*class\s+[a-zA-Z_]\w*(\(.*?\))?:/m,
      /:\s*$/m,
      /\bprint\s*\(/
    ],
    shebang: /python/i
  },
  {
    language: 'typescript',
    patterns: [
      /\binterface\s+[A-Z]\w*\s*\{/,
      /\btype\s+[A-Z]\w*\s*=/,
      /:\s*(string|number|boolean|any|void|Record<.*?>|Array<.*?>)\b/,
      /\bas\s+[A-Z]\w*/,
      /\bimport\s+type\s+/
    ]
  },
  {
    language: 'javascript',
    patterns: [
      /\bfunction\s+[a-zA-Z_]\w*\s*\(/,
      /\bconst\s+[a-zA-Z_]\w*\s*=/,
      /\blet\s+[a-zA-Z_]\w*\s*=/,
      /\bvar\s+[a-zA-Z_]\w*\s*=/,
      /=>\s*\{?/,
      /\bconsole\.(log|error|warn)\s*\(/,
      /\bdocument\.getElementById\s*\(/
    ],
    shebang: /node/i
  },
  {
    language: 'java',
    patterns: [
      /\bpublic\s+class\s+[A-Z]\w*/,
      /\bpublic\s+static\s+void\s+main\s*\(/,
      /\bSystem\.out\.println\s*\(/,
      /\bpackage\s+[a-zA-Z_.]+\s*;/
    ]
  },
  {
    language: 'cpp',
    patterns: [
      /#include\s+<iostream>/,
      /#include\s+<vector>/,
      /\bstd::(cout|cin|string|vector)\b/,
      /\bcout\s*<</,
      /\btemplate\s*<typename\s+/
    ]
  },
  {
    language: 'c',
    patterns: [
      /#include\s+<stdio\.h>/,
      /#include\s+<stdlib\.h>/,
      /\bprintf\s*\(/,
      /\bmalloc\s*\(/,
      /\bint\s+main\s*\(/
    ]
  },
  {
    language: 'go',
    patterns: [
      /\bpackage\s+main\b/,
      /\bfunc\s+main\s*\(\s*\)/,
      /\bimport\s+\(\s*\"fmt\"/,
      /\bfmt\.(Println|Printf|Print)\s*\(/
    ]
  },
  {
    language: 'php',
    patterns: [
      /<\?php/,
      /\$[a-zA-Z_]\w*/,
      /\becho\s+/,
      /\bfunction\s+[a-zA-Z_]\w*\s*\(/
    ]
  },
  {
    language: 'html',
    patterns: [
      /<!DOCTYPE\s+html>/i,
      /<html[\s>]/i,
      /<body[\s>]/i,
      /<div[\s>]/i,
      /<script[\s>]/i
    ]
  },
  {
    language: 'css',
    patterns: [
      /[.#][a-zA-Z0-9_-]+\s*\{[^}]*:[^}]*\}/,
      /@media\s+[^{]+/,
      /@import\s+url\(/
    ]
  },
  {
    language: 'csharp',
    patterns: [
      /\busing\s+System\b/,
      /\bnamespace\s+[A-Z]\w*/,
      /\bConsole\.WriteLine\s*\(/,
      /\bpublic\s+class\s+[A-Z]\w*/
    ]
  }
];

/**
 * Detects the language of code using filename and heuristic signatures
 */
export function detectLanguage(code = '', filename = '') {
  // 1. Check file extension first
  if (filename) {
    const ext = filename.toLowerCase().slice(filename.lastIndexOf('.'));
    if (EXTENSION_MAP[ext]) {
      return {
        language: EXTENSION_MAP[ext],
        confidence: 0.98,
        detectedBy: 'filename_extension'
      };
    }
  }

  const sample = code.slice(0, 5000);
  const firstLine = sample.split(/\r\n|\r|\n/)[0] || '';

  // 2. Check Shebang
  for (const sig of LANGUAGE_SIGNATURES) {
    if (sig.shebang && sig.shebang.test(firstLine)) {
      return {
        language: sig.language,
        confidence: 0.95,
        detectedBy: 'shebang'
      };
    }
  }

  // 3. Score matching heuristic patterns
  let bestMatch = 'javascript';
  let highestScore = 0;

  for (const sig of LANGUAGE_SIGNATURES) {
    let score = 0;
    for (const pattern of sig.patterns) {
      if (pattern.test(sample)) {
        score += 1;
      }
    }

    if (score > highestScore) {
      highestScore = score;
      bestMatch = sig.language;
    }
  }

  const confidence = highestScore >= 3 ? 0.90 : highestScore >= 1 ? 0.75 : 0.40;

  return {
    language: bestMatch,
    confidence,
    detectedBy: 'source_heuristics'
  };
}
