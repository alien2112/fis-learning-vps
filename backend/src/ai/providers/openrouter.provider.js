/**
 * =============================================================================
 * OPENROUTER PROVIDER
 * =============================================================================
 *
 * AI provider for OpenRouter's unified API.
 * Provides access to multiple AI models through a single API.
 *
 * Required environment variable: OPENROUTER_API_KEY
 *
 * =============================================================================
 */

const BaseProvider = require('./base.provider');
const { EDUCATIONAL_SYSTEM_RULES } = require('./base.provider');
const logger = require('../../config/logger');

class OpenRouterProvider extends BaseProvider {
  constructor(options = {}) {
    super({
      ...options,
      providerId: 'openrouter',
      modelId: options.model || options.modelId || 'nvidia/nemotron-3-nano-30b-a3b:free',
    });

    this.apiKey = options.apiKey || process.env.OPENROUTER_API_KEY;
    this.baseUrl = 'https://openrouter.ai/api/v1';
    this.siteUrl = options.siteUrl || process.env.OPENROUTER_SITE_URL || 'https://fis-learning.com';
    this.siteName = options.siteName || process.env.OPENROUTER_SITE_NAME || 'FIS Learning';
  }

  /**
   * Check if provider is configured
   * @returns {boolean}
   */
  isConfigured() {
    return !!this.apiKey;
  }

  /**
   * Make API request
   * @param {Array} messages - Chat messages
   * @param {Object} options - Request options
   * @returns {Promise<Object>} API response
   */
  async _makeRequest(messages, options = {}) {
    const fetch = (await import('node-fetch')).default;
    const AbortController = globalThis.AbortController || (await import('abort-controller')).default;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs || 30000);

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': this.siteUrl,
          'X-Title': this.siteName,
        },
        body: JSON.stringify({
          model: this.modelId,
          messages,
          temperature: options.temperature || 0.7,
          max_tokens: options.maxTokens || 2048,
          top_p: options.topP || 1,
          stream: false,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text();
        const httpError = new Error(`OpenRouter API error: ${errorText.substring(0, 500)}`);
        httpError.response = { status: response.status };
        throw httpError;
      }

      const data = await response.json();
      if (!data.choices || !data.choices[0] || !data.choices[0].message) {
        throw new Error('Invalid response structure from OpenRouter API');
      }
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Complete a prompt
   * @param {string} prompt - The prompt to complete
   * @param {Object} options - Completion options
   * @returns {Promise<Object>} Completion result
   */
  async complete(prompt, options = {}) {
    if (!this.isConfigured()) {
      throw new Error('OpenRouter provider is not configured. Set OPENROUTER_API_KEY.');
    }

    const {
      systemPrompt,
      taskType,
      subject,
      temperature = 0.7,
      maxTokens = 2048,
    } = options;

    const fullPrompt = this._buildPrompt(prompt, { taskType, subject, systemPrompt });

    const messages = [];

    const effectiveSystemPrompt = systemPrompt
      ? `${EDUCATIONAL_SYSTEM_RULES}\n\n${systemPrompt}`
      : EDUCATIONAL_SYSTEM_RULES;
    messages.push({ role: 'system', content: effectiveSystemPrompt });

    messages.push({ role: 'user', content: fullPrompt });

    return this.withRetry(async () => {
      return this.withCircuitBreaker(async () => {
        const startTime = Date.now();

        const response = await this._makeRequest(messages, { temperature, maxTokens });

        const choice = response.choices[0];

        return {
          message: choice.message.content,
          response: choice.message.content,
          model: this.modelId,
          provider: 'openrouter',
          responseTime: Date.now() - startTime,
          tokensUsed: response.usage?.total_tokens || 0,
          finishReason: choice.finish_reason,
        };
      });
    });
  }

  /**
   * Multi-turn conversation
   * @param {Array} messages - Conversation history
   * @param {Object} options - Chat options
   * @returns {Promise<Object>} Chat response
   */
  async chat(messages, options = {}) {
    if (!this.isConfigured()) {
      throw new Error('OpenRouter provider is not configured');
    }

    return this.withRetry(async () => {
      return this.withCircuitBreaker(async () => {
        const startTime = Date.now();

        const response = await this._makeRequest(messages, options);

        const choice = response.choices[0];

        return {
          message: choice.message.content,
          response: choice.message.content,
          model: this.modelId,
          provider: 'openrouter',
          responseTime: Date.now() - startTime,
          tokensUsed: response.usage?.total_tokens || 0,
          finishReason: choice.finish_reason,
        };
      });
    });
  }

  /**
   * Health check
   * @returns {Promise<Object>} Health status
   */
  async healthCheck() {
    if (!this.isConfigured()) {
      return {
        status: 'unavailable',
        provider: 'openrouter',
        error: 'Not configured',
      };
    }

    try {
      await this._makeRequest(
        [{ role: 'user', content: 'Hi' }],
        { maxTokens: 10 }
      );

      return {
        status: 'healthy',
        provider: 'openrouter',
        model: this.modelId,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        provider: 'openrouter',
        error: error.message,
      };
    }
  }
}

module.exports = OpenRouterProvider;
