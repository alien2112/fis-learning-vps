const { getRedisClient, isRedisAvailable } = require('../config/redis');
const logger = require('../config/logger');
const CONSTANTS = require('../config/constants');

class CacheService {
  constructor() {
    this.redis = null;
    this.enabled = false;
  }

  async initialize() {
    try {
      this.redis = getRedisClient();
      this.enabled = this.redis ? await isRedisAvailable() : false;

      if (this.enabled) {
        logger.info('Cache service initialized with Redis');
      } else {
        logger.warn('Cache service disabled (Redis unavailable)');
      }
    } catch (error) {
      logger.error('Failed to initialize cache service:', { error: error.message });
      this.enabled = false;
    }
  }

  /**
   * Get value from cache
   */
  async get(key) {
    if (!this.enabled) return null;

    try {
      const value = await this.redis.get(key);
      if (value) {
        logger.debug(`Cache HIT: ${key}`);
        return JSON.parse(value);
      }
      logger.debug(`Cache MISS: ${key}`);
      return null;
    } catch (error) {
      logger.error(`Cache GET error for key ${key}:`, { error: error.message });
      return null;
    }
  }

  /**
   * Set value in cache with TTL (in seconds)
   */
  async set(key, value, ttl = CONSTANTS.CACHE.DEFAULT_TTL_SECONDS) {
    if (!this.enabled) return false;

    try {
      await this.redis.setex(key, ttl, JSON.stringify(value));
      logger.debug(`Cache SET: ${key} (TTL: ${ttl}s)`);
      return true;
    } catch (error) {
      logger.error(`Cache SET error for key ${key}:`, { error: error.message });
      return false;
    }
  }

  /**
   * Delete key from cache
   */
  async del(key) {
    if (!this.enabled) return false;

    try {
      await this.redis.del(key);
      logger.debug(`Cache DEL: ${key}`);
      return true;
    } catch (error) {
      logger.error(`Cache DEL error for key ${key}:`, { error: error.message });
      return false;
    }
  }

  /**
   * Delete keys matching pattern
   * Uses SCAN instead of KEYS to avoid blocking Redis
   */
  async delPattern(pattern) {
    if (!this.enabled) return false;

    try {
      const keys = [];
      const stream = this.redis.scanStream({
        match: pattern,
        count: CONSTANTS.CACHE.SCAN_COUNT
      });

      // Collect keys from stream
      for await (const batch of stream) {
        keys.push(...batch);

        // Delete in batches to avoid memory issues
        if (keys.length >= CONSTANTS.CACHE.PATTERN_DELETE_BATCH_SIZE) {
          if (keys.length > 0) {
            await this.redis.del(...keys);
            logger.debug(`Cache DEL PATTERN batch: ${pattern} (${keys.length} keys deleted)`);
          }
          keys.length = 0; // Clear array
        }
      }

      // Delete remaining keys
      if (keys.length > 0) {
        await this.redis.del(...keys);
        logger.debug(`Cache DEL PATTERN: ${pattern} (${keys.length} keys deleted)`);
      }

      return true;
    } catch (error) {
      logger.error(`Cache DEL PATTERN error for ${pattern}:`, { error: error.message });
      return false;
    }
  }

  /**
   * Cache-aside pattern helper
   * Tries cache first, then database, then caches result
   */
  async getOrSet(key, fetchFunction, ttl = CONSTANTS.CACHE.DEFAULT_TTL_SECONDS) {
    // Try cache first
    const cached = await this.get(key);
    if (cached !== null) {
      return cached;
    }

    // Fetch from database
    const value = await fetchFunction();

    // Cache the result
    if (value !== null && value !== undefined) {
      await this.set(key, value, ttl);
    }

    return value;
  }

  /**
   * Invalidate user cache
   */
  async invalidateUser(userId) {
    return this.delPattern(`user:${userId}:*`);
  }

  /**
   * Invalidate course cache
   */
  async invalidateCourses() {
    return this.delPattern('courses:*');
  }

  /**
   * Invalidate badges cache
   */
  async invalidateBadges() {
    return this.delPattern('badges:*');
  }

  /**
   * Invalidate localized cache across all supported locales
   * Useful when updating translations - deletes all language variants
   * @param {string} basePattern - Cache key pattern without locale suffix
   * @param {string[]} locales - Array of locales to invalidate (defaults to all supported)
   * @example
   *   // Invalidate all language variants of a reward
   *   await invalidateLocalized('rewards:item:scholar-avatar');
   *   // Deletes: rewards:item:scholar-avatar:lang:en, rewards:item:scholar-avatar:lang:ar
   */
  async invalidateLocalized(basePattern, locales = CONSTANTS.LOCALIZATION.SUPPORTED_LOCALES) {
    if (!this.enabled) return false;

    try {
      const patterns = locales.map(locale => `${basePattern}:lang:${locale}`);

      for (const pattern of patterns) {
        await this.delPattern(pattern);
      }

      logger.debug(`Cache invalidated for localized pattern: ${basePattern} (locales: ${locales.join(', ')})`);
      return true;
    } catch (error) {
      logger.error(`Cache invalidate localized error for ${basePattern}:`, { error: error.message });
      return false;
    }
  }

  /**
   * Set value only if key doesn't exist (for deduplication)
   * @param {string} key - Cache key
   * @param {string} value - Value to set
   * @param {number} ttl - TTL in seconds
   * @returns {Promise<boolean>} True if key was set (not duplicate), false if key existed
   */
  async setnx(key, value, ttl) {
    if (!this.enabled) return true; // Allow through if cache disabled

    try {
      // Use SET with NX and EX options for atomic operation
      const result = await this.redis.set(key, value, 'EX', ttl, 'NX');
      return result === 'OK';
    } catch (error) {
      logger.error(`Cache SETNX error for key ${key}:`, { error: error.message });
      return true; // On error, allow through
    }
  }

  /**
   * Increment a counter (for rate limiting)
   * @param {string} key - Cache key
   * @returns {Promise<number>} New counter value
   */
  async incr(key) {
    if (!this.enabled) return 1;

    try {
      return await this.redis.incr(key);
    } catch (error) {
      logger.error(`Cache INCR error for key ${key}:`, { error: error.message });
      return 1;
    }
  }

  /**
   * Set expiration on an existing key
   * @param {string} key - Cache key
   * @param {number} ttl - TTL in seconds
   * @returns {Promise<boolean>} Success status
   */
  async expire(key, ttl) {
    if (!this.enabled) return false;

    try {
      await this.redis.expire(key, ttl);
      return true;
    } catch (error) {
      logger.error(`Cache EXPIRE error for key ${key}:`, { error: error.message });
      return false;
    }
  }

  /**
   * Get TTL of a key
   * @param {string} key - Cache key
   * @returns {Promise<number>} TTL in seconds, -1 if no expiry, -2 if key doesn't exist
   */
  async ttl(key) {
    if (!this.enabled) return -2;

    try {
      return await this.redis.ttl(key);
    } catch (error) {
      logger.error(`Cache TTL error for key ${key}:`, { error: error.message });
      return -2;
    }
  }

  /**
   * Get cache statistics
   */
  async getStats() {
    if (!this.enabled) {
      return { enabled: false };
    }

    try {
      const info = await this.redis.info('stats');
      const dbSize = await this.redis.dbsize();

      return {
        enabled: true,
        keys: dbSize,
        info: info,
      };
    } catch (error) {
      logger.error('Failed to get cache stats:', { error: error.message });
      return { enabled: true, error: error.message };
    }
  }

  /**
   * Close cache service connections
   */
  async close() {
    if (this.redis) {
      try {
        await this.redis.quit();
        logger.info('Cache service closed');
      } catch (error) {
        logger.error('Error closing cache service:', { error: error.message });
      }
      this.redis = null;
      this.enabled = false;
    }
  }
}

// Singleton instance
const cacheService = new CacheService();

module.exports = cacheService;
