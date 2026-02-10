const express = require('express');
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { localizationMiddleware } = require('../middleware/localization.middleware');

const router = express.Router();

// =============================================================================
// AUTH RATE LIMITERS - Prevent brute force and abuse (2026-02-07)
// DISABLED for development - set DISABLE_RATE_LIMITING=false to enable
// =============================================================================
const createAuthLimiter = (max, windowMs, message) => {
  if (process.env.DISABLE_RATE_LIMITING === 'true') {
    return (req, res, next) => next(); // Pass-through middleware
  }
  
  return rateLimit({
    windowMs,
    max,
    message,
    standardHeaders: true,
    legacyHeaders: false,
  });
};

const loginLimiter = createAuthLimiter(
  10, // 15 minutes
  15 * 60 * 1000,
  { success: false, error: 'Too many login attempts, please try again later.', code: 'RATE_LIMIT_EXCEEDED' }
);

const registerLimiter = createAuthLimiter(
  5, // 1 hour  
  60 * 60 * 1000,
  { success: false, error: 'Too many registration attempts, please try again later.', code: 'RATE_LIMIT_EXCEEDED' }
);

const forgotPasswordLimiter = createAuthLimiter(
  3, // 1 hour
  60 * 60 * 1000,
  { success: false, error: 'Too many password reset requests, please try again later.', code: 'RATE_LIMIT_EXCEEDED' }
);

const resetPasswordLimiter = createAuthLimiter(
  5, // 1 hour
  60 * 60 * 1000,
  { success: false, error: 'Too many reset attempts, please try again later.', code: 'RATE_LIMIT_EXCEEDED' }
);

const refreshLimiter = createAuthLimiter(
  30, // 15 minutes
  15 * 60 * 1000,
  { success: false, error: 'Too many refresh attempts, please try again later.', code: 'RATE_LIMIT_EXCEEDED' }
);

/**
 * @route   POST /api/v1/auth/register
 * @desc    Register a new user
 * @access  Public
 */
router.post('/register', registerLimiter, [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters')
    .matches(/^[a-zA-Z0-9]+$/)
    .withMessage('Password can only contain letters and numbers'),
  body('name')
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage('Name must be between 2 and 255 characters')
    .notEmpty()
    .withMessage('Name is required'),
  body('username')
    .optional()
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage('Username must be between 3 and 50 characters')
    .matches(/^[a-zA-Z0-9_.]+$/)
    .withMessage('Username can only contain letters, numbers, underscores, and dots'),
  body('role')
    .optional()
    .isIn(['student', 'teacher', 'parent', 'admin'])
    .withMessage('Role must be student, teacher, parent, or admin'),
  body('phone')
    .optional()
    .trim()
    .isMobilePhone()
    .withMessage('Please provide a valid phone number'),
  body('education_type')
    .optional()
    .isIn(['high', 'college'])
    .withMessage('Education type must be high or college'),
  body('grade')
    .optional()
    .isInt({ min: 1, max: 8 })
    .withMessage('Grade must be between 1 and 8'),
  body('school')
    .optional()
    .trim()
    .isLength({ max: 255 })
    .withMessage('School name must be at most 255 characters')
], authController.register);

/**
 * @route   POST /api/v1/auth/admin-login
 * @desc    Admin login (bypass database for testing)
 * @access  Public
 */
router.post('/admin-login', loginLimiter, [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email is required'),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
], authController.adminLogin);

/**
 * @route   POST /api/v1/auth/login
 * @desc    Login user (with optional device registration)
 * @access  Public
 */
router.post('/login', loginLimiter, [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  // Optional device fields for FCM registration
  body('device_id')
    .optional()
    .isLength({ max: 255 })
    .withMessage('device_id must be under 255 characters'),
  body('platform')
    .optional()
    .isIn(['ios', 'android', 'web'])
    .withMessage('Platform must be ios, android, or web'),
  body('push_token')
    .optional()
    .isLength({ max: 500 })
    .withMessage('push_token too long'),
  body('device_name')
    .optional()
    .isLength({ max: 100 })
    .withMessage('device_name must be under 100 characters'),
], authController.login);

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Logout user
 * @access  Private
 */
router.post('/logout', authenticate, authController.logout);

/**
 * @route   GET /api/v1/auth/me
 * @desc    Get current user
 * @access  Private
 * @query   language=en|ar - Language preference
 */
router.get('/me', localizationMiddleware, authenticate, authController.me);

/**
 * @route   POST /api/v1/auth/refresh
 * @desc    Refresh access token
 * @access  Public
 */
router.post('/refresh', refreshLimiter, [
  body('refresh_token')
    .notEmpty()
    .withMessage('Refresh token is required')
], authController.refresh);

/**
 * @route   POST /api/v1/auth/forgot-password
 * @desc    Request password reset
 * @access  Public
 */
router.post('/forgot-password', forgotPasswordLimiter, [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email')
], authController.forgotPassword);

/**
 * @route   POST /api/v1/auth/reset-password
 * @desc    Reset password with token
 * @access  Public
 */
router.post('/reset-password', resetPasswordLimiter, [
  body('token')
    .notEmpty()
    .withMessage('Reset token is required'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters')
    .matches(/^[a-zA-Z0-9]+$/)
    .withMessage('Password can only contain letters and numbers')
], authController.resetPassword);

/**
 * @route   PUT /api/v1/auth/password
 * @desc    Update password (authenticated)
 * @access  Private
 */
router.put('/password', authenticate, [
  body('current_password')
    .notEmpty()
    .withMessage('Current password is required'),
  body('new_password')
    .isLength({ min: 6 })
    .withMessage('New password must be at least 6 characters')
    .matches(/^[a-zA-Z0-9]+$/)
    .withMessage('Password can only contain letters and numbers')
], authController.updatePassword);

/**
 * @route   GET /api/v1/auth/google
 * @desc    Initiate Google OAuth
 * @access  Public
 */
router.get('/google', authController.googleAuth);

/**
 * @route   POST /api/v1/auth/google/callback
 * @desc    Exchange Google ID token for session (Flutter / mobile)
 * @access  Public
 */
router.post('/google/callback', loginLimiter, [
  body('id_token')
    .notEmpty()
    .withMessage('Google ID token is required'),
  body('access_token')
    .optional()
], authController.googleCallback);

module.exports = router;



























