import AdmZip from 'adm-zip';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../../config/index.js';
import { detectLanguage } from '../language/detector.js';
import { validateSyntax } from '../../parsers/syntaxValidator.js';
import { analyzeCodebase } from '../analysis/index.js';
import { logger } from '../../utils/logger.js';

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.github',
  '.vscode',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.cache',
  '__pycache__',
  '__macosx',
  'vendor',
  '.venv',
  'venv'
]);

const IGNORED_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.webp', '.woff', '.woff2', '.ttf', '.eot',
  '.pdf', '.zip', '.tar', '.gz', '.rar', '.7z',
  '.exe', '.dll', '.so', '.dylib', '.wasm', '.map',
  '.lock', '.bin', '.db', '.sqlite', '.pyc'
]);

const IGNORED_FILES = new Set(['.ds_store', 'thumbs.db', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml']);

const SOURCE_CODE_EXTS = new Set([
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.py', '.java', '.c', '.cpp', '.cc', '.h', '.hpp',
  '.go', '.rs', '.php', '.cs', '.html', '.css', '.sql', '.json'
]);

/**
 * Extracts and safely validates a project ZIP archive
 */
export function extractAndValidateZip(buffer) {
  let zip;
  try {
    zip = new AdmZip(buffer);
  } catch {
    throw new Error('Invalid or corrupted ZIP file.');
  }

  const zipEntries = zip.getEntries();
  if (zipEntries.length > config.limits.maxZipExtractedFiles) {
    throw new Error(`Project exceeds maximum allowed file count (${config.limits.maxZipExtractedFiles} files).`);
  }

  let totalBytes = 0;
  const projectFiles = [];
  const manifestData = {};
  const languagesDetected = new Set();
  const skippedFiles = [];

  for (const entry of zipEntries) {
    // 1. Path Traversal & Security Validation
    const cleanEntryName = entry.entryName.replace(/\\/g, '/');
    if (cleanEntryName.includes('..') || cleanEntryName.startsWith('/')) {
      logger.warn(`Skipped dangerous ZIP path traversal entry: ${entry.entryName}`);
      skippedFiles.push({ path: entry.entryName, reason: 'Blocked path traversal entry' });
      continue;
    }

    if (entry.isDirectory) continue;

    const parts = cleanEntryName.split('/').filter(Boolean);
    const hasIgnoredDir = parts.some(p => IGNORED_DIRS.has(p.toLowerCase()));
    if (hasIgnoredDir) {
      skippedFiles.push({ path: cleanEntryName, reason: 'Ignored directory (e.g. node_modules, build, __MACOSX)' });
      continue;
    }

    const basename = parts[parts.length - 1] || cleanEntryName;
    const lowerBase = basename.toLowerCase();
    const ext = path.extname(lowerBase);

    if (
      IGNORED_FILES.has(lowerBase) ||
      IGNORED_EXTS.has(ext) ||
      lowerBase.startsWith('._') ||
      lowerBase.startsWith('.env') ||
      lowerBase.endsWith('.min.js') ||
      lowerBase.endsWith('.min.css')
    ) {
      skippedFiles.push({ path: cleanEntryName, reason: 'Binary, asset, lockfile, or environment file' });
      continue;
    }

    // 2. Decompression Bomb Check
    totalBytes += entry.header.size;
    if (totalBytes > config.limits.maxZipExtractedBytes) {
      throw new Error(`Project exceeds uncompressed size limit of ${config.limits.maxZipExtractedBytes / (1024 * 1024)}MB.`);
    }

    const content = entry.getData().toString('utf-8');
    if (!content || !content.trim()) {
      skippedFiles.push({ path: cleanEntryName, reason: 'Empty file' });
      continue;
    }

    if (lowerBase === 'package.json') {
      try {
        manifestData.npm = JSON.parse(content);
      } catch {}
    } else if (lowerBase === 'requirements.txt') {
      manifestData.python = content.split('\n').filter(l => l.trim() && !l.startsWith('#'));
    }

    const { language } = detectLanguage(content, cleanEntryName);
    if (SOURCE_CODE_EXTS.has(ext) || language !== 'unknown') {
      languagesDetected.add(language);
    }

    projectFiles.push({
      path: cleanEntryName,
      name: basename,
      ext,
      language,
      size: entry.header.size,
      lines: content.split(/\r\n|\r|\n/).length,
      content
    });
  }

  return {
    projectFiles,
    manifestData,
    languages: Array.from(languagesDetected),
    skippedFiles,
    totalFilesExtracted: projectFiles.length
  };
}

/**
 * Runs complete Project Review across extracted files
 */
export async function performProjectReview({ zipBuffer, projectName = 'Project', onProgress = null }) {
  if (onProgress) onProgress({ step: 'Validating & extracting ZIP archive...', percent: 10 });
  const { projectFiles, manifestData, languages, skippedFiles } = extractAndValidateZip(zipBuffer);

  if (projectFiles.length === 0) {
    throw new Error('No readable source code files found in the uploaded ZIP archive.');
  }

  logger.info(`Starting Project Review for [${projectName}] - ${projectFiles.length} source files extracted`);

  // Prioritize real code files (non-JSON/non-trivial) for deep AI inspection (up to 6 key files so HTTP/job finishes promptly)
  const codeCandidates = projectFiles
    .filter(f => f.ext !== '.json' && f.lines > 1)
    .sort((a, b) => b.lines - a.lines);
  const deepScanTargets = (codeCandidates.length > 0 ? codeCandidates : projectFiles).slice(0, 6);
  const deepScanSet = new Set(deepScanTargets.map(f => f.path));

  const scannedFilesList = [];
  const projectDiagnostics = [];

  // Step A: Run deep AI + AST audit on primary source files
  for (let i = 0; i < deepScanTargets.length; i++) {
    const file = deepScanTargets[i];
    if (onProgress) {
      const pct = Math.round(15 + ((i + 1) / Math.max(1, deepScanTargets.length)) * 70);
      onProgress({
        step: `Deep scanning (${i + 1}/${deepScanTargets.length}): ${file.path}`,
        percent: pct
      });
    }

    try {
      const analysis = await analyzeCodebase({
        code: file.content,
        language: file.language,
        filename: file.path
      });

      scannedFilesList.push({
        path: file.path,
        language: file.language,
        lines: file.lines,
        score: analysis.score,
        issuesCount: analysis.diagnostics.length,
        scanType: 'Deep AI + AST'
      });

      for (const diag of analysis.diagnostics) {
        projectDiagnostics.push({
          ...diag,
          file: file.path
        });
      }
    } catch (err) {
      logger.error(`Error analyzing project file [${file.path}]:`, err.message);
      // Still run deterministic syntax fallback if AI fails
      const syntaxOnly = validateSyntax(file.content, file.language);
      scannedFilesList.push({
        path: file.path,
        language: file.language,
        lines: file.lines,
        score: syntaxOnly.length === 0 ? 85 : 55,
        issuesCount: syntaxOnly.length,
        scanType: 'Syntax Check Only'
      });
      syntaxOnly.forEach(d => projectDiagnostics.push({ ...d, file: file.path }));
    }
  }

  // Step B: Run deterministic AST/syntax inspection across remaining extracted files
  if (onProgress) onProgress({ step: 'Running syntax checks on remaining files...', percent: 90 });
  for (const file of projectFiles) {
    if (deepScanSet.has(file.path) || file.ext === '.json') continue;
    const syntaxDiags = validateSyntax(file.content, file.language);
    scannedFilesList.push({
      path: file.path,
      language: file.language,
      lines: file.lines,
      score: syntaxDiags.length === 0 ? 92 : Math.max(40, 95 - syntaxDiags.length * 15),
      issuesCount: syntaxDiags.length,
      scanType: 'AST / Syntax Check'
    });
    syntaxDiags.forEach(d => projectDiagnostics.push({ ...d, file: file.path }));
  }

  const critical = projectDiagnostics.filter(d => d.severity === 'critical').length;
  const high = projectDiagnostics.filter(d => d.severity === 'high').length;
  const medium = projectDiagnostics.filter(d => d.severity === 'medium').length;
  const low = projectDiagnostics.filter(d => d.severity === 'low').length;

  const totalLines = projectFiles.reduce((acc, f) => acc + f.lines, 0);
  const avgScore = scannedFilesList.length
    ? Math.round(scannedFilesList.reduce((acc, f) => acc + f.score, 0) / scannedFilesList.length)
    : 85;

  if (onProgress) onProgress({ step: 'Project review report complete.', percent: 100 });

  return {
    projectName,
    overallScore: avgScore,
    totalFiles: projectFiles.length,
    scannedFilesCount: scannedFilesList.length,
    skippedFilesCount: skippedFiles.length,
    totalLines,
    languages,
    manifest: {
      dependenciesCount: manifestData.npm?.dependencies ? Object.keys(manifestData.npm.dependencies).length : (manifestData.python?.length || 0),
      type: manifestData.npm ? 'Node.js / JavaScript' : manifestData.python ? 'Python' : 'Standard'
    },
    counts: {
      critical,
      high,
      medium,
      low,
      total: projectDiagnostics.length
    },
    scannedFiles: scannedFilesList,
    skippedFiles: skippedFiles.slice(0, 50),
    topDiagnostics: projectDiagnostics.slice(0, 60),
    securityObservations: [
      critical > 0
        ? `Detected ${critical} critical defect/vulnerability vector(s) across the repository.`
        : 'No critical injection or authentication flaws detected in scanned primary files.',
      `Deep AI + AST scan ran on ${deepScanTargets.length} largest source files; deterministic syntax checks ran on ${scannedFilesList.length} files.`
    ],
    performanceObservations: [
      `Total source volume: ${totalLines} lines across ${projectFiles.length} extracted files (${skippedFiles.length} non-code/ignored files excluded).`,
      'Review hot-path loops, unclosed streams, and unindexed database queries in flagged modules.'
    ],
    qualityRecommendations: [
      'Resolve critical and high-severity findings listed in the per-file breakdown below.',
      'Add automated unit tests and CI linting before deploying changes.',
      'Keep dependency manifests pinned and audit regularly.'
    ],
    assessmentVerdict:
      avgScore >= 85
        ? 'Solid Codebase Architecture'
        : avgScore >= 65
        ? 'Moderate Risk — Refactoring Recommended'
        : 'Action Required — Critical Defects Identified'
  };
}

// Background Project Review Jobs Store
const projectJobs = new Map();
const PROJECT_JOB_TTL_MS = 30 * 60 * 1000;

const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, job] of projectJobs.entries()) {
    if (now - job.createdAt > PROJECT_JOB_TTL_MS) projectJobs.delete(id);
  }
}, 5 * 60 * 1000);
if (cleanupTimer.unref) cleanupTimer.unref();

export function startProjectReviewJob({ zipBuffer, projectName, userId = 'guest' }) {
  const jobId = `proj_${crypto.randomUUID()}`;
  const job = {
    id: jobId,
    userId,
    status: 'processing',
    progress: { step: 'Queued ZIP archive for extraction...', percent: 5 },
    report: null,
    error: null,
    createdAt: Date.now()
  };
  projectJobs.set(jobId, job);

  (async () => {
    try {
      const report = await performProjectReview({
        zipBuffer,
        projectName,
        onProgress: (p) => {
          job.progress = { ...job.progress, ...p };
        }
      });
      job.status = 'completed';
      job.report = report;
      job.progress = { step: 'Completed', percent: 100 };
    } catch (err) {
      logger.error(`Async project job [${jobId}] failed:`, err);
      job.status = 'failed';
      job.error = err.message || 'Project review failed.';
    }
  })();

  return jobId;
}

export function getProjectReviewJobStatus(jobId, userId = 'guest') {
  const job = projectJobs.get(jobId);
  if (!job) return null;
  if (job.userId !== userId && job.userId !== 'guest') return null;
  return job;
}
