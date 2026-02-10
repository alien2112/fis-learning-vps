/**
 * =============================================================================
 * GLOBAL AI BUDGET SERVICE
 * =============================================================================
 *
 * Manages platform-wide AI cost budget with:
 * - Daily and monthly spending limits
 * - Auto-pause when limits exceeded
 * - Warning/critical threshold alerts
 * - Admin controls for pause/resume/update
 *
 * Usage:
 *   const budgetService = require('./budget.service');
 *
 *   // Check if request can proceed
 *   const canProceed = await budgetService.canMakeRequest(estimatedCost);
 *
 *   // Record actual cost after request
 *   await budgetService.recordCost(actualCost, userId);
 *
 *   // Get budget status
 *   const status = await budgetService.getStatus();
 *
 * =============================================================================
 */

const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const { getRedisClient } = require('../config/redis');

// Cache key for budget status
const BUDGET_CACHE_KEY = 'ai:platform:budget';
const BUDGET_CACHE_TTL = 60; // 1 minute cache

/**
 * Global AI Budget Service
 */
class BudgetService {
  constructor() {
    this._cachedBudget = null;
    this._cacheTimestamp = 0;
  }

  /**
   * Get current budget status from cache or database
   * @param {boolean} forceRefresh - Skip cache
   * @returns {Promise<Object>} Budget status
   */
  async getStatus(forceRefresh = false) {
    // Check in-memory cache first (fastest)
    const now = Date.now();
    if (!forceRefresh && this._cachedBudget && (now - this._cacheTimestamp) < BUDGET_CACHE_TTL * 1000) {
      return this._cachedBudget;
    }

    // Check Redis cache
    const redis = getRedisClient();
    if (!forceRefresh && redis && redis.status === 'ready') {
      try {
        const cached = await redis.get(BUDGET_CACHE_KEY);
        if (cached) {
          this._cachedBudget = JSON.parse(cached);
          this._cacheTimestamp = now;
          return this._cachedBudget;
        }
      } catch (err) {
        logger.warn('Redis cache read failed for budget', { error: err.message });
      }
    }

    // Query database
    try {
      const { data, error } = await supabaseAdmin.rpc('check_ai_budget');

      if (error) {
        logger.error('Failed to check AI budget', { error });
        // Return permissive default on error (fail open)
        return this._getDefaultBudget();
      }

      const budget = data?.[0] || this._getDefaultBudget();

      // Cache the result
      this._cachedBudget = budget;
      this._cacheTimestamp = now;

      // Update Redis cache
      if (redis && redis.status === 'ready') {
        try {
          await redis.set(BUDGET_CACHE_KEY, JSON.stringify(budget), 'EX', BUDGET_CACHE_TTL);
        } catch (err) {
          // Non-critical
        }
      }

      return budget;
    } catch (error) {
      logger.error('Budget status check failed', { error: error.message });
      return this._getDefaultBudget();
    }
  }

  /**
   * Check if a request with estimated cost can proceed
   * @param {number} estimatedCost - Estimated cost in USD
   * @returns {Promise<Object>} { allowed, reason, remaining, warningLevel }
   */
  async canMakeRequest(estimatedCost = 0) {
    try {
      const budget = await this.getStatus();

      // Check if paused
      if (budget.is_paused) {
        return {
          allowed: false,
          reason: budget.paused_reason || 'AI service is temporarily paused',
          code: 'BUDGET_PAUSED',
          remaining: 0,
          warningLevel: 'PAUSED',
        };
      }

      // Check daily limit
      const dailyRemaining = parseFloat(budget.daily_remaining) || 0;
      if (dailyRemaining < estimatedCost) {
        return {
          allowed: false,
          reason: 'Platform daily AI budget exceeded',
          code: 'DAILY_BUDGET_EXCEEDED',
          remaining: dailyRemaining,
          warningLevel: 'EXCEEDED',
        };
      }

      // Check monthly limit
      const monthlyRemaining = parseFloat(budget.monthly_remaining) || 0;
      if (monthlyRemaining < estimatedCost) {
        return {
          allowed: false,
          reason: 'Platform monthly AI budget exceeded',
          code: 'MONTHLY_BUDGET_EXCEEDED',
          remaining: monthlyRemaining,
          warningLevel: 'EXCEEDED',
        };
      }

      return {
        allowed: true,
        reason: null,
        code: null,
        remaining: Math.min(dailyRemaining, monthlyRemaining),
        warningLevel: budget.warning_level || 'OK',
        dailyRemaining,
        monthlyRemaining,
      };
    } catch (error) {
      logger.error('Budget check failed', { error: error.message });
      // Fail open - allow request on error
      return {
        allowed: true,
        reason: null,
        code: null,
        remaining: Infinity,
        warningLevel: 'UNKNOWN',
        error: error.message,
      };
    }
  }

  /**
   * Record AI cost and update budget
   * @param {number} costUsd - Actual cost in USD
   * @param {string} userId - User ID (optional, for tracking)
   * @returns {Promise<Object>} Recording result
   */
  async recordCost(costUsd, userId = null) {
    try {
      const { data, error } = await supabaseAdmin.rpc('record_ai_cost', {
        p_cost_usd: costUsd,
        p_user_id: userId,
      });

      if (error) {
        logger.error('Failed to record AI cost', { error, costUsd, userId });
        return { success: false, error: error.message };
      }

      const result = data?.[0] || { allowed: true };

      // Invalidate cache on recording
      this._invalidateCache();

      // Log warning if threshold reached
      if (result.warning_level === 'WARNING') {
        logger.warn('AI budget warning threshold reached', {
          dailyRemaining: result.remaining_daily,
          monthlyRemaining: result.remaining_monthly,
        });
      } else if (result.warning_level === 'CRITICAL') {
        logger.error('AI budget critical threshold reached', {
          dailyRemaining: result.remaining_daily,
          monthlyRemaining: result.remaining_monthly,
        });
      } else if (result.warning_level === 'EXCEEDED' || result.is_paused) {
        logger.error('AI budget exceeded - service paused', {
          dailyRemaining: result.remaining_daily,
          monthlyRemaining: result.remaining_monthly,
        });
      }

      return {
        success: true,
        allowed: result.allowed,
        remainingDaily: result.remaining_daily,
        remainingMonthly: result.remaining_monthly,
        isPaused: result.is_paused,
        warningLevel: result.warning_level,
      };
    } catch (error) {
      logger.error('Cost recording failed', { error: error.message, costUsd, userId });
      return { success: false, error: error.message };
    }
  }

  /**
   * Pause AI budget (admin action)
   * @param {string} reason - Reason for pausing
   * @param {string} adminId - Admin user ID
   * @returns {Promise<Object>}
   */
  async pause(reason, adminId = null) {
    try {
      const { error } = await supabaseAdmin.rpc('pause_ai_budget', {
        p_reason: reason,
        p_admin_id: adminId,
      });

      if (error) {
        logger.error('Failed to pause AI budget', { error });
        return { success: false, error: error.message };
      }

      this._invalidateCache();
      logger.info('AI budget paused', { reason, adminId });

      return { success: true };
    } catch (error) {
      logger.error('Pause budget failed', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  /**
   * Resume AI budget (admin action)
   * @returns {Promise<Object>}
   */
  async resume() {
    try {
      const { error } = await supabaseAdmin.rpc('resume_ai_budget');

      if (error) {
        logger.error('Failed to resume AI budget', { error });
        return { success: false, error: error.message };
      }

      this._invalidateCache();
      logger.info('AI budget resumed');

      return { success: true };
    } catch (error) {
      logger.error('Resume budget failed', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  /**
   * Update budget limits (admin action)
   * @param {Object} limits - New limits
   * @returns {Promise<Object>}
   */
  async updateLimits(limits) {
    try {
      const { error } = await supabaseAdmin.rpc('update_ai_budget_limits', {
        p_daily_budget: limits.dailyBudget,
        p_monthly_budget: limits.monthlyBudget,
        p_per_user_daily: limits.perUserDaily,
        p_per_user_monthly: limits.perUserMonthly,
        p_warning_threshold: limits.warningThreshold,
        p_critical_threshold: limits.criticalThreshold,
        p_auto_pause: limits.autoPause,
      });

      if (error) {
        logger.error('Failed to update AI budget limits', { error });
        return { success: false, error: error.message };
      }

      this._invalidateCache();
      logger.info('AI budget limits updated', { limits });

      return { success: true };
    } catch (error) {
      logger.error('Update limits failed', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  /**
   * Reset daily budget (scheduled job)
   * @returns {Promise<Object>}
   */
  async resetDaily() {
    try {
      const { error } = await supabaseAdmin.rpc('reset_daily_ai_budget');

      if (error) {
        logger.error('Failed to reset daily AI budget', { error });
        return { success: false, error: error.message };
      }

      this._invalidateCache();
      logger.info('Daily AI budget reset');

      return { success: true };
    } catch (error) {
      logger.error('Daily reset failed', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  /**
   * Reset monthly budget (scheduled job)
   * @returns {Promise<Object>}
   */
  async resetMonthly() {
    try {
      const { error } = await supabaseAdmin.rpc('reset_monthly_ai_budget');

      if (error) {
        logger.error('Failed to reset monthly AI budget', { error });
        return { success: false, error: error.message };
      }

      this._invalidateCache();
      logger.info('Monthly AI budget reset');

      return { success: true };
    } catch (error) {
      logger.error('Monthly reset failed', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  /**
   * Get default budget (used on error)
   * @private
   */
  _getDefaultBudget() {
    return {
      daily_budget: 500,
      daily_spent: 0,
      daily_remaining: 500,
      daily_percentage: 0,
      monthly_budget: 10000,
      monthly_spent: 0,
      monthly_remaining: 10000,
      monthly_percentage: 0,
      daily_requests: 0,
      monthly_requests: 0,
      is_paused: false,
      paused_reason: null,
      warning_level: 'OK',
    };
  }

  /**
   * Invalidate cache
   * @private
   */
  _invalidateCache() {
    this._cachedBudget = null;
    this._cacheTimestamp = 0;

    const redis = getRedisClient();
    if (redis && redis.status === 'ready') {
      redis.del(BUDGET_CACHE_KEY).catch(() => {});
    }
  }
}

module.exports = new BudgetService();
