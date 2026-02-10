const crypto = require('crypto');
const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const cacheService = require('../services/cache.service');

const API_KEY_CACHE_TTL = 300; // 5 minutes cache for API keys

/**
 * API Key Authentication Middleware
 * Validates API keys and enforces scoped permissions
 * @param {string[]} requiredPermissions - Array of required permission keys
 * @returns {Function} Express middleware function
 */
const authenticateApiKey = (requiredPermissions = []) => {
  return async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization;
      const apiKeyHeader = req.headers['x-api-key'];

      // Check both Authorization: Bearer and X-API-Key headers
      let apiKey = null;
      
      if (authHeader && authHeader.startsWith('Bearer ')) {
        apiKey = authHeader.split(' ')[1];
      } else if (apiKeyHeader) {
        apiKey = apiKeyHeader;
      }

      if (!apiKey) {
        return res.status(401).json({
          success: false,
          error: 'API key required',
          code: 'API_KEY_REQUIRED'
        });
      }

      // Validate API key and get permissions
      const keyData = await validateApiKey(apiKey);
      
      if (!keyData) {
        return res.status(401).json({
          success: false,
          error: 'Invalid or expired API key',
          code: 'INVALID_API_KEY'
        });
      }

      // Check if key has required permissions
      if (requiredPermissions.length > 0) {
        const hasPermission = requiredPermissions.every(permission => 
          keyData.permissions.includes(permission)
        );

        if (!hasPermission) {
          return res.status(403).json({
            success: false,
            error: 'Insufficient API key permissions',
            code: 'INSUFFICIENT_API_PERMISSIONS',
            details: {
              required: requiredPermissions,
              available: keyData.permissions
            }
          });
        }
      }

      // Attach API key info to request
      req.apiKey = {
        id: keyData.id,
        name: keyData.name,
        permissions: keyData.permissions,
        rateLimit: keyData.rate_limit,
        createdBy: keyData.created_by
      };

      // Update last used timestamp
      await updateApiKeyUsage(keyData.id);

      next();
    } catch (error) {
      logger.error('API key authentication error:', { 
        error: error.message,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });
      
      return res.status(500).json({
        success: false,
        error: 'API key authentication failed',
        code: 'API_KEY_AUTH_ERROR'
      });
    }
  };
};

/**
 * Validate an API key against the database
 * @param {string} apiKey - The API key to validate
 * @returns {Promise<Object|null>} API key data or null if invalid
 */
const validateApiKey = async (apiKey) => {
  // Hash the API key for comparison
  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');
  
  // Check cache first
  const cacheKey = `api_key:${keyHash}`;
  let cached = await cacheService.get(cacheKey);
  
  if (cached) {
    return cached === 'invalid' ? null : cached;
  }

  // Query database
  const { data, error } = await supabaseAdmin
    .from('admin_api_keys')
    .select(`
      id,
      name,
      permissions,
      rate_limit,
      created_by,
      expires_at,
      is_active
    `)
    .eq('key_hash', keyHash)
    .eq('is_active', true)
    .single();

  if (error) {
    // Cache invalid result to prevent repeated DB queries
    await cacheService.set(cacheKey, 'invalid', API_KEY_CACHE_TTL);
    return null;
  }

  // Check if key has expired
  if (data.expires_at && new Date(data.expires_at) < new Date()) {
    await cacheService.set(cacheKey, 'invalid', API_KEY_CACHE_TTL);
    return null;
  }

  // Cache valid key data
  await cacheService.set(cacheKey, data, API_KEY_CACHE_TTL);
  
  return data;
};

/**
 * Update API key last used timestamp
 * @param {string} keyId - API key ID
 */
const updateApiKeyUsage = async (keyId) => {
  try {
    await supabaseAdmin
      .from('admin_api_keys')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', keyId);
  } catch (error) {
    logger.error('Failed to update API key usage:', { keyId, error: error.message });
  }
};

/**
 * Rate limiting middleware specifically for API keys
 * @param {number} defaultLimit - Default rate limit if not specified on key
 * @returns {Function} Express middleware function
 */
const apiKeyRateLimit = (defaultLimit = 100) => {
  const requests = new Map(); // In production, use Redis for distributed rate limiting

  return async (req, res, next) => {
    if (!req.apiKey) {
      return next();
    }

    const keyId = req.apiKey.id;
    const limit = req.apiKey.rateLimit || defaultLimit;
    const windowMs = 60 * 1000; // 1 minute window
    const now = Date.now();
    const windowStart = now - windowMs;

    // Get existing requests for this key
    const keyRequests = requests.get(keyId) || [];
    
    // Filter out old requests outside the window
    const validRequests = keyRequests.filter(timestamp => timestamp > windowStart);
    
    // Check if limit exceeded
    if (validRequests.length >= limit) {
      return res.status(429).json({
        success: false,
        error: 'API rate limit exceeded',
        code: 'RATE_LIMIT_EXCEEDED',
        details: {
          limit,
          windowMs,
          resetTime: new Date(validRequests[0] + windowMs).toISOString()
        }
      });
    }

    // Add current request
    validRequests.push(now);
    requests.set(keyId, validRequests);

    // Set rate limit headers
    res.set({
      'X-RateLimit-Limit': String(limit),
      'X-RateLimit-Remaining': String(limit - validRequests.length),
      'X-RateLimit-Reset': new Date(validRequests[0] + windowMs).toISOString()
    });

    next();
  };
};

/**
 * Clear API key cache
 * @param {string} apiKey - The API key to clear from cache
 */
const clearApiKeyCache = async (apiKey) => {
  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');
  const cacheKey = `api_key:${keyHash}`;
  await cacheService.del(cacheKey);
  logger.info(`API key cache cleared for hash: ${keyHash.substring(0, 8)}...`);
};

/**
 * Generate a new API key
 * @param {string} prefix - Key prefix (e.g., 'fis_live', 'fis_test')
 * @returns {Object} Generated key and hash
 */
const generateApiKey = (prefix = 'fis_live') => {
  const randomBytes = crypto.randomBytes(32).toString('hex');
  const apiKey = `${prefix}_${randomBytes}`;
  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');
  const keyPrefix = apiKey.substring(0, 8); // First 8 chars for display

  return {
    apiKey,
    keyHash,
    keyPrefix
  };
};

/**
 * Verify HMAC signature for webhook requests
 * @param {string} secret - Webhook secret
 * @returns {Function} Express middleware function
 */
const verifyWebhookSignature = (secret) => {
  return (req, res, next) => {
    try {
      const signature = req.headers['x-fis-signature'];
      
      if (!signature) {
        return res.status(401).json({
          success: false,
          error: 'Webhook signature required',
          code: 'SIGNATURE_REQUIRED'
        });
      }

      // Calculate expected signature
      const payload = JSON.stringify(req.body);
      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(payload)
        .digest('hex');

      // Compare signatures
      if (signature !== expectedSignature) {
        return res.status(401).json({
          success: false,
          error: 'Invalid webhook signature',
          code: 'INVALID_SIGNATURE'
        });
      }

      next();
    } catch (error) {
      logger.error('Webhook signature verification error:', { error: error.message });
      return res.status(500).json({
        success: false,
        error: 'Signature verification failed',
        code: 'SIGNATURE_VERIFICATION_ERROR'
      });
    }
  };
};

module.exports = {
  authenticateApiKey,
  apiKeyRateLimit,
  clearApiKeyCache,
  generateApiKey,
  verifyWebhookSignature
};
