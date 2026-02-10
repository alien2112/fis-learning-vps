/**
 * Home Controller
 * Handles HTTP requests for home page data
 */

const homeService = require('../services/home.service');
const { validationResult } = require('express-validator');
const logger = require('../config/logger');

/**
 * Get home page data
 * GET /api/v1/home
 */
async function getHome(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const locale = req.locale || 'en'; // Get locale from middleware
    const recentActivitiesLimit = parseInt(req.query.limit, 10) || 10;
    const recentActivitiesDays = parseInt(req.query.days, 10) || 7;

    // Validate limits
    const safeLimit = Math.min(Math.max(recentActivitiesLimit, 1), 50);
    const safeDays = Math.min(Math.max(recentActivitiesDays, 1), 30);

    const homeData = await homeService.getHomeData(userId, {
      locale,
      recentActivitiesLimit: safeLimit,
      recentActivitiesDays: safeDays
    });

    res.json({
      success: true,
      data: homeData,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getHome
};
