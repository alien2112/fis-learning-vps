/**
 * Request Context Utility
 * Provides request ID propagation across async call chains
 *
 * PRODUCTION HARDENING (2026-01-21):
 * - Uses AsyncLocalStorage for request context
 * - Enables request tracing across services
 *
 * Usage:
 *   // In middleware (already done in index.js)
 *   requestContext.run({ requestId }, () => next());
 *
 *   // In any service
 *   const { requestId } = requestContext.getContext();
 */

const { AsyncLocalStorage } = require('async_hooks');
// P3-6: Move require to module top to avoid dynamic require overhead in hot path
const { v4: uuidv4 } = require('uuid');

// Create AsyncLocalStorage instance
const asyncLocalStorage = new AsyncLocalStorage();

/**
 * Run a function within a request context
 * @param {Object} context - Context object containing requestId, userId, etc.
 * @param {Function} fn - Function to run within context
 */
function run(context, fn) {
  return asyncLocalStorage.run(context, fn);
}

/**
 * Get the current request context
 * @returns {Object} Current context or empty object if not in context
 */
function getContext() {
  return asyncLocalStorage.getStore() || {};
}

/**
 * Get the current request ID
 * @returns {string|null} Request ID or null if not available
 */
function getRequestId() {
  const context = getContext();
  return context.requestId || null;
}

/**
 * Get the current user ID
 * @returns {string|null} User ID or null if not available
 */
function getUserId() {
  const context = getContext();
  return context.userId || null;
}

/**
 * Update the current context (merge with existing)
 * @param {Object} updates - Properties to update in context
 */
function updateContext(updates) {
  const current = getContext();
  Object.assign(current, updates);
}

/**
 * Express middleware to set up request context
 * Should be used early in middleware chain
 */
function middleware(req, res, next) {
  const logger = require('../config/logger');

  const context = {
    requestId: req.requestId || req.headers['x-request-id'] || generateRequestId(),
    startTime: Date.now(),
    method: req.method,
    path: req.path,
    userId: req.user?.id || null
  };

  // Store requestId on req object for backward compatibility
  req.requestId = context.requestId;
  req.id = context.requestId; // Alias for backwards compatibility

  // Create child logger with request ID context
  req.logger = logger.child({ requestId: context.requestId });

  // Set response header
  res.setHeader('X-Request-ID', context.requestId);

  run(context, () => {
    // Update userId after auth middleware runs
    res.on('finish', () => {
      // Log request completion with context
    });
    next();
  });
}

/**
 * Generate a unique request ID
 */
function generateRequestId() {
  return uuidv4();
}

/**
 * Create a Supabase query comment with request context
 * Useful for tracing queries in database logs
 */
function getQueryComment() {
  const context = getContext();
  if (!context.requestId) {
    return '';
  }

  const parts = [
    `request_id:${context.requestId}`,
    context.userId ? `user_id:${context.userId}` : null
  ].filter(Boolean);

  return `/* ${parts.join(' ')} */`;
}

/**
 * Wrap a logger to include request context
 * @param {Object} logger - Winston logger instance
 * @returns {Object} Wrapped logger with context
 */
function wrapLogger(logger) {
  const logWithContext = (level) => (message, meta = {}) => {
    const context = getContext();
    logger[level](message, {
      ...meta,
      requestId: context.requestId,
      userId: context.userId
    });
  };

  return {
    error: logWithContext('error'),
    warn: logWithContext('warn'),
    info: logWithContext('info'),
    debug: logWithContext('debug'),
    http: logWithContext('http')
  };
}

module.exports = {
  run,
  getContext,
  getRequestId,
  getUserId,
  updateContext,
  middleware,
  getQueryComment,
  wrapLogger,
  asyncLocalStorage
};
