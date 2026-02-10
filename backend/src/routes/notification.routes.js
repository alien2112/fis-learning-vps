/**
 * Notification Routes
 * RESTful API routes for notification management
 */

const express = require('express');
const { body, param, query } = require('express-validator');
const router = express.Router();

const notificationController = require('../controllers/notification.controller');
const { authenticate, requireRole, requireAdmin } = require('../middleware/auth.middleware');
const { createRateLimiter } = require('../middleware/rateLimiter.middleware');
const { localizationMiddleware } = require('../middleware/localization.middleware');

// Rate limiters
const readLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // 60 requests per minute
  message: 'Too many notification requests, please try again later',
});

const writeLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 write operations per minute
  message: 'Too many notification updates, please try again later',
});

// Validation schemas
const uuidValidator = param('id')
  .isUUID()
  .withMessage('Invalid notification ID format');

const paginationValidators = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('type')
    .optional()
    .isIn([
      'parent_link_request',
      'parent_link_approved',
      'parent_link_rejected',
      'quiz_completed',
      'quiz_graded',
      'achievement_unlocked',
      'streak_milestone',
      'study_reminder',
      'daily_goal_reached',
      'level_up',
      'new_material',
      'system_announcement',
      'ai_summary_ready',
    ])
    .withMessage('Invalid notification type'),
  query('is_read')
    .optional()
    .isIn(['true', 'false'])
    .withMessage('is_read must be true or false'),
  query('include_archived')
    .optional()
    .isIn(['true', 'false'])
    .withMessage('include_archived must be true or false'),
  query('sort_by')
    .optional()
    .isIn(['created_at', 'updated_at', 'priority'])
    .withMessage('Invalid sort field'),
  query('sort_order')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be asc or desc'),
];

const preferencesValidators = [
  body('notifications_enabled')
    .optional()
    .isBoolean()
    .withMessage('notifications_enabled must be a boolean'),
  body('email_enabled')
    .optional()
    .isBoolean()
    .withMessage('email_enabled must be a boolean'),
  body('push_enabled')
    .optional()
    .isBoolean()
    .withMessage('push_enabled must be a boolean'),
  body('quiet_hours_enabled')
    .optional()
    .isBoolean()
    .withMessage('quiet_hours_enabled must be a boolean'),
  body('quiet_hours_start')
    .optional()
    .matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
    .withMessage('quiet_hours_start must be in HH:MM format'),
  body('quiet_hours_end')
    .optional()
    .matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
    .withMessage('quiet_hours_end must be in HH:MM format'),
  body('timezone')
    .optional()
    .isLength({ max: 50 })
    .withMessage('Invalid timezone'),
  body('type_settings')
    .optional()
    .isObject()
    .withMessage('type_settings must be an object'),
  body('digest_enabled')
    .optional()
    .isBoolean()
    .withMessage('digest_enabled must be a boolean'),
  body('digest_frequency')
    .optional()
    .isIn(['immediate', 'hourly', 'daily', 'weekly'])
    .withMessage('Invalid digest frequency'),
];

const createNotificationValidators = [
  body('type')
    .notEmpty()
    .isIn([
      'parent_link_request',
      'parent_link_approved',
      'parent_link_rejected',
      'quiz_completed',
      'quiz_graded',
      'achievement_unlocked',
      'streak_milestone',
      'study_reminder',
      'daily_goal_reached',
      'level_up',
      'new_material',
      'system_announcement',
      'ai_summary_ready',
    ])
    .withMessage('Invalid notification type'),
  body('title')
    .notEmpty()
    .isLength({ max: 255 })
    .withMessage('Title is required and must be under 255 characters'),
  body('message')
    .notEmpty()
    .isLength({ max: 2000 })
    .withMessage('Message is required and must be under 2000 characters'),
  body('priority')
    .optional()
    .isIn(['low', 'normal', 'high', 'urgent'])
    .withMessage('Invalid priority'),
  body('action_url')
    .optional()
    .isURL()
    .withMessage('Invalid action URL'),
  body('action_data')
    .optional()
    .isObject()
    .withMessage('action_data must be an object'),
  body('user_id')
    .optional()
    .isUUID()
    .withMessage('Invalid user ID'),
  body('expires_at')
    .optional()
    .isISO8601()
    .withMessage('expires_at must be a valid ISO 8601 date'),
];

const broadcastValidators = [
  body('type')
    .notEmpty()
    .isIn([
      'parent_link_request',
      'parent_link_approved',
      'parent_link_rejected',
      'quiz_completed',
      'quiz_graded',
      'achievement_unlocked',
      'streak_milestone',
      'study_reminder',
      'daily_goal_reached',
      'level_up',
      'new_material',
      'system_announcement',
      'ai_summary_ready',
    ])
    .withMessage('Invalid notification type'),
  body('title')
    .notEmpty()
    .isLength({ max: 255 })
    .withMessage('Title is required and must be under 255 characters'),
  body('message')
    .notEmpty()
    .isLength({ max: 2000 })
    .withMessage('Message is required and must be under 2000 characters'),
  body('priority')
    .optional()
    .isIn(['low', 'normal', 'high', 'urgent'])
    .withMessage('Invalid priority'),
  body('action_url')
    .optional()
    .isURL()
    .withMessage('Invalid action URL'),
  body('action_data')
    .optional()
    .isObject()
    .withMessage('action_data must be an object'),
  body('exclude_user_ids')
    .optional()
    .isArray()
    .withMessage('exclude_user_ids must be an array'),
  body('exclude_user_ids.*')
    .optional()
    .isUUID()
    .withMessage('Each excluded user ID must be a valid UUID'),
];

const markMultipleValidators = [
  body('notification_ids')
    .isArray({ min: 1, max: 100 })
    .withMessage('notification_ids must be an array with 1-100 items'),
  body('notification_ids.*')
    .isUUID()
    .withMessage('Each notification ID must be a valid UUID'),
];

// =====================================================
// ROUTES
// =====================================================

// All routes require authentication
router.use(authenticate);

/**
 * @route   GET /api/v1/notifications
 * @desc    Get user's notifications with pagination and filtering
 * @access  Private
 */
router.get(
  '/',
  localizationMiddleware,
  readLimiter,
  paginationValidators,
  notificationController.getNotifications
);

/**
 * @route   GET /api/v1/notifications/unread-count
 * @desc    Get unread notification count
 * @access  Private
 */
router.get(
  '/unread-count',
  localizationMiddleware,
  readLimiter,
  notificationController.getUnreadCount
);

/**
 * @route   GET /api/v1/notifications/preferences
 * @desc    Get user's notification preferences
 * @access  Private
 */
router.get(
  '/preferences',
  localizationMiddleware,
  readLimiter,
  notificationController.getPreferences
);

/**
 * @route   PUT /api/v1/notifications/preferences
 * @desc    Update user's notification preferences
 * @access  Private
 */
router.put(
  '/preferences',
  writeLimiter,
  preferencesValidators,
  notificationController.updatePreferences
);

/**
 * @route   POST /api/v1/notifications/broadcast
 * @desc    Broadcast notification to all users (admin only)
 * @access  Private (Admin)
 */
router.post(
  '/broadcast',
  writeLimiter,
  requireAdmin,
  broadcastValidators,
  notificationController.broadcastNotification
);

/**
 * @route   POST /api/v1/notifications/mark-read
 * @desc    Mark multiple notifications as read
 * @access  Private
 */
router.post(
  '/mark-read',
  writeLimiter,
  markMultipleValidators,
  notificationController.markMultipleAsRead
);

/**
 * @route   POST /api/v1/notifications/mark-all-read
 * @desc    Mark all notifications as read
 * @access  Private
 */
router.post(
  '/mark-all-read',
  writeLimiter,
  notificationController.markAllAsRead
);

/**
 * @route   POST /api/v1/notifications
 * @desc    Create a notification (admin or self)
 * @access  Private
 */
router.post(
  '/',
  writeLimiter,
  createNotificationValidators,
  notificationController.createNotification
);

// =============================================================================
// ADMIN NOTIFICATION CONTROL ENDPOINTS
// (Must be defined BEFORE /:id routes to avoid Express matching "admin" as :id)
// =============================================================================

const adminNotifLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 10,
  message: 'Too many admin notification requests',
});

// Validators for admin send push
const adminSendPushValidators = [
  body('title')
    .isString()
    .isLength({ min: 1, max: 255 })
    .withMessage('Title is required (max 255 chars)'),
  body('message')
    .isString()
    .isLength({ min: 1, max: 1000 })
    .withMessage('Message is required (max 1000 chars)'),
  body('user_ids')
    .optional()
    .isArray()
    .withMessage('user_ids must be an array of UUIDs'),
  body('role')
    .optional()
    .isIn(['student', 'parent', 'admin'])
    .withMessage('Invalid role'),
  body('type')
    .optional()
    .isString(),
  body('priority')
    .optional()
    .isIn(['low', 'normal', 'high', 'urgent']),
  body('action_url')
    .optional()
    .isString(),
];

/**
 * @route   POST /api/v1/notifications/admin/send-push
 * @desc    Send push notification to specific users or roles (admin only)
 * @access  Private (Admin)
 */
router.post(
  '/admin/send-push',
  adminNotifLimiter,
  requireAdmin,
  adminSendPushValidators,
  notificationController.adminSendPush
);

/**
 * @route   POST /api/v1/notifications/admin/trigger-cron
 * @desc    Manually trigger a notification cron job (admin only)
 * @access  Private (Admin)
 */
router.post(
  '/admin/trigger-cron',
  adminNotifLimiter,
  requireAdmin,
  body('job')
    .isString()
    .isIn(['daily_reminder', 'exam_reminder'])
    .withMessage('Valid jobs: daily_reminder, exam_reminder'),
  notificationController.adminTriggerCron
);

/**
 * @route   GET /api/v1/notifications/admin/cron-status
 * @desc    Get notification cron job status (admin only)
 * @access  Private (Admin)
 */
router.get(
  '/admin/cron-status',
  readLimiter,
  requireAdmin,
  notificationController.adminGetCronStatus
);

/**
 * @route   GET /api/v1/notifications/admin/stats
 * @desc    Get notification statistics for admin dashboard (admin only)
 * @access  Private (Admin)
 */
router.get(
  '/admin/stats',
  readLimiter,
  requireAdmin,
  notificationController.adminGetNotificationStats
);

// =============================================================================
// PARAMETERIZED ROUTES (/:id) - Must come AFTER /admin/* routes
// =============================================================================

/**
 * @route   GET /api/v1/notifications/:id
 * @desc    Get a specific notification
 * @access  Private
 */
router.get(
  '/:id',
  localizationMiddleware,
  readLimiter,
  uuidValidator,
  notificationController.getNotificationById
);

/**
 * @route   PATCH /api/v1/notifications/:id/read
 * @desc    Mark a notification as read
 * @access  Private
 */
router.patch(
  '/:id/read',
  writeLimiter,
  uuidValidator,
  notificationController.markAsRead
);

/**
 * @route   POST /api/v1/notifications/:id/archive
 * @desc    Archive a notification
 * @access  Private
 */
router.post(
  '/:id/archive',
  writeLimiter,
  uuidValidator,
  notificationController.archiveNotification
);

/**
 * @route   DELETE /api/v1/notifications/:id
 * @desc    Delete a notification
 * @access  Private
 */
router.delete(
  '/:id',
  writeLimiter,
  uuidValidator,
  notificationController.deleteNotification
);

module.exports = router;
