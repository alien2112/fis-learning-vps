/**
 * Rewards Controller
 * Handles HTTP requests for shop, rewards, and points management with localization support
 */

const rewardsService = require('../services/rewards.service');
const { validationResult } = require('express-validator');
const logger = require('../config/logger');

/**
 * Get reward categories
 * GET /api/v1/rewards/categories
 */
async function getCategories(req, res, next) {
  try {
    const locale = req.locale || 'en';
    const categories = await rewardsService.getCategories(locale);

    res.json({
      success: true,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get rewards (shop items)
 * GET /api/v1/rewards
 */
async function getRewards(req, res, next) {
  try {
    const {
      category,
      type,
      rarity,
      featured,
      minPoints,
      maxPoints,
      page,
      limit,
      sortBy,
      sortOrder,
    } = req.query;

    const locale = req.locale || 'en';

    const result = await rewardsService.getRewards({
      locale, // Pass locale to service
      categorySlug: category,
      type,
      rarity,
      featured: featured === 'true',
      minPoints: minPoints ? parseInt(minPoints) : undefined,
      maxPoints: maxPoints ? parseInt(maxPoints) : undefined,
      page: parseInt(page) || 1,
      limit: parseInt(limit) || 20,
      sortBy,
      sortOrder,
    });

    res.json({
      success: true,
      data: result.rewards,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get featured rewards
 * GET /api/v1/rewards/featured
 */
async function getFeaturedRewards(req, res, next) {
  try {
    const { limit } = req.query;
    const locale = req.locale || 'en';

    const rewards = await rewardsService.getFeaturedRewards({
      limit: parseInt(limit) || 6,
      locale,
    });

    res.json({
      success: true,
      data: rewards,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get reward by slug
 * GET /api/v1/rewards/:slug
 */
async function getRewardBySlug(req, res, next) {
  try {
    const { slug } = req.params;
    const userId = req.user?.id;
    const locale = req.locale || 'en';

    const reward = await rewardsService.getRewardBySlug(slug, { userId, locale });

    res.json({
      success: true,
      data: reward,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get user's points balance
 * GET /api/v1/rewards/points/balance
 */
async function getPointsBalance(req, res, next) {
  try {
    const userId = req.user.id;
    const balance = await rewardsService.getPointsBalance(userId);

    res.json({
      success: true,
      data: { balance },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get points transaction history
 * GET /api/v1/rewards/points/history
 */
async function getTransactionHistory(req, res, next) {
  try {
    const userId = req.user.id;
    const { page, limit, type, startDate, endDate } = req.query;

    const result = await rewardsService.getTransactionHistory(userId, {
      page: parseInt(page) || 1,
      limit: parseInt(limit) || 20,
      type,
      startDate,
      endDate,
    });

    res.json({
      success: true,
      data: result.transactions,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Purchase a reward
 * POST /api/v1/rewards/:slug/purchase
 */
async function purchaseReward(req, res, next) {
  try {
    const { slug } = req.params;
    const userId = req.user.id;

    const result = await rewardsService.purchaseReward(userId, slug);

    res.status(201).json({
      success: true,
      message: 'Reward purchased successfully',
      data: result,
    });
  } catch (error) {
    if (error.message === 'Reward not found') {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Reward not found' },
      });
    }
    if (error.message === 'Insufficient points balance') {
      return res.status(400).json({
        success: false,
        error: { code: 'INSUFFICIENT_POINTS', message: error.message },
      });
    }
    if (error.message.includes('Maximum purchases') || error.message.includes('out of stock')) {
      return res.status(400).json({
        success: false,
        error: { code: 'PURCHASE_LIMIT', message: error.message },
      });
    }
    next(error);
  }
}

/**
 * Get user's inventory
 * GET /api/v1/rewards/inventory
 */
async function getUserInventory(req, res, next) {
  try {
    const userId = req.user.id;
    const { type, equipped, page, limit } = req.query;
    const locale = req.locale || 'en';

    const result = await rewardsService.getUserInventory(userId, {
      locale,
      type,
      equipped: equipped === 'true' ? true : equipped === 'false' ? false : undefined,
      page: parseInt(page) || 1,
      limit: parseInt(limit) || 50,
    });

    res.json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Equip/unequip an item
 * POST /api/v1/rewards/inventory/:inventoryId/equip
 */
async function toggleEquipItem(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const { inventoryId } = req.params;
    const { equip } = req.body;
    const userId = req.user.id;

    const item = await rewardsService.toggleEquipItem(userId, inventoryId, equip);

    res.json({
      success: true,
      message: equip ? 'Item equipped' : 'Item unequipped',
      data: item,
    });
  } catch (error) {
    if (error.message === 'Item not found') {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Item not found in inventory' },
      });
    }
    next(error);
  }
}

/**
 * Get daily reward status
 * GET /api/v1/rewards/daily
 */
async function getDailyRewardStatus(req, res, next) {
  try {
    const userId = req.user.id;
    const locale = req.locale || 'en';

    const status = await rewardsService.getDailyRewardStatus(userId, locale);

    res.json({
      success: true,
      data: status,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Claim daily reward
 * POST /api/v1/rewards/daily/claim
 */
async function claimDailyReward(req, res, next) {
  try {
    const userId = req.user.id;
    const claim = await rewardsService.claimDailyReward(userId);

    res.status(201).json({
      success: true,
      message: 'Daily reward claimed!',
      data: claim,
    });
  } catch (error) {
    if (error.message === 'Daily reward already claimed today') {
      return res.status(400).json({
        success: false,
        error: { code: 'ALREADY_CLAIMED', message: error.message },
      });
    }
    next(error);
  }
}

/**
 * Redeem a code
 * POST /api/v1/rewards/redeem
 */
async function redeemCode(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { code } = req.body;

    const result = await rewardsService.redeemCode(userId, code);

    res.status(201).json({
      success: true,
      message: 'Code redeemed successfully!',
      data: result,
    });
  } catch (error) {
    if (
      error.message === 'Invalid or expired code' ||
      error.message.includes('already redeemed') ||
      error.message.includes('maximum redemptions')
    ) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_CODE', message: error.message },
      });
    }
    next(error);
  }
}

/**
 * Get special offers
 * GET /api/v1/rewards/offers
 */
async function getSpecialOffers(req, res, next) {
  try {
    const locale = req.locale || 'en';
    const offers = await rewardsService.getSpecialOffers(locale);

    res.json({
      success: true,
      data: offers,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get shop statistics
 * GET /api/v1/rewards/stats
 */
async function getShopStats(req, res, next) {
  try {
    const userId = req.user.id;
    const stats = await rewardsService.getShopStats(userId);

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getCategories,
  getRewards,
  getFeaturedRewards,
  getRewardBySlug,
  getPointsBalance,
  getTransactionHistory,
  purchaseReward,
  getUserInventory,
  toggleEquipItem,
  getDailyRewardStatus,
  claimDailyReward,
  redeemCode,
  getSpecialOffers,
  getShopStats,
};
