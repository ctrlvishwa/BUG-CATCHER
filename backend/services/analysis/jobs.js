import crypto from 'node:crypto';
import { analyzeCodebase } from './index.js';
import { saveAnalysisSession } from '../history/index.js';
import { logger } from '../../utils/logger.js';

// jobId -> { id, userId, status, progress, result, error, createdAt }
const jobs = new Map();
const JOB_TTL_MS = 30 * 60 * 1000; // 30 minutes

const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, job] of jobs.entries()) {
    if (now - job.createdAt > JOB_TTL_MS) {
      jobs.delete(id);
    }
  }
}, 5 * 60 * 1000);
if (cleanupTimer.unref) cleanupTimer.unref();

/**
 * Starts an asynchronous background analysis job for large codebases
 */
export function startAnalysisJob({ code, language, filename, projectName, user }) {
  const jobId = `job_${crypto.randomUUID()}`;
  const job = {
    id: jobId,
    userId: user?.uid || 'guest',
    status: 'processing',
    progress: {
      step: 'Initializing large-file chunker...',
      percent: 5,
      completedChunks: 0,
      totalChunks: 0
    },
    result: null,
    sessionId: null,
    error: null,
    createdAt: Date.now()
  };

  jobs.set(jobId, job);

  // Run detached in background event loop
  (async () => {
    try {
      const analysis = await analyzeCodebase({
        code,
        language,
        filename,
        onProgress: (p) => {
          job.progress = {
            ...job.progress,
            ...p
          };
        }
      });

      const session = await saveAnalysisSession({
        userId: user?.uid || 'guest',
        userEmail: user?.email || 'guest@bugcatcher.pro',
        projectName: projectName || 'Large File Audit',
        language: analysis.language,
        code,
        score: analysis.score,
        summary: analysis.summary,
        metrics: analysis.metrics,
        diagnostics: analysis.diagnostics,
        fixedCode: analysis.fixedCode,
        report: analysis.report
      });

      job.status = 'completed';
      job.sessionId = session.id;
      job.result = analysis;
      job.progress = {
        step: 'complete',
        percent: 100,
        completedChunks: analysis.chunksProcessed || 1,
        totalChunks: analysis.chunksProcessed || 1
      };
    } catch (err) {
      logger.error(`Async analysis job [${jobId}] failed:`, err);
      job.status = 'failed';
      job.error = err.message || 'Analysis job failed.';
    }
  })();

  return jobId;
}

/**
 * Retrieves status & result of an analysis job (enforcing user ownership)
 */
export function getAnalysisJobStatus(jobId, userId = 'guest') {
  const job = jobs.get(jobId);
  if (!job) return null;
  if (job.userId !== userId && job.userId !== 'guest') return null;
  return job;
}
