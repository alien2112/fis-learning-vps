/**
 * Plan Screen Controller
 * Handles the consolidated plan screen endpoint
 */

const planScreenService = require('../services/planScreen.service');
const logger = require('../config/logger');

/**
 * Get consolidated plan screen data
 * @route GET /api/v1/plan-screen
 */
async function getPlanScreenData(req, res, next) {
  try {
    const userId = req.user.id;
    const { 
      locale = req.user.locale || 'en',
      upcomingDays = 30,
      tasksLimit = 50
    } = req.query;

    logger.info('Fetching plan screen data', { userId, locale, upcomingDays });

    const data = await planScreenService.getPlanScreenData(userId, {
      locale,
      upcomingDays: parseInt(upcomingDays, 10) || 30,
      tasksLimit: parseInt(tasksLimit, 10) || 50
    });

    res.json({
      success: true,
      data
    });
  } catch (error) {
    logger.error('Plan screen controller error:', error);
    next(error);
  }
}

/**
 * Invalidate plan screen cache
 * @route POST /api/v1/plan-screen/invalidate-cache
 */
async function invalidateCache(req, res, next) {
  try {
    const userId = req.user.id;
    const { date } = req.body;

    await planScreenService.invalidateCache(userId, date);

    res.json({
      success: true,
      message: 'Plan screen cache invalidated successfully'
    });
  } catch (error) {
    logger.error('Invalidate cache error:', error);
    next(error);
  }
}

module.exports = {
  getPlanScreenData,
  invalidateCache
};
