import { sendOtpCode, verifyOtpCode } from '../services/authentication/otp.js';
import { verifyFirebaseToken } from '../services/authentication/firebase.js';
import { signSessionToken } from '../services/authentication/session.js';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

export async function handleSendOtp(req, res) {
  try {
    const { target } = req.body;
    const result = await sendOtpCode(target);
    res.json(result);
  } catch (err) {
    logger.warn('Send OTP failed:', err.message);
    res.status(400).json({ error: err.message });
  }
}

export async function handleFirebaseAuth(req, res) {
  try {
    const { idToken } = req.body;
    if (!idToken) {
      return res.status(400).json({ error: 'Firebase ID token is required.' });
    }
    const firebaseUser = await verifyFirebaseToken(idToken);
    if (!firebaseUser) {
      return res.status(401).json({ error: 'Invalid Firebase token or Firebase Admin is not configured.' });
    }

    const user = {
      uid: firebaseUser.uid,
      email: firebaseUser.email || `${firebaseUser.uid}@phone.bugcatcher.pro`,
      name: firebaseUser.name || (firebaseUser.phone ? `Developer (${firebaseUser.phone.slice(-4)})` : 'Developer'),
      phone: firebaseUser.phone || '',
      picture: firebaseUser.picture || '',
      authProvider: 'firebase_phone'
    };
    const token = signSessionToken(user);
    res.json({ success: true, token, user });
  } catch (err) {
    logger.error('handleFirebaseAuth Error:', err);
    res.status(500).json({ error: 'Failed to verify Firebase session.' });
  }
}

export function handleVerifyOtp(req, res) {
  try {
    const { target, otp } = req.body;
    const user = verifyOtpCode(target, otp);
    const token = signSessionToken(user);
    res.json({
      success: true,
      token,
      user
    });
  } catch (err) {
    logger.warn('Verify OTP failed:', err.message);
    res.status(400).json({ error: err.message });
  }
}

export async function handleGoogleAuth(req, res) {
  try {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ error: 'Google credential token is required.' });
    }

    if (!config.googleClientId) {
      return res.status(503).json({
        error: 'Google OAuth is not configured on this server (missing GOOGLE_CLIENT_ID). Please use Phone/Email OTP.'
      });
    }

    // Cryptographically verify Google ID token via Google tokeninfo endpoint
    const verifyResp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    if (!verifyResp.ok) {
      return res.status(401).json({ error: 'Invalid or expired Google credential.' });
    }

    const payload = await verifyResp.json();
    if (payload.aud !== config.googleClientId) {
      return res.status(401).json({ error: 'Google token audience mismatch.' });
    }
    if (!payload.email || payload.email_verified === 'false') {
      return res.status(401).json({ error: 'Google account email is missing or unverified.' });
    }

    const user = {
      uid: `google_${payload.sub}`,
      email: payload.email,
      name: payload.name || payload.email.split('@')[0],
      picture: payload.picture || '',
      phone: '',
      authProvider: 'google'
    };

    const token = signSessionToken(user);
    res.json({ success: true, token, user });
  } catch (err) {
    logger.error('handleGoogleAuth Error:', err);
    res.status(500).json({ error: 'Failed to verify Google sign-in.' });
  }
}

export function handleDemoAuth(req, res) {
  const user = {
    uid: 'usr_quick_demo_77',
    name: 'Alex Developer (Demo)',
    email: 'alex.developer@techloro.pro',
    phone: '+919259470921',
    picture: '',
    authProvider: 'quick_demo',
    isDemo: true
  };
  const token = signSessionToken(user);
  res.json({ success: true, token, user });
}

export function handleGetMe(req, res) {
  res.json({
    success: true,
    user: req.user || { uid: 'guest', email: 'guest@bugcatcher.pro', isGuest: true }
  });
}
