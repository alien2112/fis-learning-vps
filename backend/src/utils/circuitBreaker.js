/**
 * Circuit Breaker Pattern Implementation
 * Prevents cascading failures when external services (AI APIs) are down
 *
 * PRODUCTION HARDENING (2026-01-21):
 * - Protects against cascading failures
 * - Automatic recovery with half-open state
 * - Configurable thresholds per service
 *
 * States:
 * - CLOSED: Normal operation, requests pass through
 * - OPEN: Service is down, requests fail immediately
 * - HALF_OPEN: Testing if service recovered
 */

const logger = require('../config/logger');

// Try to load metrics for monitoring
let metricsHelpers = null;
try {
  const { helpers } = require('../config/metrics');
  metricsHelpers = helpers;
} catch (e) {
  // Metrics not available
}

/**
 * Circuit Breaker States
 */
const CircuitState = {
  CLOSED: 'CLOSED',
  OPEN: 'OPEN',
  HALF_OPEN: 'HALF_OPEN'
};

/**
 * Circuit Breaker Implementation
 */
class CircuitBreaker {
  /**
   * @param {Object} options - Configuration options
   * @param {string} options.name - Name of the circuit (for logging/metrics)
   * @param {number} options.failureThreshold - Number of failures before opening (default: 5)
   * @param {number} options.resetTimeout - Time in ms before attempting recovery (default: 30000)
   * @param {number} options.halfOpenMaxAttempts - Max requests in half-open state (default: 3)
   * @param {Function} options.isFailure - Custom function to determine if error is a failure (default: all errors)
   */
  constructor(options = {}) {
    this.name = options.name || 'default';
    this.failureThreshold = options.failureThreshold || 5;
    this.resetTimeout = options.resetTimeout || 30000; // 30 seconds
    this.halfOpenMaxAttempts = options.halfOpenMaxAttempts || 3;
    this.isFailure = options.isFailure || (() => true);

    // State
    this.state = CircuitState.CLOSED;
    this.failures = 0;
    this.successes = 0;
    this.lastFailureTime = null;
    this.halfOpenAttempts = 0;

    // Statistics
    this.stats = {
      totalRequests: 0,
      totalFailures: 0,
      totalSuccesses: 0,
      totalRejected: 0,
      lastStateChange: new Date()
    };

    logger.info(`Circuit breaker "${this.name}" initialized`, {
      failureThreshold: this.failureThreshold,
      resetTimeout: this.resetTimeout
    });
  }

  /**
   * Execute a function with circuit breaker protection
   * @param {Function} fn - Async function to execute
   * @returns {Promise<any>} - Result of the function
   * @throws {Error} - If circuit is open or function fails
   */
  async execute(fn) {
    this.stats.totalRequests++;

    // Check if circuit is open
    if (this.state === CircuitState.OPEN) {
      // Check if we should transition to half-open
      if (this.shouldAttemptReset()) {
        this.transitionTo(CircuitState.HALF_OPEN);
      } else {
        this.stats.totalRejected++;
        logger.warn(`Circuit breaker "${this.name}" is OPEN, rejecting request`, {
          failures: this.failures,
          lastFailure: this.lastFailureTime,
          resetIn: this.resetTimeout - (Date.now() - this.lastFailureTime)
        });
        throw new CircuitBreakerOpenError(this.name, this.getTimeUntilReset());
      }
    }

    // Check half-open state limits
    if (this.state === CircuitState.HALF_OPEN) {
      if (this.halfOpenAttempts >= this.halfOpenMaxAttempts) {
        this.stats.totalRejected++;
        throw new CircuitBreakerOpenError(this.name, this.resetTimeout);
      }
      this.halfOpenAttempts++;
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      // Check if this error should count as a failure
      if (this.isFailure(error)) {
        this.onFailure(error);
      }
      throw error;
    }
  }

  /**
   * Handle successful execution
   */
  onSuccess() {
    this.stats.totalSuccesses++;
    this.successes++;

    if (this.state === CircuitState.HALF_OPEN) {
      // Success in half-open state - close the circuit
      logger.info(`Circuit breaker "${this.name}" recovering, transitioning to CLOSED`, {
        halfOpenSuccesses: this.successes
      });
      this.transitionTo(CircuitState.CLOSED);
    } else if (this.state === CircuitState.CLOSED) {
      // Reset failure count on success
      this.failures = 0;
    }

    // Record metric
    if (metricsHelpers?.recordCircuitBreakerState) {
      metricsHelpers.recordCircuitBreakerState(this.name, 0); // 0 = closed
    }
  }

  /**
   * Handle failed execution
   */
  onFailure(error) {
    this.stats.totalFailures++;
    this.failures++;
    this.lastFailureTime = Date.now();

    logger.warn(`Circuit breaker "${this.name}" recorded failure`, {
      failures: this.failures,
      threshold: this.failureThreshold,
      error: error.message
    });

    if (this.state === CircuitState.HALF_OPEN) {
      // Failure in half-open state - reopen the circuit
      logger.warn(`Circuit breaker "${this.name}" failed in HALF_OPEN, reopening`, {
        error: error.message
      });
      this.transitionTo(CircuitState.OPEN);
    } else if (this.failures >= this.failureThreshold) {
      // Threshold exceeded - open the circuit
      logger.error(`Circuit breaker "${this.name}" threshold exceeded, opening circuit`, {
        failures: this.failures,
        threshold: this.failureThreshold
      });
      this.transitionTo(CircuitState.OPEN);
    }

    // Record metric
    if (metricsHelpers?.recordCircuitBreakerState) {
      metricsHelpers.recordCircuitBreakerState(this.name, this.state === CircuitState.OPEN ? 1 : 0);
    }
  }

  /**
   * Transition to a new state
   */
  transitionTo(newState) {
    const oldState = this.state;
    this.state = newState;
    this.stats.lastStateChange = new Date();

    if (newState === CircuitState.CLOSED) {
      this.failures = 0;
      this.successes = 0;
      this.halfOpenAttempts = 0;
    } else if (newState === CircuitState.HALF_OPEN) {
      this.halfOpenAttempts = 0;
      this.successes = 0;
    }

    logger.info(`Circuit breaker "${this.name}" state changed: ${oldState} -> ${newState}`);
  }

  /**
   * Check if we should attempt to reset (transition to half-open)
   */
  shouldAttemptReset() {
    return this.lastFailureTime &&
           (Date.now() - this.lastFailureTime) >= this.resetTimeout;
  }

  /**
   * Get time until reset attempt
   */
  getTimeUntilReset() {
    if (!this.lastFailureTime) return 0;
    const elapsed = Date.now() - this.lastFailureTime;
    return Math.max(0, this.resetTimeout - elapsed);
  }

  /**
   * Get current state information
   */
  getState() {
    return {
      name: this.name,
      state: this.state,
      failures: this.failures,
      successes: this.successes,
      lastFailureTime: this.lastFailureTime,
      timeUntilReset: this.getTimeUntilReset(),
      stats: { ...this.stats }
    };
  }

  /**
   * Force close the circuit (for manual recovery)
   */
  forceClose() {
    logger.info(`Circuit breaker "${this.name}" manually closed`);
    this.transitionTo(CircuitState.CLOSED);
  }

  /**
   * Force open the circuit (for manual intervention)
   */
  forceOpen() {
    logger.info(`Circuit breaker "${this.name}" manually opened`);
    this.lastFailureTime = Date.now();
    this.transitionTo(CircuitState.OPEN);
  }
}

/**
 * Custom error for circuit breaker open state
 */
class CircuitBreakerOpenError extends Error {
  constructor(circuitName, retryAfter) {
    super(`Circuit breaker "${circuitName}" is open. Service temporarily unavailable.`);
    this.name = 'CircuitBreakerOpenError';
    this.circuitName = circuitName;
    this.retryAfter = retryAfter;
    this.statusCode = 503; // Service Unavailable
  }
}

/**
 * Create circuit breakers for AI providers
 */
const aiCircuitBreakers = {
  openrouter: new CircuitBreaker({
    name: 'ai-openrouter',
    failureThreshold: 5,
    resetTimeout: 60000, // 60s - allows provider recovery
    halfOpenMaxAttempts: 1,
    isFailure: (error) => {
      if (error.response?.status === 429) return false;
      if (error.response?.status === 400) return false;
      return true;
    }
  }),

  groq: new CircuitBreaker({
    name: 'ai-groq',
    failureThreshold: 5,
    resetTimeout: 60000,
    halfOpenMaxAttempts: 1,
    isFailure: (error) => {
      if (error.response?.status === 429) return false;
      if (error.response?.status === 400) return false;
      return true;
    }
  }),

  gemini: new CircuitBreaker({
    name: 'ai-gemini',
    failureThreshold: 5,
    resetTimeout: 60000,
    halfOpenMaxAttempts: 1,
    isFailure: (error) => {
      if (error.message?.includes('quota')) return false;
      if (error.message?.includes('rate limit')) return false;
      return true;
    }
  }),

  huggingface: new CircuitBreaker({
    name: 'ai-huggingface',
    failureThreshold: 5,
    resetTimeout: 60000,
    halfOpenMaxAttempts: 1,
    isFailure: (error) => {
      if (error.response?.status === 429) return false;
      if (error.response?.status === 400) return false;
      return true;
    }
  })
};

/**
 * Get circuit breaker for a provider
 */
function getCircuitBreaker(provider) {
  return aiCircuitBreakers[provider] || null;
}

/**
 * Get status of all circuit breakers
 */
function getAllCircuitBreakerStatus() {
  const status = {};
  for (const [name, breaker] of Object.entries(aiCircuitBreakers)) {
    status[name] = breaker.getState();
  }
  return status;
}

module.exports = {
  CircuitBreaker,
  CircuitBreakerOpenError,
  CircuitState,
  aiCircuitBreakers,
  getCircuitBreaker,
  getAllCircuitBreakerStatus
};
