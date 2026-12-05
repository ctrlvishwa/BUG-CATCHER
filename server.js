import app from './backend/app.js';
import { config } from './backend/config/index.js';
import { logger } from './backend/utils/logger.js';

const PORT = config.port;

const server = app.listen(PORT, '0.0.0.0', () => {
  logger.info(`🚀 Bug Catcher Pro V2 Platform running on http://localhost:${PORT}`);
  logger.info(`   Environment: ${config.env}`);
  logger.info(`   Groq Model: ${config.groq.model}`);
  logger.info(`   Firebase Auth: ${config.firebase.isConfigured ? 'Configured' : 'Ready (Guest & OTP mode active)'}`);
  logger.info(`   Supabase DB: ${config.supabase.isConfigured ? 'Connected' : 'Ready (Local atomic JSON store active)'}`);
});

// Graceful shutdown handling for Render and local termination
function shutdown(signal) {
  logger.info(`Received ${signal}. Shutting down gracefully...`);
  server.close(() => {
    logger.info('HTTP server closed.');
    process.exit(0);
  });
  setTimeout(() => {
    logger.error('Forcefully exiting after timeout.');
    process.exit(1);
  }, 5000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export default server;
