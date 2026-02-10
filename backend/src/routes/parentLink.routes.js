const express = require('express');
const { body, query, param } = require('express-validator');
const parentLinkController = require('../controllers/parentLink.controller');
const { authenticate } = require('../middleware/auth.middleware');
const {
  parentLinkRequestLimiter,
  strictRateLimiter
} = require('../middleware/rateLimitOTP.middleware');

const router = express.Router();

/**
 * @route   POST /api/v1/parents/confirm-qr
 * @desc    Parent confirms link via QR payload (Public - Auto Login/Register)
 * @access  Public
 */
router.post('/confirm-qr', [
  strictRateLimiter,
  body('qr_data')
    .notEmpty()
    .isString()
    .isLength({ min: 4, max: 2048 })
    .withMessage('Valid qr_data is required'),
  body('parent_phone')
    .notEmpty()
    .withMessage('Parent phone number is required')
    .matches(/^\+?[0-9]{7,15}$/)
    .withMessage('Phone number must be 7-15 digits, optionally starting with +')
], parentLinkController.confirmQr);

/**
 * @route   POST /api/v1/parents/confirm-code
 * @desc    Parent confirms link via 6-character alphanumeric code (Public - Auto Login/Register)
 * @access  Public
 */
router.post('/confirm-code', [
  strictRateLimiter,
  body('link_code')
    .notEmpty()
    .isString()
    .trim()
    .isLength({ min: 6, max: 6 })
    .withMessage('Link code must be exactly 6 characters')
    .matches(/^[A-Za-z0-9]+$/)
    .withMessage('Link code must be alphanumeric'),
  body('student_phone')
    .notEmpty()
    .withMessage('Valid student phone number is required')
    .matches(/^\+?[0-9]{7,15}$/)
    .withMessage('Student phone must be 7-15 digits, optionally starting with +'),
  body('parent_phone')
    .notEmpty()
    .withMessage('Parent phone number is required')
    .matches(/^\+?[0-9]{7,15}$/)
    .withMessage('Parent phone must be 7-15 digits, optionally starting with +')
], parentLinkController.confirmCode);

/**
 * All subsequent routes require authentication
 */
router.use(authenticate);

/**
 * @route   POST /api/v1/parents/request-link
 * @desc    Parent initiates link request
 * @access  Private (Parent)
 */
router.post('/request-link', [
  parentLinkRequestLimiter, // General rate limiting
  body('student_phone')
    .notEmpty()
    .withMessage('Please provide a valid student phone number')
    .matches(/^\+?[0-9]{7,15}$/)
    .withMessage('Student phone must be 7-15 digits, optionally starting with +'),
  body('message')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Message must be at most 500 characters')
], parentLinkController.requestLink);

/**
 * @route   GET /api/v1/parents/link-requests
 * @desc    Student views pending link requests
 * @access  Private (Student)
 */
router.get('/link-requests', [
  parentLinkRequestLimiter
], parentLinkController.getPendingRequests);

/**
 * @route   POST /api/v1/parents/confirm-inapp
 * @desc    Student approves link request in-app
 * @access  Private (Student)
 */
router.post('/confirm-inapp', [
  parentLinkRequestLimiter,
  body('request_id')
    .notEmpty()
    .isUUID()
    .withMessage('Valid request_id is required')
], parentLinkController.confirmInApp);

/**
 * @route   POST /api/v1/parents/reject-request
 * @desc    Student rejects link request
 * @access  Private (Student)
 */
router.post('/reject-request', [
  strictRateLimiter, // Strict rate limiting for rejections
  body('request_id')
    .notEmpty()
    .isUUID()
    .withMessage('Valid request_id is required'),
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Reason must be at most 500 characters')
], parentLinkController.rejectRequest);

/**
 * @route   POST /api/v1/parents/qr/generate
 * @desc    Student generates QR payload for parent linking
 * @access  Private (Student)
 */
router.post('/qr/generate', [
  parentLinkRequestLimiter
], parentLinkController.generateQr);


/**
 * @route   GET /api/v1/parents/children
 * @desc    Parent views all linked children
 * @access  Private (Parent)
 */
router.get('/children', [
  parentLinkRequestLimiter
], parentLinkController.getLinkedChildren);

/**
 * @route   PATCH /api/v1/parents/active-child
 * @desc    Parent sets active child
 * @access  Private (Parent)
 */
router.patch('/active-child', [
  parentLinkRequestLimiter,
  body('student_user_id')
    .notEmpty()
    .isUUID()
    .withMessage('Valid student_user_id is required')
], parentLinkController.setActiveChild);

/**
 * @route   DELETE /api/v1/parents/links/:linkId
 * @desc    Revoke/unlink parent-student link
 * @access  Private (Parent or Student)
 */
router.delete('/links/:linkId', [
  strictRateLimiter, // Strict rate limiting for revocations
  param('linkId')
    .isUUID()
    .withMessage('Valid link ID is required')
], parentLinkController.revokeLink);

/**
 * @route   GET /api/v1/parents/audit-logs
 * @desc    Get audit logs for current user
 * @access  Private
 */
router.get('/audit-logs', [
  parentLinkRequestLimiter,
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('offset')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Offset must be a non-negative integer'),
  query('actions')
    .optional()
    .custom((value) => {
      const validActions = [
        'request_created',
        'request_approved',
        'request_rejected',
        'request_expired',
        'link_created',
        'link_revoked',
        'otp_generated',
        'otp_verified',
        'otp_failed',
        'active_child_changed'
      ];
      const actions = value.split(',');
      return actions.every(action => validActions.includes(action));
    })
    .withMessage('Invalid action type'),
  query('start_date')
    .optional()
    .isISO8601()
    .withMessage('start_date must be a valid ISO 8601 date'),
  query('end_date')
    .optional()
    .isISO8601()
    .withMessage('end_date must be a valid ISO 8601 date')
], parentLinkController.getAuditLogs);

/**
 * @route   GET /api/v1/parents/preferences
 * @desc    Get student link preferences
 * @access  Private (Student)
 */
router.get('/preferences', [
  parentLinkRequestLimiter
], parentLinkController.getPreferences);

/**
 * @route   PUT /api/v1/parents/preferences
 * @desc    Update student link preferences
 * @access  Private (Student)
 */
router.put('/preferences', [
  parentLinkRequestLimiter,
  body('allow_parent_requests')
    .optional()
    .isBoolean()
    .withMessage('allow_parent_requests must be a boolean'),
  body('require_approval')
    .optional()
    .isBoolean()
    .withMessage('require_approval must be a boolean'),
  body('auto_reject_unknown')
    .optional()
    .isBoolean()
    .withMessage('auto_reject_unknown must be a boolean'),
  body('notify_on_request')
    .optional()
    .isBoolean()
    .withMessage('notify_on_request must be a boolean'),
  body('notify_on_link_created')
    .optional()
    .isBoolean()
    .withMessage('notify_on_link_created must be a boolean'),
  body('notify_on_link_revoked')
    .optional()
    .isBoolean()
    .withMessage('notify_on_link_revoked must be a boolean')
], parentLinkController.updatePreferences);

/**
 * @route   GET /api/v1/parents/my-links
 * @desc    Get all links for current user (parent or student)
 * @access  Private
 */
router.get('/my-links', [
  parentLinkRequestLimiter
], parentLinkController.getMyLinks);

// =====================================================
// PARENT DASHBOARD DATA ROUTES (Phase 1 Gap Implementation)
// =====================================================

/**
 * @route   GET /api/v1/parents/children-overview
 * @desc    Get summaries for ALL children in one request (batch fetched)
 *          Eliminates N separate API calls from client
 * @access  Private (Parent)
 */
router.get('/children-overview', [
  parentLinkRequestLimiter,
], parentLinkController.getChildrenOverview);

/**
 * @route   GET /api/v1/parents/children/:childId/summary
 * @desc    Lightweight child stats (no lists) for cards/widgets
 * @access  Private (Parent)
 */
router.get('/children/:childId/summary', [
  parentLinkRequestLimiter,
  param('childId')
    .isUUID()
    .withMessage('Valid child ID is required')
], parentLinkController.getChildSummary);

/**
 * @route   GET /api/v1/parents/children/:childId/dashboard
 * @desc    Get comprehensive child dashboard data
 * @access  Private (Parent)
 */
router.get('/children/:childId/dashboard', [
  parentLinkRequestLimiter,
  param('childId')
    .isUUID()
    .withMessage('Valid child ID is required')
], parentLinkController.getChildDashboard);

/**
 * @route   GET /api/v1/parents/children/:childId/progress
 * @desc    Get child's learning progress
 * @access  Private (Parent)
 */
router.get('/children/:childId/progress', [
  parentLinkRequestLimiter,
  param('childId')
    .isUUID()
    .withMessage('Valid child ID is required')
], parentLinkController.getChildProgress);

/**
 * @route   GET /api/v1/parents/children/:childId/quizzes
 * @desc    Get child's quiz history
 * @access  Private (Parent)
 */
router.get('/children/:childId/quizzes', [
  parentLinkRequestLimiter,
  param('childId')
    .isUUID()
    .withMessage('Valid child ID is required'),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100')
], parentLinkController.getChildQuizHistory);

/**
 * @route   GET /api/v1/parents/children/:childId/activity
 * @desc    Get child's recent activity
 * @access  Private (Parent)
 */
router.get('/children/:childId/activity', [
  parentLinkRequestLimiter,
  param('childId')
    .isUUID()
    .withMessage('Valid child ID is required'),
  query('days')
    .optional()
    .isInt({ min: 1, max: 30 })
    .withMessage('Days must be between 1 and 30')
], parentLinkController.getChildActivity);

/**
 * @route   GET /api/v1/parents/children/:childId/gamification
 * @desc    Get child's gamification stats
 * @access  Private (Parent)
 */
router.get('/children/:childId/gamification', [
  parentLinkRequestLimiter,
  param('childId')
    .isUUID()
    .withMessage('Valid child ID is required')
], parentLinkController.getChildGamificationStats);

// =====================================================
// PARENT SCREEN ENDPOINTS (New Implementation)
// =====================================================

/**
 * @route   GET /api/v1/parents/home
 * @desc    Get parent home screen data (children list + active child stats)
 * @access  Private (Parent)
 */
router.get('/home', [
  parentLinkRequestLimiter
], parentLinkController.getParentHome);

/**
 * @route   GET /api/v1/parents/children/:childId/reports
 * @desc    Get child reports (subjects + activity)
 * @access  Private (Parent)
 */
router.get('/children/:childId/reports', [
  parentLinkRequestLimiter,
  param('childId')
    .isUUID()
    .withMessage('Valid child ID is required'),
  query('period')
    .optional()
    .isIn(['weekly', 'monthly', 'all_time'])
    .withMessage('Period must be weekly, monthly, or all_time')
], parentLinkController.getChildReports);

/**
 * @route   GET /api/v1/parents/children/:childId/schedule
 * @desc    Get child schedule/calendar events
 * @access  Private (Parent)
 */
router.get('/children/:childId/schedule', [
  parentLinkRequestLimiter,
  param('childId')
    .isUUID()
    .withMessage('Valid child ID is required'),
  query('start_date')
    .optional()
    .isISO8601()
    .withMessage('start_date must be a valid ISO 8601 date'),
  query('end_date')
    .optional()
    .isISO8601()
    .withMessage('end_date must be a valid ISO 8601 date')
], parentLinkController.getChildSchedule);

/**
 * @route   GET /api/v1/parents/children/:childId/exams/upcoming
 * @desc    Get all upcoming exams for a child
 * @access  Private (Parent)
 */
router.get('/children/:childId/exams/upcoming', [
  parentLinkRequestLimiter,
  param('childId')
    .isUUID()
    .withMessage('Valid child ID is required')
], parentLinkController.getChildUpcomingExams);

/**
 * @route   GET /api/v1/parents/children/:childId/exams/history
 * @desc    Get all past exams/quizzes for a child
 * @access  Private (Parent)
 */
router.get('/children/:childId/exams/history', [
  parentLinkRequestLimiter,
  param('childId')
    .isUUID()
    .withMessage('Valid child ID is required'),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100')
], parentLinkController.getChildExamHistory);

/**
 * @route   GET /api/v1/parents/notifications
 * @desc    Get parent notifications
 * @access  Private (Parent)
 */
router.get('/notifications', [
  parentLinkRequestLimiter,
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('offset')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Offset must be a non-negative integer'),
  query('type')
    .optional()
    .isString()
    .withMessage('Type must be a string')
], parentLinkController.getParentNotifications);

/**
 * @route   GET /api/v1/parents/settings
 * @desc    Get parent settings screen data (children + preferences)
 * @access  Private (Parent)
 */
router.get('/settings', [
  parentLinkRequestLimiter
], parentLinkController.getParentSettings);

module.exports = router;

