import { verifyFirebaseToken } from '../services/authentication/firebase.js';
import { verifySessionToken } from '../services/authentication/session.js';

async function resolveVerifiedUser(token) {
  if (!token) return null;

  // 1. Try Firebase ID token (when Firebase Admin is configured)
  const firebaseUser = await verifyFirebaseToken(token);
  if (firebaseUser) {
    return { ...firebaseUser, isGuest: false };
  }

  // 2. Try HMAC-SHA256 signed server session token
  const sessionUser = verifySessionToken(token);
  if (sessionUser) {
    return { ...sessionUser, isGuest: false };
  }

  return null;
}

/**
 * Optional authentication: extracts user if a verified token is present, otherwise marks as guest
 */
export async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = { uid: 'guest', email: 'guest@bugcatcher.pro', name: 'Guest Developer', isGuest: true };
    return next();
  }

  const token = authHeader.slice(7).trim();
  const verifiedUser = await resolveVerifiedUser(token);
  if (verifiedUser) {
    req.user = verifiedUser;
    return next();
  }

  req.user = { uid: 'guest', email: 'guest@bugcatcher.pro', name: 'Guest Developer', isGuest: true };
  next();
}

/**
 * Strict authentication: requires a verified token
 */
export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.slice(7).trim();
  const verifiedUser = await resolveVerifiedUser(token);
  if (verifiedUser) {
    req.user = verifiedUser;
    return next();
  }

  return res.status(401).json({ error: 'Invalid or expired authentication credentials.' });
}
