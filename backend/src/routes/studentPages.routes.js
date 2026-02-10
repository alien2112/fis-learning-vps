/**
 * Student Pages Routes
 * RESTful API routes for student pages: points, streak, badges
 */

const express = require('express');
const { query } = require('express-validator');
const router = express.Router();

const studentPagesController = require('../controllers/studentPages.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { createRateLimiter } = require('../middleware/rateLimiter.middleware');

// Rate limiter for student pages
const studentPagesLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 requests per minute
  message: 'Too many requests, please try again later',
});

// All routes require authentication
router.use(authenticate);

/**
 * @route   GET /api/v1/student/points
 * @desc    Get comprehensive points page data (balance, level, history, statistics)
 * @access  Private
 * @query   limit - Maximum number of transactions in history (1-100, default: 50)
 * @query   page - Page number for history (default: 1)
 * @query   lang - Locale code (en, ar) - optional
 */
router.get(
  '/points',
  studentPagesLimiter,
  [
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be at least 1')
  ],
  studentPagesController.getPointsPage
);

/**
 * @route   GET /api/v1/student/streak
 * @desc    Get comprehensive streak page data (current streak, calendar, milestones, history)
 * @access  Private
 * @query   days - Number of days to look back for calendar (7-365, default: 30)
 * @query   lang - Locale code (en, ar) - optional
 */
router.get(
  '/streak',
  studentPagesLimiter,
  [
    query('days')
      .optional()
      .isInt({ min: 7, max: 365 })
      .withMessage('Days must be between 7 and 365')
  ],
  studentPagesController.getStreakPage
);

/**
 * @route   GET /api/v1/student/badges
 * @desc    Get comprehensive badges page data (earned, available, progress, categories)
 * @access  Private
 * @query   category - Filter badges by category (optional)
 * @query   lang - Locale code (en, ar) - optional
 */
router.get(
  '/badges',
  studentPagesLimiter,
  [
    query('category')
      .optional()
      .trim()
  ],
  studentPagesController.getBadgesPage
);

module.exports = router;
