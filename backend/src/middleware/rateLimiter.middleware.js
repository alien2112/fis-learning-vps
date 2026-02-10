/**
 * Rate Limiting Middleware for AI Endpoints
 * Task 10: Rate Limiting and Cost Tracking
 *
 * PRODUCTION HARDENING (2026-01-21):
 * - Fail-closed pattern: When Redis/DB fails, use strict in-memory fallback
 * - In-memory fallback prevents abuse during outages
 *
 * TESTING MODE (2026-01-21):
 * - DISABLE_RATE_LIMITING=true in .env disables all rate limiting (dev only)
 *
 * SCALABILITY OPTIMIZATION (2026-01-31):
 * Phase 2: Replaced database COUNT(*) queries with Redis sliding window (sorted sets)
 * - O(log n) per operation instead of full table scan
 * - No database queries for rate limiting (ai_requests still written for cost tracking)
 * - Falls back to in-memory when Redis unavailable
 *
 * PHASE 3 (2026-02-01):
 * - Global AI budget enforcement (platform-wide limits)
 * - IP-based rate limiting layer (multi-account abuse prevention)
 */

const crypto = require('crypto');
const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const { RateLimitError, QuotaExceededError } = require('../utils/errors');
const { getRedisClient } = require('../config/redis');
const budgetService = require('../services/budget.service');

// =============================================================================
// TESTING MODE FLAG - Disable rate limiting completely (DEVELOPMENT ONLY)
// Controlled by DISABLE_RATE_LIMITING env var
// CRITICAL: Always false in production - enforced by NODE_ENV check
// =============================================================================
const DISABLE_RATE_LIMITING = process.env.DISABLE_RATE_LIMITING === 'true' &&
  process.env.NODE_ENV !== 'production';

if (DISABLE_RATE_LIMITING) {
  logger.warn('⚠️  RATE LIMITING DISABLED - This should only be used for testing!');
}

// =============================================================================
// PRODUCTION HARDENING - 2026-01-21
// In-memory fallback for rate limiting when Redis/DB is unavailable
// This prevents abuse during outages (fail-closed pattern)
// =============================================================================
const FALLBACK_RATE_LIMIT = {
  maxRequests: 5,      // Strict limit when fallback is active
  windowMs: 60000,     // 1 minute window
  cleanupInterval: 60000 // Cleanup old entries every minute
};

// In-memory store for fallback rate limiting
const fallbackStore = new Map();

// =============================================================================
// PERFORMANCE OPTIMIZATION (2026-01-22)
// P1-1: Store interval reference for cleanup during graceful shutdown
// =============================================================================
let fallbackCleanupTimer = null;

function startFallbackCleanup() {
  if (fallbackCleanupTimer) return; // Already running

  fallbackCleanupTimer = setInterval(() => {
    const now = Date.now();
    let deletedCount = 0;

    for (const [key, data] of fallbackStore.entries()) {
      if (now > data.expires) {
        fallbackStore.delete(key);
        deletedCount++;
      }
    }

    if (deletedCount > 0) {
      logger.debug('Rate limiter fallback store cleanup', { deleted: deletedCount, remaining: fallbackStore.size });
    }
  }, FALLBACK_RATE_LIMIT.cleanupInterval);

  // Don't keep process alive just for this timer
  if (fallbackCleanupTimer.unref) {
    fallbackCleanupTimer.unref();
  }
}

function stopFallbackCleanup() {
  if (fallbackCleanupTimer) {
    clearInterval(fallbackCleanupTimer);
    fallbackCleanupTimer = null;
    logger.debug('Rate limiter fallback cleanup timer stopped');
  }
}

// Start cleanup on module load
startFallbackCleanup();

/**
 * Check rate limit using in-memory fallback
 * Used when Redis/DB is unavailable
 */
function checkFallbackRateLimit(userId, requestType) {
  const key = `${userId}:${requestType}`;
  const now = Date.now();

  let data = fallbackStore.get(key);

  // Initialize or reset if expired
  if (!data || now > data.expires) {
    data = {
      count: 0,
      expires: now + FALLBACK_RATE_LIMIT.windowMs
    };
  }

  data.count++;
  fallbackStore.set(key, data);

  const allowed = data.count <= FALLBACK_RATE_LIMIT.maxRequests;
  const remaining = Math.max(0, FALLBACK_RATE_LIMIT.maxRequests - data.count);

  return {
    allowed,
    remaining,
    resetAt: new Date(data.expires),
    limit: FALLBACK_RATE_LIMIT.maxRequests,
    windowMinutes: 1,
    current: data.count,
    fallback: true // Flag to indicate fallback mode is active
  };
}

/**
 * Rate limit configurations per endpoint type
 * Request types must match the ai_request_type enum in database
 */
const RATE_LIMITS = {
  'content_summary': {
    maxRequests: 10,
    windowMinutes: 60,
    name: 'AI Summary'
  },
  'chat_completion': {
    maxRequests: 50,
    windowMinutes: 60,
    name: 'AI Chat'
  },
  'other': {
    maxRequests: 100,
    windowMinutes: 60,
    name: 'AI General'
  }
};

/**
 * Cost limits per user
 */
const COST_LIMITS = {
  daily: {
    amount: 5.00, // $5 per day
    enabled: true
  },
  monthly: {
    amount: 50.00, // $50 per month
    enabled: true
  },
  warningThreshold: 0.8 // Alert at 80% of limit
};

// =============================================================================
// PHASE 3: IP-BASED RATE LIMITING
// Prevents multi-account abuse from the same IP
// More permissive than per-user limits (shared IPs like corporate networks)
// =============================================================================
const IP_RATE_LIMITS = {
  'content_summary': {
    maxRequests: 30,    // 3x user limit
    windowMinutes: 60,
    name: 'AI Summary (IP)'
  },
  'chat_completion': {
    maxRequests: 150,   // 3x user limit
    windowMinutes: 60,
    name: 'AI Chat (IP)'
  },
  'other': {
    maxRequests: 300,   // 3x user limit
    windowMinutes: 60,
    name: 'AI General (IP)'
  }
};

// Enable/disable IP-based rate limiting
const ENABLE_IP_RATE_LIMITING = process.env.ENABLE_IP_RATE_LIMITING !== 'false';

/**
 * Extract client IP from request
 * Handles proxy headers properly
 */
function getClientIp(req) {
  // Trust proxy headers in specific order
  const ip = (
    req.headers['x-client-ip'] ||
    req.headers['cf-connecting-ip'] ||  // Cloudflare
    (req.headers['x-forwarded-for'] || '').split(',')[0]?.trim() ||
    req.headers['x-real-ip'] ||
    req.socket?.remoteAddress ||
    req.ip ||
    'unknown'
  );

  // Normalize IPv6 localhost to IPv4 for consistency
  if (ip === '::1' || ip === '::ffff:127.0.0.1') {
    return '127.0.0.1';
  }

  return ip;
}

/**
 * Check IP-based rate limit using Redis sliding window
 */
async function checkIpRateLimit(ip, requestType) {
  if (!ENABLE_IP_RATE_LIMITING || ip === 'unknown') {
    return { allowed: true, remaining: Infinity, skipIpCheck: true };
  }

  const config = IP_RATE_LIMITS[requestType] || IP_RATE_LIMITS['other'];
  const windowMs = config.windowMinutes * 60 * 1000;
  const now = Date.now();
  const windowStart = now - windowMs;
  const redisKey = `rate_limit:ip:${ip}:${requestType}`;

  try {
    const redis = getRedisClient();

    if (!redis || redis.status !== 'ready') {
      // Fall back to allowing request when Redis unavailable
      return { allowed: true, remaining: config.maxRequests, fallback: true };
    }

    // Atomic sliding window operation
    const pipeline = redis.pipeline();
    pipeline.zremrangebyscore(redisKey, 0, windowStart);
    pipeline.zcard(redisKey);
    pipeline.expire(redisKey, config.windowMinutes * 60);

    const results = await pipeline.exec();
    const pipelineError = results[0][0] || results[1][0] || results[2][0];
    if (pipelineError) throw pipelineError;

    const requestCount = results[1][1] || 0;
    const allowed = requestCount < config.maxRequests;
    const remaining = Math.max(0, config.maxRequests - requestCount);
    const resetAt = new Date(now + windowMs);

    return {
      allowed,
      remaining,
      resetAt,
      limit: config.maxRequests,
      windowMinutes: config.windowMinutes,
      current: requestCount,
      ip
    };
  } catch (error) {
    logger.error('IP rate limit check error:', { error: error.message, ip, requestType });
    // Fail open for IP limits (less critical than user limits)
    return { allowed: true, remaining: config.maxRequests, error: error.message };
  }
}

/**
 * Record IP rate limit hit
 */
async function recordIpRateLimitHit(ip, requestType) {
  if (!ENABLE_IP_RATE_LIMITING || ip === 'unknown') return;

  const config = IP_RATE_LIMITS[requestType] || IP_RATE_LIMITS['other'];
  const redisKey = `rate_limit:ip:${ip}:${requestType}`;
  const now = Date.now();
  const member = crypto.randomUUID();

  try {
    const redis = getRedisClient();
    if (!redis || redis.status !== 'ready') return;

    await redis.zadd(redisKey, now, member);
    await redis.expire(redisKey, config.windowMinutes * 60);
  } catch (error) {
    logger.error('Failed to record IP rate limit hit:', { error: error.message, ip, requestType });
  }
}

/**
 * Check if user has exceeded rate limit for a specific request type
 * =============================================================================
 * SCALABILITY OPTIMIZATION (2026-01-31)
 * Phase 2: Redis sliding window using sorted sets
 *
 * Before: COUNT(*) on ai_requests table — O(n) full index scan, degrades at 1M+ rows
 * After: Redis ZADD/ZCARD on sorted set — O(log n), no database queries
 *
 * Key format: rate_limit:{userId}:{requestType}
 * Members: unique request IDs scored by timestamp
 * =============================================================================
 */
async function checkRateLimit(userId, requestType) {
  const config = RATE_LIMITS[requestType] || RATE_LIMITS['other'];
  const windowMs = config.windowMinutes * 60 * 1000;
  const now = Date.now();
  const windowStart = now - windowMs;
  const redisKey = `rate_limit:${userId}:${requestType}`;

  try {
    const redis = getRedisClient();

    if (!redis || redis.status !== 'ready') {
      logger.debug('Redis not available for rate limiting, using fallback');
      return checkFallbackRateLimit(userId, requestType);
    }

    // Atomic sliding window operation using Redis pipeline
    const pipeline = redis.pipeline();
    pipeline.zremrangebyscore(redisKey, 0, windowStart); // Remove expired entries
    pipeline.zcard(redisKey);                             // Count current entries
    pipeline.expire(redisKey, config.windowMinutes * 60); // Set TTL for auto-cleanup

    const results = await pipeline.exec();

    // results[1] = [err, count] from ZCARD
    const pipelineError = results[0][0] || results[1][0] || results[2][0];
    if (pipelineError) {
      throw pipelineError;
    }

    const requestCount = results[1][1] || 0;
    const allowed = requestCount < config.maxRequests;
    const remaining = Math.max(0, config.maxRequests - requestCount);
    const resetAt = new Date(now + windowMs);

    return {
      allowed,
      remaining,
      resetAt,
      limit: config.maxRequests,
      windowMinutes: config.windowMinutes,
      current: requestCount
    };
  } catch (error) {
    logger.error('Rate limit check error:', { error: error.message, userId, requestType });
    logger.warn('Rate limit falling back to in-memory store', { userId, requestType });
    return checkFallbackRateLimit(userId, requestType);
  }
}

/**
 * Record a request in the rate limit sliding window
 * Call this AFTER the request is accepted (not during rate limit check)
 * This separates the "check" from the "record" to avoid counting rejected requests
 */
async function recordRateLimitHit(userId, requestType) {
  const config = RATE_LIMITS[requestType] || RATE_LIMITS['other'];
  const redisKey = `rate_limit:${userId}:${requestType}`;
  const now = Date.now();
  const member = crypto.randomUUID();

  try {
    const redis = getRedisClient();
    if (!redis || redis.status !== 'ready') return;

    await redis.zadd(redisKey, now, member);
    await redis.expire(redisKey, config.windowMinutes * 60);
  } catch (error) {
    logger.error('Failed to record rate limit hit:', { error: error.message, userId, requestType });
  }
}

/**
 * Get user's cost usage for a time period
 */
async function getCostUsage(userId, period = 'daily') {
  const now = new Date();
  let startDate;

  if (period === 'daily') {
    startDate = new Date(now);
    startDate.setHours(0, 0, 0, 0);
  } else if (period === 'monthly') {
    startDate = new Date(now.getFullYear(), now.getMonth(), 1);
  } else {
    startDate = new Date(0); // All time
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('ai_requests')
      .select('cost_usd')
      .eq('user_id', userId)
      .gte('created_at', startDate.toISOString())
      .not('cost_usd', 'is', null);

    if (error) {
      logger.error('Error fetching cost usage:', error);
      return { totalCost: 0, requestCount: 0 };
    }

    const totalCost = data.reduce((sum, record) => sum + (parseFloat(record.cost_usd) || 0), 0);

    return {
      totalCost,
      requestCount: data.length,
      period,
      startDate: startDate.toISOString()
    };
  } catch (error) {
    logger.error('Cost usage check error:', error);
    return { totalCost: 0, requestCount: 0 };
  }
}

/**
 * Check if user has exceeded cost limits
 */
async function checkCostLimits(userId) {
  const results = {
    daily: { exceeded: false, usage: 0, limit: COST_LIMITS.daily.amount },
    monthly: { exceeded: false, usage: 0, limit: COST_LIMITS.monthly.amount },
    warnings: []
  };

  // Check daily limit
  if (COST_LIMITS.daily.enabled) {
    const dailyUsage = await getCostUsage(userId, 'daily');
    results.daily.usage = dailyUsage.totalCost;
    results.daily.exceeded = dailyUsage.totalCost >= COST_LIMITS.daily.amount;

    // Check if approaching limit (80%)
    const dailyThreshold = COST_LIMITS.daily.amount * COST_LIMITS.warningThreshold;
    if (dailyUsage.totalCost >= dailyThreshold && dailyUsage.totalCost < COST_LIMITS.daily.amount) {
      results.warnings.push({
        type: 'daily',
        message: `Approaching daily cost limit: $${dailyUsage.totalCost.toFixed(2)} of $${COST_LIMITS.daily.amount.toFixed(2)}`,
        usage: dailyUsage.totalCost,
        limit: COST_LIMITS.daily.amount,
        percentage: (dailyUsage.totalCost / COST_LIMITS.daily.amount * 100).toFixed(1)
      });
    }
  }

  // Check monthly limit
  if (COST_LIMITS.monthly.enabled) {
    const monthlyUsage = await getCostUsage(userId, 'monthly');
    results.monthly.usage = monthlyUsage.totalCost;
    results.monthly.exceeded = monthlyUsage.totalCost >= COST_LIMITS.monthly.amount;

    // Check if approaching limit (80%)
    const monthlyThreshold = COST_LIMITS.monthly.amount * COST_LIMITS.warningThreshold;
    if (monthlyUsage.totalCost >= monthlyThreshold && monthlyUsage.totalCost < COST_LIMITS.monthly.amount) {
      results.warnings.push({
        type: 'monthly',
        message: `Approaching monthly cost limit: $${monthlyUsage.totalCost.toFixed(2)} of $${COST_LIMITS.monthly.amount.toFixed(2)}`,
        usage: monthlyUsage.totalCost,
        limit: COST_LIMITS.monthly.amount,
        percentage: (monthlyUsage.totalCost / COST_LIMITS.monthly.amount * 100).toFixed(1)
      });
    }
  }

  return results;
}

/**
 * Rate limiting middleware factory
 * Checks in order:
 * 1. Global platform budget (Phase 3)
 * 2. IP-based rate limit (Phase 3)
 * 3. User-based rate limit
 * 4. User cost limits
 */
function createRateLimiter(requestType) {
  return async (req, res, next) => {
    // =============================================================================
    // TESTING MODE: Skip all rate limiting when disabled via env var
    // =============================================================================
    if (DISABLE_RATE_LIMITING) {
      req.rateLimit = { disabled: true, reason: 'DISABLE_RATE_LIMITING=true' };
      return next();
    }

    try {
      const userId = req.user?.id;
      const clientIp = getClientIp(req);

      // =============================================================================
      // PHASE 3: Check global platform budget FIRST
      // This prevents any requests when platform budget is exceeded/paused
      // =============================================================================
      const budgetCheck = await budgetService.canMakeRequest(0.01); // Estimate $0.01 per request

      if (!budgetCheck.allowed) {
        logger.warn('Request blocked by global budget', {
          userId,
          ip: clientIp,
          reason: budgetCheck.reason,
          code: budgetCheck.code
        });
        throw new QuotaExceededError('platform_budget', {
          code: budgetCheck.code,
          message: budgetCheck.reason,
          warningLevel: budgetCheck.warningLevel
        });
      }

      // Add global budget warning to request if approaching limit
      if (budgetCheck.warningLevel === 'WARNING' || budgetCheck.warningLevel === 'CRITICAL') {
        req.globalBudgetWarning = {
          level: budgetCheck.warningLevel,
          remaining: budgetCheck.remaining
        };
      }

      // =============================================================================
      // PHASE 3: Check IP-based rate limit
      // Prevents multi-account abuse from same IP
      // =============================================================================
      const ipRateLimitStatus = await checkIpRateLimit(clientIp, requestType);

      if (!ipRateLimitStatus.allowed) {
        logger.warn('Request blocked by IP rate limit', {
          ip: clientIp,
          userId,
          requestType,
          current: ipRateLimitStatus.current,
          limit: ipRateLimitStatus.limit
        });

        // Add IP rate limit headers
        res.set({
          'X-RateLimit-Limit-IP': ipRateLimitStatus.limit,
          'X-RateLimit-Remaining-IP': ipRateLimitStatus.remaining,
          'X-RateLimit-Reset-IP': ipRateLimitStatus.resetAt ? Math.floor(ipRateLimitStatus.resetAt.getTime() / 1000) : ''
        });

        const resetInMinutes = Math.ceil((ipRateLimitStatus.resetAt - new Date()) / 60000);
        const error = new RateLimitError(resetInMinutes * 60);
        error.restrictedBy = 'IP_LIMIT';
        throw error;
      }

      if (!userId) {
        // If no user (shouldn't happen after auth middleware), skip user-based limiting
        return next();
      }

      // =============================================================================
      // Check user-based rate limit
      // =============================================================================
      const rateLimitStatus = await checkRateLimit(userId, requestType);

      // Add rate limit info to response headers
      res.set({
        'X-RateLimit-Limit': rateLimitStatus.limit,
        'X-RateLimit-Remaining': rateLimitStatus.remaining,
        'X-RateLimit-Reset': rateLimitStatus.resetAt ? Math.floor(rateLimitStatus.resetAt.getTime() / 1000) : '',
        'X-RateLimit-Limit-IP': ipRateLimitStatus.limit || '',
        'X-RateLimit-Remaining-IP': ipRateLimitStatus.remaining || ''
      });

      if (!rateLimitStatus.allowed) {
        const resetInMinutes = Math.ceil((rateLimitStatus.resetAt - new Date()) / 60000);
        const error = new RateLimitError(resetInMinutes * 60);
        error.restrictedBy = 'USER_LIMIT';
        throw error;
      }

      // Check cost limits
      const costLimits = await checkCostLimits(userId);

      // Block if daily limit exceeded
      if (costLimits.daily.exceeded) {
        throw new QuotaExceededError('daily_cost', {
          current: costLimits.daily.usage.toFixed(2),
          limit: costLimits.daily.limit.toFixed(2),
          period: 'daily',
          message: 'Daily cost limit exceeded. Limit will reset at midnight.'
        });
      }

      // Block if monthly limit exceeded
      if (costLimits.monthly.exceeded) {
        throw new QuotaExceededError('monthly_cost', {
          current: costLimits.monthly.usage.toFixed(2),
          limit: costLimits.monthly.limit.toFixed(2),
          period: 'monthly',
          message: 'Monthly cost limit exceeded. Limit will reset at the start of next month.'
        });
      }

      // Add cost warnings to request for logging/response
      if (costLimits.warnings.length > 0) {
        req.costWarnings = costLimits.warnings;
        logger.warn('User approaching cost limit', {
          userId,
          warnings: costLimits.warnings
        });
      }

      // Record both user and IP rate limit hits now that request is accepted
      Promise.all([
        recordRateLimitHit(userId, requestType),
        recordIpRateLimitHit(clientIp, requestType)
      ]).catch(() => {});

      // Add rate limit and cost info to request
      req.rateLimit = rateLimitStatus;
      req.ipRateLimit = ipRateLimitStatus;
      req.clientIp = clientIp;
      req.costUsage = {
        daily: costLimits.daily.usage,
        monthly: costLimits.monthly.usage
      };

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Predefined rate limiters for different endpoint types
 */
const rateLimiters = {
  aiSummary: createRateLimiter('content_summary'),
  aiChat: createRateLimiter('chat_completion'),
  aiGeneral: createRateLimiter('other')
};

/**
 * Get current rate limit status for user (for status endpoints)
 */
async function getRateLimitStatus(userId, requestType = null) {
  const types = requestType ? [requestType] : Object.keys(RATE_LIMITS);
  const status = {};

  for (const type of types) {
    status[type] = await checkRateLimit(userId, type);
  }

  return status;
}

/**
 * Get current cost usage for user (for status endpoints)
 */
async function getCostStatus(userId) {
  const [daily, monthly] = await Promise.all([
    getCostUsage(userId, 'daily'),
    getCostUsage(userId, 'monthly')
  ]);

  return {
    daily: {
      ...daily,
      limit: COST_LIMITS.daily.amount,
      remaining: Math.max(0, COST_LIMITS.daily.amount - daily.totalCost),
      percentage: (daily.totalCost / COST_LIMITS.daily.amount * 100).toFixed(1)
    },
    monthly: {
      ...monthly,
      limit: COST_LIMITS.monthly.amount,
      remaining: Math.max(0, COST_LIMITS.monthly.amount - monthly.totalCost),
      percentage: (monthly.totalCost / COST_LIMITS.monthly.amount * 100).toFixed(1)
    }
  };
}

/**
 * Get IP rate limit status (for status endpoints)
 */
async function getIpRateLimitStatus(ip, requestType = null) {
  const types = requestType ? [requestType] : Object.keys(IP_RATE_LIMITS);
  const status = {};

  for (const type of types) {
    status[type] = await checkIpRateLimit(ip, type);
  }

  return status;
}

/**
 * Get global budget status (for status endpoints)
 */
async function getGlobalBudgetStatus() {
  return budgetService.getStatus();
}

module.exports = {
  createRateLimiter,
  rateLimiters,
  checkRateLimit,
  recordRateLimitHit,
  checkCostLimits,
  getRateLimitStatus,
  getCostStatus,
  getCostUsage,
  RATE_LIMITS,
  COST_LIMITS,
  // Phase 3: IP-based rate limiting
  checkIpRateLimit,
  recordIpRateLimitHit,
  getIpRateLimitStatus,
  getClientIp,
  IP_RATE_LIMITS,
  // Phase 3: Global budget
  getGlobalBudgetStatus,
  // P1-1: Exported for graceful shutdown
  startFallbackCleanup,
  stopFallbackCleanup
};
