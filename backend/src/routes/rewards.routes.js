/**
 * Rewards Routes
 * RESTful API routes for shop, rewards, and points management
 */

const express = require('express');
const { body, param, query } = require('express-validator');
const router = express.Router();

const rewardsController = require('../controllers/rewards.controller');
const { authenticate, optionalAuth } = require('../middleware/auth.middleware');
const { createRateLimiter } = require('../middleware/rateLimiter.middleware');

// Rate limiters
const shopLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // 60 requests per minute
  message: 'Too many requests, please try again later',
});

const purchaseLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 10, // 10 purchases per minute
  message: 'Too many purchase attempts, please try again later',
});

const claimLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // 5 claim attempts per hour
  message: 'Too many claim attempts, please try again later',
});

const redeemLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 5, // 5 redemption attempts per minute
  message: 'Too many redemption attempts, please try again later',
});

// Validation schemas
const equipValidation = [
  body('equip')
    .isBoolean()
    .withMessage('equip must be a boolean'),
];

const codeValidation = [
  body('code')
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage('Code must be between 3 and 50 characters')
    .matches(/^[A-Za-z0-9_-]+$/)
    .withMessage('Code can only contain letters, numbers, underscores, and hyphens'),
];

// =====================================================
// PUBLIC ROUTES (Optional auth for personalization)
// =====================================================

/**
 * @route   GET /api/v1/rewards/categories
 * @desc    Get reward categories
 * @access  Public
 */
router.get('/categories', shopLimiter, optionalAuth, rewardsController.getCategories);

/**
 * @route   GET /api/v1/rewards/featured
 * @desc    Get featured rewards
 * @access  Public
 */
router.get('/featured', shopLimiter, optionalAuth, rewardsController.getFeaturedRewards);

/**
 * @route   GET /api/v1/rewards/offers
 * @desc    Get special offers
 * @access  Public
 */
router.get('/offers', shopLimiter, optionalAuth, rewardsController.getSpecialOffers);

/**
 * @route   GET /api/v1/rewards
 * @desc    Get rewards (shop items)
 * @access  Public
 */
router.get(
  '/',
  shopLimiter,
  optionalAuth,
  [
    query('category').optional().trim(),
    query('type')
      .optional()
      .isIn(['avatar', 'badge', 'theme', 'power_up', 'subscription', 'discount', 'certificate', 'physical_item', 'donation', 'experience_boost'])
      .withMessage('Invalid reward type'),
    query('rarity')
      .optional()
      .isIn(['common', 'uncommon', 'rare', 'epic', 'legendary'])
      .withMessage('Invalid rarity'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('sortBy')
      .optional()
      .isIn(['display_order', 'points_cost', 'total_purchases', 'created_at'])
      .withMessage('Invalid sort field'),
    query('sortOrder')
      .optional()
      .isIn(['asc', 'desc'])
      .withMessage('Sort order must be asc or desc'),
  ],
  rewardsController.getRewards
);

/**
 * @route   GET /api/v1/rewards/:slug
 * @desc    Get reward by slug
 * @access  Public (ownership info if authenticated)
 */
router.get(
  '/:slug',
  shopLimiter,
  optionalAuth,
  param('slug').trim().notEmpty().withMessage('Slug is required'),
  rewardsController.getRewardBySlug
);

// =====================================================
// AUTHENTICATED ROUTES
// =====================================================

// All routes below require authentication
router.use(authenticate);

/**
 * @route   GET /api/v1/rewards/points/balance
 * @desc    Get user's points balance
 * @access  Private
 */
router.get('/points/balance', shopLimiter, rewardsController.getPointsBalance);

/**
 * @route   GET /api/v1/rewards/points/history
 * @desc    Get points transaction history
 * @access  Private
 */
router.get(
  '/points/history',
  shopLimiter,
  [
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('type')
      .optional()
      .isIn([
        'earned_quiz', 'earned_streak', 'earned_achievement', 'earned_referral',
        'earned_daily_login', 'earned_course_completion', 'earned_challenge',
        'earned_bonus', 'spent_purchase', 'spent_unlock', 'spent_donation',
        'refund', 'adjustment', 'expired'
      ])
      .withMessage('Invalid transaction type'),
    query('startDate').optional().isISO8601().withMessage('Invalid start date'),
    query('endDate').optional().isISO8601().withMessage('Invalid end date'),
  ],
  rewardsController.getTransactionHistory
);

/**
 * @route   GET /api/v1/rewards/stats
 * @desc    Get shop statistics for user
 * @access  Private
 */
router.get('/stats', shopLimiter, rewardsController.getShopStats);

/**
 * @route   GET /api/v1/rewards/inventory
 * @desc    Get user's inventory
 * @access  Private
 */
router.get(
  '/inventory',
  shopLimiter,
  [
    query('type')
      .optional()
      .isIn(['avatar', 'badge', 'theme', 'power_up', 'subscription', 'discount', 'certificate', 'physical_item', 'donation', 'experience_boost'])
      .withMessage('Invalid reward type'),
    query('equipped').optional().isIn(['true', 'false']).withMessage('equipped must be true or false'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  ],
  rewardsController.getUserInventory
);

/**
 * @route   POST /api/v1/rewards/inventory/:inventoryId/equip
 * @desc    Equip/unequip an item
 * @access  Private
 */
router.post(
  '/inventory/:inventoryId/equip',
  shopLimiter,
  param('inventoryId').isUUID().withMessage('Invalid inventory ID'),
  equipValidation,
  rewardsController.toggleEquipItem
);

/**
 * @route   POST /api/v1/rewards/:slug/purchase
 * @desc    Purchase a reward
 * @access  Private
 */
router.post(
  '/:slug/purchase',
  purchaseLimiter,
  param('slug').trim().notEmpty().withMessage('Slug is required'),
  rewardsController.purchaseReward
);

/**
 * @route   GET /api/v1/rewards/daily
 * @desc    Get daily reward status
 * @access  Private
 */
router.get('/daily', shopLimiter, rewardsController.getDailyRewardStatus);

/**
 * @route   POST /api/v1/rewards/daily/claim
 * @desc    Claim daily reward
 * @access  Private
 */
router.post('/daily/claim', claimLimiter, rewardsController.claimDailyReward);

/**
 * @route   POST /api/v1/rewards/redeem
 * @desc    Redeem a code
 * @access  Private
 */
router.post('/redeem', redeemLimiter, codeValidation, rewardsController.redeemCode);

module.exports = router;
