import { chunkSourceCode, deduplicateDiagnostics } from './chunker.js';
import { validateSyntax } from '../../parsers/syntaxValidator.js';
import { analyzeChunk } from '../ai/groq.js';
import { detectLanguage } from '../language/detector.js';
import { logger } from '../../utils/logger.js';

export async function analyzeCodebase({
  code,
  language = 'auto',
  filename = 'source',
  onProgress = null
}) {
  if (!code || typeof code !== 'string') {
    throw new Error('Code content is required for analysis.');
  }

  const allLines = code.split(/\r\n|\r|\n/);
  const totalLines = allLines.length;

  // 1. Language Detection & Verification
  let detectedLang = language;
  let langConfidence = 1.0;
  if (!language || language === 'auto') {
    const detected = detectLanguage(code, filename);
    detectedLang = detected.language;
    langConfidence = detected.confidence;
  }

  logger.info(`Analyzing [${filename}] - ${totalLines} lines, language: ${detectedLang}`);

  // 2. Deterministic Syntax Checks
  const deterministicErrors = validateSyntax(code, detectedLang);
  if (onProgress) onProgress({ step: 'syntax_validation', percent: 20 });

  // 3. Chunking for large code (Supports up to 20,000 lines)
  const chunks = chunkSourceCode(code);
  const allDiagnostics = [...deterministicErrors];
  const allSecurityObs = [];
  const allPerfObs = [];
  let chunkSummaries = [];
  let failedChunks = 0;

  // 4. Chunk Analysis Loop
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    if (onProgress) {
      const pct = Math.round(20 + ((i + 1) / chunks.length) * 65);
      onProgress({
        step: `Analyzing chunk ${i + 1} of ${chunks.length} (lines ${chunk.startLine}-${chunk.endLine})`,
        completedChunks: i + 1,
        totalChunks: chunks.length,
        percent: pct
      });
    }

    try {
      const result = await analyzeChunk(chunk, detectedLang);
      if (result.diagnostics?.length) {
        allDiagnostics.push(...result.diagnostics);
      }
      if (result.securityObservations?.length) {
        allSecurityObs.push(...result.securityObservations);
      }
      if (result.performanceObservations?.length) {
        allPerfObs.push(...result.performanceObservations);
      }
      if (result.chunkSummary) {
        chunkSummaries.push(result.chunkSummary);
      }
    } catch (err) {
      failedChunks++;
      logger.error(`Error analyzing chunk ${i + 1}:`, err.message);
      // Report partial chunk failure explicitly without corrupting fixedCode
      allDiagnostics.push({
        id: `PARTIAL-${i + 1}`,
        file: filename,
        startLine: chunk.startLine,
        startColumn: 1,
        endLine: chunk.endLine,
        endColumn: 1,
        severity: 'low',
        category: 'code_quality',
        title: 'Chunk Inspection Incomplete',
        message: `Deep AI inspection failed on lines ${chunk.startLine}-${chunk.endLine}: ${err.message}`,
        rootCause: 'Upstream inference API timeout or rate limit.',
        suggestedFix: '',
        confidence: 0.5,
        source: 'system',
        verified: false
      });
    }
  }

  // 5. Deduplicate Diagnostics
  const finalDiagnostics = deduplicateDiagnostics(allDiagnostics);

  // 6. Calculate Health Score (0 - 100)
  let scoreDeduction = 0;
  for (const d of finalDiagnostics) {
    if (d.severity === 'critical') scoreDeduction += 15;
    else if (d.severity === 'high') scoreDeduction += 8;
    else if (d.severity === 'medium') scoreDeduction += 4;
    else scoreDeduction += 2;
  }
  const score = Math.max(10, Math.min(100, 100 - scoreDeduction));

  // 7. Synthesize Fixed Code (Auto-Fix Engine) & Re-Validate Syntax
  let fixedCode = code;
  const linesToReplace = new Map();
  for (const d of finalDiagnostics) {
    if (
      d.source !== 'system' &&
      d.suggestedFix &&
      d.suggestedFix.trim() &&
      d.startLine >= 1 &&
      d.startLine <= totalLines
    ) {
      if (!linesToReplace.has(d.startLine)) {
        linesToReplace.set(d.startLine, d.suggestedFix);
      }
    }
  }

  if (linesToReplace.size > 0) {
    const fixedLines = [...allLines];
    for (const [lineNum, fix] of linesToReplace.entries()) {
      const idx = lineNum - 1;
      const original = fixedLines[idx];
      const indentMatch = original.match(/^\s*/);
      const indent = indentMatch ? indentMatch[0] : '';
      const cleanFix = fix.trim();
      fixedLines[idx] = cleanFix.includes('\n')
        ? cleanFix.split('\n').map(l => indent + l.trimStart()).join('\n')
        : (cleanFix.startsWith(indent) ? cleanFix : `${indent}${cleanFix}`);
    }
    fixedCode = fixedLines.join('\n');
  }

  // Deterministic post-fix syntax re-check (only mark verified if syntax check actually runs & passes)
  let fixVerified = false;
  let fixVerificationNote = 'Manual review recommended before deploying.';
  if (linesToReplace.size > 0 && ['javascript', 'python'].includes(detectedLang)) {
    const postFixErrors = validateSyntax(fixedCode, detectedLang);
    if (postFixErrors.length === 0) {
      fixVerified = true;
      fixVerificationNote = `Verified with deterministic ${detectedLang.toUpperCase()} AST syntax check (0 syntax errors).`;
    } else {
      fixVerified = false;
      fixVerificationNote = `Post-fix check detected ${postFixErrors.length} syntax issue(s); review diff carefully.`;
    }
  }

  // 8. Formulate Executive Report
  const criticalCount = finalDiagnostics.filter(d => d.severity === 'critical').length;
  const highCount = finalDiagnostics.filter(d => d.severity === 'high').length;
  const mediumCount = finalDiagnostics.filter(d => d.severity === 'medium').length;
  const lowCount = finalDiagnostics.filter(d => d.severity === 'low').length;

  const partialSuffix = failedChunks > 0 ? ` (${failedChunks} chunk(s) incomplete due to upstream error.)` : '';
  const executiveSummary = finalDiagnostics.length === 0
    ? 'All static and heuristic inspections passed with zero critical defects detected.'
    : `Audit completed across ${totalLines} lines. Detected ${finalDiagnostics.length} total findings (${criticalCount} critical, ${highCount} high, ${mediumCount} medium, ${lowCount} low priority).${partialSuffix}`;

  if (onProgress) onProgress({ step: 'complete', percent: 100, completedChunks: chunks.length, totalChunks: chunks.length });

  return {
    score,
    language: detectedLang,
    languageConfidence: langConfidence,
    totalLines,
    chunksProcessed: chunks.length,
    failedChunks,
    diagnostics: finalDiagnostics,
    fixedCode,
    fixVerified,
    fixVerificationNote,
    summary: executiveSummary,
    metrics: {
      totalIssues: finalDiagnostics.length,
      criticalCount,
      highCount,
      mediumCount,
      lowCount,
      complexity: totalLines > 1000 ? 'High' : totalLines > 300 ? 'Moderate' : 'Low',
      securityRating: criticalCount > 0 ? 'Action Required' : highCount > 0 ? 'Moderate Risk' : 'Secure'
    },
    report: {
      securityObservations: allSecurityObs.length ? Array.from(new Set(allSecurityObs)) : ['No critical OWASP injection vectors observed.'],
      performanceObservations: allPerfObs.length ? Array.from(new Set(allPerfObs)) : ['Algorithmic complexity within standard execution bounds.'],
      bestPractices: [
        'Enforce strict input sanitization at all system boundaries.',
        'Implement automated regression tests for edge cases.',
        'Use strongly typed parameter validations.'
      ],
      remediationSteps: [
        'Apply suggested corrections to marked critical lines.',
        'Run localized unit tests against corrected code.',
        'Verify dependent modules to ensure regression safety.'
      ]
    }
  };
}
