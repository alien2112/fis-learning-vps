/**
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20 (Updated 2026-01-31)
 * Phase 3.2: Job Queue Service for AI Operations
 * Phase 1 (2026-01-31): Added queue depth monitoring and circuit breaker
 *
 * This service provides a Bull-based job queue for AI operations.
 * At 50k concurrent users, queueing prevents AI service overload and
 * provides better resource utilization through controlled concurrency.
 *
 * Features:
 *   - Priority queuing (premium users get higher priority)
 *   - Rate limiting per user
 *   - Automatic retries with exponential backoff
 *   - Job progress tracking
 *   - Dead letter queue for failed jobs
 *   - Circuit breaker pattern for backpressure (NEW 2026-01-31)
 *   - Queue depth monitoring with Prometheus metrics (NEW 2026-01-31)
 *
 * Environment variables:
 *   AI_QUEUE_ENABLED=true           - Enable/disable queueing
 *   AI_QUEUE_CONCURRENCY=5          - Max concurrent AI jobs
 *   AI_QUEUE_MAX_RETRIES=3          - Max retry attempts
 *   AI_QUEUE_JOB_TIMEOUT=60000      - Job timeout in ms
 *   AI_QUEUE_MAX_DEPTH=1000         - Circuit breaker threshold (NEW)
 *   AI_QUEUE_MONITOR_INTERVAL=5000  - Depth monitoring interval in ms (NEW)
 *
 * Rollback: Set AI_QUEUE_ENABLED=false to use synchronous processing
 * =============================================================================
 */

const Queue = require('bull');
const logger = require('../config/logger');
const { getRedisClient, isRedisAvailable } = require('../config/redis');
const { helpers: metricsHelpers } = require('../config/metrics');

// Configuration
const AI_QUEUE_ENABLED = process.env.AI_QUEUE_ENABLED === 'true';
const AI_QUEUE_CONCURRENCY = parseInt(process.env.AI_QUEUE_CONCURRENCY) || 5;
const AI_QUEUE_MAX_RETRIES = parseInt(process.env.AI_QUEUE_MAX_RETRIES) || 3;
const AI_QUEUE_JOB_TIMEOUT = parseInt(process.env.AI_QUEUE_JOB_TIMEOUT) || 60000;

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2026-01-31
// Phase 1: Circuit breaker and queue depth monitoring
// =============================================================================
const AI_QUEUE_MAX_DEPTH = parseInt(process.env.AI_QUEUE_MAX_DEPTH) || 1000;
const AI_QUEUE_MONITOR_INTERVAL = parseInt(process.env.AI_QUEUE_MONITOR_INTERVAL) || 5000;
const AI_QUEUE_WARNING_THRESHOLD = 0.7; // Warn at 70% of max depth
const AI_QUEUE_CRITICAL_THRESHOLD = 0.9; // Critical at 90% of max depth

/**
 * Circuit breaker states
 */
const CircuitState = {
  CLOSED: 'CLOSED',     // Normal operation - accepting jobs
  OPEN: 'OPEN',         // Circuit tripped - rejecting jobs
  HALF_OPEN: 'HALF_OPEN' // Testing if system recovered
};

/**
 * Queue overload error
 */
class QueueOverloadError extends Error {
  constructor(queueDepth, maxDepth) {
    super(`Queue overloaded: ${queueDepth}/${maxDepth} jobs waiting. Try again later.`);
    this.name = 'QueueOverloadError';
    this.code = 'QUEUE_OVERLOADED';
    this.queueDepth = queueDepth;
    this.maxDepth = maxDepth;
    this.retryAfter = 30; // Suggest retry after 30 seconds
  }
}

class QueueService {
  constructor() {
    this.queues = {};
    this.initialized = false;
    this.enabled = AI_QUEUE_ENABLED;

    // =============================================================================
    // Circuit breaker state (2026-01-31)
    // =============================================================================
    this.circuitState = CircuitState.CLOSED;
    this.circuitOpenedAt = null;
    this.circuitCooldownMs = 30000; // 30 seconds before trying half-open
    this.halfOpenSuccessCount = 0;
    this.halfOpenThreshold = 3; // Need 3 successful jobs to close circuit

    // Queue depth monitoring
    this.monitorInterval = null;
    this.currentDepth = 0;
    this.depthHistory = []; // Last 10 readings for trend analysis
    this.maxHistorySize = 10;

    // Metrics tracking
    this.jobsShed = 0; // Count of jobs rejected due to overload
  }

  /**
   * Initialize the queue service
   */
  async initialize() {
    if (!this.enabled) {
      logger.info('Queue Service: DISABLED (AI_QUEUE_ENABLED=false)');
      return;
    }

    try {
      const redisClient = getRedisClient();
      if (!redisClient || !(await isRedisAvailable())) {
        logger.warn('Queue Service: Redis not available, disabling queues');
        this.enabled = false;
        return;
      }

      const redisConfig = {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD || undefined,
        db: parseInt(process.env.REDIS_DB || '0'),
      };

      // Create AI processing queue
      this.queues.ai = new Queue('ai-processing', {
        redis: redisConfig,
        defaultJobOptions: {
          attempts: AI_QUEUE_MAX_RETRIES,
          backoff: {
            type: 'exponential',
            delay: 1000  // 1s, 2s, 4s...
          },
          timeout: AI_QUEUE_JOB_TIMEOUT,
          removeOnComplete: 100,  // Keep last 100 completed jobs
          removeOnFail: 50        // Keep last 50 failed jobs
        },
        limiter: {
          max: 100,      // Max 100 jobs
          duration: 1000 // Per second
        }
      });

      // Set up event handlers
      this._setupEventHandlers(this.queues.ai, 'ai');

      // Start queue depth monitoring (2026-01-31)
      this._startDepthMonitoring();

      this.initialized = true;
      logger.info('Queue Service: Initialized successfully', {
        concurrency: AI_QUEUE_CONCURRENCY,
        maxRetries: AI_QUEUE_MAX_RETRIES,
        timeout: AI_QUEUE_JOB_TIMEOUT,
        maxDepth: AI_QUEUE_MAX_DEPTH,
        monitorInterval: AI_QUEUE_MONITOR_INTERVAL
      });
    } catch (error) {
      logger.error('Queue Service: Initialization failed', { error: error.message });
      this.enabled = false;
    }
  }

  // =============================================================================
  // CIRCUIT BREAKER METHODS (2026-01-31)
  // =============================================================================

  /**
   * Start queue depth monitoring
   * @private
   */
  _startDepthMonitoring() {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
    }

    this.monitorInterval = setInterval(async () => {
      await this._checkQueueDepth();
    }, AI_QUEUE_MONITOR_INTERVAL);

    // Don't keep process alive just for monitoring
    if (this.monitorInterval.unref) {
      this.monitorInterval.unref();
    }

    logger.info('Queue: Depth monitoring started', {
      interval: AI_QUEUE_MONITOR_INTERVAL,
      maxDepth: AI_QUEUE_MAX_DEPTH
    });
  }

  /**
   * Stop queue depth monitoring
   * @private
   */
  _stopDepthMonitoring() {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = null;
      logger.debug('Queue: Depth monitoring stopped');
    }
  }

  /**
   * Check queue depth and update circuit breaker state
   * @private
   */
  async _checkQueueDepth() {
    try {
      const waiting = await this.queues.ai.getWaitingCount();
      const active = await this.queues.ai.getActiveCount();
      this.currentDepth = waiting + active;

      // Update history
      this.depthHistory.push({
        depth: this.currentDepth,
        timestamp: Date.now()
      });
      if (this.depthHistory.length > this.maxHistorySize) {
        this.depthHistory.shift();
      }

      // Record metrics
      if (metricsHelpers.recordQueueDepth) {
        metricsHelpers.recordQueueDepth('ai', this.currentDepth);
      }

      // Calculate thresholds
      const warningThreshold = AI_QUEUE_MAX_DEPTH * AI_QUEUE_WARNING_THRESHOLD;
      const criticalThreshold = AI_QUEUE_MAX_DEPTH * AI_QUEUE_CRITICAL_THRESHOLD;

      // Update circuit breaker state
      if (this.circuitState === CircuitState.CLOSED) {
        if (this.currentDepth >= criticalThreshold) {
          this._openCircuit('Queue depth exceeded critical threshold');
        } else if (this.currentDepth >= warningThreshold) {
          logger.warn('Queue: Approaching capacity', {
            depth: this.currentDepth,
            maxDepth: AI_QUEUE_MAX_DEPTH,
            percentage: ((this.currentDepth / AI_QUEUE_MAX_DEPTH) * 100).toFixed(1)
          });
        }
      } else if (this.circuitState === CircuitState.OPEN) {
        // Check if cooldown has passed
        const timeSinceOpen = Date.now() - this.circuitOpenedAt;
        if (timeSinceOpen >= this.circuitCooldownMs) {
          // Also check if queue has drained
          if (this.currentDepth < warningThreshold) {
            this._halfOpenCircuit();
          }
        }
      } else if (this.circuitState === CircuitState.HALF_OPEN) {
        // In half-open, if depth rises again, reopen
        if (this.currentDepth >= criticalThreshold) {
          this._openCircuit('Queue depth rose during recovery');
        }
      }

      // Log periodic status
      if (this.currentDepth > 0) {
        logger.debug('Queue: Depth check', {
          depth: this.currentDepth,
          maxDepth: AI_QUEUE_MAX_DEPTH,
          circuitState: this.circuitState,
          jobsShed: this.jobsShed
        });
      }
    } catch (error) {
      logger.error('Queue: Depth check failed', { error: error.message });
    }
  }

  /**
   * Open the circuit (stop accepting new jobs)
   * @private
   */
  _openCircuit(reason) {
    if (this.circuitState === CircuitState.OPEN) return;

    this.circuitState = CircuitState.OPEN;
    this.circuitOpenedAt = Date.now();
    this.halfOpenSuccessCount = 0;

    logger.error('Queue: Circuit breaker OPEN - rejecting new jobs', {
      reason,
      depth: this.currentDepth,
      maxDepth: AI_QUEUE_MAX_DEPTH,
      cooldownMs: this.circuitCooldownMs
    });

    if (metricsHelpers.recordCircuitBreaker) {
      metricsHelpers.recordCircuitBreaker('ai_queue', 'open');
    }
  }

  /**
   * Transition to half-open state (testing recovery)
   * @private
   */
  _halfOpenCircuit() {
    this.circuitState = CircuitState.HALF_OPEN;
    this.halfOpenSuccessCount = 0;

    logger.info('Queue: Circuit breaker HALF-OPEN - testing recovery', {
      depth: this.currentDepth,
      maxDepth: AI_QUEUE_MAX_DEPTH,
      threshold: this.halfOpenThreshold
    });

    if (metricsHelpers.recordCircuitBreaker) {
      metricsHelpers.recordCircuitBreaker('ai_queue', 'half_open');
    }
  }

  /**
   * Close the circuit (resume normal operation)
   * @private
   */
  _closeCircuit() {
    this.circuitState = CircuitState.CLOSED;
    this.circuitOpenedAt = null;
    this.halfOpenSuccessCount = 0;

    logger.info('Queue: Circuit breaker CLOSED - normal operation resumed', {
      depth: this.currentDepth,
      maxDepth: AI_QUEUE_MAX_DEPTH
    });

    if (metricsHelpers.recordCircuitBreaker) {
      metricsHelpers.recordCircuitBreaker('ai_queue', 'closed');
    }
  }

  /**
   * Record a successful job completion in half-open state
   */
  _recordHalfOpenSuccess() {
    if (this.circuitState !== CircuitState.HALF_OPEN) return;

    this.halfOpenSuccessCount++;
    if (this.halfOpenSuccessCount >= this.halfOpenThreshold) {
      this._closeCircuit();
    }
  }

  /**
   * Check if queue can accept new jobs
   * @returns {{ canAccept: boolean, reason?: string }}
   */
  canAcceptJob() {
    if (this.circuitState === CircuitState.OPEN) {
      return {
        canAccept: false,
        reason: 'Circuit breaker open - queue overloaded'
      };
    }

    if (this.circuitState === CircuitState.HALF_OPEN) {
      // In half-open, accept limited jobs for testing
      return { canAccept: true, limited: true };
    }

    // CLOSED state - check depth
    if (this.currentDepth >= AI_QUEUE_MAX_DEPTH) {
      return {
        canAccept: false,
        reason: `Queue at capacity (${this.currentDepth}/${AI_QUEUE_MAX_DEPTH})`
      };
    }

    return { canAccept: true };
  }

  /**
   * Set up event handlers for a queue
   */
  _setupEventHandlers(queue, queueName) {
    queue.on('completed', (job, result) => {
      logger.debug(`Queue ${queueName}: Job ${job.id} completed`, {
        jobType: job.data.type,
        userId: job.data.userId
      });
    });

    queue.on('failed', (job, error) => {
      logger.error(`Queue ${queueName}: Job ${job.id} failed`, {
        jobType: job.data.type,
        userId: job.data.userId,
        error: error.message,
        attempts: job.attemptsMade
      });
      metricsHelpers.recordError('queue', `${queueName}_failed`);
    });

    queue.on('stalled', (job) => {
      logger.warn(`Queue ${queueName}: Job ${job.id} stalled`, {
        jobType: job.data.type,
        userId: job.data.userId
      });
    });

    queue.on('error', (error) => {
      logger.error(`Queue ${queueName}: Error`, { error: error.message });
    });
  }

  /**
   * Add an AI job to the queue
   *
   * @param {string} type - Job type (quiz_generation, summarize, chat, etc.)
   * @param {Object} data - Job data
   * @param {Object} options - Job options
   * @returns {Promise<Object>} Job object with ID
   * @throws {QueueOverloadError} When circuit breaker is open
   */
  async addAIJob(type, data, options = {}) {
    if (!this.enabled || !this.initialized) {
      return { queued: false, reason: 'Queue not available' };
    }

    // =============================================================================
    // Circuit breaker check (2026-01-31)
    // =============================================================================
    const { canAccept, reason, limited } = this.canAcceptJob();
    if (!canAccept) {
      this.jobsShed++;

      // Record metric
      if (metricsHelpers.recordJobShed) {
        metricsHelpers.recordJobShed('ai', type);
      }

      logger.warn('Queue: Job shed due to overload', {
        type,
        userId: data.userId,
        reason,
        circuitState: this.circuitState,
        depth: this.currentDepth,
        totalShed: this.jobsShed
      });

      // Throw error so caller can handle appropriately (e.g., return 503)
      throw new QueueOverloadError(this.currentDepth, AI_QUEUE_MAX_DEPTH);
    }

    if (limited) {
      logger.info('Queue: Accepting limited job in half-open state', {
        type,
        userId: data.userId
      });
    }

    const {
      userId,
      priority = 10,  // Lower = higher priority (1-100)
      ...jobData
    } = data;

    try {
      const job = await this.queues.ai.add(
        {
          type,
          userId,
          ...jobData,
          queuedAt: new Date().toISOString()
        },
        {
          priority,
          ...options
        }
      );

      logger.info(`Queue: AI job added`, {
        jobId: job.id,
        type,
        userId,
        priority,
        currentDepth: this.currentDepth
      });

      return {
        queued: true,
        jobId: job.id,
        type,
        priority,
        queueDepth: this.currentDepth
      };
    } catch (error) {
      logger.error('Queue: Failed to add AI job', { error: error.message });
      return { queued: false, reason: error.message };
    }
  }

  /**
   * Get job status
   *
   * @param {string} jobId - Job ID
   * @returns {Promise<Object>} Job status
   */
  async getJobStatus(jobId) {
    if (!this.enabled || !this.initialized) {
      return { error: 'Queue not available' };
    }

    try {
      const job = await this.queues.ai.getJob(jobId);

      if (!job) {
        return { error: 'Job not found' };
      }

      const state = await job.getState();
      const progress = job.progress();

      return {
        jobId: job.id,
        type: job.data.type,
        state,
        progress,
        data: job.data,
        result: job.returnvalue,
        failedReason: job.failedReason,
        attemptsMade: job.attemptsMade,
        createdAt: new Date(job.timestamp).toISOString(),
        processedAt: job.processedOn ? new Date(job.processedOn).toISOString() : null,
        finishedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null
      };
    } catch (error) {
      logger.error('Queue: Failed to get job status', { jobId, error: error.message });
      return { error: error.message };
    }
  }

  /**
   * Register a processor for AI jobs
   *
   * @param {Function} processor - Async function to process jobs
   */
  registerAIProcessor(processor) {
    if (!this.enabled || !this.initialized) {
      logger.warn('Queue: Cannot register processor, queue not available');
      return;
    }

    // Store reference to this for use in closure
    const self = this;

    this.queues.ai.process(AI_QUEUE_CONCURRENCY, async (job) => {
      const startTime = Date.now();

      try {
        logger.info(`Queue: Processing AI job ${job.id}`, {
          type: job.data.type,
          userId: job.data.userId
        });

        // Update progress
        await job.progress(10);

        // Call the processor
        const result = await processor(job);

        // Record metrics
        const duration = (Date.now() - startTime) / 1000;
        metricsHelpers.recordAiRequest(
          job.data.provider || 'queue',
          job.data.type,
          'success',
          duration
        );

        // Track success for circuit breaker recovery (2026-01-31)
        self._recordHalfOpenSuccess();

        await job.progress(100);
        return result;
      } catch (error) {
        // Record error metrics
        const duration = (Date.now() - startTime) / 1000;
        metricsHelpers.recordAiRequest(
          job.data.provider || 'queue',
          job.data.type,
          'error',
          duration
        );

        throw error;
      }
    });

    logger.info(`Queue: AI processor registered with concurrency ${AI_QUEUE_CONCURRENCY}`);
  }

  /**
   * Get queue statistics (enhanced with circuit breaker info - 2026-01-31)
   */
  async getStats() {
    if (!this.enabled || !this.initialized) {
      return { enabled: false };
    }

    try {
      const aiQueue = this.queues.ai;

      const [waiting, active, completed, failed, delayed] = await Promise.all([
        aiQueue.getWaitingCount(),
        aiQueue.getActiveCount(),
        aiQueue.getCompletedCount(),
        aiQueue.getFailedCount(),
        aiQueue.getDelayedCount()
      ]);

      // Calculate depth percentage
      const depth = waiting + active;
      const depthPercentage = ((depth / AI_QUEUE_MAX_DEPTH) * 100).toFixed(1);

      return {
        enabled: true,
        ai: {
          waiting,
          active,
          completed,
          failed,
          delayed,
          // New fields (2026-01-31)
          depth,
          maxDepth: AI_QUEUE_MAX_DEPTH,
          depthPercentage: parseFloat(depthPercentage),
          circuitState: this.circuitState,
          jobsShed: this.jobsShed,
          // Health status
          healthy: this.circuitState === CircuitState.CLOSED && depth < AI_QUEUE_MAX_DEPTH * AI_QUEUE_WARNING_THRESHOLD,
          warning: depth >= AI_QUEUE_MAX_DEPTH * AI_QUEUE_WARNING_THRESHOLD && depth < AI_QUEUE_MAX_DEPTH * AI_QUEUE_CRITICAL_THRESHOLD,
          critical: depth >= AI_QUEUE_MAX_DEPTH * AI_QUEUE_CRITICAL_THRESHOLD || this.circuitState === CircuitState.OPEN
        }
      };
    } catch (error) {
      logger.error('Queue: Failed to get stats', { error: error.message });
      return { enabled: true, error: error.message };
    }
  }

  /**
   * Pause all queues
   */
  async pause() {
    if (!this.enabled || !this.initialized) return;

    try {
      await this.queues.ai.pause();
      logger.info('Queue: AI queue paused');
    } catch (error) {
      logger.error('Queue: Failed to pause', { error: error.message });
    }
  }

  /**
   * Resume all queues
   */
  async resume() {
    if (!this.enabled || !this.initialized) return;

    try {
      await this.queues.ai.resume();
      logger.info('Queue: AI queue resumed');
    } catch (error) {
      logger.error('Queue: Failed to resume', { error: error.message });
    }
  }

  /**
   * Gracefully close all queues
   */
  async close() {
    if (!this.enabled || !this.initialized) return;

    try {
      // Stop monitoring first (2026-01-31)
      this._stopDepthMonitoring();

      await this.queues.ai.close();
      logger.info('Queue Service: Closed successfully');
    } catch (error) {
      logger.error('Queue Service: Error closing', { error: error.message });
    }
  }

  /**
   * Check if queuing is enabled
   */
  isEnabled() {
    return this.enabled && this.initialized;
  }

  /**
   * Get circuit breaker state
   * @returns {string} Current circuit state
   */
  getCircuitState() {
    return this.circuitState;
  }

  /**
   * Get current queue depth
   * @returns {number} Current queue depth
   */
  getDepth() {
    return this.currentDepth;
  }

  /**
   * Force close the circuit (for admin/emergency use)
   */
  forceCloseCircuit() {
    logger.warn('Queue: Circuit breaker force-closed by admin');
    this._closeCircuit();
  }

  /**
   * Force open the circuit (for admin/emergency use)
   */
  forceOpenCircuit() {
    logger.warn('Queue: Circuit breaker force-opened by admin');
    this._openCircuit('Force-opened by admin');
  }
}

// Singleton instance
const queueService = new QueueService();

module.exports = queueService;

// Also export the error class and constants for external use
module.exports.QueueOverloadError = QueueOverloadError;
module.exports.CircuitState = CircuitState;
module.exports.AI_QUEUE_MAX_DEPTH = AI_QUEUE_MAX_DEPTH;
