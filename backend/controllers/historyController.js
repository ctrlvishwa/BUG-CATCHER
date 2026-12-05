import {
  fetchUserHistory,
  fetchSessionById,
  deleteSessionById,
  clearUserHistory
} from '../services/history/index.js';
import { logger } from '../utils/logger.js';

export async function handleGetHistory(req, res) {
  try {
    // Always trust verified req.user from auth middleware, never query parameters
    const userId = req.user?.uid || 'guest';
    const userEmail = req.user?.email || 'guest@bugcatcher.pro';
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '50', 10) || 50));
    const offset = Math.max(0, parseInt(req.query.offset || '0', 10) || 0);

    const history = await fetchUserHistory({
      userId,
      userEmail,
      limit,
      offset
    });

    res.json({ success: true, history });
  } catch (err) {
    logger.error('handleGetHistory Error:', err);
    res.status(500).json({ error: 'Failed to retrieve analysis history.' });
  }
}

export async function handleGetSessionById(req, res) {
  try {
    const userId = req.user?.uid || 'guest';
    const session = await fetchSessionById(req.params.id, userId);
    if (!session) {
      return res.status(404).json({ error: 'Analysis session not found.' });
    }
    res.json({ success: true, session });
  } catch (err) {
    logger.error('handleGetSessionById Error:', err);
    res.status(500).json({ error: 'Failed to retrieve session record.' });
  }
}

export async function handleDeleteSession(req, res) {
  try {
    const userId = req.user?.uid || 'guest';
    const success = await deleteSessionById(req.params.id, userId);
    if (!success) {
      return res.status(404).json({ error: 'Session not found or unauthorized.' });
    }
    res.json({ success: true, message: 'Session deleted successfully.' });
  } catch (err) {
    logger.error('handleDeleteSession Error:', err);
    res.status(500).json({ error: 'Failed to delete session.' });
  }
}

export async function handleClearHistory(req, res) {
  try {
    const userId = req.user?.uid || 'guest';
    const removedCount = await clearUserHistory(userId);
    res.json({ success: true, removedCount, message: 'History cleared.' });
  } catch (err) {
    logger.error('handleClearHistory Error:', err);
    res.status(500).json({ error: 'Failed to clear analysis history.' });
  }
}
