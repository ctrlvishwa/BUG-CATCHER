import express from 'express';
import multer from 'multer';
import { optionalAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import {
  handleAnalyzeCode,
  handleAnalyzeAsync,
  handleAnalyzeJobStatus,
  handleDetectLanguage,
  handleFileUpload
} from '../controllers/analysisController.js';
import {
  handleProjectReview,
  handleProjectReviewAsync,
  handleProjectReviewStatus
} from '../controllers/projectController.js';
import {
  handleSendOtp,
  handleVerifyOtp,
  handleGoogleAuth,
  handleFirebaseAuth,
  handleDemoAuth,
  handleGetMe
} from '../controllers/authController.js';
import {
  handleGetHistory,
  handleGetSessionById,
  handleDeleteSession,
  handleClearHistory
} from '../controllers/historyController.js';
import { config } from '../config/index.js';

const router = express.Router();

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Too many authentication attempts. Please wait a few minutes before trying again.'
});

const analyzeLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 40,
  message: 'Analysis rate limit reached. Please wait briefly before submitting more scans.'
});

// Configure in-memory upload limits
const uploadSource = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB for single source files
});

const uploadZip = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.limits.maxZipFileSize } // 25MB for project ZIPs
});

// 1. Analysis Routes (Sync + Large-File Async Background Jobs)
router.post('/analyze', optionalAuth, analyzeLimiter, handleAnalyzeCode);
router.post('/analyze/async', optionalAuth, analyzeLimiter, handleAnalyzeAsync);
router.get('/analyze/status/:jobId', optionalAuth, handleAnalyzeJobStatus);
router.post('/analyze/upload', optionalAuth, analyzeLimiter, uploadSource.single('file'), handleFileUpload);
router.post('/detect-language', handleDetectLanguage);

// 2. Project Review Routes (Module 8)
router.post('/project/review', optionalAuth, analyzeLimiter, uploadZip.single('projectZip'), handleProjectReview);
router.post('/project/review/async', optionalAuth, analyzeLimiter, uploadZip.single('projectZip'), handleProjectReviewAsync);
router.get('/project/review/status/:jobId', optionalAuth, handleProjectReviewStatus);

// 3. Authentication Routes (Module 2)
router.post('/auth/send-otp', authLimiter, handleSendOtp);
router.post('/auth/verify-otp', authLimiter, handleVerifyOtp);
router.post('/auth/google', authLimiter, handleGoogleAuth);
router.post('/auth/firebase', authLimiter, handleFirebaseAuth);
router.post('/auth/demo', authLimiter, handleDemoAuth);
router.get('/auth/me', optionalAuth, handleGetMe);

// 4. History Routes (Module 7)
router.get('/history', optionalAuth, handleGetHistory);
router.delete('/history', optionalAuth, handleClearHistory);
router.get('/history/:id', optionalAuth, handleGetSessionById);
router.delete('/history/:id', optionalAuth, handleDeleteSession);

// 5. Config & Health Routes (Render Compatibility)
router.get('/config', (req, res) => {
  res.json({
    googleClientId: config.googleClientId,
    hasFirebase: config.firebase.isConfigured,
    hasFirebasePhoneAuth: config.firebaseWeb.isConfigured,
    firebaseWebConfig: config.firebaseWeb.isConfigured
      ? {
          apiKey: config.firebaseWeb.apiKey,
          authDomain: config.firebaseWeb.authDomain,
          projectId: config.firebaseWeb.projectId,
          appId: config.firebaseWeb.appId
        }
      : null,
    hasRealEmailOtp: config.emailOtp.isConfigured,
    hasRealSmsOtp: config.smsOtp.isConfigured || config.firebaseWeb.isConfigured,
    hasSupabase: config.supabase.isConfigured,
    appVersion: '2.0.0-enterprise'
  });
});

router.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    environment: config.env
  });
});

export default router;
