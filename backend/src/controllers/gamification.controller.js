const gamificationService = require('../services/gamification.service');
const { validationResult } = require('express-validator');

class GamificationController {
  /**
   * GET /gamification/balance
   * Get user's point balance and level
   */
  async getBalance(req, res, next) {
    try {
      const userId = req.user.id;
      const balance = await gamificationService.getUserBalance(userId);

      res.json({ balance });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /gamification/points/history
   * Get user's point transaction history
   */
  async getPointsHistory(req, res, next) {
    try {
      const userId = req.user.id;
      const { page, limit, transactionType } = req.query;

      const result = await gamificationService.getUserPointsHistory(userId, {
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 50,
        transactionType
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /gamification/streak
   * Get user's streak information
   */
  async getStreak(req, res, next) {
    try {
      const userId = req.user.id;
      const streak = await gamificationService.getUserStreak(userId);

      res.json({ streak });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /gamification/streak/update
   * Update user's streak (called on daily login)
   */
  async updateStreak(req, res, next) {
    try {
      const userId = req.user.id;
      const result = await gamificationService.updateStreak(userId);

      res.json({
        message: 'Streak updated successfully',
        streak: result
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /gamification/achievements
   * Get all available achievements
   */
  async getAchievements(req, res, next) {
    try {
      const { category } = req.query;
      const achievements = await gamificationService.getAchievements({ category });

      res.json({ achievements });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /gamification/achievements/user
   * Get user's unlocked achievements
   */
  async getUserAchievements(req, res, next) {
    try {
      const userId = req.user.id;
      const achievements = await gamificationService.getUserAchievements(userId);

      res.json({ achievements });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /gamification/achievements/check
   * Check and unlock new achievements
   */
  async checkAchievements(req, res, next) {
    try {
      const userId = req.user.id;
      const newAchievements = await gamificationService.checkAndUnlockAchievements(userId);

      res.json({
        message: newAchievements.length > 0 ? 'New achievements unlocked!' : 'No new achievements',
        achievements: newAchievements
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /gamification/leaderboard
   * Get leaderboard
   */
  async getLeaderboard(req, res, next) {
    try {
      const { limit, offset } = req.query;

      const result = await gamificationService.getLeaderboard({
        limit: parseInt(limit) || 100,
        offset: parseInt(offset) || 0
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /gamification/rank
   * Get user's rank on leaderboard
   */
  async getUserRank(req, res, next) {
    try {
      const userId = req.user.id;
      const rank = await gamificationService.getUserRank(userId);

      res.json({ rank });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /gamification/summary
   * Get complete gamification summary for user
   */
  async getSummary(req, res, next) {
    try {
      const userId = req.user.id;
      const summary = await gamificationService.getUserGamificationSummary(userId);

      res.json({ summary });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /gamification/daily-bonus
   * Award daily login bonus
   */
  async awardDailyBonus(req, res, next) {
    try {
      const userId = req.user.id;
      const result = await gamificationService.awardDailyLoginBonus(userId);

      if (!result) {
        return res.json({
          message: 'Daily bonus already claimed today',
          alreadyClaimed: true
        });
      }

      res.json({
        message: 'Daily bonus awarded!',
        bonus: result,
        alreadyClaimed: false
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /gamification/points
   * Manually add/deduct points (admin only - would need admin middleware)
   */
  async addPoints(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const {
        userId,
        transactionType,
        points,
        description,
        referenceType,
        referenceId,
        metadata
      } = req.body;

      const result = await gamificationService.addPoints({
        userId,
        transactionType,
        points,
        description,
        referenceType,
        referenceId,
        metadata
      });

      res.json({
        message: 'Points updated successfully',
        result
      });
    } catch (error) {
      next(error);
    }
  }

  // ==========================================
  // BADGES ENDPOINTS
  // ==========================================

  /**
   * GET /gamification/badges
   * Get all available badges
   */
  async getBadges(req, res, next) {
    try {
      const { category, tier } = req.query;
      const badges = await gamificationService.getBadges({ category, tier });

      res.json({ badges });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /gamification/badges/user
   * Get user's badges (earned and in-progress)
   */
  async getUserBadges(req, res, next) {
    try {
      const userId = req.user.id;
      const result = await gamificationService.getUserBadges(userId);

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  // ==========================================
  // ENHANCED STREAK ENDPOINTS
  // ==========================================

  /**
   * GET /gamification/streak/detailed
   * Get detailed streak with weekly view and milestones
   */
  async getDetailedStreak(req, res, next) {
    try {
      const userId = req.user.id;
      const streak = await gamificationService.getDetailedStreak(userId);

      res.json({ streak });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /gamification/streak/weekly
   * Get weekly activity data
   */
  async getWeeklyActivity(req, res, next) {
    try {
      const userId = req.user.id;
      const weeklyActivity = await gamificationService.getWeeklyActivity(userId);

      res.json({ weeklyActivity });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /gamification/streak/milestones
   * Get streak milestones
   */
  async getStreakMilestones(req, res, next) {
    try {
      const userId = req.user.id;
      const streak = await gamificationService.getUserStreak(userId);
      const milestones = await gamificationService.getStreakMilestones(userId, streak.current_streak);

      res.json({ milestones });
    } catch (error) {
      next(error);
    }
  }

  // ==========================================
  // ENHANCED LEVEL & POINTS ENDPOINTS
  // ==========================================

  /**
   * GET /gamification/level
   * Get detailed level and points information
   */
  async getLevelDetails(req, res, next) {
    try {
      const userId = req.user.id;
      const details = await gamificationService.getLevelAndPointsDetails(userId);

      res.json(details);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /gamification/points/breakdown
   * Get points breakdown by category
   */
  async getPointsBreakdown(req, res, next) {
    try {
      const userId = req.user.id;
      const breakdown = await gamificationService.getPointsBreakdown(userId);

      res.json({ breakdown });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /gamification/activity/recent
   * Get recent activity
   */
  async getRecentActivity(req, res, next) {
    try {
      const userId = req.user.id;
      const { limit } = req.query;
      const activity = await gamificationService.getRecentActivity(userId, parseInt(limit) || 10);

      res.json({ activity });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new GamificationController();
