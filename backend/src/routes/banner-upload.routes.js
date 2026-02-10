const express = require('express');
const multer = require('multer');
const { body } = require('express-validator');
const bannerController = require('../controllers/banner.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');
const { createRateLimiter } = require('../middleware/rateLimiter.middleware');
const storageService = require('../services/storage.service');
const logger = require('../config/logger');

const router = express.Router();

// Debug: Log when routes are loaded
logger.info('🚀 Banner upload routes loaded successfully');

// Debug route to test if upload routes are working
router.get('/test', (req, res) => {
  res.json({ 
    success: true, 
    message: 'Banner upload routes are working',
    timestamp: new Date().toISOString()
  });
});

// Configure multer for memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    // Allow only image files
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

// Temporarily disable rate limiter for testing
const uploadLimiter = (req, res, next) => next();

/**
 * @route   POST /api/v1/banners/upload
 * @desc    Upload banner image and create banner
 * @access  Private (Admin only)
 */
router.post('/upload', 
  authenticate, 
  requireRole('admin'), 
  uploadLimiter,
  upload.single('image'),
  [
    body('title')
      .notEmpty()
      .isLength({ max: 255 })
      .withMessage('Title is required and must be under 255 characters'),
    body('description')
      .optional()
      .isLength({ max: 2000 })
      .withMessage('Description must be under 2000 characters'),
    body('action_url')
      .optional()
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
    body('display_order')
      .optional()
      .isInt({ min: 0 })
      .withMessage('display_order must be a non-negative integer'),
  ],
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ 
          success: false, 
          message: 'Image file is required' 
        });
      }

      // Upload image to banner storage
      const uploadResult = await storageService.uploadBanner(
        req.user.id, // Use actual user ID
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype
      );

      // Create banner with uploaded image URL
      const bannerData = {
        title: req.body.title,
        description: req.body.description || '',
        image_url: uploadResult.url,
        action_url: req.body.action_url || '',
        action_type: req.body.action_type || 'none',
        action_data: req.body.action_data ? JSON.parse(req.body.action_data) : {},
        target_role: req.body.target_role || 'all',
        is_active: req.body.is_active !== 'false', // Default to true
        display_order: parseInt(req.body.display_order) || 0,
        starts_at: req.body.starts_at || null,
        ends_at: req.body.ends_at || null,
      };

      const banner = await bannerController.createBanner({
        user: { id: req.user.id },
        body: bannerData
      });

      res.status(201).json({
        success: true,
        message: 'Banner uploaded and created successfully',
        data: {
          banner: banner.data,
          upload: uploadResult
        }
      });

    } catch (error) {
      logger.error('Banner upload error:', error);
      next(error);
    }
  }
);

// Debug route to test if upload routes are working
router.get('/test', (req, res) => {
  res.json({ 
    success: true, 
    message: 'Banner upload routes are working',
    timestamp: new Date().toISOString()
  });
});

/**
 * @route   POST /api/v1/banners/upload-only
 * @desc    Upload banner image only (returns URL)
 * @access  Private (Admin only)
 */
router.post('/upload-only',
  (req, res, next) => {
    console.log('🔥 DEBUG: Upload route hit!');
    next();
  },
  authenticate,
  requireRole('admin'),
  uploadLimiter,
  upload.single('image'),
  async (req, res, next) => {
    try {
      console.log('🔥 DEBUG: Upload handler reached!');
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'Image file is required'
        });
      }

      // Upload image to banner storage
      const uploadResult = await storageService.uploadBanner(
        req.user.id,
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype
      );

      res.json({
        success: true,
        message: 'Image uploaded successfully',
        data: uploadResult
      });

    } catch (error) {
      logger.error('Banner image upload error:', error);
      next(error);
    }
  }
);

module.exports = router;
