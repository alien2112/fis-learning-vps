/**
 * Analytics Controller
 * Handles HTTP requests for analytics and reporting
 */

const analyticsService = require('../services/analytics.service');
const { validationResult } = require('express-validator');
const logger = require('../config/logger');

/**
 * Get analytics overview
 * GET /api/v1/analytics/overview
 */
async function getOverview(req, res, next) {
  try {
    const userId = req.user.id;
    const overview = await analyticsService.getOverview(userId);

    res.json({
      success: true,
      data: overview,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get progress analytics
 * GET /api/v1/analytics/progress
 */
async function getProgress(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { period = '30d' } = req.query;

    const progress = await analyticsService.getProgress(userId, { period });

    res.json({
      success: true,
      data: progress,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get performance analytics
 * GET /api/v1/analytics/performance
 */
async function getPerformance(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { period = '30d' } = req.query;

    const performance = await analyticsService.getPerformance(userId, { period });

    res.json({
      success: true,
      data: performance,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get study time analytics
 * GET /api/v1/analytics/study-time
 */
async function getStudyTime(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { period = '30d' } = req.query;

    const studyTime = await analyticsService.getStudyTime(userId, { period });

    res.json({
      success: true,
      data: studyTime,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get achievement analytics
 * GET /api/v1/analytics/achievements
 */
async function getAchievements(req, res, next) {
  try {
    const userId = req.user.id;
    const achievements = await analyticsService.getAchievements(userId);

    res.json({
      success: true,
      data: achievements,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get comprehensive analytics report
 * GET /api/v1/analytics/report
 */
async function getReport(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { period = '30d' } = req.query;

    // Fetch all analytics in parallel
    const [overview, progress, performance, studyTime, achievements] = await Promise.all([
      analyticsService.getOverview(userId),
      analyticsService.getProgress(userId, { period }),
      analyticsService.getPerformance(userId, { period }),
      analyticsService.getStudyTime(userId, { period }),
      analyticsService.getAchievements(userId),
    ]);

    res.json({
      success: true,
      data: {
        generated_at: new Date().toISOString(),
        period,
        overview,
        progress,
        performance,
        study_time: studyTime,
        achievements,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get recent activity timeline
 * GET /api/v1/analytics/activity
 */
async function getRecentActivity(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const days = parseInt(req.query.days, 10) || 7;
    const limit = parseInt(req.query.limit, 10) || 50;

    // Validate days and limit
    const safeDays = Math.min(Math.max(days, 1), 90);
    const safeLimit = Math.min(Math.max(limit, 1), 100);

    const activity = await analyticsService.getRecentActivity(userId, {
      days: safeDays,
      limit: safeLimit
    });

    res.json({
      success: true,
      data: activity,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getOverview,
  getProgress,
  getPerformance,
  getStudyTime,
  getAchievements,
  getRecentActivity,
  getReport,
};
