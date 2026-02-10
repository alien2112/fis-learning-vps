/**
 * Student Pages Controller
 * Handles HTTP requests for student pages: points, streak, badges
 */

const studentPagesService = require('../services/studentPages.service');
const { validationResult } = require('express-validator');
const logger = require('../config/logger');

/**
 * Get points page data
 * GET /api/v1/student/points
 */
async function getPointsPage(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const locale = req.locale || 'en';
    const historyLimit = parseInt(req.query.limit, 10) || 50;
    const historyPage = parseInt(req.query.page, 10) || 1;

    // Validate limits
    const safeLimit = Math.min(Math.max(historyLimit, 1), 100);
    const safePage = Math.max(historyPage, 1);

    const pointsData = await studentPagesService.getPointsPageData(userId, {
      locale,
      historyLimit: safeLimit,
      historyPage: safePage
    });

    res.json({
      success: true,
      data: pointsData,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get streak page data
 * GET /api/v1/student/streak
 */
async function getStreakPage(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const locale = req.locale || 'en';
    const days = parseInt(req.query.days, 10) || 30;

    // Validate days
    const safeDays = Math.min(Math.max(days, 7), 365);

    const streakData = await studentPagesService.getStreakPageData(userId, {
      locale,
      days: safeDays
    });

    res.json({
      success: true,
      data: streakData,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get badges page data
 * GET /api/v1/student/badges
 */
async function getBadgesPage(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const locale = req.locale || 'en';
    const category = req.query.category || null;

    const badgesData = await studentPagesService.getBadgesPageData(userId, {
      locale,
      category
    });

    res.json({
      success: true,
      data: badgesData,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getPointsPage,
  getStreakPage,
  getBadgesPage
};
