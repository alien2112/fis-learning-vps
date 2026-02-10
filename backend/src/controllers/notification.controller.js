/**
 * Notification Controller
 * Handles HTTP requests for notification management
 */

const notificationService = require('../services/notification.service');
const { validationResult } = require('express-validator');
const logger = require('../config/logger');

/**
 * Get user's notifications
 * GET /api/v1/notifications
 */
async function getNotifications(req, res, next) {
  try {
    const userId = req.user.id;
    const {
      page = 1,
      limit = 20,
      type,
      is_read,
      include_archived = false,
      sort_by = 'created_at',
      sort_order = 'desc',
    } = req.query;

    const result = await notificationService.getUserNotifications(userId, {
      page: parseInt(page, 10),
      limit: Math.min(parseInt(limit, 10), 100), // Max 100 per page
      type,
      isRead: is_read === 'true' ? true : is_read === 'false' ? false : null,
      includeArchived: include_archived === 'true',
      sortBy: sort_by,
      sortOrder: sort_order,
    });

    res.json({
      success: true,
      data: result.notifications,
      meta: {
        pagination: result.pagination,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get unread notification count
 * GET /api/v1/notifications/unread-count
 */
async function getUnreadCount(req, res, next) {
  try {
    const userId = req.user.id;
    const count = await notificationService.getUnreadCount(userId);

    res.json({
      success: true,
      data: { unread_count: count },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Mark a single notification as read
 * PATCH /api/v1/notifications/:id/read
 */
async function markAsRead(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { id } = req.params;

    const notification = await notificationService.markAsRead(id, userId);

    if (!notification) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Notification not found or already read',
        },
      });
    }

    res.json({
      success: true,
      data: notification,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Mark multiple notifications as read
 * POST /api/v1/notifications/mark-read
 */
async function markMultipleAsRead(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { notification_ids } = req.body;

    const count = await notificationService.markMultipleAsRead(notification_ids, userId);

    res.json({
      success: true,
      data: { updated_count: count },
      message: `${count} notifications marked as read`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Mark all notifications as read
 * POST /api/v1/notifications/mark-all-read
 */
async function markAllAsRead(req, res, next) {
  try {
    const userId = req.user.id;
    const count = await notificationService.markAllAsRead(userId);

    res.json({
      success: true,
      data: { updated_count: count },
      message: `${count} notifications marked as read`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Archive a notification
 * POST /api/v1/notifications/:id/archive
 */
async function archiveNotification(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { id } = req.params;

    const notification = await notificationService.archiveNotification(id, userId);

    res.json({
      success: true,
      data: notification,
      message: 'Notification archived',
    });
  } catch (error) {
    if (error.code === 'PGRST116') {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Notification not found' },
      });
    }
    next(error);
  }
}

/**
 * Delete a notification
 * DELETE /api/v1/notifications/:id
 */
async function deleteNotification(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { id } = req.params;

    await notificationService.deleteNotification(id, userId);

    res.json({
      success: true,
      message: 'Notification deleted',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get notification preferences
 * GET /api/v1/notifications/preferences
 */
async function getPreferences(req, res, next) {
  try {
    const userId = req.user.id;
    const preferences = await notificationService.getPreferences(userId);

    res.json({
      success: true,
      data: preferences,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update notification preferences
 * PUT /api/v1/notifications/preferences
 */
async function updatePreferences(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const preferences = await notificationService.updatePreferences(userId, req.body);

    res.json({
      success: true,
      data: preferences,
      message: 'Preferences updated',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Create a notification (internal/admin use)
 * POST /api/v1/notifications
 */
async function createNotification(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    // Check if user is admin (for creating notifications for other users)
    const isAdmin = req.userRole === 'admin';
    const targetUserId = isAdmin && req.body.user_id ? req.body.user_id : req.user.id;

    const notification = await notificationService.createNotification({
      userId: targetUserId,
      type: req.body.type,
      title: req.body.title,
      message: req.body.message,
      priority: req.body.priority,
      actionUrl: req.body.action_url,
      actionData: req.body.action_data,
      referenceType: req.body.reference_type,
      referenceId: req.body.reference_id,
      expiresAt: req.body.expires_at,
      metadata: req.body.metadata,
    });

    res.status(201).json({
      success: true,
      data: notification,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Broadcast a notification to all users (admin only)
 * POST /api/v1/notifications/broadcast
 */
async function broadcastNotification(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    // Check if user is admin
    if (req.userRole !== 'admin') {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Only admins can broadcast notifications',
        },
      });
    }

    const result = await notificationService.broadcastNotification({
      type: req.body.type,
      title: req.body.title,
      message: req.body.message,
      priority: req.body.priority || 'normal',
      actionUrl: req.body.action_url,
      actionData: req.body.action_data,
      metadata: req.body.metadata,
      excludeUserIds: req.body.exclude_user_ids || [],
    });

    res.status(201).json({
      success: true,
      data: result,
      message: `Notification broadcast to ${result.totalUsers} users`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get notification by ID
 * GET /api/v1/notifications/:id
 */
async function getNotificationById(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { id } = req.params;

    const { data, error } = await require('../config/supabase').supabaseAdmin
      .from('notifications')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (error || !data) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Notification not found' },
      });
    }

    res.json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Send push notification to specific users (admin only)
 * POST /api/v1/notifications/admin/send-push
 */
async function adminSendPush(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const { title, message, user_ids, role, type = 'system_announcement', priority = 'normal', action_url } = req.body;
    const { supabaseAdmin } = require('../config/supabase');

    // Determine target users
    let targetUsers = [];

    if (user_ids && user_ids.length > 0) {
      // Send to specific users
      const { data } = await supabaseAdmin
        .from('user_devices')
        .select('user_id, push_token')
        .in('user_id', user_ids)
        .eq('is_active', true)
        .not('push_token', 'is', null);
      targetUsers = data || [];
    } else if (role) {
      // Send to all users with a specific role
      const { data } = await supabaseAdmin
        .from('users')
        .select('id')
        .eq('role', role);
      const roleUserIds = (data || []).map(u => u.id);

      if (roleUserIds.length > 0) {
        const { data: devices } = await supabaseAdmin
          .from('user_devices')
          .select('user_id, push_token')
          .in('user_id', roleUserIds)
          .eq('is_active', true)
          .not('push_token', 'is', null);
        targetUsers = devices || [];
      }
    } else {
      // Send to all users
      const { data } = await supabaseAdmin
        .from('user_devices')
        .select('user_id, push_token')
        .eq('is_active', true)
        .not('push_token', 'is', null);
      targetUsers = data || [];
    }

    if (targetUsers.length === 0) {
      return res.json({
        success: true,
        data: { sent: 0, failed: 0, reason: 'no_target_users' },
        message: 'No users with active push tokens found',
      });
    }

    // Create in-app notifications
    const uniqueUserIds = [...new Set(targetUsers.map(u => u.user_id))];
    const notifications = uniqueUserIds.map(userId => ({
      userId,
      type,
      title,
      message,
      priority,
      actionUrl: action_url || null,
      metadata: {
        notification_source: 'admin_push',
        sent_by: req.user.id,
        sent_at: new Date().toISOString(),
      },
    }));

    const bulkResult = await notificationService.createBulkNotifications(notifications, {
      chunkSize: 500,
      skipDedup: true,
      skipRateLimit: true,
      pushRealtime: true,
    });

    // Note: FCM push is already sent inside createBulkNotifications() - no need to send again here

    res.json({
      success: true,
      data: {
        targetUsers: uniqueUserIds.length,
        created: bulkResult.created,
        failed: bulkResult.failed,
      },
      message: `Push notification sent to ${uniqueUserIds.length} users`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Trigger notification cron jobs manually (admin only)
 * POST /api/v1/notifications/admin/trigger-cron
 */
async function adminTriggerCron(req, res, next) {
  try {
    const { job } = req.body;
    const notificationCron = require('../workers/notificationCron');

    let result;
    switch (job) {
      case 'daily_reminder':
        result = await notificationCron.triggerDailyReminder();
        break;
      case 'exam_reminder':
        result = await notificationCron.triggerExamReminder();
        break;
      default:
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_JOB', message: 'Valid jobs: daily_reminder, exam_reminder' },
        });
    }

    const wasSkipped = result?.skipped === true;
    res.json({
      success: true,
      data: result,
      message: wasSkipped
        ? `تم إرسال هذا الإشعار مسبقاً اليوم — لم يتم إعادة الإرسال`
        : `Cron job '${job}' triggered successfully`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get notification cron status (admin only)
 * GET /api/v1/notifications/admin/cron-status
 */
async function adminGetCronStatus(req, res, next) {
  try {
    const notificationCron = require('../workers/notificationCron');
    const status = notificationCron.getStatus();

    res.json({
      success: true,
      data: status,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get notification stats for admin dashboard
 * GET /api/v1/notifications/admin/stats
 */
async function adminGetNotificationStats(req, res, next) {
  try {
    const { supabaseAdmin } = require('../config/supabase');

    // Get stats in parallel
    const [totalResult, todayResult, unreadResult, devicesResult] = await Promise.all([
      // Total notifications
      supabaseAdmin.from('notifications').select('id', { count: 'exact', head: true }),
      // Notifications sent today
      supabaseAdmin
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', new Date(new Date().setHours(0, 0, 0, 0)).toISOString()),
      // Total unread
      supabaseAdmin
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('is_read', false),
      // Active devices with push tokens
      supabaseAdmin
        .from('user_devices')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true)
        .not('push_token', 'is', null),
    ]);

    res.json({
      success: true,
      data: {
        total_notifications: totalResult.count || 0,
        sent_today: todayResult.count || 0,
        total_unread: unreadResult.count || 0,
        active_push_devices: devicesResult.count || 0,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getNotifications,
  getUnreadCount,
  getNotificationById,
  markAsRead,
  markMultipleAsRead,
  markAllAsRead,
  archiveNotification,
  deleteNotification,
  getPreferences,
  updatePreferences,
  createNotification,
  broadcastNotification,
  adminSendPush,
  adminTriggerCron,
  adminGetCronStatus,
  adminGetNotificationStats,
};
