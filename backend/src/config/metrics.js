/**
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20
 * Phase 2.2: Prometheus Metrics Configuration
 *
 * This module sets up Prometheus metrics for monitoring the Express application.
 * Metrics are exposed at /metrics endpoint for Prometheus scraping.
 *
 * Key metrics:
 *   - HTTP request duration (histogram)
 *   - HTTP request total (counter)
 *   - Active connections (gauge)
 *   - Event loop lag (gauge)
 *   - Node.js default metrics (memory, CPU, GC)
 *
 * Dashboard: Import these metrics into Grafana for visualization
 * Alerting: Set up Prometheus alerts based on these metrics
 *
 * To disable: Set METRICS_ENABLED=false in environment
 * =============================================================================
 */

const client = require('prom-client');
const logger = require('./logger');

// Check if metrics are enabled
const metricsEnabled = process.env.METRICS_ENABLED !== 'false';

// Create a Registry
const register = new client.Registry();

// Add default labels
register.setDefaultLabels({
  app: 'fis-api',
  env: process.env.NODE_ENV || 'development'
});

// Collect default Node.js metrics (GC, memory, event loop, etc.)
if (metricsEnabled) {
  client.collectDefaultMetrics({
    register,
    prefix: 'fis_',
    gcDurationBuckets: [0.001, 0.01, 0.1, 1, 2, 5]
  });
}

// =============================================================================
// HTTP METRICS
// =============================================================================

/**
 * HTTP Request Duration Histogram
 * Tracks the duration of HTTP requests in seconds
 * Labels: method, route, status_code
 */
const httpRequestDuration = new client.Histogram({
  name: 'fis_http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [register]
});

/**
 * HTTP Request Counter
 * Counts total number of HTTP requests
 * Labels: method, route, status_code
 */
const httpRequestTotal = new client.Counter({
  name: 'fis_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register]
});

/**
 * Active HTTP Connections Gauge
 * Tracks the number of currently active HTTP connections
 */
const httpActiveConnections = new client.Gauge({
  name: 'fis_http_active_connections',
  help: 'Number of active HTTP connections',
  registers: [register]
});

// =============================================================================
// BUSINESS METRICS
// =============================================================================

/**
 * AI Request Duration Histogram
 * Tracks the duration of AI API calls
 * Labels: provider (openai, gemini), operation, status
 */
const aiRequestDuration = new client.Histogram({
  name: 'fis_ai_request_duration_seconds',
  help: 'Duration of AI API calls in seconds',
  labelNames: ['provider', 'operation', 'status'],
  buckets: [0.5, 1, 2, 5, 10, 30, 60],
  registers: [register]
});

/**
 * AI Request Cost Counter
 * Tracks the cost of AI API calls in dollars
 * Labels: provider, operation
 */
const aiRequestCost = new client.Counter({
  name: 'fis_ai_request_cost_dollars',
  help: 'Cost of AI API calls in dollars',
  labelNames: ['provider', 'operation'],
  registers: [register]
});

/**
 * AI Request Counter
 * Counts total number of AI requests
 * Labels: provider, operation, status
 */
const aiRequestTotal = new client.Counter({
  name: 'fis_ai_requests_total',
  help: 'Total number of AI requests',
  labelNames: ['provider', 'operation', 'status'],
  registers: [register]
});

// =============================================================================
// DATABASE METRICS
// =============================================================================

/**
 * Database Query Duration Histogram
 * Tracks the duration of database queries
 * Labels: operation (select, insert, update, delete), table
 */
const dbQueryDuration = new client.Histogram({
  name: 'fis_db_query_duration_seconds',
  help: 'Duration of database queries in seconds',
  labelNames: ['operation', 'table'],
  buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1],
  registers: [register]
});

// =============================================================================
// CACHE METRICS
// =============================================================================

/**
 * Cache Hit Counter
 * Counts cache hits
 * Labels: cache_type (redis, memory)
 */
const cacheHits = new client.Counter({
  name: 'fis_cache_hits_total',
  help: 'Number of cache hits',
  labelNames: ['cache_type'],
  registers: [register]
});

/**
 * Cache Miss Counter
 * Counts cache misses
 * Labels: cache_type (redis, memory)
 */
const cacheMisses = new client.Counter({
  name: 'fis_cache_misses_total',
  help: 'Number of cache misses',
  labelNames: ['cache_type'],
  registers: [register]
});

// =============================================================================
// RATE LIMITING METRICS
// =============================================================================

/**
 * Rate Limit Hit Counter
 * Counts rate limit hits
 * Labels: endpoint, limit_type (global, ai, otp)
 */
const rateLimitHits = new client.Counter({
  name: 'fis_rate_limit_hits_total',
  help: 'Number of rate limit hits',
  labelNames: ['endpoint', 'limit_type'],
  registers: [register]
});

// =============================================================================
// NOTIFICATION METRICS
// =============================================================================

/**
 * Notification Created Counter
 * Counts notifications created
 * Labels: type, priority
 */
const notificationsCreated = new client.Counter({
  name: 'fis_notifications_created_total',
  help: 'Total notifications created',
  labelNames: ['type', 'priority'],
  registers: [register]
});

/**
 * Notification Deduplicated Counter
 * Counts notifications skipped due to deduplication
 */
const notificationsDeduplicated = new client.Counter({
  name: 'fis_notifications_deduplicated_total',
  help: 'Notifications skipped due to deduplication',
  registers: [register]
});

/**
 * Notification Rate Limited Counter
 * Counts notifications blocked by rate limiting
 */
const notificationsRateLimited = new client.Counter({
  name: 'fis_notifications_rate_limited_total',
  help: 'Notifications blocked by rate limiting',
  registers: [register]
});

/**
 * Realtime Connections Gauge
 * Tracks current WebSocket connections
 */
const realtimeConnections = new client.Gauge({
  name: 'fis_realtime_connections',
  help: 'Current WebSocket connections',
  registers: [register]
});

/**
 * Realtime Unique Users Gauge
 * Tracks unique users with active connections
 */
const realtimeUniqueUsers = new client.Gauge({
  name: 'fis_realtime_unique_users',
  help: 'Unique users with active WebSocket connections',
  registers: [register]
});

// =============================================================================
// EVENT LOOP METRICS
// =============================================================================

/**
 * Event Loop Lag Gauge
 * Tracks event loop lag in seconds
 * High lag indicates the server is overloaded
 */
const eventLoopLag = new client.Gauge({
  name: 'fis_event_loop_lag_seconds',
  help: 'Event loop lag in seconds',
  registers: [register]
});

// Measure event loop lag periodically
if (metricsEnabled) {
  let lastCheck = process.hrtime.bigint();
  const CHECK_INTERVAL = 100; // ms

  setInterval(() => {
    const now = process.hrtime.bigint();
    const expectedNs = CHECK_INTERVAL * 1e6; // Convert ms to ns
    const actualNs = Number(now - lastCheck);
    const lagNs = Math.max(0, actualNs - expectedNs);
    const lagSeconds = lagNs / 1e9;
    eventLoopLag.set(lagSeconds);
    lastCheck = now;
  }, CHECK_INTERVAL);
}

// =============================================================================
// QUEUE METRICS (2026-01-31)
// =============================================================================

/**
 * Queue Depth Gauge
 * Tracks current queue depth (waiting + active jobs)
 * Labels: queue (ai, etc.)
 */
const queueDepth = new client.Gauge({
  name: 'fis_queue_depth',
  help: 'Current queue depth (waiting + active jobs)',
  labelNames: ['queue'],
  registers: [register]
});

/**
 * Queue Max Depth Gauge
 * Tracks maximum allowed queue depth
 * Labels: queue
 */
const queueMaxDepth = new client.Gauge({
  name: 'fis_queue_max_depth',
  help: 'Maximum allowed queue depth',
  labelNames: ['queue'],
  registers: [register]
});

/**
 * Jobs Shed Counter
 * Counts jobs rejected due to queue overload
 * Labels: queue, job_type
 */
const jobsShed = new client.Counter({
  name: 'fis_queue_jobs_shed_total',
  help: 'Jobs rejected due to queue overload',
  labelNames: ['queue', 'job_type'],
  registers: [register]
});

/**
 * Circuit Breaker State Gauge
 * Tracks circuit breaker state (0=closed, 1=half-open, 2=open)
 * Labels: circuit
 */
const circuitBreakerState = new client.Gauge({
  name: 'fis_circuit_breaker_state',
  help: 'Circuit breaker state (0=closed, 1=half-open, 2=open)',
  labelNames: ['circuit'],
  registers: [register]
});

/**
 * Circuit Breaker Transitions Counter
 * Counts circuit breaker state transitions
 * Labels: circuit, to_state
 */
const circuitBreakerTransitions = new client.Counter({
  name: 'fis_circuit_breaker_transitions_total',
  help: 'Circuit breaker state transitions',
  labelNames: ['circuit', 'to_state'],
  registers: [register]
});

// =============================================================================
// ERROR METRICS
// =============================================================================

/**
 * Error Counter
 * Counts errors by type
 * Labels: type (validation, auth, db, ai, unknown)
 */
const errorTotal = new client.Counter({
  name: 'fis_errors_total',
  help: 'Total number of errors',
  labelNames: ['type', 'code'],
  registers: [register]
});

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Get route pattern from request
 * Normalizes routes to prevent high cardinality
 * e.g., /api/v1/users/abc123 -> /api/v1/users/:id
 */
const getRoutePattern = (req) => {
  // Use Express route pattern if available
  if (req.route && req.route.path) {
    return req.baseUrl + req.route.path;
  }

  // Fallback: normalize the path
  return req.path
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id') // UUID
    .replace(/\/\d+/g, '/:id'); // Numeric IDs
};

/**
 * Record HTTP request metrics
 */
const recordHttpRequest = (method, route, statusCode, durationSeconds) => {
  if (!metricsEnabled) return;

  const labels = { method, route, status_code: statusCode };
  httpRequestDuration.observe(labels, durationSeconds);
  httpRequestTotal.inc(labels);
};

/**
 * Record AI request metrics
 */
const recordAiRequest = (provider, operation, status, durationSeconds, costDollars = 0) => {
  if (!metricsEnabled) return;

  aiRequestDuration.observe({ provider, operation, status }, durationSeconds);
  aiRequestTotal.inc({ provider, operation, status });

  if (costDollars > 0) {
    aiRequestCost.inc({ provider, operation }, costDollars);
  }
};

/**
 * Record cache access
 */
const recordCacheAccess = (cacheType, hit) => {
  if (!metricsEnabled) return;

  if (hit) {
    cacheHits.inc({ cache_type: cacheType });
  } else {
    cacheMisses.inc({ cache_type: cacheType });
  }
};

/**
 * Record error
 */
const recordError = (type, code) => {
  if (!metricsEnabled) return;
  errorTotal.inc({ type, code });
};

/**
 * Record rate limit hit
 */
const recordRateLimitHit = (endpoint, limitType) => {
  if (!metricsEnabled) return;
  rateLimitHits.inc({ endpoint, limit_type: limitType });
};

/**
 * Record notification created
 */
const recordNotification = (type, priority) => {
  if (!metricsEnabled) return;
  notificationsCreated.inc({ type, priority });
};

/**
 * Record notification deduplicated
 */
const recordNotificationDedup = () => {
  if (!metricsEnabled) return;
  notificationsDeduplicated.inc();
};

/**
 * Record notification rate limited
 */
const recordNotificationRateLimit = () => {
  if (!metricsEnabled) return;
  notificationsRateLimited.inc();
};

/**
 * Update realtime connection metrics
 */
const updateRealtimeMetrics = (totalConnections, uniqueUsers) => {
  if (!metricsEnabled) return;
  realtimeConnections.set(totalConnections);
  realtimeUniqueUsers.set(uniqueUsers);
};

// =============================================================================
// QUEUE METRIC HELPERS (2026-01-31)
// =============================================================================

/**
 * Record queue depth
 */
const recordQueueDepth = (queue, depth) => {
  if (!metricsEnabled) return;
  queueDepth.set({ queue }, depth);
};

/**
 * Set queue max depth (called once during initialization)
 */
const setQueueMaxDepth = (queue, maxDepth) => {
  if (!metricsEnabled) return;
  queueMaxDepth.set({ queue }, maxDepth);
};

/**
 * Record job shed (rejected due to overload)
 */
const recordJobShed = (queue, jobType) => {
  if (!metricsEnabled) return;
  jobsShed.inc({ queue, job_type: jobType });
};

/**
 * Record circuit breaker state transition
 * @param {string} circuit - Circuit name (e.g., 'ai_queue')
 * @param {string} state - New state ('open', 'half_open', 'closed')
 */
const recordCircuitBreaker = (circuit, state) => {
  if (!metricsEnabled) return;

  // Map state to numeric value for gauge
  const stateValue = state === 'closed' ? 0 : state === 'half_open' ? 1 : 2;
  circuitBreakerState.set({ circuit }, stateValue);

  // Count transitions
  circuitBreakerTransitions.inc({ circuit, to_state: state });
};

// Log metrics status
if (metricsEnabled) {
  logger.info('Prometheus metrics enabled - available at /metrics');
} else {
  logger.info('Prometheus metrics disabled (METRICS_ENABLED=false)');
}

module.exports = {
  register,
  metricsEnabled,
  metrics: {
    httpRequestDuration,
    httpRequestTotal,
    httpActiveConnections,
    aiRequestDuration,
    aiRequestCost,
    aiRequestTotal,
    dbQueryDuration,
    cacheHits,
    cacheMisses,
    rateLimitHits,
    eventLoopLag,
    errorTotal,
    // Notification metrics
    notificationsCreated,
    notificationsDeduplicated,
    notificationsRateLimited,
    realtimeConnections,
    realtimeUniqueUsers,
    // Queue metrics (2026-01-31)
    queueDepth,
    queueMaxDepth,
    jobsShed,
    circuitBreakerState,
    circuitBreakerTransitions,
  },
  helpers: {
    getRoutePattern,
    recordHttpRequest,
    recordAiRequest,
    recordCacheAccess,
    recordError,
    recordRateLimitHit,
    // Notification helpers
    recordNotification,
    recordNotificationDedup,
    recordNotificationRateLimit,
    updateRealtimeMetrics,
    // Queue helpers (2026-01-31)
    recordQueueDepth,
    setQueueMaxDepth,
    recordJobShed,
    recordCircuitBreaker,
  }
};
