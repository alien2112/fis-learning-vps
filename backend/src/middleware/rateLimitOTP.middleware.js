const rateLimit = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const logger = require('../config/logger');
const { getRedisClient } = require('../config/redis');

/**
 * Rate Limiting Middleware for Parent-Link Operations
 * Provides rate limiting for parent-link endpoints
 * Note: OTP-related limiters are deprecated as OTP flow has been removed
 */

// Use shared Redis client; if Redis is disabled/unavailable, fall back to in-memory store.
const redis = getRedisClient();

const createRedisStore = (prefix) => {
  if (!redis) return null;

  return new RedisStore({
    // `rate-limit-redis@4` expects a `sendCommand(command, ...args)` function.
    // ioredis supports `call(command, ...args)` which matches this well.
    sendCommand: (...args) => redis.call(...args),
    prefix
  });
};

const storeConfig = (prefix) => {
  const store = createRedisStore(prefix);
  return store ? { store } : {};
};

/**
 * Rate limiter for general parent-link requests
 * - 20 requests per 15 minutes per user
 * - Prevents API abuse
 */
const parentLinkRequestLimiter = rateLimit({
  ...storeConfig('rl:parent:link:'),
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 requests per 15 minutes
  message: {
    error: 'Too many requests. Please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
    retry_after: '15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.user?.id || req.ip;
  },
  handler: (req, res) => {
    logger.warn('Parent-link request rate limit exceeded', {
      ip: req.ip,
      userId: req.user?.id,
      path: req.path
    });
    res.status(429).json({
      error: 'Too many requests. Please slow down and try again later.',
      code: 'RATE_LIMIT_EXCEEDED',
      retry_after: '15 minutes'
    });
  }
});

/**
 * Strict rate limiter for sensitive operations (revoke, reject)
 * - 5 requests per 5 minutes per user
 * - Prevents abuse of revocation
 */
const strictRateLimiter = rateLimit({
  ...storeConfig('rl:parent:strict:'),
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 5, // 5 requests per 5 minutes
  message: {
    error: 'Too many requests. Please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
    retry_after: '5 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.user?.id || req.ip;
  },
  handler: (req, res) => {
    logger.warn('Strict rate limit exceeded', {
      ip: req.ip,
      userId: req.user?.id,
      path: req.path
    });
    res.status(429).json({
      error: 'Too many requests. Please try again in a few minutes.',
      code: 'RATE_LIMIT_EXCEEDED',
      retry_after: '5 minutes'
    });
  }
});

module.exports = {
  parentLinkRequestLimiter,
  strictRateLimiter,
  redis // Export for cleanup/testing
};
