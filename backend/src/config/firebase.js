/**
 * Firebase Admin SDK Configuration
 * Initializes Firebase for sending push notifications via FCM
 */

const path = require('path');
const admin = require('firebase-admin');
const logger = require('./logger');

let firebaseApp = null;
let messaging = null;

function initializeFirebase() {
  if (firebaseApp) return firebaseApp;

  try {
    let credential;

    // Option 1: JSON string in env var
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      let jsonStr = process.env.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
      
      // Remove surrounding quotes if present (from .env file format)
      if (jsonStr.startsWith('"') && jsonStr.endsWith('"')) {
        jsonStr = jsonStr.slice(1, -1);
      }
      
      let serviceAccount = JSON.parse(jsonStr);
      
      // Handle private key with escaped newlines
      if (serviceAccount.private_key && serviceAccount.private_key.includes('\\n')) {
        serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
      }
      
      credential = admin.credential.cert(serviceAccount);
    }
    // Option 2: File path
    else if (process.env.FIREBASE_SERVICE_ACCOUNT_PATH) {
      const filePath = path.resolve(process.env.FIREBASE_SERVICE_ACCOUNT_PATH);
      const serviceAccount = require(filePath);
      credential = admin.credential.cert(serviceAccount);
    }
    // Not configured
    else {
      logger.warn('Firebase not configured - push notifications disabled. Set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_SERVICE_ACCOUNT_PATH');
      return null;
    }

    firebaseApp = admin.initializeApp({ credential });
    messaging = admin.messaging();

    logger.info('Firebase Admin SDK initialized successfully');
    return firebaseApp;
  } catch (error) {
    logger.error('Failed to initialize Firebase Admin SDK', { error: error.message });
    return null;
  }
}

function getMessaging() {
  if (!messaging) {
    initializeFirebase();
  }
  return messaging;
}

function isEnabled() {
  return messaging !== null;
}

module.exports = {
  initializeFirebase,
  getMessaging,
  isEnabled,
};
