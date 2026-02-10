/**
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20
 * Phase 2.2: Prometheus Metrics Middleware
 *
 * This middleware tracks HTTP request metrics for Prometheus monitoring.
 * It captures:
 *   - Request duration
 *   - Request count
 *   - Active connections
 *
 * Low overhead: ~0.1ms per request
 *
 * To disable: Set METRICS_ENABLED=false in environment
 * =============================================================================
 */

const { metrics, metricsEnabled, helpers } = require('../config/metrics');

/**
 * Metrics middleware
 * Tracks HTTP request duration and counts
 */
const metricsMiddleware = (req, res, next) => {
  // Skip if metrics are disabled
  if (!metricsEnabled) {
    return next();
  }

  // Skip metrics endpoint to avoid recursion
  if (req.path === '/metrics') {
    return next();
  }

  // Track active connections
  metrics.httpActiveConnections.inc();

  // Start timer using high-resolution time
  const startTime = process.hrtime.bigint();

  // Capture response finish
  res.on('finish', () => {
    // Calculate duration in seconds
    const endTime = process.hrtime.bigint();
    const durationNs = Number(endTime - startTime);
    const durationSeconds = durationNs / 1e9;

    // Get normalized route pattern (prevents high cardinality)
    const route = helpers.getRoutePattern(req);

    // Record metrics
    helpers.recordHttpRequest(
      req.method,
      route,
      res.statusCode,
      durationSeconds
    );

    // Decrement active connections
    metrics.httpActiveConnections.dec();
  });

  // Handle connection close (client disconnected before response)
  res.on('close', () => {
    if (!res.finished) {
      metrics.httpActiveConnections.dec();
    }
  });

  next();
};

module.exports = metricsMiddleware;
