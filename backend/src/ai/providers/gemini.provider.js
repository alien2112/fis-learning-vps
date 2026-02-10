/**
 * =============================================================================
 * GOOGLE GEMINI PROVIDER
 * =============================================================================
 *
 * AI provider for Google's Gemini models.
 * Supports Gemini 1.5 Flash, Gemini 1.5 Pro, Gemini 2.0 Flash.
 *
 * Required environment variable: GEMINI_API_KEY
 *
 * =============================================================================
 */

const BaseProvider = require('./base.provider');
const { EDUCATIONAL_SYSTEM_RULES } = require('./base.provider');
const logger = require('../../config/logger');

// Lazy load Gemini SDK
let GoogleGenerativeAI = null;

class GeminiProvider extends BaseProvider {
  constructor(options = {}) {
    super({
      ...options,
      providerId: 'gemini',
      modelId: options.model || options.modelId || 'gemini-1.5-flash',
    });

    this.apiKey = options.apiKey || process.env.GEMINI_API_KEY;

    // Lazy load SDK
    if (!GoogleGenerativeAI) {
      try {
        GoogleGenerativeAI = require('@google/generative-ai').GoogleGenerativeAI;
      } catch (err) {
        logger.warn('Google Generative AI SDK not available');
      }
    }

    // Initialize client
    if (this.apiKey && GoogleGenerativeAI) {
      this.genAI = new GoogleGenerativeAI(this.apiKey);
      this.model = this.genAI.getGenerativeModel({ model: this.modelId });
    }
  }

  /**
   * Check if provider is configured
   * @returns {boolean}
   */
  isConfigured() {
    return !!(this.apiKey && GoogleGenerativeAI && this.genAI);
  }

  /**
   * Complete a prompt
   * @param {string} prompt - The prompt to complete
   * @param {Object} options - Completion options
   * @returns {Promise<Object>} Completion result
   */
  async complete(prompt, options = {}) {
    if (!this.isConfigured()) {
      throw new Error('Gemini provider is not configured. Set GEMINI_API_KEY.');
    }

    const {
      temperature = 0.7,
      maxTokens = 2048,
      systemPrompt,
      taskType,
      subject,
    } = options;

    const fullPrompt = this._buildPrompt(prompt, { taskType, subject, systemPrompt });

    return this.withRetry(async () => {
      return this.withCircuitBreaker(async () => {
        const startTime = Date.now();

        // Configure generation
        const generationConfig = {
          temperature,
          maxOutputTokens: maxTokens,
        };

        // Enforce request timeout
        const timeoutMs = this.config.timeoutMs || 30000;
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`Gemini request timed out after ${timeoutMs}ms`)), timeoutMs)
        );

        // Use educational system rules as base, append any custom system prompt
        const effectiveSystemPrompt = systemPrompt
          ? `${EDUCATIONAL_SYSTEM_RULES}\n\n${systemPrompt}`
          : EDUCATIONAL_SYSTEM_RULES;

        let resultPromise;

        // Use chat for system prompts
        const chat = this.model.startChat({
          generationConfig,
          history: [
            { role: 'user', parts: [{ text: effectiveSystemPrompt }] },
            { role: 'model', parts: [{ text: 'Understood. I will follow these instructions.' }] },
          ],
        });
        resultPromise = chat.sendMessage(fullPrompt);

        const result = await Promise.race([resultPromise, timeoutPromise]);

        const response = result.response;
        const text = response.text();

        return {
          message: text,
          response: text,
          model: this.modelId,
          provider: 'gemini',
          responseTime: Date.now() - startTime,
          tokensUsed: response.usageMetadata?.totalTokenCount || 0,
          finishReason: response.candidates?.[0]?.finishReason || 'unknown',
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
      throw new Error('Gemini provider is not configured');
    }

    const {
      temperature = 0.7,
      maxTokens = 2048,
    } = options;

    return this.withRetry(async () => {
      return this.withCircuitBreaker(async () => {
        const startTime = Date.now();

        // Convert messages to Gemini format
        const history = [];
        const lastMessage = messages[messages.length - 1];

        for (let i = 0; i < messages.length - 1; i++) {
          const msg = messages[i];
          history.push({
            role: msg.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: msg.content }],
          });
        }

        const chat = this.model.startChat({
          generationConfig: { temperature, maxOutputTokens: maxTokens },
          history,
        });

        const timeoutMs = this.config.timeoutMs || 30000;
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`Gemini chat timed out after ${timeoutMs}ms`)), timeoutMs)
        );

        const result = await Promise.race([chat.sendMessage(lastMessage.content), timeoutPromise]);
        const response = result.response;
        const text = response.text();

        return {
          message: text,
          response: text,
          model: this.modelId,
          provider: 'gemini',
          responseTime: Date.now() - startTime,
          tokensUsed: response.usageMetadata?.totalTokenCount || 0,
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
        provider: 'gemini',
        error: 'Not configured',
      };
    }

    try {
      // Quick test with minimal tokens
      const result = await this.model.generateContent({
        contents: [{ role: 'user', parts: [{ text: 'Hi' }] }],
        generationConfig: { maxOutputTokens: 10 },
      });

      return {
        status: 'healthy',
        provider: 'gemini',
        model: this.modelId,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        provider: 'gemini',
        error: error.message,
      };
    }
  }
}

module.exports = GeminiProvider;
