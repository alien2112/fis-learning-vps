const express = require('express');
const { body, param } = require('express-validator');
const bannerController = require('../controllers/banner.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { createRateLimiter } = require('../middleware/rateLimiter.middleware');
const { localizationMiddleware } = require('../middleware/localization.middleware');

const router = express.Router();

const readLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: 'Too many banner requests, please try again later',
});

const writeLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: 'Too many banner updates, please try again later',
});

const createBannerValidators = [
  body('title')
    .notEmpty()
    .isLength({ max: 255 })
    .withMessage('Title is required and must be under 255 characters'),
  body('description')
    .optional()
    .isLength({ max: 2000 })
    .withMessage('Description must be under 2000 characters'),
  body('image_url')
    .optional()
    .isURL()
    .withMessage('Invalid image URL'),
  body('action_url')
    .optional()
    .isURL()
    .withMessage('Invalid action URL'),
  body('action_type')
    .optional()
    .isIn(['none', 'url', 'screen', 'course'])
    .withMessage('Action type must be none, url, screen, or course'),
  body('action_data')
    .optional()
    .isObject()
    .withMessage('action_data must be an object'),
  body('target_role')
    .optional()
    .isIn(['all', 'student', 'parent', 'teacher', 'admin'])
    .withMessage('Invalid target role'),
  body('is_active')
    .optional()
    .isBoolean()
    .withMessage('is_active must be a boolean'),
  body('display_order')
    .optional()
    .isInt({ min: 0 })
    .withMessage('display_order must be a non-negative integer'),
  body('starts_at')
    .optional({ nullable: true })
    .isISO8601()
    .withMessage('starts_at must be a valid ISO 8601 date'),
  body('ends_at')
    .optional({ nullable: true })
    .isISO8601()
    .withMessage('ends_at must be a valid ISO 8601 date'),
];

const updateBannerValidators = [
  param('id').isUUID().withMessage('Invalid banner ID'),
  body('title')
    .optional()
    .isLength({ max: 255 })
    .withMessage('Title must be under 255 characters'),
  body('description')
    .optional()
    .isLength({ max: 2000 })
    .withMessage('Description must be under 2000 characters'),
  body('image_url')
    .optional({ nullable: true })
    .isURL()
    .withMessage('Invalid image URL'),
  body('action_url')
    .optional({ nullable: true })
    .isURL()
    .withMessage('Invalid action URL'),
  body('action_type')
    .optional()
    .isIn(['none', 'url', 'screen', 'course'])
    .withMessage('Action type must be none, url, screen, or course'),
  body('target_role')
    .optional()
    .isIn(['all', 'student', 'parent', 'teacher', 'admin'])
    .withMessage('Invalid target role'),
  body('is_active')
    .optional()
    .isBoolean()
    .withMessage('is_active must be a boolean'),
  body('display_order')
    .optional()
    .isInt({ min: 0 })
    .withMessage('display_order must be a non-negative integer'),
  body('starts_at')
    .optional({ nullable: true })
    .isISO8601()
    .withMessage('starts_at must be a valid ISO 8601 date'),
  body('ends_at')
    .optional({ nullable: true })
    .isISO8601()
    .withMessage('ends_at must be a valid ISO 8601 date'),
];

// All routes require authentication
router.use(authenticate);

/**
 * @route   GET /api/v1/banners
 * @desc    Get active banners for user's role
 * @access  Private
 */
router.get('/', localizationMiddleware, readLimiter, bannerController.getBanners);

/**
 * @route   POST /api/v1/banners
 * @desc    Create a new banner (admin only)
 * @access  Private (Admin)
 */
router.post('/', writeLimiter, createBannerValidators, bannerController.createBanner);

/**
 * @route   PATCH /api/v1/banners/:id
 * @desc    Update a banner (admin only)
 * @access  Private (Admin)
 */
router.patch('/:id', writeLimiter, updateBannerValidators, bannerController.updateBanner);

/**
 * @route   DELETE /api/v1/banners/:id
 * @desc    Delete a banner (admin only)
 * @access  Private (Admin)
 */
router.delete('/:id', writeLimiter, [
  param('id').isUUID().withMessage('Invalid banner ID')
], bannerController.deleteBanner);

module.exports = router;
