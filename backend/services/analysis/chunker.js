import { config } from '../../config/index.js';

/**
 * CodeChunk structure:
 * { chunkIndex, totalChunks, startLine, endLine, code, lineCount, contextHeader }
 */

/**
 * Splits source code into intelligent semantic chunks (up to 20,000 lines)
 * preserving exact original line numbering and class/function boundaries.
 */
export function chunkSourceCode(sourceCode = '', targetChunkLines = config.limits.chunkSizeLines) {
  const allLines = sourceCode.split(/\r\n|\r|\n/);
  const totalLines = allLines.length;

  // Small file optimization: 1 single chunk
  if (totalLines <= targetChunkLines + config.limits.chunkOverlapLines) {
    return [
      {
        chunkIndex: 0,
        totalChunks: 1,
        startLine: 1,
        endLine: totalLines,
        code: sourceCode,
        lineCount: totalLines,
        contextHeader: `[Full File: Lines 1-${totalLines}]`
      }
    ];
  }

  const chunks = [];
  let currentStartLine = 1;
  const overlap = config.limits.chunkOverlapLines;

  while (currentStartLine <= totalLines) {
    let idealEndLine = Math.min(currentStartLine + targetChunkLines - 1, totalLines);

    // Look for a natural boundary (function/class/blank line) near the ideal end
    if (idealEndLine < totalLines) {
      let boundaryFound = false;
      for (let offset = 0; offset < 25; offset++) {
        const checkLineIdx = idealEndLine - offset - 1;
        if (checkLineIdx < currentStartLine) break;

        const line = allLines[checkLineIdx];
        if (
          line.trim() === '' ||
          line.trim() === '}' ||
          /^\s*(def|function|class|public|private|interface|struct)\b/.test(line)
        ) {
          idealEndLine = checkLineIdx + 1;
          boundaryFound = true;
          break;
        }
      }
      if (!boundaryFound) {
        idealEndLine = Math.min(currentStartLine + targetChunkLines - 1, totalLines);
      }
    }

    const chunkLines = allLines.slice(currentStartLine - 1, idealEndLine);
    const chunkText = chunkLines.join('\n');

    chunks.push({
      chunkIndex: chunks.length,
      totalChunks: 0, // updated after loop
      startLine: currentStartLine,
      endLine: idealEndLine,
      code: chunkText,
      lineCount: chunkLines.length,
      contextHeader: `[Source Lines ${currentStartLine}-${idealEndLine} of ${totalLines}]`
    });

    if (idealEndLine >= totalLines) {
      break;
    }

    // Step forward, retaining overlap for continuity
    currentStartLine = Math.max(idealEndLine - overlap + 1, currentStartLine + 1);
  }

  // Set totalChunks on all chunks
  for (const chunk of chunks) {
    chunk.totalChunks = chunks.length;
  }

  return chunks;
}

/**
 * Deduplicates overlapping diagnostics based on line range and category
 */
export function deduplicateDiagnostics(diagnostics) {
  const seen = new Set();
  const unique = [];

  for (const diag of diagnostics) {
    const key = `${diag.file || 'source'}:${diag.startLine}:${diag.category}:${diag.title?.slice(0, 30)}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(diag);
    }
  }

  // Sort by startLine ascending
  return unique.sort((a, b) => a.startLine - b.startLine);
}
