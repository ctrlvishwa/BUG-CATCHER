import {
  performProjectReview,
  startProjectReviewJob,
  getProjectReviewJobStatus
} from '../services/project-review/index.js';
import { logger } from '../utils/logger.js';

export async function handleProjectReview(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a ZIP archive of your source code repository.' });
    }

    const projectName = req.body.projectName || req.file.originalname.replace(/\.zip$/i, '') || 'Project';
    logger.info(`Received Project Review upload: ${projectName} (${req.file.size} bytes)`);

    const reviewReport = await performProjectReview({
      zipBuffer: req.file.buffer,
      projectName
    });

    res.json({
      success: true,
      report: reviewReport
    });
  } catch (err) {
    logger.error('handleProjectReview Error:', err);
    res.status(500).json({
      error: err.message || 'Failed to complete project review.'
    });
  }
}

export function handleProjectReviewAsync(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a ZIP archive of your source code repository.' });
    }

    const projectName = req.body.projectName || req.file.originalname.replace(/\.zip$/i, '') || 'Project';
    const userId = req.user?.uid || 'guest';
    logger.info(`Queued async Project Review: ${projectName} (${req.file.size} bytes)`);

    const jobId = startProjectReviewJob({
      zipBuffer: req.file.buffer,
      projectName,
      userId
    });

    res.status(202).json({
      success: true,
      jobId,
      status: 'processing'
    });
  } catch (err) {
    logger.error('handleProjectReviewAsync Error:', err);
    res.status(500).json({ error: err.message || 'Failed to queue project review.' });
  }
}

export function handleProjectReviewStatus(req, res) {
  const userId = req.user?.uid || 'guest';
  const job = getProjectReviewJobStatus(req.params.jobId, userId);
  if (!job) {
    return res.status(404).json({ error: 'Project review job not found.' });
  }

  res.json({
    success: true,
    jobId: job.id,
    status: job.status,
    progress: job.progress,
    report: job.report,
    error: job.error
  });
}
