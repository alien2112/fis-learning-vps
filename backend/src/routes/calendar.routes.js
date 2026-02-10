/**
 * Calendar Routes
 * RESTful API routes for calendar event management
 */

const express = require('express');
const { body, param, query } = require('express-validator');
const router = express.Router();

const calendarController = require('../controllers/calendar.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { createRateLimiter } = require('../middleware/rateLimiter.middleware');

// Rate limiters
const readLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 100,
  message: 'Too many calendar requests, please try again later',
});

const writeLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'Too many calendar updates, please try again later',
});

// Validation schemas
const uuidValidator = param('id')
  .isUUID()
  .withMessage('Invalid event ID format');

const dateRangeValidators = [
  query('start_date')
    .notEmpty()
    .isISO8601()
    .withMessage('start_date is required and must be a valid ISO 8601 date'),
  query('end_date')
    .notEmpty()
    .isISO8601()
    .withMessage('end_date is required and must be a valid ISO 8601 date'),
  query('event_type')
    .optional()
    .isIn([
      'study_session',
      'quiz_scheduled',
      'assignment_due',
      'revision',
      'break',
      'exam',
      'meeting',
      'reminder',
      'custom',
    ])
    .withMessage('Invalid event type'),
  query('course_id')
    .optional()
    .isUUID()
    .withMessage('Invalid course ID'),
  query('include_cancelled')
    .optional()
    .isIn(['true', 'false'])
    .withMessage('include_cancelled must be true or false'),
];

const createEventValidators = [
  body('title')
    .notEmpty()
    .isLength({ max: 255 })
    .withMessage('Title is required and must be under 255 characters'),
  body('description')
    .optional()
    .isLength({ max: 2000 })
    .withMessage('Description must be under 2000 characters'),
  body('eventType')
    .optional()
    .isIn([
      'study_session',
      'quiz_scheduled',
      'assignment_due',
      'revision',
      'break',
      'exam',
      'meeting',
      'reminder',
      'custom',
    ])
    .withMessage('Invalid event type'),
  body('color')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage('Color must be a valid hex color'),
  body('startTime')
    .notEmpty()
    .isISO8601()
    .withMessage('startTime is required and must be a valid ISO 8601 date'),
  body('endTime')
    .notEmpty()
    .isISO8601()
    .withMessage('endTime is required and must be a valid ISO 8601 date'),
  body('allDay')
    .optional()
    .isBoolean()
    .withMessage('allDay must be a boolean'),
  body('timezone')
    .optional()
    .isLength({ max: 50 })
    .withMessage('Invalid timezone'),
  body('location')
    .optional()
    .isLength({ max: 255 })
    .withMessage('Location must be under 255 characters'),
  body('locationUrl')
    .optional()
    .isURL()
    .withMessage('Invalid location URL'),
  body('courseId')
    .optional()
    .isUUID()
    .withMessage('Invalid course ID'),
  body('materialId')
    .optional()
    .isUUID()
    .withMessage('Invalid material ID'),
  body('quizId')
    .optional()
    .isUUID()
    .withMessage('Invalid quiz ID'),
  body('studyPlanId')
    .optional()
    .isUUID()
    .withMessage('Invalid study plan ID'),
  body('reminders')
    .optional()
    .isArray()
    .withMessage('Reminders must be an array'),
  body('reminders.*.minutes_before')
    .optional()
    .isInt({ min: 0, max: 10080 })
    .withMessage('minutes_before must be between 0 and 10080'),
  body('reminders.*.type')
    .optional()
    .isIn(['notification', 'email', 'sms'])
    .withMessage('Invalid reminder type'),
  body('recurrence')
    .optional()
    .isObject()
    .withMessage('Recurrence must be an object'),
  body('recurrence.frequency')
    .optional()
    .isIn(['daily', 'weekly', 'biweekly', 'monthly', 'yearly'])
    .withMessage('Invalid recurrence frequency'),
  body('recurrence.interval')
    .optional()
    .isInt({ min: 1, max: 365 })
    .withMessage('Interval must be between 1 and 365'),
  body('recurrence.daysOfWeek')
    .optional()
    .isArray()
    .withMessage('daysOfWeek must be an array'),
  body('recurrence.endType')
    .optional()
    .isIn(['never', 'date', 'count'])
    .withMessage('Invalid end type'),
  body('recurrence.endDate')
    .optional()
    .isISO8601()
    .withMessage('Invalid end date'),
  body('recurrence.occurrenceCount')
    .optional()
    .isInt({ min: 1, max: 365 })
    .withMessage('Occurrence count must be between 1 and 365'),
];

const updateEventValidators = [
  body('title')
    .optional()
    .isLength({ max: 255 })
    .withMessage('Title must be under 255 characters'),
  body('description')
    .optional()
    .isLength({ max: 2000 })
    .withMessage('Description must be under 2000 characters'),
  body('eventType')
    .optional()
    .isIn([
      'study_session',
      'quiz_scheduled',
      'assignment_due',
      'revision',
      'break',
      'exam',
      'meeting',
      'reminder',
      'custom',
    ])
    .withMessage('Invalid event type'),
  body('color')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage('Color must be a valid hex color'),
  body('startTime')
    .optional()
    .isISO8601()
    .withMessage('startTime must be a valid ISO 8601 date'),
  body('endTime')
    .optional()
    .isISO8601()
    .withMessage('endTime must be a valid ISO 8601 date'),
  body('update_scope')
    .optional()
    .isIn(['this', 'following', 'all'])
    .withMessage('update_scope must be this, following, or all'),
];

const updateStatusValidators = [
  body('status')
    .notEmpty()
    .isIn(['scheduled', 'in_progress', 'completed', 'cancelled', 'missed'])
    .withMessage('Invalid status'),
];

const statsValidators = [
  query('start_date')
    .notEmpty()
    .isISO8601()
    .withMessage('start_date is required'),
  query('end_date')
    .notEmpty()
    .isISO8601()
    .withMessage('end_date is required'),
];

const quickAddValidators = [
  body('title')
    .notEmpty()
    .isLength({ max: 255 })
    .withMessage('Title is required'),
  body('date')
    .notEmpty()
    .isISO8601()
    .withMessage('date is required and must be a valid ISO 8601 date'),
  body('duration_minutes')
    .optional()
    .isInt({ min: 5, max: 480 })
    .withMessage('Duration must be between 5 and 480 minutes'),
  body('event_type')
    .optional()
    .isIn([
      'study_session',
      'quiz_scheduled',
      'assignment_due',
      'revision',
      'break',
      'exam',
      'meeting',
      'reminder',
      'custom',
    ])
    .withMessage('Invalid event type'),
];

// =====================================================
// ROUTES
// =====================================================

// All routes require authentication
router.use(authenticate);

/**
 * @route   GET /api/v1/calendar/today
 * @desc    Get today's events
 * @access  Private
 */
router.get('/today', readLimiter, calendarController.getTodayEvents);

/**
 * @route   GET /api/v1/calendar/upcoming
 * @desc    Get upcoming events
 * @access  Private
 */
router.get('/upcoming', readLimiter, calendarController.getUpcomingEvents);

/**
 * @route   GET /api/v1/calendar/stats
 * @desc    Get calendar statistics
 * @access  Private
 */
router.get('/stats', readLimiter, statsValidators, calendarController.getCalendarStats);

/**
 * @route   POST /api/v1/calendar/quick-add
 * @desc    Quick add an event
 * @access  Private
 */
router.post(
  '/quick-add',
  writeLimiter,
  quickAddValidators,
  calendarController.quickAddEvent
);

/**
 * @route   GET /api/v1/calendar/events
 * @desc    Get events in a date range
 * @access  Private
 */
router.get(
  '/events',
  readLimiter,
  dateRangeValidators,
  calendarController.getEvents
);

/**
 * @route   POST /api/v1/calendar/events
 * @desc    Create a new event
 * @access  Private
 */
router.post(
  '/events',
  writeLimiter,
  createEventValidators,
  calendarController.createEvent
);

/**
 * @route   GET /api/v1/calendar/events/:id
 * @desc    Get event by ID
 * @access  Private
 */
router.get(
  '/events/:id',
  readLimiter,
  uuidValidator,
  calendarController.getEventById
);

/**
 * @route   PATCH /api/v1/calendar/events/:id
 * @desc    Update an event
 * @access  Private
 */
router.patch(
  '/events/:id',
  writeLimiter,
  uuidValidator,
  updateEventValidators,
  calendarController.updateEvent
);

/**
 * @route   DELETE /api/v1/calendar/events/:id
 * @desc    Delete an event
 * @access  Private
 */
router.delete(
  '/events/:id',
  writeLimiter,
  uuidValidator,
  query('delete_scope')
    .optional()
    .isIn(['this', 'following', 'all'])
    .withMessage('delete_scope must be this, following, or all'),
  calendarController.deleteEvent
);

/**
 * @route   PATCH /api/v1/calendar/events/:id/status
 * @desc    Update event status
 * @access  Private
 */
router.patch(
  '/events/:id/status',
  writeLimiter,
  uuidValidator,
  updateStatusValidators,
  calendarController.updateEventStatus
);

module.exports = router;
