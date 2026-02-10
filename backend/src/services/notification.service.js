/**
 * Notification Service
 * Production-ready notification management with caching, batching, and real-time support
 *
 * Features:
 * - Deduplication (prevents duplicate notifications within time window)
 * - Per-user rate limiting (prevents notification spam)
 * - Real-time delivery via Socket.IO/Supabase Realtime
 * - Template-based content with i18n support
 * - Bulk operations with chunking for scalability
 */

const crypto = require('crypto');
const { supabaseAdmin } = require('../config/supabase');
const cacheService = require('./cache.service');
const logger = require('../config/logger');

// Lazy load realtime service to avoid circular dependency
let realtimeService = null;
const getRealtimeService = () => {
  if (!realtimeService) {
    try {
      realtimeService = require('./realtime.service');
    } catch (e) {
      // Realtime service not available, continue without it
      realtimeService = { pushToUser: () => {}, pushToUsers: () => {}, isEnabled: () => false };
    }
  }
  return realtimeService;
};

// Lazy load FCM service
let fcmService = null;
const getFcmService = () => {
  if (!fcmService) {
    try {
      fcmService = require('./fcm.service');
    } catch (e) {
      fcmService = { sendToUser: () => ({ sent: 0 }), sendToMultipleUsers: () => ({ sent: 0 }) };
    }
  }
  return fcmService;
};

// Lazy load metrics
let metricsHelpers = null;
const getMetrics = () => {
  if (!metricsHelpers) {
    try {
      const { helpers } = require('../config/metrics');
      metricsHelpers = helpers;
    } catch (e) {
      metricsHelpers = {
        recordNotification: () => {},
        recordNotificationDedup: () => {},
        recordNotificationRateLimit: () => {},
      };
    }
  }
  return metricsHelpers;
};

// Cache TTLs
const CACHE_TTL = {
  UNREAD_COUNT: 60, // 1 minute
  PREFERENCES: 300, // 5 minutes
  TEMPLATES: 3600, // 1 hour
  DEDUP: 86400, // 24 hours for deduplication keys
};

// Rate limits per user
const RATE_LIMITS = {
  perHour: 100,    // Max notifications per user per hour
  perMinute: 20,   // Burst limit per minute
};

// Cache key generators
const cacheKeys = {
  unreadCount: (userId) => `notifications:unread:${userId}`,
  preferences: (userId) => `notifications:prefs:${userId}`,
  templates: (type, lang) => `notifications:template:${type}:${lang}`,
  dedup: (key) => `notifications:dedup:${key}`,
  rateHour: (userId) => `notifications:rate:hour:${userId}`,
  rateMinute: (userId) => `notifications:rate:min:${userId}`,
};

// =============================================================================
// DEDUPLICATION
// =============================================================================

/**
 * Generate idempotency key for deduplication
 * Uses SHA256 hash of notification attributes within a 1-minute time window
 */
function generateIdempotencyKey(userId, type, referenceType, referenceId) {
  const timeWindow = Math.floor(Date.now() / 60000); // 1-minute window
  const components = [
    userId,
    type,
    referenceType || 'none',
    referenceId || 'none',
    timeWindow,
  ].join(':');
  return crypto.createHash('sha256').update(components).digest('hex').slice(0, 16);
}

/**
 * Check if notification is a duplicate
 * @returns {Promise<boolean>} True if duplicate, false if new
 */
async function isDuplicate(idempotencyKey) {
  const cacheKey = cacheKeys.dedup(idempotencyKey);
  const isNew = await cacheService.setnx(cacheKey, '1', CACHE_TTL.DEDUP);
  return !isNew; // If setnx returns false, key already existed (duplicate)
}

// =============================================================================
// RATE LIMITING
// =============================================================================

/**
 * Check user rate limit before sending notification
 * @returns {Promise<{limited: boolean, reason?: string, retryAfter?: number}>}
 */
async function checkUserRateLimit(userId) {
  const hourKey = cacheKeys.rateHour(userId);
  const minKey = cacheKeys.rateMinute(userId);

  // Increment counters
  const [hourCount, minCount] = await Promise.all([
    cacheService.incr(hourKey),
    cacheService.incr(minKey),
  ]);

  // Set TTL on first increment (when count is 1)
  if (hourCount === 1) {
    await cacheService.expire(hourKey, 3600); // 1 hour
  }
  if (minCount === 1) {
    await cacheService.expire(minKey, 60); // 1 minute
  }

  // Check hourly limit
  if (hourCount > RATE_LIMITS.perHour) {
    logger.warn('User notification rate limit exceeded (hourly)', {
      userId,
      count: hourCount,
      limit: RATE_LIMITS.perHour,
    });
    return { limited: true, reason: 'hourly_limit', retryAfter: 3600 };
  }

  // Check burst limit
  if (minCount > RATE_LIMITS.perMinute) {
    logger.warn('User notification rate limit exceeded (burst)', {
      userId,
      count: minCount,
      limit: RATE_LIMITS.perMinute,
    });
    return { limited: true, reason: 'burst_limit', retryAfter: 60 };
  }

  return { limited: false };
}

// =============================================================================
// CORE NOTIFICATION FUNCTIONS
// =============================================================================

/**
 * Create a new notification with deduplication and rate limiting
 * @param {Object} params - Notification parameters
 * @param {Object} options - Additional options
 * @returns {Promise<Object>} Created notification or status object
 */
async function createNotification({
  userId,
  type,
  title,
  message,
  priority = 'normal',
  actionUrl = null,
  actionData = {},
  referenceType = null,
  referenceId = null,
  groupKey = null,
  expiresAt = null,
  metadata = {},
}, options = {}) {
  const {
    skipDedup = false,      // Bypass deduplication (for system notifications)
    skipRateLimit = false,  // Bypass rate limiting (for urgent notifications)
    skipPreferenceCheck = false, // Bypass user preference check
    pushRealtime = true,    // Push to connected clients
  } = options;

  const metrics = getMetrics();

  try {
    // 1. Deduplication check
    if (!skipDedup) {
      const idempotencyKey = generateIdempotencyKey(userId, type, referenceType, referenceId);
      if (await isDuplicate(idempotencyKey)) {
        logger.debug('Duplicate notification skipped', {
          userId,
          type,
          idempotencyKey,
        });
        if (metrics.recordNotificationDedup) metrics.recordNotificationDedup();
        return { success: false, reason: 'deduplicated', idempotencyKey };
      }
    }

    // 2. Rate limit check (skip for urgent priority)
    if (!skipRateLimit && priority !== 'urgent') {
      const rateLimitResult = await checkUserRateLimit(userId);
      if (rateLimitResult.limited) {
        logger.warn('Notification rate limited', {
          userId,
          type,
          reason: rateLimitResult.reason,
        });
        if (metrics.recordNotificationRateLimit) metrics.recordNotificationRateLimit();
        return { success: false, reason: 'rate_limited', ...rateLimitResult };
      }
    }

    // 3. Check user preferences (optional)
    if (!skipPreferenceCheck) {
      const preferences = await getPreferences(userId);

      // Check if notifications are globally disabled
      if (!preferences.notifications_enabled) {
        return { success: false, reason: 'user_disabled_notifications' };
      }

      // Check type-specific preference for in_app channel
      const typeSettings = preferences.type_settings?.[type];
      if (typeSettings && typeSettings.in_app === false) {
        return { success: false, reason: 'type_disabled_by_user' };
      }
    }

    // 4. Insert notification
    const { data, error } = await supabaseAdmin
      .from('notifications')
      .insert({
        user_id: userId,
        type,
        title,
        message,
        priority,
        action_url: actionUrl,
        action_data: actionData,
        reference_type: referenceType,
        reference_id: referenceId,
        group_key: groupKey,
        expires_at: expiresAt,
        metadata,
        channels: ['in_app'],
        delivered_channels: ['in_app'],
      })
      .select()
      .single();

    if (error) throw error;

    // 5. Invalidate unread count cache
    await cacheService.del(cacheKeys.unreadCount(userId));

    // 6. Push real-time notification
    if (pushRealtime) {
      const realtime = getRealtimeService();
      realtime.pushToUser(userId, {
        type: 'NEW_NOTIFICATION',
        payload: data,
      });
      
      // Also push updated unread count
      const newUnreadCount = await getUnreadCount(userId);
      realtime.pushUnreadCount(userId, newUnreadCount);
    }

    // 7. Send FCM push notification (non-blocking, don't break flow on failure)
    try {
      const fcm = getFcmService();
      const fcmResult = await fcm.sendToUser(userId, data);
      if (fcmResult.sent > 0) {
        await supabaseAdmin
          .from('notifications')
          .update({
            channels: ['in_app', 'push'],
            delivered_channels: ['in_app', 'push'],
          })
          .eq('id', data.id);
      }
    } catch (fcmError) {
      logger.error('FCM push failed (non-critical)', { error: fcmError.message, userId });
    }

    // 8. Record metric
    if (metrics.recordNotification) {
      metrics.recordNotification(type, priority);
    }

    logger.info('Notification created', {
      notificationId: data.id,
      userId,
      type,
      priority,
    });

    return { success: true, notification: data };
  } catch (error) {
    logger.error('Failed to create notification', { error: error.message, userId, type });
    throw error;
  }
}

/**
 * Create multiple notifications in batch (for broadcast/bulk operations)
 * Processes in chunks to avoid memory issues and includes deduplication
 * @param {Array<Object>} notifications - Array of notification objects
 * @param {Object} options - Batch options
 * @returns {Promise<Object>} Results summary
 */
async function createBulkNotifications(notifications, options = {}) {
  const {
    chunkSize = 500,            // Process in chunks of 500
    delayBetweenChunks = 100,   // ms delay between chunks
    skipDedup = false,          // Skip deduplication
    skipRateLimit = true,       // Skip rate limiting for bulk (usually admin operations)
    pushRealtime = true,        // Push real-time notifications
  } = options;

  const results = {
    created: 0,
    deduplicated: 0,
    failed: 0,
    notifications: [],
  };

  const realtime = getRealtimeService();

  // ==========================================================================
  // PERFORMANCE OPTIMIZATION (2026-01-22)
  // P0-2: Bounded concurrency for cache operations to prevent connection exhaustion
  // ==========================================================================
  const CACHE_CONCURRENCY_LIMIT = 50;

  try {
    // Process in chunks to avoid memory issues
    for (let i = 0; i < notifications.length; i += chunkSize) {
      const chunk = notifications.slice(i, i + chunkSize);
      const userIdsToInvalidate = new Set();
      const usersToNotify = new Map(); // userId -> notifications

      // ==========================================================================
      // PERFORMANCE OPTIMIZATION (2026-01-22)
      // P0-1: Batch deduplication check - parallel instead of sequential await in loop
      // Before: O(n) sequential Redis calls blocking event loop
      // After: O(1) parallel batch with controlled concurrency
      // ==========================================================================
      let dedupResults = [];
      if (!skipDedup) {
        // Generate all idempotency keys and check duplicates in parallel
        dedupResults = await Promise.all(
          chunk.map(async (n) => {
            const idempotencyKey = generateIdempotencyKey(
              n.userId,
              n.type,
              n.referenceType,
              n.referenceId
            );
            const isDup = await isDuplicate(idempotencyKey);
            return { notification: n, isDuplicate: isDup };
          })
        );
      } else {
        // No deduplication - mark all as non-duplicate
        dedupResults = chunk.map(n => ({ notification: n, isDuplicate: false }));
      }

      // Filter out duplicates and prepare for insert
      const nonDuplicates = dedupResults.filter(r => !r.isDuplicate);
      results.deduplicated += dedupResults.length - nonDuplicates.length;

      const prepared = nonDuplicates.map(({ notification: n }) => {
        userIdsToInvalidate.add(n.userId);
        return {
          user_id: n.userId,
          type: n.type,
          title: n.title,
          message: n.message,
          priority: n.priority || 'normal',
          action_url: n.actionUrl || null,
          action_data: n.actionData || {},
          reference_type: n.referenceType || null,
          reference_id: n.referenceId || null,
          group_key: n.groupKey || null,
          expires_at: n.expiresAt || null,
          metadata: n.metadata || {},
          channels: ['in_app'],
          delivered_channels: ['in_app'],
        };
      });

      if (prepared.length > 0) {
        try {
          const { data, error } = await supabaseAdmin
            .from('notifications')
            .insert(prepared)
            .select();

          if (error) throw error;

          results.created += data.length;
          results.notifications.push(...data);

          // Invalidate caches with bounded concurrency
          // P0-2: Prevents Redis connection exhaustion with many unique users
          const userIds = [...userIdsToInvalidate];
          for (let j = 0; j < userIds.length; j += CACHE_CONCURRENCY_LIMIT) {
            const batch = userIds.slice(j, j + CACHE_CONCURRENCY_LIMIT);
            await Promise.all(
              batch.map((userId) => cacheService.del(cacheKeys.unreadCount(userId)))
            );
          }

          // Push real-time notifications (grouped by user)
          if (pushRealtime) {
            data.forEach((notification) => {
              realtime.pushToUser(notification.user_id, {
                type: 'NEW_NOTIFICATION',
                payload: notification,
              });
            });
            
            // Push updated unread counts for affected users
            const userIdsForCount = [...userIdsToInvalidate];
            for (const userId of userIdsForCount) {
              try {
                const newUnreadCount = await getUnreadCount(userId);
                realtime.pushUnreadCount(userId, newUnreadCount);
              } catch (countError) {
                logger.error('Failed to get unread count for bulk notification', { 
                  userId, 
                  error: countError.message 
                });
              }
            }
          }

          // Send FCM push notifications for bulk (non-blocking)
          try {
            const fcm = getFcmService();
            const userNotifications = data.map((n) => ({
              userId: n.user_id,
              notification: n,
            }));
            await fcm.sendToMultipleUsers(userNotifications);
          } catch (fcmError) {
            logger.error('FCM bulk push failed (non-critical)', { error: fcmError.message });
          }
        } catch (error) {
          console.error('[ERROR] Bulk notification chunk failed:', error);
          logger.error('Bulk notification chunk failed', {
            error: error.message,
            errorCode: error.code,
            errorDetails: error.details,
            chunkIndex: i,
            chunkSize: prepared.length,
            sample: prepared.length > 0 ? prepared[0] : null,
          });
          results.failed += prepared.length;
        }
      }

      // Delay between chunks to prevent overwhelming the database
      if (i + chunkSize < notifications.length && delayBetweenChunks > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayBetweenChunks));
      }
    }

    logger.info('Bulk notifications completed', {
      total: notifications.length,
      created: results.created,
      deduplicated: results.deduplicated,
      failed: results.failed,
    });

    return results;
  } catch (error) {
    logger.error('Failed to create bulk notifications', { error: error.message });
    throw error;
  }
}

/**
 * Get user's notifications with pagination and filtering
 * @param {string} userId - User ID
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Paginated notifications
 */
async function getUserNotifications(userId, options = {}) {
  const {
    page = 1,
    limit = 20,
    type = null,
    isRead = null,
    includeArchived = false,
    sortBy = 'created_at',
    sortOrder = 'desc',
  } = options;

  try {
    const offset = (page - 1) * limit;

    let query = supabaseAdmin
      .from('notifications')
      .select('*', { count: 'exact' })
      .eq('user_id', userId)
      .order(sortBy, { ascending: sortOrder === 'asc' })
      .range(offset, offset + limit - 1);

    // Apply filters
    if (!includeArchived) {
      query = query.eq('is_archived', false);
    }

    if (type) {
      query = query.eq('type', type);
    }

    if (isRead !== null) {
      query = query.eq('is_read', isRead);
    }

    // Filter out expired notifications
    query = query.or('expires_at.is.null,expires_at.gt.now()');

    const { data, error, count } = await query;

    if (error) throw error;

    return {
      notifications: data,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
        hasMore: offset + data.length < count,
      },
    };
  } catch (error) {
    logger.error('Failed to get user notifications', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get unread notification count (with caching)
 * @param {string} userId - User ID
 * @returns {Promise<number>} Unread count
 */
async function getUnreadCount(userId) {
  const cacheKey = cacheKeys.unreadCount(userId);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached !== null) {
      return parseInt(cached, 10);
    }

    // Query database using optimized function
    const { data, error } = await supabaseAdmin.rpc('get_unread_notification_count', {
      p_user_id: userId,
    });

    if (error) throw error;

    const count = data || 0;

    // Cache the result
    await cacheService.set(cacheKey, count, CACHE_TTL.UNREAD_COUNT);

    return count;
  } catch (error) {
    logger.error('Failed to get unread count', { error: error.message, userId });
    // Return 0 on error to not break UI
    return 0;
  }
}

/**
 * Mark notification as read
 * @param {string} notificationId - Notification ID
 * @param {string} userId - User ID (for authorization)
 * @returns {Promise<Object>} Updated notification
 */
async function markAsRead(notificationId, userId) {
  try {
    const { data, error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
      .eq('user_id', userId)
      .eq('is_read', false)
      .select()
      .single();

    if (error && error.code !== 'PGRST116') throw error;

    // Invalidate cache
    await cacheService.del(cacheKeys.unreadCount(userId));

    // Push updated unread count via realtime
    const realtime = getRealtimeService();
    const newUnreadCount = await getUnreadCount(userId);
    realtime.pushUnreadCount(userId, newUnreadCount);

    return data;
  } catch (error) {
    logger.error('Failed to mark notification as read', {
      error: error.message,
      notificationId,
      userId,
    });
    throw error;
  }
}

/**
 * Mark multiple notifications as read
 * @param {Array<string>} notificationIds - Notification IDs
 * @param {string} userId - User ID
 * @returns {Promise<number>} Number of updated notifications
 */
async function markMultipleAsRead(notificationIds, userId) {
  try {
    const { data, error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true })
      .in('id', notificationIds)
      .eq('user_id', userId)
      .eq('is_read', false)
      .select();

    if (error) throw error;

    // Invalidate cache
    await cacheService.del(cacheKeys.unreadCount(userId));

    return data?.length || 0;
  } catch (error) {
    logger.error('Failed to mark multiple notifications as read', {
      error: error.message,
      count: notificationIds.length,
      userId,
    });
    throw error;
  }
}

/**
 * Mark all notifications as read
 * @param {string} userId - User ID
 * @returns {Promise<number>} Number of updated notifications
 */
async function markAllAsRead(userId) {
  try {
    const { data, error } = await supabaseAdmin.rpc('mark_all_notifications_read', {
      p_user_id: userId,
    });

    if (error) throw error;

    // Invalidate cache
    await cacheService.del(cacheKeys.unreadCount(userId));

    // Push updated unread count via realtime (should be 0)
    const realtime = getRealtimeService();
    realtime.pushUnreadCount(userId, 0);

    logger.info('All notifications marked as read', { userId, count: data });

    return data;
  } catch (error) {
    logger.error('Failed to mark all notifications as read', {
      error: error.message,
      userId,
    });
    throw error;
  }
}

/**
 * Archive a notification
 * @param {string} notificationId - Notification ID
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Updated notification
 */
async function archiveNotification(notificationId, userId) {
  try {
    const { data, error } = await supabaseAdmin
      .from('notifications')
      .update({ is_archived: true })
      .eq('id', notificationId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;

    // Invalidate cache if it was unread
    if (!data.is_read) {
      await cacheService.del(cacheKeys.unreadCount(userId));
    }

    return data;
  } catch (error) {
    logger.error('Failed to archive notification', {
      error: error.message,
      notificationId,
      userId,
    });
    throw error;
  }
}

/**
 * Delete a notification
 * @param {string} notificationId - Notification ID
 * @param {string} userId - User ID
 * @returns {Promise<boolean>} Success status
 */
async function deleteNotification(notificationId, userId) {
  try {
    // First get the notification to check if it was unread
    const { data: existing } = await supabaseAdmin
      .from('notifications')
      .select('is_read')
      .eq('id', notificationId)
      .eq('user_id', userId)
      .single();

    const { error } = await supabaseAdmin
      .from('notifications')
      .delete()
      .eq('id', notificationId)
      .eq('user_id', userId);

    if (error) throw error;

    // Invalidate cache if it was unread
    if (existing && !existing.is_read) {
      await cacheService.del(cacheKeys.unreadCount(userId));
    }

    return true;
  } catch (error) {
    logger.error('Failed to delete notification', {
      error: error.message,
      notificationId,
      userId,
    });
    throw error;
  }
}

/**
 * Get user notification preferences
 * @param {string} userId - User ID
 * @returns {Promise<Object>} User preferences
 */
async function getPreferences(userId) {
  const cacheKey = cacheKeys.preferences(userId);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    let { data, error } = await supabaseAdmin
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .single();

    // Create default preferences if not exists
    if (error && error.code === 'PGRST116') {
      const { data: newPrefs, error: insertError } = await supabaseAdmin
        .from('notification_preferences')
        .insert({ user_id: userId })
        .select()
        .single();

      if (insertError) throw insertError;
      data = newPrefs;
    } else if (error) {
      throw error;
    }

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(data), CACHE_TTL.PREFERENCES);

    return data;
  } catch (error) {
    logger.error('Failed to get notification preferences', {
      error: error.message,
      userId,
    });
    throw error;
  }
}

/**
 * Update user notification preferences
 * @param {string} userId - User ID
 * @param {Object} updates - Preference updates
 * @returns {Promise<Object>} Updated preferences
 */
async function updatePreferences(userId, updates) {
  try {
    const allowedFields = [
      'notifications_enabled',
      'email_enabled',
      'push_enabled',
      'quiet_hours_enabled',
      'quiet_hours_start',
      'quiet_hours_end',
      'timezone',
      'type_settings',
      'digest_enabled',
      'digest_frequency',
    ];

    // Filter to only allowed fields
    const filteredUpdates = {};
    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        filteredUpdates[key] = value;
      }
    }

    const { data, error } = await supabaseAdmin
      .from('notification_preferences')
      .upsert(
        { user_id: userId, ...filteredUpdates },
        { onConflict: 'user_id' }
      )
      .select()
      .single();

    if (error) throw error;

    // Invalidate cache
    await cacheService.del(cacheKeys.preferences(userId));

    logger.info('Notification preferences updated', { userId });

    return data;
  } catch (error) {
    logger.error('Failed to update notification preferences', {
      error: error.message,
      userId,
    });
    throw error;
  }
}

/**
 * Get notification template
 * @param {string} type - Notification type
 * @param {string} language - Language code
 * @returns {Promise<Object>} Template
 */
async function getTemplate(type, language = 'en') {
  const cacheKey = cacheKeys.templates(type, language);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    // Try requested language first, fallback to English
    let { data, error } = await supabaseAdmin
      .from('notification_templates')
      .select('*')
      .eq('type', type)
      .eq('language', language)
      .eq('is_active', true)
      .single();

    // Fallback to English if not found
    if (error && error.code === 'PGRST116' && language !== 'en') {
      const fallback = await supabaseAdmin
        .from('notification_templates')
        .select('*')
        .eq('type', type)
        .eq('language', 'en')
        .eq('is_active', true)
        .single();

      if (fallback.error) throw fallback.error;
      data = fallback.data;
    } else if (error) {
      throw error;
    }

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(data), CACHE_TTL.TEMPLATES);

    return data;
  } catch (error) {
    logger.error('Failed to get notification template', {
      error: error.message,
      type,
      language,
    });
    return null;
  }
}

/**
 * Create notification from template
 * @param {string} userId - User ID
 * @param {string} type - Notification type
 * @param {Object} variables - Template variables
 * @param {Object} options - Additional options
 * @returns {Promise<Object>} Created notification
 */
async function createFromTemplate(userId, type, variables = {}, options = {}) {
  try {
    // Get user language preference
    const { data: user } = await supabaseAdmin
      .from('users')
      .select('language')
      .eq('id', userId)
      .single();

    const language = user?.language || 'en';
    const template = await getTemplate(type, language);

    if (!template) {
      logger.warn('No template found for notification type', { type, language });
      return null;
    }

    // Replace template variables
    let title = template.title_template;
    let message = template.message_template;

    for (const [key, value] of Object.entries(variables)) {
      const placeholder = `{{${key}}}`;
      title = title.replace(new RegExp(placeholder, 'g'), value);
      message = message.replace(new RegExp(placeholder, 'g'), value);
    }

    return createNotification({
      userId,
      type,
      title,
      message,
      ...options,
      metadata: { ...options.metadata, templateId: template.id, variables },
    });
  } catch (error) {
    logger.error('Failed to create notification from template', {
      error: error.message,
      userId,
      type,
    });
    throw error;
  }
}

/**
 * Cleanup expired and old notifications (for cron job)
 * @param {number} retentionDays - Days to retain notifications
 * @returns {Promise<number>} Number of deleted notifications
 */
async function cleanupOldNotifications(retentionDays = 90) {
  try {
    const { data, error } = await supabaseAdmin.rpc('cleanup_old_notifications', {
      p_retention_days: retentionDays,
      p_batch_size: 1000,
    });

    if (error) throw error;

    logger.info('Notification cleanup completed', { deletedCount: data });

    return data;
  } catch (error) {
    logger.error('Failed to cleanup old notifications', { error: error.message });
    throw error;
  }
}

/**
 * Broadcast notification to all users
 * =============================================================================
 * PERFORMANCE OPTIMIZATION (2026-01-31)
 * Phase 1: Database-level broadcast using stored procedure
 *
 * Before: Loaded ALL user IDs into memory, created N notification objects
 *         - Memory usage: O(n) where n = number of users
 *         - At 50k users: ~200MB memory, 2.5+ seconds latency
 *
 * After: Single INSERT FROM SELECT in database
 *        - Memory usage: O(1) constant
 *        - At 50k users: ~100ms, no memory pressure
 * =============================================================================
 * @param {Object} notification - Notification data
 * @param {Object} options - Broadcast options
 * @returns {Promise<Object>} Broadcast results
 */
async function broadcastNotification(notification, options = {}) {
  const {
    type,
    title,
    message,
    priority = 'normal',
    actionUrl,
    actionData,
    metadata,
    excludeUserIds = [],
    expiresAt = null,
  } = notification;

  const {
    useChunked = false,     // Use chunked version for very large user bases (100k+)
    chunkSize = 5000,       // Chunk size for chunked broadcast
    pushRealtime = true,    // Push real-time notifications after broadcast
  } = options;

  try {
    logger.info('Broadcast starting (database-level)', {
      type,
      excludedUsers: excludeUserIds.length,
      useChunked,
    });

    let result;

    if (useChunked) {
      // Use chunked version for very large user bases to prevent long locks
      const { data, error } = await supabaseAdmin.rpc('broadcast_notification_chunked', {
        p_type: type,
        p_title: title,
        p_message: message,
        p_priority: priority,
        p_action_url: actionUrl || null,
        p_action_data: actionData || {},
        p_metadata: metadata || {},
        p_exclude_user_ids: excludeUserIds,
        p_expires_at: expiresAt,
        p_chunk_size: chunkSize,
        p_delay_ms: 50,
      });

      if (error) throw error;
      result = data?.[0] || { total_users: 0, notifications_created: 0, chunks_processed: 0, execution_time_ms: 0 };
    } else {
      // Standard database-level broadcast (single INSERT FROM SELECT)
      const { data, error } = await supabaseAdmin.rpc('broadcast_notification', {
        p_type: type,
        p_title: title,
        p_message: message,
        p_priority: priority,
        p_action_url: actionUrl || null,
        p_action_data: actionData || {},
        p_metadata: metadata || {},
        p_exclude_user_ids: excludeUserIds,
        p_expires_at: expiresAt,
      });

      if (error) throw error;
      result = data?.[0] || { total_users: 0, notifications_created: 0, execution_time_ms: 0 };
    }

    const broadcastResult = {
      totalUsers: parseInt(result.total_users) || 0,
      created: parseInt(result.notifications_created) || 0,
      chunksProcessed: result.chunks_processed || 1,
      executionTimeMs: parseFloat(result.execution_time_ms) || 0,
      deduplicated: 0, // Database-level doesn't deduplicate (broadcasts are inherently unique)
      failed: 0,
    };

    logger.info('Broadcast completed (database-level)', {
      type,
      totalUsers: broadcastResult.totalUsers,
      created: broadcastResult.created,
      executionTimeMs: broadcastResult.executionTimeMs,
    });

    // Push real-time notification to connected users
    if (pushRealtime && broadcastResult.created > 0) {
      const realtime = getRealtimeService();
      if (realtime.isEnabled && realtime.isEnabled()) {
        realtime.broadcast({
          type: 'BROADCAST_NOTIFICATION',
          payload: { type, title, priority },
        });
      }
    }

    // Send FCM push notifications for broadcast (non-blocking)
    // Get user IDs for FCM notification
    if (broadcastResult.created > 0) {
      try {
        const fcm = getFcmService();
        
        // Fetch the created notifications with user_ids
        const { data: notifications, error: fetchError } = await supabaseAdmin
          .from('notifications')
          .select('id, user_id, title, message, type, priority, action_url, reference_type, reference_id')
          .eq('title', title)
          .eq('message', message)
          .eq('type', type)
          .gte('created_at', new Date(Date.now() - 60000).toISOString()) // Last minute
          .order('created_at', { ascending: false })
          .limit(broadcastResult.created);

        if (fetchError) throw fetchError;

        if (notifications && notifications.length > 0) {
          const userNotifications = notifications.map((n) => ({
            userId: n.user_id,
            notification: n,
          }));
          
          // Send FCM in background (don't await to avoid blocking response)
          fcm.sendToMultipleUsers(userNotifications).then((fcmResult) => {
            logger.info('FCM broadcast push completed', {
              sent: fcmResult.sent,
              failed: fcmResult.failed,
            });
          }).catch((fcmError) => {
            logger.error('FCM broadcast push failed', { error: fcmError.message });
          });
        }
      } catch (fcmError) {
        logger.error('FCM broadcast setup failed (non-critical)', { error: fcmError.message });
      }
    }

    return broadcastResult;
  } catch (error) {
    logger.error('Failed to broadcast notification', { error: error.message });

    // Fallback to legacy bulk insert if stored procedure doesn't exist
    if (error.message?.includes('function') && error.message?.includes('does not exist')) {
      logger.warn('Broadcast stored procedure not found, falling back to legacy method');
      return broadcastNotificationLegacy(notification);
    }

    throw error;
  }
}

/**
 * Legacy broadcast notification (fallback if stored procedure unavailable)
 * @deprecated Use broadcastNotification with database-level stored procedure
 */
async function broadcastNotificationLegacy(notification) {
  const {
    type,
    title,
    message,
    priority = 'normal',
    actionUrl,
    actionData,
    metadata,
    excludeUserIds = [],
  } = notification;

  // Get all active users excluding specified IDs
  let query = supabaseAdmin
    .from('users')
    .select('id', { count: 'exact' });

  if (excludeUserIds.length > 0) {
    query = query.not('id', 'in', `(${excludeUserIds.join(',')})`);
  }

  const { data: users, count, error } = await query;

  if (error) throw error;

  // Prepare notifications for bulk insert
  const notifications = users.map((user) => ({
    userId: user.id,
    type,
    title,
    message,
    priority,
    actionUrl: actionUrl || null,
    actionData: actionData || null,
    metadata: metadata || null,
  }));

  // Use bulk insert with chunking
  const result = await createBulkNotifications(notifications, {
    chunkSize: 1000,
    delayBetweenChunks: 50,
    skipDedup: true,
    skipRateLimit: true,
    pushRealtime: true,
  });

  return {
    totalUsers: count,
    created: result.created,
    deduplicated: result.deduplicated,
    failed: result.failed,
  };
}

module.exports = {
  // Core functions
  createNotification,
  createBulkNotifications,
  broadcastNotification,
  broadcastNotificationLegacy, // Deprecated: fallback for legacy systems
  getUserNotifications,
  getUnreadCount,
  markAsRead,
  markMultipleAsRead,
  markAllAsRead,
  archiveNotification,
  deleteNotification,
  // Preferences
  getPreferences,
  updatePreferences,
  // Templates
  getTemplate,
  createFromTemplate,
  // Maintenance
  cleanupOldNotifications,
  // Utilities (for advanced use cases)
  generateIdempotencyKey,
  isDuplicate,
  checkUserRateLimit,
  // Constants (for testing/configuration)
  RATE_LIMITS,
  CACHE_TTL,
};
