const express = require('express');
const { supabaseAdmin, checkHealth: checkDbHealth, connectionInfo: dbConnectionInfo } = require('../config/supabase');
const { isRedisAvailable } = require('../config/redis');
const cacheService = require('../services/cache.service');
const { getHealthStatus: getRealtimeHealth } = require('../services/realtime.service');
const { getAllCircuitBreakerStatus } = require('../utils/circuitBreaker');
const auditLogService = require('../services/auditLog.service');
const os = require('os');
const { localizationMiddleware } = require('../middleware/localization.middleware');

const router = express.Router();

/**
 * @route   GET /health
 * @desc    Basic health check
 * @access  Public
 */
router.get('/', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

/**
 * @route   GET /health/detailed
 * @desc    Detailed health check with all services
 * @access  Public (but should be restricted in production)
 */
router.get('/detailed', async (req, res) => {
  const checks = {};

  // Check database
  try {
    const start = Date.now();
    await supabaseAdmin.from('users').select('id').limit(1);
    checks.database = {
      status: 'up',
      latency: Date.now() - start,
    };
  } catch (error) {
    checks.database = {
      status: 'down',
      error: error.message,
    };
  }

  // Check Redis
  try {
    const start = Date.now();
    const available = await isRedisAvailable();
    checks.redis = {
      status: available ? 'up' : 'down',
      latency: available ? Date.now() - start : null,
    };
  } catch (error) {
    checks.redis = {
      status: 'down',
      error: error.message,
    };
  }

  // System resources
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;

  const resources = {
    memory: {
      total: Math.round(totalMem / 1024 / 1024), // MB
      used: Math.round(usedMem / 1024 / 1024), // MB
      free: Math.round(freeMem / 1024 / 1024), // MB
      percentage: Math.round((usedMem / totalMem) * 100),
    },
    cpu: {
      cores: os.cpus().length,
      loadAverage: os.loadavg(),
    },
    uptime: {
      process: Math.round(process.uptime()),
      system: Math.round(os.uptime()),
    },
  };

  // Check cache service
  try {
    const cacheStats = await cacheService.getStats();
    checks.cache = {
      status: cacheStats.enabled ? 'up' : 'down',
      keys: cacheStats.keys || 0,
      enabled: cacheStats.enabled,
    };
  } catch (error) {
    checks.cache = {
      status: 'down',
      error: error.message,
    };
  }

  // Check realtime service (WebSocket)
  try {
    const realtimeHealth = getRealtimeHealth();
    checks.realtime = {
      status: realtimeHealth.healthy ? 'up' : 'down',
      ...realtimeHealth
    };
  } catch (error) {
    checks.realtime = {
      status: 'unknown',
      error: error.message,
    };
  }

  // Check circuit breakers
  try {
    const circuitBreakers = getAllCircuitBreakerStatus();
    const openBreakers = Object.values(circuitBreakers).filter(cb => cb.state === 'OPEN');
    checks.circuitBreakers = {
      status: openBreakers.length === 0 ? 'up' : 'degraded',
      total: Object.keys(circuitBreakers).length,
      open: openBreakers.length,
      details: circuitBreakers
    };
  } catch (error) {
    checks.circuitBreakers = {
      status: 'unknown',
      error: error.message,
    };
  }

  // Check audit log queue
  try {
    const queueStats = auditLogService.getQueueStats();
    checks.auditLogQueue = {
      status: queueStats.queueSize > queueStats.maxQueueSize * 0.8 ? 'warning' : 'up',
      queueSize: queueStats.queueSize,
      maxQueueSize: queueStats.maxQueueSize,
      isProcessing: queueStats.isProcessing
    };
  } catch (error) {
    checks.auditLogQueue = {
      status: 'unknown',
      error: error.message,
    };
  }

  // Overall status
  const criticalServices = ['database'];
  const criticalUp = criticalServices.every(service => 
    checks[service] && checks[service].status === 'up'
  );
  const allUp = Object.values(checks).every(check => check.status === 'up');
  const overallStatus = criticalUp ? (allUp ? 'healthy' : 'degraded') : 'unhealthy';

  const statusCode = overallStatus === 'healthy' ? 200 : overallStatus === 'degraded' ? 200 : 503;

  res.status(statusCode).json({
    status: overallStatus,
    timestamp: new Date().toISOString(),
    checks,
    resources,
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
  });
});

/**
 * @route   GET /health/ready
 * @desc    Readiness probe for Kubernetes/container orchestration
 * @desc    Checks critical dependencies only
 * @access  Public
 */
router.get('/ready', async (req, res) => {
  const checks = {
    database: { status: 'unknown' },
    redis: { status: 'unknown' }
  };

  // Check database connectivity (critical)
  try {
    const start = Date.now();
    const { error } = await supabaseAdmin.from('users').select('id').limit(1);
    if (error) throw error;
    checks.database = {
      status: 'ok',
      latency_ms: Date.now() - start
    };
  } catch (error) {
    checks.database = {
      status: 'error',
      error: error.message
    };
  }

  // Check Redis (non-critical - degraded if down)
  try {
    const start = Date.now();
    const available = await isRedisAvailable();
    checks.redis = {
      status: available ? 'ok' : 'unavailable',
      latency_ms: available ? Date.now() - start : null
    };
  } catch (error) {
    checks.redis = {
      status: 'error',
      error: error.message
    };
  }

  // Determine overall readiness
  const databaseReady = checks.database.status === 'ok';
  const redisReady = checks.redis.status === 'ok';

  const status = databaseReady ? (redisReady ? 'ready' : 'degraded') : 'not_ready';
  const statusCode = databaseReady ? 200 : 503;

  res.status(statusCode).json({
    status,
    checks,
    timestamp: new Date().toISOString()
  });
});

/**
 * @route   GET /health/live
 * @desc    Liveness probe - indicates if the app is alive (not deadlocked)
 * @access  Public
 */
router.get('/live', (req, res) => {
  res.json({
    status: 'alive',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

/**
 * @route   GET /health/cache
 * @desc    Cache statistics
 * @access  Public (restrict in production)
 */
router.get('/cache', async (req, res) => {
  const stats = await cacheService.getStats();
  res.json(stats);
});

/**
 * @route   GET /health/app-version
 * @desc    Get app version info for Flutter app update checking
 * @access  Public
 */
router.get('/app-version', (req, res) => {
  const clientVersion = req.headers['x-app-version'];
  const platform = req.headers['x-platform'] || 'unknown'; // ios, android

  const currentVersion = 2;
  const minimumVersion = 1;
  const forceUpdate = process.env.APP_FORCE_UPDATE === 'true';
  const updateUrl = platform === 'ios' 
    ? process.env.APP_STORE_URL || 'https://apps.apple.com'
    : process.env.PLAY_STORE_URL || 'https://play.google.com/store/apps/details?id=com.fis_learning&pli=1';

  // Simple semver comparison (basic)
  const isUpdateRequired = clientVersion && compareVersions(clientVersion, minimumVersion) < 0;
  const isUpdateAvailable = clientVersion && compareVersions(clientVersion, currentVersion) < 0;

  res.json({
    current_version: currentVersion,
    minimum_version: minimumVersion,
    client_version: clientVersion || null,
    update_available: isUpdateAvailable,
    update_required: isUpdateRequired || forceUpdate,
    force_update: forceUpdate,
    update_url: updateUrl,
    release_notes: process.env.APP_RELEASE_NOTES || null,
    maintenance_mode: process.env.APP_MAINTENANCE_MODE === 'true',
    maintenance_message: process.env.APP_MAINTENANCE_MESSAGE || null,
    timestamp: new Date().toISOString()
  });
});

/**
 * Simple semver comparison
 * Returns: -1 if v1 < v2, 0 if equal, 1 if v1 > v2
 */
function compareVersions(v1, v2) {
  // Handle null/undefined values
  if (!v1 || !v2) {
    return 0; // Treat as equal if either is missing
  }
  
  // Convert to strings to handle numeric versions
  const strV1 = String(v1);
  const strV2 = String(v2);
  
  const parts1 = strV1.split('.').map(Number);
  const parts2 = strV2.split('.').map(Number);
  
  for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
    const a = parts1[i] || 0;
    const b = parts2[i] || 0;
    if (a < b) return -1;
    if (a > b) return 1;
  }
  return 0;
}

module.exports = router;
