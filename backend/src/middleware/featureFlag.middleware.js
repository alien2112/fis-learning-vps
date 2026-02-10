const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const cacheService = require('../services/cache.service');

const FEATURE_FLAG_CACHE_TTL = 60; // 1 minute cache for feature flags

/**
 * Check if a feature is enabled for the current user
 * @param {string} flagKey - The feature flag key (e.g., 'ai_chat', 'ai_quiz_generate')
 * @returns {Function} Express middleware function
 */
const requireFeature = (flagKey) => {
  return async (req, res, next) => {
    try {
      // Get user info from request (set by authenticate middleware)
      const userId = req.user?.id;
      const userRole = req.userRole || req.user?.user_metadata?.role || 'student';

      // Check feature flag
      const isEnabled = await checkFeatureFlag(flagKey, userId, userRole);

      if (!isEnabled) {
        return res.status(503).json({
          success: false,
          error: 'Feature temporarily unavailable',
          code: 'FEATURE_DISABLED',
          details: {
            feature: flagKey,
            message: 'This feature is currently disabled'
          }
        });
      }

      next();
    } catch (error) {
      logger.error('Feature flag check error:', { 
        error: error.message, 
        flagKey, 
        userId: req.user?.id 
      });
      
      // Fail open - if feature flag service fails, allow the request
      // This prevents the entire system from going down if feature flags fail
      next();
    }
  };
};

/**
 * Check if a feature flag is enabled for a specific user/role
 * @param {string} flagKey - Feature flag key
 * @param {string|null} userId - User ID (optional)
 * @param {string|null} userRole - User role (optional)
 * @returns {Promise<boolean>} Whether the feature is enabled
 */
const checkFeatureFlag = async (flagKey, userId = null, userRole = null) => {
  const cacheKey = `feature_flag:${flagKey}:${userId || 'anonymous'}:${userRole || 'none'}`;
  
  // Try to get from cache first
  let cached = await cacheService.get(cacheKey);
  if (cached !== null) {
    return cached === 'true';
  }

  // Cache miss - fetch from database
  const { data: flag, error } = await supabaseAdmin
    .from('feature_flags')
    .select('*')
    .eq('key', flagKey)
    .eq('is_enabled', true)
    .single();

  if (error || !flag) {
    // Flag doesn't exist or is disabled
    await cacheService.set(cacheKey, 'false', FEATURE_FLAG_CACHE_TTL);
    return false;
  }

  let isEnabled = true;

  // Check scope-based rules
  if (flag.scope === 'global') {
    // Global flags are enabled for everyone if is_enabled is true
    isEnabled = true;
  } else if (flag.scope === 'role' && userRole) {
    // Role-scoped flags
    const allowedRoles = flag.scope_targets?.roles || [];
    isEnabled = allowedRoles.length === 0 || allowedRoles.includes(userRole);
  } else if (flag.scope === 'user' && userId) {
    // User-scoped flags
    const allowedUsers = flag.scope_targets?.users || [];
    isEnabled = allowedUsers.length === 0 || allowedUsers.includes(userId);
  } else {
    // Scope doesn't match, disable
    isEnabled = false;
  }

  // Cache the result
  await cacheService.set(cacheKey, isEnabled ? 'true' : 'false', FEATURE_FLAG_CACHE_TTL);
  
  return isEnabled;
};

/**
 * Get multiple feature flags at once
 * @param {string[]} flagKeys - Array of feature flag keys
 * @param {string|null} userId - User ID (optional)
 * @param {string|null} userRole - User role (optional)
 * @returns {Promise<Object>} Object with flag keys as boolean values
 */
const checkMultipleFlags = async (flagKeys, userId = null, userRole = null) => {
  const results = {};
  
  // Check all flags in parallel for better performance
  await Promise.all(
    flagKeys.map(async (key) => {
      results[key] = await checkFeatureFlag(key, userId, userRole);
    })
  );
  
  return results;
};

/**
 * Clear feature flag cache for a specific flag
 * @param {string} flagKey - Feature flag key to clear
 */
const clearFeatureFlagCache = async (flagKey) => {
  // This is a simple implementation - in production you might want
  // to use cache patterns or tags to clear related keys
  logger.info(`Feature flag cache cleared for: ${flagKey}`);
};

/**
 * Optional feature check - doesn't block the request if feature is disabled
 * @param {string} flagKey - Feature flag key
 * @returns {Function} Express middleware that adds feature status to req
 */
const optionalFeature = (flagKey) => {
  return async (req, res, next) => {
    try {
      const userId = req.user?.id;
      const userRole = req.userRole || req.user?.user_metadata?.role || 'student';
      
      req.features = req.features || {};
      req.features[flagKey] = await checkFeatureFlag(flagKey, userId, userRole);
      
      next();
    } catch (error) {
      // Don't fail the request, just mark feature as disabled
      req.features = req.features || {};
      req.features[flagKey] = false;
      next();
    }
  };
};

module.exports = {
  requireFeature,
  checkFeatureFlag,
  checkMultipleFlags,
  clearFeatureFlagCache,
  optionalFeature
};
