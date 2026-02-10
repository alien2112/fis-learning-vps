/**
 * Plan Screen Routes
 * Consolidated endpoint for student plan screen
 */

const express = require('express');
const { query } = require('express-validator');
const planScreenController = require('../controllers/planScreen.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { localizationMiddleware } = require('../middleware/localization.middleware');

const router = express.Router();

/**
 * @route   GET /api/v1/plan-screen
 * @desc    Get consolidated plan screen data (study plans, tasks, upcoming exams)
 * @access  Private
 * 
 * Query Parameters:
 * - locale: 'en' or 'ar' (default: 'en')
 * - upcomingDays: Number of days to look ahead for exams (default: 30)
 * - tasksLimit: Maximum number of pending tasks to return (default: 50)
 */
router.get('/', localizationMiddleware, authenticate, [
  query('locale')
    .optional()
    .isIn(['en', 'ar'])
    .withMessage('Locale must be either "en" or "ar"'),
  query('upcomingDays')
    .optional()
    .isInt({ min: 1, max: 365 })
    .withMessage('upcomingDays must be between 1 and 365'),
  query('tasksLimit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('tasksLimit must be between 1 and 100')
], planScreenController.getPlanScreenData);

/**
 * @route   POST /api/v1/plan-screen/invalidate-cache
 * @desc    Invalidate plan screen cache
 * @access  Private
 */
router.post('/invalidate-cache', authenticate, planScreenController.invalidateCache);

module.exports = router;
