import { analyzeCodebase } from '../services/analysis/index.js';
import { startAnalysisJob, getAnalysisJobStatus } from '../services/analysis/jobs.js';
import { detectLanguage } from '../services/language/detector.js';
import { saveAnalysisSession } from '../services/history/index.js';
import { logger } from '../utils/logger.js';

export async function handleAnalyzeCode(req, res) {
  try {
    const {
      code,
      language = 'auto',
      filename = 'source',
      projectName = 'Single File Analysis'
    } = req.body;

    if (!code || typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ error: 'Source code is required for analysis.' });
    }

    if (code.length > 1000000) {
      return res.status(400).json({ error: 'Code size exceeds maximum limit (1,000,000 characters).' });
    }

    const user = req.user || { uid: 'guest', email: 'guest@bugcatcher.pro', name: 'Guest Developer' };

    const analysis = await analyzeCodebase({
      code,
      language,
      filename
    });

    const session = await saveAnalysisSession({
      userId: user.uid,
      userEmail: user.email,
      projectName,
      language: analysis.language,
      code,
      score: analysis.score,
      summary: analysis.summary,
      metrics: analysis.metrics,
      diagnostics: analysis.diagnostics,
      fixedCode: analysis.fixedCode,
      report: analysis.report
    });

    res.json({
      success: true,
      sessionId: session.id,
      analysis: {
        score: analysis.score,
        language: analysis.language,
        languageConfidence: analysis.languageConfidence,
        totalLines: analysis.totalLines,
        chunksProcessed: analysis.chunksProcessed,
        failedChunks: analysis.failedChunks,
        summary: analysis.summary,
        metrics: analysis.metrics,
        diagnostics: analysis.diagnostics,
        fixedCode: analysis.fixedCode,
        fixVerified: analysis.fixVerified,
        fixVerificationNote: analysis.fixVerificationNote,
        report: analysis.report
      }
    });
  } catch (err) {
    logger.error('handleAnalyzeCode Error:', err);
    res.status(500).json({
      error: err.message || 'Internal server error while analyzing code.'
    });
  }
}

export function handleAnalyzeAsync(req, res) {
  try {
    const {
      code,
      language = 'auto',
      filename = 'source',
      projectName = 'Large File Audit'
    } = req.body;

    if (!code || typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ error: 'Source code is required for analysis.' });
    }

    if (code.length > 1000000) {
      return res.status(400).json({ error: 'Code size exceeds maximum limit (1,000,000 characters).' });
    }

    const user = req.user || { uid: 'guest', email: 'guest@bugcatcher.pro', name: 'Guest Developer' };
    const jobId = startAnalysisJob({ code, language, filename, projectName, user });

    res.status(202).json({
      success: true,
      jobId,
      status: 'processing'
    });
  } catch (err) {
    logger.error('handleAnalyzeAsync Error:', err);
    res.status(500).json({ error: 'Failed to queue background analysis job.' });
  }
}

export function handleAnalyzeJobStatus(req, res) {
  const userId = req.user?.uid || 'guest';
  const job = getAnalysisJobStatus(req.params.jobId, userId);
  if (!job) {
    return res.status(404).json({ error: 'Analysis job not found.' });
  }

  res.json({
    success: true,
    jobId: job.id,
    status: job.status,
    progress: job.progress,
    sessionId: job.sessionId,
    analysis: job.result,
    error: job.error
  });
}

export async function handleDetectLanguage(req, res) {
  try {
    const { code, filename } = req.body;
    const result = detectLanguage(code || '', filename || '');
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function handleFileUpload(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded.' });
    }

    const code = req.file.buffer.toString('utf-8');
    const filename = req.file.originalname;
    const { language } = detectLanguage(code, filename);

    req.body = {
      code,
      language,
      filename,
      projectName: filename
    };

    return handleAnalyzeCode(req, res);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
