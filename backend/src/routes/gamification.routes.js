const express = require('express');
const { body } = require('express-validator');
const gamificationController = require('../controllers/gamification.controller');
const gamificationLocalizationService = require('../services/gamificationLocalization.service');
const { authenticate } = require('../middleware/auth.middleware');
const logger = require('../config/logger');

const router = express.Router();

/**
 * @route   GET /api/v1/gamification/achievements
 * @desc    Get achievements with language support
 * @access  Public
 * @query   language=en|ar - Language preference
 * @query   category - Filter by category
 * @query   limit - Limit results (default: 50)
 */
router.get('/achievements', async (req, res, next) => {
  try {
    const { language = 'en', category, limit } = req.query;
    
    // Validate language
    const supportedLanguages = ['en', 'ar'];
    const validatedLanguage = supportedLanguages.includes(language) ? language : 'en';
    
    const achievements = await gamificationLocalizationService.getLocalizedAchievements(validatedLanguage, {
      category,
      limit: parseInt(limit) || 50
    });
    
    res.json({ 
      success: true, 
      language: validatedLanguage,
      achievements 
    });
  } catch (error) {
    logger.error('Get achievements error:', error);
    next(error);
  }
});

/**
 * @route   GET /api/v1/gamification/badges
 * @desc    Get badges with language support
 * @access  Public
 * @query   language=en|ar - Language preference
 * @query   category - Filter by category
 * @query   tier - Filter by tier
 * @query   limit - Limit results (default: 50)
 */
router.get('/badges', async (req, res, next) => {
  try {
    const { language = 'en', category, tier, limit } = req.query;
    
    // Validate language
    const supportedLanguages = ['en', 'ar'];
    const validatedLanguage = supportedLanguages.includes(language) ? language : 'en';
    
    const badges = await gamificationLocalizationService.getLocalizedBadges(validatedLanguage, {
      category,
      tier,
      limit: parseInt(limit) || 50
    });
    
    res.json({ 
      success: true, 
      language: validatedLanguage,
      badges 
    });
  } catch (error) {
    logger.error('Get badges error:', error);
    next(error);
  }
});

/**
 * @route   GET /api/v1/gamification/user/achievements
 * @desc    Get user's achievements with language support
 * @access  Private
 * @query   language=en|ar - Language preference
 * @query   limit - Limit results (default: 100)
 */
router.get('/user/achievements', authenticate, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { language = 'en', limit } = req.query;
    
    // Validate language
    const supportedLanguages = ['en', 'ar'];
    const validatedLanguage = supportedLanguages.includes(language) ? language : 'en';
    
    const achievements = await gamificationLocalizationService.getLocalizedUserAchievements(
      userId, 
      validatedLanguage, 
      parseInt(limit) || 100
    );
    
    res.json({ 
      success: true, 
      language: validatedLanguage,
      achievements 
    });
  } catch (error) {
    logger.error('Get user achievements error:', error);
    next(error);
  }
});

/**
 * @route   GET /api/v1/gamification/user/badges
 * @desc    Get user's badges with language support
 * @access  Private
 * @query   language=en|ar - Language preference
 * @query   category - Filter by category
 * @query   earnedOnly - Show only earned badges (true/false)
 * @query   limit - Limit results (default: 50)
 */
router.get('/user/badges', authenticate, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { language = 'en', category, earnedOnly, limit } = req.query;
    
    // Validate language
    const supportedLanguages = ['en', 'ar'];
    const validatedLanguage = supportedLanguages.includes(language) ? language : 'en';
    
    const badges = await gamificationLocalizationService.getLocalizedUserBadges(userId, validatedLanguage, {
      category,
      earnedOnly: earnedOnly === 'true',
      limit: parseInt(limit) || 50
    });
    
    res.json({ 
      success: true, 
      language: validatedLanguage,
      badges 
    });
  } catch (error) {
    logger.error('Get user badges error:', error);
    next(error);
  }
});

/**
 * @route   GET /api/v1/gamification/summary
 * @desc    Get complete gamification summary
 * @access  Private
 */
router.get('/summary', authenticate, gamificationController.getSummary);

/**
 * @route   GET /api/v1/gamification/balance
 * @desc    Get user's point balance and level
 * @access  Private
 */
router.get('/balance', authenticate, gamificationController.getBalance);

/**
 * @route   GET /api/v1/gamification/points/history
 * @desc    Get user's point transaction history
 * @access  Private
 */
router.get('/points/history', authenticate, gamificationController.getPointsHistory);

/**
 * @route   GET /api/v1/gamification/streak
 * @desc    Get user's streak information
 * @access  Private
 */
router.get('/streak', authenticate, gamificationController.getStreak);

/**
 * @route   POST /api/v1/gamification/streak/update
 * @desc    Update user's streak (daily login)
 * @access  Private
 */
router.post('/streak/update', authenticate, gamificationController.updateStreak);

/**
 * @route   GET /api/v1/gamification/achievements
 * @desc    Get all available achievements
 * @access  Private
 */
router.get('/achievements', authenticate, gamificationController.getAchievements);

/**
 * @route   GET /api/v1/gamification/achievements/user
 * @desc    Get user's unlocked achievements
 * @access  Private
 */
router.get('/achievements/user', authenticate, gamificationController.getUserAchievements);

/**
 * @route   POST /api/v1/gamification/achievements/check
 * @desc    Check and unlock new achievements
 * @access  Private
 */
router.post('/achievements/check', authenticate, gamificationController.checkAchievements);

/**
 * @route   GET /api/v1/gamification/leaderboard
 * @desc    Get leaderboard
 * @access  Private
 */
router.get('/leaderboard', authenticate, gamificationController.getLeaderboard);

/**
 * @route   GET /api/v1/gamification/rank
 * @desc    Get user's rank on leaderboard
 * @access  Private
 */
router.get('/rank', authenticate, gamificationController.getUserRank);

/**
 * @route   POST /api/v1/gamification/daily-bonus
 * @desc    Award daily login bonus
 * @access  Private
 */
router.post('/daily-bonus', authenticate, gamificationController.awardDailyBonus);

/**
 * @route   POST /api/v1/gamification/points
 * @desc    Manually add/deduct points (admin only)
 * @access  Private (Admin)
 */
router.post('/points', authenticate, [
  body('userId')
    .isUUID()
    .withMessage('Invalid user ID'),
  body('transactionType')
    .isIn([
      'quiz_completed',
      'daily_login',
      'streak_bonus',
      'task_completed',
      'course_completed',
      'achievement_unlocked',
      'referral_bonus',
      'manual_adjustment'
    ])
    .withMessage('Invalid transaction type'),
  body('points')
    .isInt()
    .withMessage('Points must be an integer'),
  body('description')
    .optional()
    .trim(),
  body('referenceType')
    .optional()
    .trim(),
  body('referenceId')
    .optional()
    .isUUID()
    .withMessage('Invalid reference ID'),
  body('metadata')
    .optional()
], gamificationController.addPoints);

// ==========================================
// BADGES ROUTES
// ==========================================

/**
 * @route   GET /api/v1/gamification/badges
 * @desc    Get all available badges
 * @access  Private
 */
router.get('/badges', authenticate, gamificationController.getBadges);

/**
 * @route   GET /api/v1/gamification/badges/user
 * @desc    Get user's badges (earned and in-progress)
 * @access  Private
 */
router.get('/badges/user', authenticate, gamificationController.getUserBadges);

// ==========================================
// ENHANCED STREAK ROUTES
// ==========================================

/**
 * @route   GET /api/v1/gamification/streak/detailed
 * @desc    Get detailed streak with weekly view and milestones
 * @access  Private
 */
router.get('/streak/detailed', authenticate, gamificationController.getDetailedStreak);

/**
 * @route   GET /api/v1/gamification/streak/weekly
 * @desc    Get weekly activity data
 * @access  Private
 */
router.get('/streak/weekly', authenticate, gamificationController.getWeeklyActivity);

/**
 * @route   GET /api/v1/gamification/streak/milestones
 * @desc    Get streak milestones
 * @access  Private
 */
router.get('/streak/milestones', authenticate, gamificationController.getStreakMilestones);

// ==========================================
// ENHANCED LEVEL & POINTS ROUTES
// ==========================================

/**
 * @route   GET /api/v1/gamification/level
 * @desc    Get detailed level and points information (for Summaries & Level screen)
 * @access  Private
 */
router.get('/level', authenticate, gamificationController.getLevelDetails);

/**
 * @route   GET /api/v1/gamification/points/breakdown
 * @desc    Get points breakdown by category
 * @access  Private
 */
router.get('/points/breakdown', authenticate, gamificationController.getPointsBreakdown);

/**
 * @route   GET /api/v1/gamification/activity/recent
 * @desc    Get recent activity
 * @access  Private
 */
router.get('/activity/recent', authenticate, gamificationController.getRecentActivity);

module.exports = router;
