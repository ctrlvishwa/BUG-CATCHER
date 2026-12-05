import crypto from 'node:crypto';
import { config } from '../../config/index.js';

const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

// Derive signing secret from configured session secret or stable app key
function getSigningSecret() {
  return process.env.SESSION_SECRET || config.groq.apiKey || 'bugcatcher-v2-ephemeral-dev-key';
}

function base64UrlEncode(str) {
  return Buffer.from(str, 'utf-8')
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  let pad = str.length % 4;
  if (pad) str += '='.repeat(4 - pad);
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf-8');
}

/**
 * Signs a user payload into an HMAC-SHA256 bearer token
 */
export function signSessionToken(user) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'BCS' }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({
      uid: user.uid,
      email: user.email,
      name: user.name,
      phone: user.phone || '',
      picture: user.picture || '',
      authProvider: user.authProvider || 'otp',
      iat: now,
      exp: now + TOKEN_TTL_SECONDS
    })
  );

  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${header}.${payload}.${signature}`;
}

/**
 * Verifies an HMAC-SHA256 session token and returns the user payload or null
 */
export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, payload, signature] = parts;
  if (!header || !payload || !signature) return null;

  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(payload));
    const now = Math.floor(Date.now() / 1000);
    if (!parsed.uid || !parsed.exp || parsed.exp < now) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
