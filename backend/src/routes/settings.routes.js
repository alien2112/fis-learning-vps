/**
 * Settings Routes
 * RESTful API routes for user settings management
 */

const express = require('express');
const { body, param } = require('express-validator');
const router = express.Router();

const settingsController = require('../controllers/settings.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { createRateLimiter } = require('../middleware/rateLimiter.middleware');
const { localizationMiddleware } = require('../middleware/localization.middleware');

// Rate limiters
const readLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: 'Too many settings requests, please try again later',
});

const writeLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: 'Too many settings updates, please try again later',
});

const sensitiveOpLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  message: 'Too many sensitive operations, please try again later',
});

// Validation schemas
const settingsValidators = [
  // Display
  body('theme')
    .optional()
    .isIn(['light', 'dark', 'system'])
    .withMessage('Invalid theme'),
  body('accent_color')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage('Invalid accent color'),
  body('font_size')
    .optional()
    .isIn(['small', 'medium', 'large'])
    .withMessage('Invalid font size'),
  body('compact_mode')
    .optional()
    .isBoolean()
    .withMessage('compact_mode must be boolean'),
  body('animations_enabled')
    .optional()
    .isBoolean()
    .withMessage('animations_enabled must be boolean'),
  body('high_contrast')
    .optional()
    .isBoolean()
    .withMessage('high_contrast must be boolean'),

  // Localization
  body('language')
    .optional()
    .isLength({ min: 2, max: 10 })
    .withMessage('Invalid language code'),
  body('date_format')
    .optional()
    .isIn(['MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD'])
    .withMessage('Invalid date format'),
  body('time_format')
    .optional()
    .isIn(['12h', '24h'])
    .withMessage('Invalid time format'),
  body('timezone')
    .optional()
    .isLength({ max: 50 })
    .withMessage('Invalid timezone'),
  body('first_day_of_week')
    .optional()
    .isInt({ min: 0, max: 6 })
    .withMessage('first_day_of_week must be 0-6'),

  // Study
  body('default_study_duration')
    .optional()
    .isInt({ min: 5, max: 240 })
    .withMessage('default_study_duration must be 5-240 minutes'),
  body('break_duration')
    .optional()
    .isInt({ min: 1, max: 60 })
    .withMessage('break_duration must be 1-60 minutes'),
  body('daily_study_goal')
    .optional()
    .isInt({ min: 15, max: 720 })
    .withMessage('daily_study_goal must be 15-720 minutes'),
  body('preferred_study_time')
    .optional()
    .isIn(['morning', 'afternoon', 'evening', 'night'])
    .withMessage('Invalid preferred study time'),
  body('auto_schedule_tasks')
    .optional()
    .isBoolean()
    .withMessage('auto_schedule_tasks must be boolean'),
  body('show_study_tips')
    .optional()
    .isBoolean()
    .withMessage('show_study_tips must be boolean'),
  body('focus_mode_enabled')
    .optional()
    .isBoolean()
    .withMessage('focus_mode_enabled must be boolean'),

  // Quiz
  body('default_quiz_difficulty')
    .optional()
    .isIn(['easy', 'medium', 'hard'])
    .withMessage('Invalid quiz difficulty'),
  body('show_correct_answers')
    .optional()
    .isBoolean()
    .withMessage('show_correct_answers must be boolean'),
  body('enable_quiz_timer')
    .optional()
    .isBoolean()
    .withMessage('enable_quiz_timer must be boolean'),
  body('shuffle_questions')
    .optional()
    .isBoolean()
    .withMessage('shuffle_questions must be boolean'),
  body('shuffle_options')
    .optional()
    .isBoolean()
    .withMessage('shuffle_options must be boolean'),

  // AI
  body('ai_explanation_level')
    .optional()
    .isIn(['simple', 'detailed', 'expert'])
    .withMessage('Invalid AI explanation level'),
  body('ai_response_language')
    .optional()
    .isLength({ min: 2, max: 10 })
    .withMessage('Invalid AI response language'),
  body('ai_auto_suggestions')
    .optional()
    .isBoolean()
    .withMessage('ai_auto_suggestions must be boolean'),
  body('ai_voice_enabled')
    .optional()
    .isBoolean()
    .withMessage('ai_voice_enabled must be boolean'),

  // Privacy
  body('profile_visibility')
    .optional()
    .isIn(['public', 'friends', 'private'])
    .withMessage('Invalid profile visibility'),
  body('show_on_leaderboard')
    .optional()
    .isBoolean()
    .withMessage('show_on_leaderboard must be boolean'),
  body('share_achievements')
    .optional()
    .isBoolean()
    .withMessage('share_achievements must be boolean'),
  body('allow_parent_view')
    .optional()
    .isBoolean()
    .withMessage('allow_parent_view must be boolean'),
  body('anonymous_mode')
    .optional()
    .isBoolean()
    .withMessage('anonymous_mode must be boolean'),

  // Data
  body('auto_save_enabled')
    .optional()
    .isBoolean()
    .withMessage('auto_save_enabled must be boolean'),
  body('offline_mode_enabled')
    .optional()
    .isBoolean()
    .withMessage('offline_mode_enabled must be boolean'),
  body('data_sync_wifi_only')
    .optional()
    .isBoolean()
    .withMessage('data_sync_wifi_only must be boolean'),
  body('cache_materials')
    .optional()
    .isBoolean()
    .withMessage('cache_materials must be boolean'),

  // Accessibility
  body('screen_reader_optimized')
    .optional()
    .isBoolean()
    .withMessage('screen_reader_optimized must be boolean'),
  body('reduced_motion')
    .optional()
    .isBoolean()
    .withMessage('reduced_motion must be boolean'),
  body('keyboard_navigation')
    .optional()
    .isBoolean()
    .withMessage('keyboard_navigation must be boolean'),
  body('text_to_speech_enabled')
    .optional()
    .isBoolean()
    .withMessage('text_to_speech_enabled must be boolean'),
  body('dyslexia_friendly_font')
    .optional()
    .isBoolean()
    .withMessage('dyslexia_friendly_font must be boolean'),

  // Custom
  body('custom_settings')
    .optional()
    .isObject()
    .withMessage('custom_settings must be an object'),
];

const privacyConsentValidators = [
  body('analytics_consent')
    .optional()
    .isBoolean()
    .withMessage('analytics_consent must be boolean'),
  body('marketing_consent')
    .optional()
    .isBoolean()
    .withMessage('marketing_consent must be boolean'),
  body('data_sharing_consent')
    .optional()
    .isBoolean()
    .withMessage('data_sharing_consent must be boolean'),
  body('third_party_consent')
    .optional()
    .isBoolean()
    .withMessage('third_party_consent must be boolean'),
  body('gdpr_consent')
    .optional()
    .isBoolean()
    .withMessage('gdpr_consent must be boolean'),
  body('essential_cookies')
    .optional()
    .isBoolean()
    .withMessage('essential_cookies must be boolean'),
  body('performance_cookies')
    .optional()
    .isBoolean()
    .withMessage('performance_cookies must be boolean'),
  body('functional_cookies')
    .optional()
    .isBoolean()
    .withMessage('functional_cookies must be boolean'),
  body('targeting_cookies')
    .optional()
    .isBoolean()
    .withMessage('targeting_cookies must be boolean'),
  body('data_retention_days')
    .optional()
    .isInt({ min: 30, max: 730 })
    .withMessage('data_retention_days must be between 30 and 730'),
];

const deviceValidators = [
  body('device_id')
    .notEmpty()
    .isLength({ max: 255 })
    .withMessage('device_id is required'),
  body('device_name')
    .optional()
    .isLength({ max: 100 })
    .withMessage('device_name must be under 100 characters'),
  body('device_type')
    .optional()
    .isIn(['mobile', 'tablet', 'desktop', 'other'])
    .withMessage('Invalid device type'),
  body('platform')
    .optional()
    .isIn(['ios', 'android', 'web', 'windows', 'macos', 'linux'])
    .withMessage('Invalid platform'),
  body('browser')
    .optional()
    .isLength({ max: 50 })
    .withMessage('browser must be under 50 characters'),
  body('os_version')
    .optional()
    .isLength({ max: 50 })
    .withMessage('os_version must be under 50 characters'),
  body('app_version')
    .optional()
    .isLength({ max: 20 })
    .withMessage('app_version must be under 20 characters'),
  body('push_token')
    .optional()
    .isLength({ max: 500 })
    .withMessage('push_token too long'),
  body('push_token_type')
    .optional()
    .isIn(['fcm', 'apns', 'web'])
    .withMessage('Invalid push token type'),
];

// =====================================================
// ROUTES
// =====================================================

// All routes require authentication
router.use(authenticate);

/**
 * @route   GET /api/v1/settings
 * @desc    Get user settings
 * @access  Private
 */
router.get('/', localizationMiddleware, readLimiter, settingsController.getSettings);

/**
 * @route   PUT /api/v1/settings
 * @desc    Update user settings
 * @access  Private
 */
router.put('/', writeLimiter, settingsValidators, settingsController.updateSettings);

/**
 * @route   POST /api/v1/settings/reset
 * @desc    Reset settings to defaults
 * @access  Private
 */
router.post('/reset', writeLimiter, settingsController.resetSettings);

/**
 * @route   GET /api/v1/settings/privacy
 * @desc    Get privacy consent settings
 * @access  Private
 */
router.get('/privacy', localizationMiddleware, readLimiter, settingsController.getPrivacyConsent);

/**
 * @route   PUT /api/v1/settings/privacy
 * @desc    Update privacy consent
 * @access  Private
 */
router.put(
  '/privacy',
  writeLimiter,
  privacyConsentValidators,
  settingsController.updatePrivacyConsent
);

/**
 * @route   GET /api/v1/settings/devices
 * @desc    Get user devices
 * @access  Private
 */
router.get('/devices', localizationMiddleware, readLimiter, settingsController.getDevices);

/**
 * @route   POST /api/v1/settings/devices
 * @desc    Register a device
 * @access  Private
 */
router.post('/devices', writeLimiter, deviceValidators, settingsController.registerDevice);

/**
 * @route   DELETE /api/v1/settings/devices/:id
 * @desc    Remove a device
 * @access  Private
 */
router.delete(
  '/devices/:id',
  writeLimiter,
  param('id').isUUID().withMessage('Invalid device ID'),
  settingsController.removeDevice
);

/**
 * @route   GET /api/v1/settings/export
 * @desc    Export user data (GDPR)
 * @access  Private
 */
router.get('/export', localizationMiddleware, sensitiveOpLimiter, settingsController.exportUserData);

/**
 * @route   POST /api/v1/settings/delete-request
 * @desc    Request data deletion (GDPR)
 * @access  Private
 */
router.post('/delete-request', sensitiveOpLimiter, settingsController.requestDataDeletion);

module.exports = router;
