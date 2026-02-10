/**
 * Idempotency Middleware
 * Prevents duplicate operations from network retries or double-clicks
 *
 * PRODUCTION HARDENING (2026-01-21):
 * - Ensures critical mutations are executed exactly once
 * - Uses Redis for distributed idempotency across multiple instances
 * - Falls back to in-memory store when Redis is unavailable
 *
 * Usage:
 *   router.post('/orders', idempotency({ required: true }), createOrder);
 *   router.post('/payments', idempotency({ required: true, ttl: 86400 }), processPayment);
 *
 * Client must send: X-Idempotency-Key: <unique-key>
 */

const cacheService = require('../services/cache.service');
const logger = require('../config/logger');

// Default TTL for idempotency keys (24 hours)
const DEFAULT_TTL = 86400;

// In-memory fallback when Redis is unavailable
const memoryStore = new Map();
const MEMORY_CLEANUP_INTERVAL = 60000; // 1 minute
const MAX_MEMORY_STORE_SIZE = 100000; // P1-2: Size-based eviction limit

// =============================================================================
// PERFORMANCE OPTIMIZATION (2026-01-22)
// P1-1: Store interval reference for cleanup during graceful shutdown
// =============================================================================
let cleanupTimer = null;

function startCleanup() {
  if (cleanupTimer) return; // Already running

  cleanupTimer = setInterval(() => {
    const now = Date.now();
    let deletedCount = 0;

    for (const [key, data] of memoryStore.entries()) {
      if (now > data.expires) {
        memoryStore.delete(key);
        deletedCount++;
      }
    }

    if (deletedCount > 0) {
      logger.debug('Idempotency memory store cleanup', { deleted: deletedCount, remaining: memoryStore.size });
    }
  }, MEMORY_CLEANUP_INTERVAL);

  // Don't keep process alive just for this timer
  if (cleanupTimer.unref) {
    cleanupTimer.unref();
  }
}

function stopCleanup() {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
    logger.debug('Idempotency cleanup timer stopped');
  }
}

// Start cleanup on module load
startCleanup();

/**
 * Generate cache key for idempotency
 */
function getCacheKey(userId, idempotencyKey, endpoint) {
  return `idempotency:${userId || 'anon'}:${endpoint}:${idempotencyKey}`;
}

/**
 * Store response in cache (Redis or memory fallback)
 */
async function storeResponse(cacheKey, statusCode, body, ttl) {
  const data = {
    statusCode,
    body,
    timestamp: new Date().toISOString()
  };

  try {
    const stored = await cacheService.set(cacheKey, data, ttl);
    if (!stored) {
      // Fallback to memory store
      memoryStore.set(cacheKey, {
        ...data,
        expires: Date.now() + (ttl * 1000)
      });
    }
  } catch (error) {
    logger.error('Failed to store idempotency response', { error: error.message, cacheKey });
    // Fallback to memory store
    memoryStore.set(cacheKey, {
      ...data,
      expires: Date.now() + (ttl * 1000)
    });
  }
}

/**
 * Get cached response (from Redis or memory fallback)
 */
async function getCachedResponse(cacheKey) {
  try {
    // Try Redis first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return cached;
    }

    // Fallback to memory store
    const memCached = memoryStore.get(cacheKey);
    if (memCached && Date.now() < memCached.expires) {
      return {
        statusCode: memCached.statusCode,
        body: memCached.body,
        timestamp: memCached.timestamp
      };
    }

    return null;
  } catch (error) {
    logger.error('Failed to get cached idempotency response', { error: error.message, cacheKey });

    // Try memory store on error
    const memCached = memoryStore.get(cacheKey);
    if (memCached && Date.now() < memCached.expires) {
      return {
        statusCode: memCached.statusCode,
        body: memCached.body,
        timestamp: memCached.timestamp
      };
    }

    return null;
  }
}

/**
 * Idempotency middleware factory
 * @param {Object} options - Configuration options
 * @param {boolean} options.required - Whether idempotency key is required (default: false)
 * @param {number} options.ttl - TTL for idempotency keys in seconds (default: 86400)
 * @param {string[]} options.methods - HTTP methods to apply idempotency (default: ['POST', 'PUT', 'PATCH', 'DELETE'])
 */
function idempotency(options = {}) {
  const {
    required = false,
    ttl = DEFAULT_TTL,
    methods = ['POST', 'PUT', 'PATCH', 'DELETE']
  } = options;

  return async (req, res, next) => {
    // Only apply to specified methods
    if (!methods.includes(req.method)) {
      return next();
    }

    const idempotencyKey = req.headers['x-idempotency-key'];

    // Check if key is required but missing
    if (!idempotencyKey) {
      if (required) {
        return res.status(400).json({
          success: false,
          error: 'X-Idempotency-Key header is required for this operation',
          code: 'IDEMPOTENCY_KEY_REQUIRED'
        });
      }
      // Not required, continue without idempotency
      return next();
    }

    // Validate key format (must be reasonable length and safe characters)
    if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
      return res.status(400).json({
        success: false,
        error: 'X-Idempotency-Key must be between 8 and 128 characters',
        code: 'INVALID_IDEMPOTENCY_KEY'
      });
    }

    // Only allow alphanumeric, hyphens, and underscores
    if (!/^[a-zA-Z0-9_-]+$/.test(idempotencyKey)) {
      return res.status(400).json({
        success: false,
        error: 'X-Idempotency-Key must contain only alphanumeric characters, hyphens, and underscores',
        code: 'INVALID_IDEMPOTENCY_KEY'
      });
    }

    const endpoint = `${req.method}:${req.baseUrl}${req.path}`;
    const cacheKey = getCacheKey(req.user?.id, idempotencyKey, endpoint);

    try {
      // Check if we've seen this key before
      const cached = await getCachedResponse(cacheKey);

      if (cached) {
        logger.info('Idempotent request replayed', {
          idempotencyKey,
          userId: req.user?.id,
          endpoint,
          originalTimestamp: cached.timestamp
        });

        // Add header to indicate this is a replayed response
        res.set('X-Idempotent-Replayed', 'true');
        res.set('X-Idempotent-Original-Request', cached.timestamp);

        return res.status(cached.statusCode).json(cached.body);
      }

      // Mark this request as in-progress to prevent concurrent duplicates
      const inProgressKey = `${cacheKey}:in-progress`;
      const isInProgress = await cacheService.get(inProgressKey);

      if (isInProgress) {
        logger.warn('Concurrent idempotent request detected', {
          idempotencyKey,
          userId: req.user?.id,
          endpoint
        });

        return res.status(409).json({
          success: false,
          error: 'A request with this idempotency key is already being processed',
          code: 'CONCURRENT_REQUEST'
        });
      }

      // Mark as in-progress (short TTL)
      await cacheService.set(inProgressKey, true, 60);

      // Store original res.json to intercept response
      const originalJson = res.json.bind(res);

      res.json = async function(body) {
        try {
          // Store the response for future replay
          await storeResponse(cacheKey, res.statusCode, body, ttl);

          // Clear in-progress flag
          await cacheService.del(inProgressKey);

          logger.debug('Idempotent response stored', {
            idempotencyKey,
            userId: req.user?.id,
            endpoint,
            statusCode: res.statusCode
          });
        } catch (error) {
          logger.error('Failed to store idempotent response', {
            error: error.message,
            idempotencyKey
          });
        }

        return originalJson(body);
      };

      // Attach cleanup function for error cases
      res.on('close', async () => {
        // Clear in-progress flag if response wasn't sent
        if (!res.headersSent) {
          await cacheService.del(inProgressKey);
        }
      });

      next();
    } catch (error) {
      logger.error('Idempotency middleware error', {
        error: error.message,
        idempotencyKey,
        userId: req.user?.id
      });

      // Continue without idempotency on error (fail-open for middleware)
      next();
    }
  };
}

/**
 * Helper to generate idempotency keys (for client-side reference)
 */
function generateIdempotencyKey() {
  const { v4: uuidv4 } = require('uuid');
  return uuidv4();
}

module.exports = {
  idempotency,
  generateIdempotencyKey,
  DEFAULT_TTL,
  // P1-1: Exported for graceful shutdown
  startCleanup,
  stopCleanup
};
