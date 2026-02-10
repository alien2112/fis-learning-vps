/**
 * FCM (Firebase Cloud Messaging) Push Notification Service
 * Sends push notifications to user devices via Firebase Admin SDK
 */

const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');

// Lazy load firebase to avoid crash if not configured
let firebase = null;
const getFirebase = () => {
  if (!firebase) {
    firebase = require('../config/firebase');
    firebase.initializeFirebase();
  }
  return firebase;
};

/**
 * Send push notification to all of a user's active FCM devices
 * @param {string} userId - User ID
 * @param {Object} notification - Notification data (from DB row)
 * @returns {Promise<Object>} Result with sent/failed counts
 */
async function sendToUser(userId, notification) {
  const fb = getFirebase();
  if (!fb.isEnabled()) return { sent: 0, failed: 0, reason: 'fcm_disabled' };

  try {
    // Get user's active devices with FCM tokens
    const tokens = await getUserFcmTokens(userId);
    if (tokens.length === 0) {
      return { sent: 0, failed: 0, reason: 'no_tokens' };
    }

    // Check if user has push enabled
    const pushEnabled = await isUserPushEnabled(userId);
    if (!pushEnabled) {
      return { sent: 0, failed: 0, reason: 'push_disabled' };
    }

    const payload = buildPayload(notification);
    const results = await Promise.all(
      tokens.map(({ token, deviceId }) =>
        sendToDevice(token, payload)
          .then(() => ({ success: true, deviceId }))
          .catch((error) => {
            handleSendError(error, token, userId, deviceId);
            return { success: false, deviceId, error: error.code };
          })
      )
    );

    const sent = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;

    if (sent > 0) {
      logger.info('FCM push sent', { userId, sent, failed });
    }

    return { sent, failed };
  } catch (error) {
    logger.error('FCM sendToUser failed', { error: error.message, userId });
    return { sent: 0, failed: 0, reason: 'error' };
  }
}

/**
 * Send push notification to a single FCM token
 * @param {string} fcmToken - FCM device token
 * @param {Object} payload - FCM message payload
 * @returns {Promise<string>} Message ID
 */
async function sendToDevice(fcmToken, payload) {
  const messaging = getFirebase().getMessaging();
  if (!messaging) throw new Error('FCM not initialized');

  return messaging.send({
    token: fcmToken,
    notification: payload.notification,
    data: payload.data,
    android: {
      priority: 'high',
      notification: {
        channelId: 'fis_learning_notifications',
      },
    },
  });
}

/**
 * Send push notifications to multiple users (for bulk/broadcast)
 * @param {Array<Object>} userNotifications - Array of { userId, notification }
 * @returns {Promise<Object>} Aggregate results
 */
async function sendToMultipleUsers(userNotifications) {
  const fb = getFirebase();
  if (!fb.isEnabled()) return { sent: 0, failed: 0, reason: 'fcm_disabled' };

  const BATCH_SIZE = 50;
  let totalSent = 0;
  let totalFailed = 0;

  for (let i = 0; i < userNotifications.length; i += BATCH_SIZE) {
    const batch = userNotifications.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(({ userId, notification }) => sendToUser(userId, notification))
    );
    results.forEach((r) => {
      totalSent += r.sent;
      totalFailed += r.failed;
    });
  }

  if (totalSent > 0) {
    logger.info('FCM bulk push completed', { totalSent, totalFailed });
  }

  return { sent: totalSent, failed: totalFailed };
}

/**
 * Build FCM payload from notification data
 */
function buildPayload(notification) {
  return {
    notification: {
      title: notification.title,
      body: notification.message,
    },
    data: {
      notification_id: notification.id || '',
      type: notification.type || '',
      action_url: notification.action_url || '',
      reference_type: notification.reference_type || '',
      reference_id: notification.reference_id || '',
      priority: notification.priority || 'normal',
    },
  };
}

/**
 * Get all active FCM tokens for a user (deduplicated by token)
 */
async function getUserFcmTokens(userId) {
  const { data, error } = await supabaseAdmin
    .from('user_devices')
    .select('id, push_token')
    .eq('user_id', userId)
    .eq('is_active', true)
    .not('push_token', 'is', null);

  if (error) {
    logger.error('Failed to fetch FCM tokens', { error: error.message, userId });
    return [];
  }

  // Deduplicate by push_token - same physical device may have multiple entries
  const seen = new Set();
  const unique = [];
  for (const d of (data || [])) {
    if (!seen.has(d.push_token)) {
      seen.add(d.push_token);
      unique.push({ token: d.push_token, deviceId: d.id });
    }
  }
  return unique;
}

/**
 * Check if user has push notifications enabled
 */
async function isUserPushEnabled(userId) {
  const { data, error } = await supabaseAdmin
    .from('notification_preferences')
    .select('push_enabled, notifications_enabled')
    .eq('user_id', userId)
    .single();

  if (error || !data) return true; // Default to enabled if no preferences set

  return data.notifications_enabled !== false && data.push_enabled !== false;
}

/**
 * Handle FCM send errors - deactivate invalid tokens
 */
function handleSendError(error, token, userId, deviceId) {
  const invalidTokenCodes = [
    'messaging/invalid-registration-token',
    'messaging/registration-token-not-registered',
  ];

  if (invalidTokenCodes.includes(error.code)) {
    logger.warn('Removing invalid FCM token', { userId, deviceId });
    supabaseAdmin
      .from('user_devices')
      .update({ push_token: null, is_active: false })
      .eq('id', deviceId)
      .then(() => {})
      .catch((err) => logger.error('Failed to deactivate invalid token', { error: err.message }));
  } else {
    logger.error('FCM send error', { error: error.code, userId, deviceId });
  }
}

module.exports = {
  sendToUser,
  sendToDevice,
  sendToMultipleUsers,
};
