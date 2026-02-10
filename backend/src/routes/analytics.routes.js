/**
 * Analytics Routes
 * RESTful API routes for analytics and reporting
 */

const express = require('express');
const { query } = require('express-validator');
const router = express.Router();

const analyticsController = require('../controllers/analytics.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { createRateLimiter } = require('../middleware/rateLimiter.middleware');
const { localizationMiddleware } = require('../middleware/localization.middleware');

// Rate limiter for analytics (computationally expensive)
const analyticsLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 requests per minute
  message: 'Too many analytics requests, please try again later',
});

// Stricter limiter for full reports
const reportLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 10, // 10 reports per minute
  message: 'Too many report requests, please try again later',
});

// Period validation
const periodValidator = query('period')
  .optional()
  .isIn(['7d', '14d', '30d', '60d', '90d'])
  .withMessage('Period must be one of: 7d, 14d, 30d, 60d, 90d');

// =====================================================
// ROUTES
// =====================================================

// All routes require authentication
router.use(authenticate);

/**
 * @route   GET /api/v1/analytics/overview
 * @desc    Get analytics overview (points, streaks, courses, etc.)
 * @access  Private
 */
router.get('/overview', localizationMiddleware, analyticsLimiter, analyticsController.getOverview);

/**
 * @route   GET /api/v1/analytics/progress
 * @desc    Get progress over time (daily study, quizzes, points)
 * @access  Private
 */
router.get(
  '/progress',
  localizationMiddleware,
  analyticsLimiter,
  periodValidator,
  analyticsController.getProgress
);

/**
 * @route   GET /api/v1/analytics/performance
 * @desc    Get quiz performance analytics (by subject, difficulty, etc.)
 * @access  Private
 */
router.get(
  '/performance',
  localizationMiddleware,
  analyticsLimiter,
  periodValidator,
  analyticsController.getPerformance
);

/**
 * @route   GET /api/v1/analytics/study-time
 * @desc    Get study time analytics (by day, hour, session type)
 * @access  Private
 */
router.get(
  '/study-time',
  localizationMiddleware,
  analyticsLimiter,
  periodValidator,
  analyticsController.getStudyTime
);

/**
 * @route   GET /api/v1/analytics/achievements
 * @desc    Get achievement analytics (earned, available, by category)
 * @access  Private
 */
router.get('/achievements', localizationMiddleware, analyticsLimiter, analyticsController.getAchievements);

/**
 * @route   GET /api/v1/analytics/report
 * @desc    Get comprehensive analytics report (all data combined)
 * @access  Private
 */
router.get(
  '/report',
  reportLimiter,
  periodValidator,
  analyticsController.getReport
);

/**
 * @route   GET /api/v1/analytics/activity
 * @desc    Get recent activity timeline (study sessions, quizzes, achievements)
 * @access  Private
 * @query   days - Number of days to look back (1-90, default: 7)
 * @query   limit - Maximum number of activities to return (1-100, default: 50)
 */
router.get(
  '/activity',
  analyticsLimiter,
  [
    query('days')
      .optional()
      .isInt({ min: 1, max: 90 })
      .withMessage('Days must be between 1 and 90'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100')
  ],
  analyticsController.getRecentActivity
);

module.exports = router;
