/**
 * Feedback Routes
 * RESTful API routes for feedback, FAQ, help articles, and app ratings
 */

const express = require('express');
const { body, query, param } = require('express-validator');
const router = express.Router();

const feedbackController = require('../controllers/feedback.controller');
const { authenticate, optionalAuth } = require('../middleware/auth.middleware');
const { createRateLimiter } = require('../middleware/rateLimiter.middleware');
const { localizationMiddleware } = require('../middleware/localization.middleware');

// Rate limiters
const feedbackLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // 5 feedback submissions per minute
  message: 'Too many feedback submissions, please try again later',
});

const faqLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60, // 60 FAQ requests per minute
  message: 'Too many requests, please try again later',
});

const ratingLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // 5 ratings per hour
  message: 'Too many rating submissions, please try again later',
});

// Validation schemas
const feedbackValidation = [
  body('type')
    .isIn(['bug_report', 'feature_request', 'general_feedback', 'complaint', 'praise', 'question', 'suggestion'])
    .withMessage('Invalid feedback type'),
  body('category')
    .optional()
    .isIn(['ui_ux', 'performance', 'content', 'quiz', 'ai_tutor', 'gamification', 'account', 'billing', 'mobile_app', 'other'])
    .withMessage('Invalid category'),
  body('subject')
    .trim()
    .isLength({ min: 5, max: 255 })
    .withMessage('Subject must be between 5 and 255 characters'),
  body('description')
    .trim()
    .isLength({ min: 10, max: 5000 })
    .withMessage('Description must be between 10 and 5000 characters'),
  body('isAnonymous')
    .optional()
    .isBoolean()
    .withMessage('isAnonymous must be a boolean'),
  body('contactEmail')
    .optional()
    .isEmail()
    .withMessage('Invalid email address'),
  body('attachments')
    .optional()
    .isArray({ max: 5 })
    .withMessage('Maximum 5 attachments allowed'),
];

const responseValidation = [
  body('message')
    .trim()
    .isLength({ min: 1, max: 2000 })
    .withMessage('Message must be between 1 and 2000 characters'),
  body('isInternal')
    .optional()
    .isBoolean()
    .withMessage('isInternal must be a boolean'),
  body('attachments')
    .optional()
    .isArray({ max: 3 })
    .withMessage('Maximum 3 attachments allowed'),
];

const ratingValidation = [
  body('rating')
    .isInt({ min: 1, max: 5 })
    .withMessage('Rating must be between 1 and 5'),
  body('comment')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Comment must be at most 500 characters'),
];

const appRatingValidation = [
  body('rating')
    .isInt({ min: 1, max: 5 })
    .withMessage('Rating must be between 1 and 5'),
  body('review')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Review must be at most 1000 characters'),
  body('platform')
    .optional()
    .isIn(['ios', 'android', 'web'])
    .withMessage('Platform must be ios, android, or web'),
];

const searchValidation = [
  query('q')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Search query must be between 2 and 100 characters'),
];

// =====================================================
// FAQ ROUTES (Public with optional auth)
// =====================================================

/**
 * @route   GET /api/v1/feedback/faq
 * @desc    Get FAQ list
 * @access  Public
 */
router.get('/faq', localizationMiddleware, faqLimiter, optionalAuth, feedbackController.getFAQ);

/**
 * @route   GET /api/v1/feedback/faq/search
 * @desc    Search FAQ
 * @access  Public
 */
router.get('/faq/search', localizationMiddleware, faqLimiter, optionalAuth, searchValidation, feedbackController.searchFAQ);

/**
 * @route   GET /api/v1/feedback/faq/:slug
 * @desc    Get FAQ by slug
 * @access  Public
 */
router.get(
  '/faq/:slug',
  localizationMiddleware,
  faqLimiter,
  optionalAuth,
  param('slug').trim().notEmpty().withMessage('Slug is required'),
  feedbackController.getFAQBySlug
);

/**
 * @route   POST /api/v1/feedback/faq/:faqId/helpful
 * @desc    Mark FAQ as helpful/not helpful
 * @access  Public
 */
router.post(
  '/faq/:faqId/helpful',
  faqLimiter,
  optionalAuth,
  param('faqId').isUUID().withMessage('Invalid FAQ ID'),
  body('isHelpful').isBoolean().withMessage('isHelpful must be a boolean'),
  feedbackController.markFAQHelpful
);

// =====================================================
// HELP ARTICLES ROUTES (Public with optional auth)
// =====================================================

/**
 * @route   GET /api/v1/feedback/help
 * @desc    Get help articles
 * @access  Public
 */
router.get('/help', localizationMiddleware, faqLimiter, optionalAuth, feedbackController.getHelpArticles);

/**
 * @route   GET /api/v1/feedback/help/:slug
 * @desc    Get help article by slug
 * @access  Public
 */
router.get(
  '/help/:slug',
  localizationMiddleware,
  faqLimiter,
  optionalAuth,
  param('slug').trim().notEmpty().withMessage('Slug is required'),
  feedbackController.getHelpArticleBySlug
);

// =====================================================
// APP RATINGS ROUTES
// =====================================================

/**
 * @route   GET /api/v1/feedback/ratings/summary
 * @desc    Get app ratings summary
 * @access  Public
 */
router.get('/ratings/summary', faqLimiter, optionalAuth, feedbackController.getAppRatingsSummary);

/**
 * @route   GET /api/v1/feedback/ratings/reviews
 * @desc    Get recent reviews
 * @access  Public
 */
router.get('/ratings/reviews', faqLimiter, optionalAuth, feedbackController.getRecentReviews);

/**
 * @route   POST /api/v1/feedback/ratings
 * @desc    Submit app rating
 * @access  Private
 */
router.post(
  '/ratings',
  ratingLimiter,
  authenticate,
  appRatingValidation,
  feedbackController.submitAppRating
);

// =====================================================
// FEEDBACK ROUTES (Authenticated)
// =====================================================

// All routes below require authentication
router.use(authenticate);

/**
 * @route   POST /api/v1/feedback
 * @desc    Submit feedback
 * @access  Private
 */
router.post('/', feedbackLimiter, feedbackValidation, feedbackController.submitFeedback);

/**
 * @route   GET /api/v1/feedback
 * @desc    Get user's feedback history
 * @access  Private
 */
router.get('/', feedbackController.getUserFeedback);

/**
 * @route   GET /api/v1/feedback/:feedbackId
 * @desc    Get feedback by ID
 * @access  Private
 */
router.get(
  '/:feedbackId',
  param('feedbackId').isUUID().withMessage('Invalid feedback ID'),
  feedbackController.getFeedbackById
);

/**
 * @route   POST /api/v1/feedback/:feedbackId/responses
 * @desc    Add response to feedback
 * @access  Private
 */
router.post(
  '/:feedbackId/responses',
  param('feedbackId').isUUID().withMessage('Invalid feedback ID'),
  responseValidation,
  feedbackController.addResponse
);

/**
 * @route   POST /api/v1/feedback/:feedbackId/rate
 * @desc    Rate feedback resolution
 * @access  Private
 */
router.post(
  '/:feedbackId/rate',
  param('feedbackId').isUUID().withMessage('Invalid feedback ID'),
  ratingValidation,
  feedbackController.rateFeedbackResolution
);

module.exports = router;
