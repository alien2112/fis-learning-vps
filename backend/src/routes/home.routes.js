/**
 * Home Routes
 * RESTful API routes for home page data
 */

const express = require('express');
const { query } = require('express-validator');
const router = express.Router();

const homeController = require('../controllers/home.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { createRateLimiter } = require('../middleware/rateLimiter.middleware');
const { localizationMiddleware } = require('../middleware/localization.middleware');

// Rate limiter for home endpoint (moderate rate limit)
const homeLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 requests per minute
  message: 'Too many requests, please try again later',
});

// All routes require authentication
router.use(authenticate);

/**
 * @route   GET /api/v1/home
 * @desc    Get home page data (user info, statistics, recent activities)
 * @access  Private
 * @query   language=en|ar - Language preference
 * @query   limit - Maximum number of recent activities (1-50, default: 10)
 * @query   days - Number of days to look back for activities (1-30, default: 7)
 */
router.get(
  '/',
  localizationMiddleware,
  homeLimiter,
  [
    query('language')
      .optional()
      .isIn(['en', 'ar'])
      .withMessage('Language must be en or ar'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 50 })
      .withMessage('Limit must be between 1 and 50'),
    query('days')
      .optional()
      .isInt({ min: 1, max: 30 })
      .withMessage('Days must be between 1 and 30')
  ],
  homeController.getHome
);

module.exports = router;
