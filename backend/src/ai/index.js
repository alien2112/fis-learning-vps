/**
 * =============================================================================
 * MODULAR AI INTEGRATION
 * =============================================================================
 *
 * A pluggable AI provider system that makes it easy to:
 * - Add new AI providers (Gemini, Groq, OpenRouter, HuggingFace, etc.)
 * - Remove providers without breaking the system
 * - Compare responses across multiple providers
 * - Evaluate response quality with standardized metrics
 *
 * Usage:
 *   const ai = require('./ai');
 *
 *   // Get a specific provider
 *   const provider = ai.getProvider('gemini');
 *   const response = await provider.complete('Hello, world!');
 *
 *   // Compare multiple providers
 *   const comparison = await ai.compare('Explain quantum mechanics', ['gemini', 'groq']);
 *
 *   // Evaluate response quality
 *   const metrics = ai.evaluate(response, reference);
 *
 * To add a new provider:
 *   1. Create a file in ./providers/ (e.g., newprovider.provider.js)
 *   2. Extend BaseProvider class
 *   3. Register in ./providers/index.js
 *   4. Add configuration in ./config/models.js
 *
 * To remove a provider:
 *   1. Set enabled: false in ./config/models.js
 *   2. Or remove the provider file entirely
 *
 * =============================================================================
 */

const providerRegistry = require('./providers');
const { modelConfig, getModelsByProvider, getEnabledProviders } = require('./config/models');
const evaluation = require('./evaluation');
const logger = require('../config/logger');

/**
 * Main AI module interface
 */
const AI = {
  /**
   * Provider Registry
   */
  providers: providerRegistry,

  /**
   * Model Configuration
   */
  models: modelConfig,

  /**
   * Evaluation Metrics
   */
  evaluation,

  /**
   * Get a specific provider instance
   * @param {string} providerId - Provider ID (e.g., 'gemini', 'groq', 'openrouter')
   * @param {Object} options - Provider-specific options
   * @returns {BaseProvider|null} Provider instance or null if not available
   */
  getProvider(providerId, options = {}) {
    return providerRegistry.getProvider(providerId, options);
  },

  /**
   * Get all enabled providers
   * @returns {Object} Map of provider ID to provider instance
   */
  getEnabledProviders() {
    const enabled = getEnabledProviders();
    const providers = {};

    for (const providerId of enabled) {
      const provider = this.getProvider(providerId);
      if (provider) {
        providers[providerId] = provider;
      }
    }

    return providers;
  },

  /**
   * Get models for a specific provider
   * @param {string} providerId - Provider ID
   * @returns {Array} List of model configurations
   */
  getModels(providerId) {
    return getModelsByProvider(providerId);
  },

  /**
   * Complete a prompt using the default or specified provider
   * @param {string} prompt - The prompt to complete
   * @param {Object} options - Options including provider, model, task type
   * @returns {Promise<Object>} Completion result
   */
  async complete(prompt, options = {}) {
    const {
      provider: providerId = process.env.AI_PROVIDER || 'mock',
      model,
      taskType = 'qa',
      subject,
      ...providerOptions
    } = options;

    const provider = this.getProvider(providerId, { model });

    if (!provider) {
      throw new Error(`AI provider '${providerId}' is not available`);
    }

    const startTime = Date.now();

    try {
      const result = await provider.complete(prompt, {
        taskType,
        subject,
        ...providerOptions
      });

      return {
        success: true,
        provider: providerId,
        model: provider.modelId,
        response: result.message || result.response || result,
        responseTime: Date.now() - startTime,
        tokensUsed: result.tokensUsed || 0
      };
    } catch (error) {
      logger.error('AI completion failed', {
        provider: providerId,
        error: error.message
      });

      return {
        success: false,
        provider: providerId,
        error: error.message,
        responseTime: Date.now() - startTime
      };
    }
  },

  /**
   * Compare responses from multiple providers
   * @param {string} prompt - The prompt to compare
   * @param {Array<string>} providerIds - List of provider IDs to compare
   * @param {Object} options - Comparison options
   * @returns {Promise<Object>} Comparison results
   */
  async compare(prompt, providerIds, options = {}) {
    const {
      reference,
      includeMetrics = true,
      taskType = 'qa',
      subject,
      timeout = 30000
    } = options;

    const startTime = Date.now();
    const results = [];

    // Run all providers in parallel with timeout
    const promises = providerIds.map(async (providerId) => {
      try {
        const result = await Promise.race([
          this.complete(prompt, { provider: providerId, taskType, subject }),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Timeout')), timeout)
          )
        ]);

        // Add evaluation metrics if reference provided
        if (includeMetrics && reference && result.success) {
          result.metrics = evaluation.evaluateResponse(result.response, reference);
        }

        return result;
      } catch (error) {
        return {
          success: false,
          provider: providerId,
          error: error.message,
          responseTime: Date.now() - startTime
        };
      }
    });

    const completedResults = await Promise.all(promises);

    // Sort by success then by response time
    completedResults.sort((a, b) => {
      if (a.success !== b.success) return b.success ? 1 : -1;
      return a.responseTime - b.responseTime;
    });

    // Find fastest successful response
    const fastestSuccess = completedResults.find(r => r.success);

    // Calculate aggregate metrics if reference provided
    let aggregateMetrics = null;
    if (includeMetrics && reference) {
      const successfulResults = completedResults.filter(r => r.success && r.response);
      if (successfulResults.length > 0) {
        aggregateMetrics = evaluation.evaluateBatch(
          successfulResults.map(r => ({ answer: r.response })),
          successfulResults.map(() => reference)
        );
      }
    }

    return {
      query: prompt,
      reference,
      taskType,
      subject,
      results: completedResults,
      fastest: fastestSuccess ? {
        provider: fastestSuccess.provider,
        responseTime: fastestSuccess.responseTime
      } : null,
      aggregateMetrics,
      totalTime: Date.now() - startTime,
      successCount: completedResults.filter(r => r.success).length,
      totalCount: completedResults.length
    };
  },

  /**
   * Evaluate a response against a reference
   * @param {string} candidate - The response to evaluate
   * @param {string} reference - The reference/expected response
   * @param {Object} options - Evaluation options
   * @returns {Object} Evaluation metrics
   */
  evaluate(candidate, reference, options = {}) {
    return evaluation.evaluateResponse(candidate, reference, options);
  },

  /**
   * Check health of all providers
   * @returns {Promise<Object>} Health status of all providers
   */
  async healthCheck() {
    const providers = getEnabledProviders();
    const health = {};

    for (const providerId of providers) {
      try {
        const provider = this.getProvider(providerId);
        if (provider && typeof provider.healthCheck === 'function') {
          health[providerId] = await provider.healthCheck();
        } else if (provider) {
          health[providerId] = { status: 'available', configured: true };
        } else {
          health[providerId] = { status: 'unavailable', configured: false };
        }
      } catch (error) {
        health[providerId] = { status: 'error', error: error.message };
      }
    }

    return health;
  }
};

module.exports = AI;
