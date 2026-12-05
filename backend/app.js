import express from 'express';
import routes from './routes/index.js';
import { logger } from './utils/logger.js';

const app = express();

// Request parsers
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Static frontend delivery
app.use(express.static('public'));

// Mount API routes
app.use('/api', routes);

// Centralized API Error Handling Middleware
app.use((err, req, res, next) => {
  logger.error('Unhandled Server Error:', err);
  if (res.headersSent) {
    return next(err);
  }
  res.status(err.status || 500).json({
    error: err.message || 'An unexpected internal error occurred.',
    path: req.path
  });
});

export { app };
export default app;
