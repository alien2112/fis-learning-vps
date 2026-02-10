/**
 * =============================================================================
 * BASE AI PROVIDER
 * =============================================================================
 *
 * Abstract base class for all AI providers.
 * Extend this class to create new provider integrations.
 *
 * Required methods to implement:
 *   - complete(prompt, options) - Main completion method
 *
 * Optional methods:
 *   - healthCheck() - Check if provider is available
 *   - generateQuiz(prompt, options) - Generate quiz content
 *   - summarize(content, options) - Summarize content
 *   - chat(messages, options) - Multi-turn conversation
 *
 * =============================================================================
 */

const logger = require('../../config/logger');

// Default configuration
const DEFAULT_CONFIG = {
  maxRetries: 3,
  retryBaseDelayMs: 1000,
  timeoutMs: 30000,
  maxResponseLength: 50 * 1024, // 50KB max response
  maxPromptLength: 32000, // Max prompt characters
  retryableStatusCodes: [408, 429, 500, 502, 503, 504],
};

// Educational system prompt - enforced on all providers
const EDUCATIONAL_SYSTEM_RULES = `You are an educational assistant for students. Follow these rules strictly:
- Only state facts you are confident about. If unsure, say "I'm not sure about this."
- NEVER generate offensive, violent, sexually explicit, or age-inappropriate content.
- Maintain an encouraging, clear, and educational tone at all times.
- For math and science, show step-by-step solutions.
- Structure responses with clear headings and bullet points where helpful.
- Respond in the same language as the question.`;

/**
 * Sanitize user prompt to prevent injection attacks
 */
function sanitizePrompt(text) {
  if (!text || typeof text !== 'string') return '';
  // Strip control characters except newlines and tabs
  let sanitized = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  // Limit length
  if (sanitized.length > DEFAULT_CONFIG.maxPromptLength) {
    sanitized = sanitized.substring(0, DEFAULT_CONFIG.maxPromptLength);
  }
  return sanitized;
}

/**
 * Validate AI response structure
 */
function validateResponse(response, providerName) {
  if (!response || typeof response !== 'object') {
    throw new Error(`Invalid response structure from ${providerName}`);
  }
  const message = response.message || response.response;
  if (!message || typeof message !== 'string') {
    throw new Error(`Empty or invalid message from ${providerName}`);
  }
  if (message.length > DEFAULT_CONFIG.maxResponseLength) {
    response.message = message.substring(0, DEFAULT_CONFIG.maxResponseLength);
    response.response = response.message;
    response.truncated = true;
  }
  return response;
}

/**
 * Base AI Provider class
 */
class BaseProvider {
  /**
   * Create a new provider instance
   * @param {Object} options - Provider options
   */
  constructor(options = {}) {
    this.providerId = options.providerId || 'unknown';
    this.modelId = options.modelId || 'default';
    this.config = { ...DEFAULT_CONFIG, ...options.config };

    // Lazy load circuit breaker if available
    this._circuitBreaker = null;
  }

  /**
   * Get circuit breaker for this provider
   * @returns {Object|null} Circuit breaker instance
   */
  get circuitBreaker() {
    if (this._circuitBreaker === undefined) {
      try {
        const { getCircuitBreaker } = require('../../utils/circuitBreaker');
        this._circuitBreaker = getCircuitBreaker(this.providerId);
      } catch (err) {
        this._circuitBreaker = null;
      }
    }
    return this._circuitBreaker;
  }

  /**
   * Main completion method - MUST be implemented by subclasses
   * @param {string} prompt - The prompt to complete
   * @param {Object} options - Completion options
   * @returns {Promise<Object>} Completion result
   */
  async complete(prompt, options = {}) {
    throw new Error(`${this.constructor.name}.complete() must be implemented`);
  }

  /**
   * Health check - override in subclass for custom health checks
   * @returns {Promise<Object>} Health status
   */
  async healthCheck() {
    return {
      status: 'available',
      provider: this.providerId,
      model: this.modelId,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Generate quiz content
   * @param {string} prompt - Quiz topic/content
   * @param {Object} options - Generation options
   * @returns {Promise<Object>} Quiz structure
   */
  async generateQuiz(prompt, options = {}) {
    const systemPrompt = `You are an expert educational content creator. Generate quiz content in valid JSON format only, no additional text.`;
    const userPrompt = `${prompt}\n\nIMPORTANT: Every question MUST include an "options" array with at least 4 options. Each option MUST have "optionText" (string) and "isCorrect" (boolean). Exactly one option must have "isCorrect": true.\n\nRespond with a JSON object with this EXACT structure:\n{"title": "string", "description": "string", "difficulty": "easy|medium|hard", "questions": [{"questionType": "mcq|true_false|short_answer", "questionText": "string", "explanation": "string", "points": 1, "options": [{"optionText": "string", "isCorrect": true}, {"optionText": "string", "isCorrect": false}, {"optionText": "string", "isCorrect": false}, {"optionText": "string", "isCorrect": false}]}]}`;

    const result = await this.complete(userPrompt, {
      ...options,
      systemPrompt,
      responseFormat: 'json',
    });

    const parsed = this._parseJSON(result.message || result.response, 'object');
    return this._validateQuizResult(parsed);
  }

  /**
   * Validate and sanitize AI-generated quiz structure
   * @param {Object} quiz - Parsed quiz JSON from AI
   * @returns {Object} Validated quiz
   */
  _validateQuizResult(quiz) {
    if (!quiz || typeof quiz !== 'object') {
      throw new Error('AI returned invalid quiz structure');
    }

    // Validate top-level fields with fallbacks
    quiz.title = typeof quiz.title === 'string' && quiz.title.trim()
      ? quiz.title.trim().substring(0, 500) : 'Untitled Quiz';
    quiz.description = typeof quiz.description === 'string'
      ? quiz.description.trim().substring(0, 2000) : '';

    const validDifficulties = ['easy', 'medium', 'hard'];
    if (!validDifficulties.includes(quiz.difficulty)) {
      quiz.difficulty = 'medium';
    }

    // Validate questions array
    if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
      throw new Error('AI returned quiz with no questions');
    }

    // Cap questions at 50
    if (quiz.questions.length > 50) {
      quiz.questions = quiz.questions.slice(0, 50);
    }

    const validTypes = ['mcq', 'true_false', 'short_answer'];
    const validQuestions = [];

    for (const q of quiz.questions) {
      if (!q || typeof q !== 'object') continue;

      // Validate question text
      if (typeof q.questionText !== 'string' || !q.questionText.trim()) continue;
      q.questionText = q.questionText.trim().substring(0, 2000);

      // Validate question type
      if (!validTypes.includes(q.questionType)) {
        q.questionType = 'mcq';
      }

      // Validate explanation
      q.explanation = typeof q.explanation === 'string'
        ? q.explanation.trim().substring(0, 2000) : '';

      // Validate points (positive integer, default 1)
      q.points = Number.isInteger(q.points) && q.points > 0 ? q.points : 1;

      // Normalize options - handle alternative key names AI might use
      let rawOptions = q.options || q.answers || q.choices || [];
      if (!Array.isArray(rawOptions)) rawOptions = [];

      // Filter and normalize options, handling variant key names
      q.options = rawOptions
        .filter(o => {
          if (!o || typeof o !== 'object') return false;
          const text = o.optionText || o.text || o.option || o.answer || o.label || o.value;
          return typeof text === 'string' && text.trim();
        })
        .map(o => ({
          optionText: (o.optionText || o.text || o.option || o.answer || o.label || o.value).trim().substring(0, 1000),
          isCorrect: o.isCorrect === true || o.is_correct === true || o.correct === true,
        }))
        .slice(0, 6);

      if (q.options.length < 2) continue;

      // Ensure exactly one correct answer
      const correctCount = q.options.filter(o => o.isCorrect).length;
      if (correctCount === 0) {
        q.options[0].isCorrect = true; // Default first option
      } else if (correctCount > 1) {
        // Keep only the first correct, unmark rest
        let found = false;
        for (const o of q.options) {
          if (o.isCorrect && found) o.isCorrect = false;
          if (o.isCorrect) found = true;
        }
      }

      validQuestions.push(q);
    }

    if (validQuestions.length === 0) {
      throw new Error('AI returned quiz with no valid questions');
    }

    quiz.questions = validQuestions;
    return quiz;
  }

  /**
   * Summarize content
   * @param {string} content - Content to summarize
   * @param {Object} options - Summarization options
   * @returns {Promise<Object>} Summary
   */
  async summarize(content, options = {}) {
    const { maxLength = 200, style = 'concise' } = options;

    const systemPrompt = `You are a content summarization expert. Provide ${style} summaries in JSON format.`;
    const userPrompt = `Summarize this content (max ${maxLength} words):\n\n${content}\n\nRespond with JSON: {"summary": "string", "keyPoints": ["string"], "wordCount": number}`;

    const result = await this.complete(userPrompt, {
      ...options,
      systemPrompt,
      responseFormat: 'json',
    });

    return this._parseJSON(result.message || result.response, 'object');
  }

  /**
   * Multi-turn conversation
   * @param {Array} messages - Conversation messages
   * @param {Object} options - Chat options
   * @returns {Promise<Object>} Chat response
   */
  async chat(messages, options = {}) {
    // Default implementation converts to single completion
    const lastMessage = messages[messages.length - 1];
    const prompt = lastMessage.content || lastMessage;

    // Build context from previous messages
    const context = messages.slice(0, -1).map(m => {
      const role = m.role || 'user';
      const content = m.content || m;
      return `${role}: ${content}`;
    }).join('\n');

    const fullPrompt = context ? `${context}\n\nuser: ${prompt}` : prompt;

    return this.complete(fullPrompt, options);
  }

  /**
   * Retry wrapper with exponential backoff
   * @param {Function} fn - Function to retry
   * @param {number} maxRetries - Maximum retry attempts
   * @returns {Promise<any>} Function result
   */
  async withRetry(fn, maxRetries = this.config.maxRetries) {
    let lastError;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;

        if (attempt === maxRetries || !this._isRetryableError(error)) {
          throw error;
        }

        const baseDelay = this.config.retryBaseDelayMs * Math.pow(2, attempt - 1);
        const delay = baseDelay + Math.floor(Math.random() * baseDelay * 0.5); // Add jitter
        logger.warn(`Provider ${this.providerId} request failed, retrying`, {
          attempt,
          maxRetries,
          delayMs: delay,
          error: error.message,
        });

        await this._sleep(delay);
      }
    }

    throw lastError;
  }

  /**
   * Execute with circuit breaker if available
   * @param {Function} fn - Function to execute
   * @returns {Promise<any>} Function result
   */
  async withCircuitBreaker(fn) {
    if (this.circuitBreaker) {
      return this.circuitBreaker.execute(fn);
    }
    return fn();
  }

  /**
   * Check if error is retryable
   * @param {Error} error - Error to check
   * @returns {boolean} Whether error is retryable
   */
  _isRetryableError(error) {
    // Network errors
    if (['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND'].includes(error.code)) {
      return true;
    }

    // HTTP status codes
    if (error.response && this.config.retryableStatusCodes.includes(error.response.status)) {
      return true;
    }

    // Rate limit indicators
    if (error.message && error.message.toLowerCase().includes('rate limit')) {
      return true;
    }

    return false;
  }

  /**
   * Parse JSON from response safely
   * @param {string} content - Content to parse
   * @param {string} type - Expected type ('object' or 'array')
   * @returns {Object|Array} Parsed JSON
   */
  _parseJSON(content, type = 'object') {
    if (!content || typeof content !== 'string') {
      throw new Error('No content to parse as JSON');
    }
    // Cap input size to prevent regex backtracking on huge responses
    const capped = content.length > DEFAULT_CONFIG.maxResponseLength
      ? content.substring(0, DEFAULT_CONFIG.maxResponseLength)
      : content;

    // Try direct parse first
    try {
      const parsed = JSON.parse(capped.trim());
      if (type === 'array' && !Array.isArray(parsed)) throw new Error('Expected array');
      if (type === 'object' && (typeof parsed !== 'object' || Array.isArray(parsed))) throw new Error('Expected object');
      return parsed;
    } catch (_) {
      // Fall through to regex extraction
    }

    // Extract first balanced JSON block instead of greedy regex
    const openChar = type === 'array' ? '[' : '{';
    const closeChar = type === 'array' ? ']' : '}';
    const startIdx = capped.indexOf(openChar);
    if (startIdx === -1) throw new Error('Failed to extract JSON from response');

    let depth = 0;
    let inString = false;
    let escape = false;
    for (let i = startIdx; i < capped.length; i++) {
      const ch = capped[i];
      if (escape) { escape = false; continue; }
      if (ch === '\\' && inString) { escape = true; continue; }
      if (ch === '"') { inString = !inString; continue; }
      if (inString) continue;
      if (ch === openChar) depth++;
      if (ch === closeChar) depth--;
      if (depth === 0) {
        try {
          return JSON.parse(capped.substring(startIdx, i + 1));
        } catch (error) {
          throw new Error(`Failed to parse extracted JSON: ${error.message}`);
        }
      }
    }
    throw new Error('Failed to extract complete JSON from response');
  }

  /**
   * Sleep utility
   * @param {number} ms - Milliseconds to sleep
   * @returns {Promise<void>}
   */
  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Build prompt with optional system context
   * @param {string} prompt - User prompt
   * @param {Object} options - Options including taskType, subject, systemPrompt
   * @returns {string} Full prompt
   */
  _buildPrompt(prompt, options = {}) {
    const { taskType, subject, systemPrompt } = options;
    const safePrompt = sanitizePrompt(prompt);

    if (systemPrompt) {
      return safePrompt; // System prompt handled separately by caller
    }

    const subjectContext = subject ? ` in the context of ${sanitizePrompt(subject)}` : '';

    const prompts = {
      qa: `You are an expert educational assistant. Answer the following question${subjectContext} accurately and comprehensively.\n\nQuestion: ${safePrompt}`,
      summarize: `You are an expert at creating clear, concise summaries. Summarize the following content${subjectContext}.\n\nContent: ${safePrompt}`,
      explain: `You are a patient and skilled teacher. Explain the following concept${subjectContext} in a way that's easy to understand.\n\nConcept: ${safePrompt}`,
    };

    return prompts[taskType] || safePrompt;
  }
}

module.exports = BaseProvider;
module.exports.sanitizePrompt = sanitizePrompt;
module.exports.validateResponse = validateResponse;
module.exports.EDUCATIONAL_SYSTEM_RULES = EDUCATIONAL_SYSTEM_RULES;
