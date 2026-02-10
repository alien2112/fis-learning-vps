/**
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20
 * Phase 2.2: Prometheus Metrics Routes
 *
 * Exposes Prometheus metrics at /metrics endpoint
 *
 * Security: This endpoint should be protected in production
 *   - Use IP whitelist (only allow Prometheus server)
 *   - Or use authentication
 *   - Or deploy on internal network only
 *
 * Example Prometheus scrape config:
 *   - job_name: 'fis-api'
 *     static_configs:
 *       - targets: ['localhost:3000']
 *     metrics_path: /metrics
 *     scrape_interval: 15s
 *
 * To disable: Set METRICS_ENABLED=false in environment
 * =============================================================================
 */

const express = require('express');
const router = express.Router();
const { register, metricsEnabled } = require('../config/metrics');

/**
 * GET /metrics
 * Returns Prometheus metrics in text format
 *
 * Security considerations:
 * - In production, restrict access to this endpoint
 * - Only allow Prometheus scraper IPs
 */
router.get('/', async (req, res) => {
  // Check if metrics are enabled
  if (!metricsEnabled) {
    return res.status(503).json({
      success: false,
      error: 'Metrics are disabled',
      code: 'METRICS_DISABLED'
    });
  }

  // Optional: IP whitelist check for production
  const allowedIPs = process.env.METRICS_ALLOWED_IPS;
  if (allowedIPs) {
    const clientIP = req.ip || req.connection.remoteAddress;
    const allowed = allowedIPs.split(',').map(ip => ip.trim());

    if (!allowed.includes(clientIP) && !allowed.includes('*')) {
      return res.status(403).json({
        success: false,
        error: 'Access denied to metrics endpoint',
        code: 'METRICS_ACCESS_DENIED'
      });
    }
  }

  try {
    // Set content type for Prometheus
    res.set('Content-Type', register.contentType);

    // Return metrics
    const metrics = await register.metrics();
    res.end(metrics);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to collect metrics',
      code: 'METRICS_ERROR',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

/**
 * GET /metrics/json
 * Returns metrics in JSON format (for debugging)
 * Only available in development mode
 */
router.get('/json', async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({
      success: false,
      error: 'Not found',
      code: 'NOT_FOUND'
    });
  }

  if (!metricsEnabled) {
    return res.status(503).json({
      success: false,
      error: 'Metrics are disabled',
      code: 'METRICS_DISABLED'
    });
  }

  try {
    const metricsJson = await register.getMetricsAsJSON();
    res.json({
      success: true,
      data: metricsJson
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to collect metrics',
      code: 'METRICS_ERROR',
      details: error.message
    });
  }
});

module.exports = router;
