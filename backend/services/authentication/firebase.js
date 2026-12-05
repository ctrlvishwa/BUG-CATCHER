import admin from 'firebase-admin';
import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';

let firebaseApp = null;

if (config.firebase.isConfigured) {
  try {
    if (config.firebase.clientEmail && config.firebase.privateKey) {
      firebaseApp = admin.initializeApp({
        credential: admin.credential.cert({
          projectId: config.firebase.projectId,
          clientEmail: config.firebase.clientEmail,
          privateKey: config.firebase.privateKey
        })
      });
    } else {
      firebaseApp = admin.initializeApp({
        projectId: config.firebase.projectId
      });
    }
    logger.info('Firebase Admin SDK initialized successfully');
  } catch (err) {
    logger.warn('Firebase Admin SDK initialization skipped or failed:', err.message);
  }
}

/**
 * Verifies a Firebase ID token sent in Authorization header
 */
export async function verifyFirebaseToken(idToken) {
  if (!firebaseApp) {
    return null;
  }
  try {
    const decoded = await admin.auth().verifyIdToken(idToken);
    return {
      uid: decoded.uid,
      email: decoded.email || '',
      phone: decoded.phone_number || '',
      name: decoded.name || decoded.email?.split('@')[0] || 'Developer',
      picture: decoded.picture || '',
      authProvider: decoded.firebase?.sign_in_provider || 'firebase'
    };
  } catch (err) {
    logger.warn('Firebase token verification error:', err.message);
    return null;
  }
}
