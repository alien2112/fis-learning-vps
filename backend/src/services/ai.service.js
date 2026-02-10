const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const materialService = require('./material.service');
const storageService = require('./storage.service');
const CONSTANTS = require('../config/constants');
const {
  MaterialNotFoundError,
  MaterialAccessDeniedError,
  ConversationNotFoundError,
  ConversationAccessDeniedError,
  FileNotFoundError,
  OCRExtractionError,
  UnsupportedFileTypeError,
  AIServiceError,
  LLMAPIError,
  RateLimitError,
  QuotaExceededError,
  TimeoutError,
  InvalidInputError,
  CacheNotFoundError
} = require('../utils/errors');

// =============================================================================
// PRODUCTION HARDENING - 2026-01-21
// Circuit breaker for AI provider resilience
// =============================================================================
const { getCircuitBreaker, CircuitBreakerOpenError } = require('../utils/circuitBreaker');

// Modular provider registry — single source of truth for all AI providers
const providerRegistry = require('../ai/providers');

// Optional: OCR Service
let ocrService = null;
try {
  ocrService = require('./ocr.service');
} catch (err) {
  logger.warn('OCR service not available. Text extraction will be limited.');
}

// ---------------------------------------------------------------------------
// Provider fallback chain — tried in order when the current provider fails
// with a rate-limit (429) or quota error.  Add / reorder as needed.
// ---------------------------------------------------------------------------
const PROVIDER_FALLBACK_ORDER = ['groq', 'gemini', 'openrouter', 'huggingface'];

// Default model to use for each provider when none is explicitly specified
const PROVIDER_DEFAULT_MODELS = {
  groq: 'llama-3.3-70b-versatile',
  gemini: 'gemini-2.0-flash',
  openrouter: 'nvidia/nemotron-3-nano-30b-a3b:free',
  huggingface: 'meta-llama/Llama-3.1-8B-Instruct',
};

/**
 * Returns true when an error indicates the provider's quota / rate limit
 * has been exhausted and the request should be retried on the next provider.
 */
function isQuotaError(error) {
  if (!error) return false;
  const status = error.response?.status;
  if (status === 429) return true;
  const msg = (error.message || '').toLowerCase();
  return msg.includes('rate limit') || msg.includes('quota') || msg.includes('429');
}

/**
 * Educational prompt builder
 */
function buildPrompt(taskType, subject, question) {
  const subjectContext = subject ? `in the context of ${subject}` : '';

  const prompts = {
    qa: `You are an expert educational assistant. Answer the following question ${subjectContext} accurately and comprehensively.

Question: ${question}

Instructions:
- Provide a clear, well-structured answer
- Use examples where helpful
- Explain any technical terms
- Make it appropriate for a student learning this topic
- Be thorough but concise`,

    summarize: `You are an expert at creating clear, concise summaries. Summarize the following content ${subjectContext}.

Content to summarize:
${question}

Instructions:
- Capture the main ideas and key points
- Organize logically with clear structure
- Use bullet points for clarity when appropriate
- Preserve important details while being concise
- Highlight any critical information
- At the end, list 5-10 keywords that best represent the content`,

    explain: `You are a patient and skilled teacher. Explain the following concept ${subjectContext} in a way that's easy to understand.

Concept to explain: ${question}

Instructions:
- Start with a simple overview
- Break down complex ideas into smaller parts
- Use analogies and real-world examples
- Build understanding step by step
- Anticipate and address common misconceptions
- Include practical applications where relevant`
  };

  return prompts[taskType] || prompts.qa;
}

/**
 * Helper function to safely parse JSON from AI responses
 */
function safeJSONParse(content, type = 'object') {
  const pattern = type === 'array' ? /\[[\s\S]*\]/ : /\{[\s\S]*\}/;
  const match = content.match(pattern);

  if (!match) {
    throw new AIServiceError('Failed to extract JSON from AI response', {
      content_preview: content.substring(0, 200)
    });
  }

  try {
    return JSON.parse(match[0]);
  } catch (error) {
    throw new AIServiceError('Failed to parse AI response as valid JSON', {
      parse_error: error.message,
      content_preview: match[0].substring(0, 200)
    });
  }
}

/**
 * Helper function to check if an error is retryable
 */
function isRetryableError(error) {
  // Retry on network errors
  if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT' || error.code === 'ENOTFOUND') {
    return true;
  }

  // Retry on specific HTTP status codes
  if (error.response && CONSTANTS.AI.RETRYABLE_STATUS_CODES.includes(error.response.status)) {
    return true;
  }

  // Retry if error message contains rate limit indicators
  if (error.message && error.message.toLowerCase().includes('rate limit')) {
    return true;
  }

  return false;
}

/**
 * Helper function for exponential backoff delay
 */
async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Main AI Service
class AIService {
  constructor() {
    // Log which providers are available at startup
    const available = PROVIDER_FALLBACK_ORDER.filter(id => {
      const p = providerRegistry.getProvider(id);
      return p && p.isConfigured();
    });
    logger.info('AI providers available', { providers: available, primary: available[0] || 'none' });
  }

  // ---------------------------------------------------------------------------
  // _getProvider — resolve a single provider instance from the registry.
  // Falls back to the first configured provider in PROVIDER_FALLBACK_ORDER
  // when the requested one is not configured.
  // ---------------------------------------------------------------------------
  _getProvider(providerId) {
    const id = providerId || process.env.AI_PROVIDER || 'groq';
    const provider = providerRegistry.getProvider(id, { modelId: PROVIDER_DEFAULT_MODELS[id] });
    if (provider && provider.isConfigured()) return provider;

    // Requested provider not available — find the first configured fallback
    for (const fallbackId of PROVIDER_FALLBACK_ORDER) {
      const fb = providerRegistry.getProvider(fallbackId, { modelId: PROVIDER_DEFAULT_MODELS[fallbackId] });
      if (fb && fb.isConfigured()) {
        logger.warn(`Provider '${id}' not configured, falling back to '${fallbackId}'`);
        return fb;
      }
    }

    // Nothing configured — return mock
    logger.warn('No real AI provider configured, using mock');
    return providerRegistry.getProvider('mock');
  }

  // ---------------------------------------------------------------------------
  // _callWithFallback — execute an async operation against the primary provider.
  // If it fails with a quota / rate-limit error, automatically retry with each
  // subsequent provider in PROVIDER_FALLBACK_ORDER until one succeeds.
  // `operation` is an async function that receives a provider instance and
  // must return { result, tokensUsed }.
  // ---------------------------------------------------------------------------
  async _callWithFallback(operation, primaryProviderId) {
    const tried = new Set();
    const startId = primaryProviderId || process.env.AI_PROVIDER || 'groq';

    // Build ordered list starting with the requested provider
    const order = [startId, ...PROVIDER_FALLBACK_ORDER.filter(id => id !== startId)];

    let lastError;
    for (const providerId of order) {
      if (tried.has(providerId)) continue;
      tried.add(providerId);

      const provider = providerRegistry.getProvider(providerId, { modelId: PROVIDER_DEFAULT_MODELS[providerId] });
      if (!provider || !provider.isConfigured()) continue;

      try {
        const result = await operation(provider);
        // Tag the result so callers know which provider actually served it
        result._provider = providerId;
        result._model = provider.modelId;
        return result;
      } catch (error) {
        lastError = error;
        if (isQuotaError(error)) {
          logger.warn(`Provider '${providerId}' quota/rate-limit hit, trying next`, { error: error.message });
          continue; // try next provider
        }
        // Non-quota error — don't fallback, propagate immediately
        throw error;
      }
    }

    // All providers exhausted
    throw lastError || new Error('No AI provider available');
  }

  /**
   * Log AI request to database
   */
  async logRequest(requestData) {
    const {
      userId,
      provider,
      requestType,
      modelName,
      prompt,
      requestParams,
      referenceType,
      referenceId,
      ipAddress,
      userAgent
    } = requestData;

    try {
      const { data, error } = await supabaseAdmin
        .from('ai_requests')
        .insert({
          user_id: userId,
          provider,
          request_type: requestType,
          model_name: modelName,
          prompt,
          request_params: requestParams,
          reference_type: referenceType,
          reference_id: referenceId,
          ip_address: ipAddress,
          user_agent: userAgent,
          status: 'pending'
        })
        .select()
        .single();

      if (error) {
        logger.error('Failed to log AI request:', error);
        return null;
      }

      return data.id;
    } catch (error) {
      logger.error('Error logging AI request:', error);
      return null;
    }
  }

  /**
   * Update AI request with response
   */
  async updateRequestLog(requestId, updateData) {
    const {
      status,
      responseText,
      responseData,
      tokensUsed,
      promptTokens,
      completionTokens,
      costUsd,
      errorMessage,
      errorCode
    } = updateData;

    try {
      await supabaseAdmin
        .from('ai_requests')
        .update({
          status,
          response_text: responseText,
          response_data: responseData,
          tokens_used: tokensUsed,
          prompt_tokens: promptTokens,
          completion_tokens: completionTokens,
          cost_usd: costUsd,
          error_message: errorMessage,
          error_code: errorCode
        })
        .eq('id', requestId);
    } catch (error) {
      logger.error('Error updating AI request log:', error);
    }
  }

  /**
   * Check if user can make AI request (rate limiting)
   */
  async canMakeRequest(userId, estimatedTokens = 1000) {
    try {
      const { data, error } = await supabaseAdmin
        .rpc('can_make_ai_request', {
          p_user_id: userId,
          p_estimated_tokens: estimatedTokens
        });

      if (error) {
        logger.error('Error checking AI rate limit:', error);
        return { can_proceed: false, reason: 'Error checking rate limit' };
      }

      const result = data && data.length > 0 ? data[0] : null;
      return result || { can_proceed: false, reason: 'Unknown error' };
    } catch (error) {
      logger.error('Can make request error:', error);
      return { can_proceed: false, reason: error.message };
    }
  }

  /**
   * Record AI request usage
   */
  async recordUsage(userId, tokensUsed) {
    try {
      await supabaseAdmin.rpc('record_ai_request', {
        p_user_id: userId,
        p_tokens_used: tokensUsed
      });
    } catch (error) {
      logger.error('Error recording AI usage:', error);
    }
  }

  /**
   * Generate quiz using AI
   */
  async generateQuiz(userId, prompt, options = {}, metadata = {}) {
    const requestId = await this.logRequest({
      userId,
      provider: process.env.AI_PROVIDER || 'groq',
      requestType: 'quiz_generation',
      prompt,
      requestParams: options,
      ...metadata
    });

    try {
      const rateLimitCheck = await this.canMakeRequest(userId, CONSTANTS.AI.DEFAULT_TOKENS.QUIZ.total);
      if (!rateLimitCheck.can_proceed) {
        await this.updateRequestLog(requestId, { status: 'rate_limited', errorMessage: rateLimitCheck.reason });
        throw new Error(rateLimitCheck.reason);
      }

      const { result, tokensUsed, _provider } = await this._callWithFallback(async (provider) => {
        const quizResult = await provider.generateQuiz(prompt, options);
        // generateQuiz in base.provider returns parsed JSON directly; wrap it
        return { result: quizResult, tokensUsed: quizResult.tokensUsed || CONSTANTS.AI.DEFAULT_TOKENS.QUIZ.total };
      });

      await this.updateRequestLog(requestId, {
        status: 'success',
        responseText: JSON.stringify(result),
        responseData: result,
        tokensUsed,
      });
      await this.recordUsage(userId, tokensUsed);

      logger.info('AI quiz generated', { userId, requestId, provider: _provider, tokensUsed });
      return result;
    } catch (error) {
      await this.updateRequestLog(requestId, { status: 'failed', errorMessage: error.message });
      throw error;
    }
  }

  /**
   * Generate questions using AI
   */
  async generateQuestions(userId, prompt, options = {}, metadata = {}) {
    const requestId = await this.logRequest({
      userId,
      provider: process.env.AI_PROVIDER || 'groq',
      requestType: 'question_generation',
      prompt,
      requestParams: options,
      ...metadata
    });

    try {
      const rateLimitCheck = await this.canMakeRequest(userId, CONSTANTS.AI.DEFAULT_TOKENS.QUESTIONS.total);
      if (!rateLimitCheck.can_proceed) {
        await this.updateRequestLog(requestId, { status: 'rate_limited', errorMessage: rateLimitCheck.reason });
        throw new Error(rateLimitCheck.reason);
      }

      const systemPrompt = 'You are an expert question writer. Generate questions in valid JSON format only.';
      const userPrompt = `${prompt}\n\nIMPORTANT: Every question MUST include an "options" array with at least 4 options. Each option MUST have "optionText" (string) and "isCorrect" (boolean). Exactly one option must have "isCorrect": true.\n\nRespond with a JSON array: [{"questionType": "mcq|true_false|short_answer", "questionText": "string", "explanation": "string", "points": 1, "options": [{"optionText": "string", "isCorrect": true}, {"optionText": "string", "isCorrect": false}, {"optionText": "string", "isCorrect": false}, {"optionText": "string", "isCorrect": false}]}]`;

      const { result, tokensUsed, _provider } = await this._callWithFallback(async (provider) => {
        const res = await provider.complete(userPrompt, { systemPrompt });
        const parsed = safeJSONParse(res.message || res.response, 'array');
        return { result: parsed, tokensUsed: res.tokensUsed || CONSTANTS.AI.DEFAULT_TOKENS.QUESTIONS.total };
      });

      await this.updateRequestLog(requestId, {
        status: 'success',
        responseText: JSON.stringify(result),
        responseData: result,
        tokensUsed,
      });
      await this.recordUsage(userId, tokensUsed);

      logger.info('AI questions generated', { userId, requestId, provider: _provider, tokensUsed });
      return result;
    } catch (error) {
      await this.updateRequestLog(requestId, { status: 'failed', errorMessage: error.message });
      throw error;
    }
  }

  /**
   * Generate study plan using AI
   */
  async generateStudyPlan(userId, prompt, options = {}, metadata = {}) {
    const requestId = await this.logRequest({
      userId,
      provider: process.env.AI_PROVIDER || 'groq',
      requestType: 'study_plan_generation',
      prompt,
      requestParams: options,
      ...metadata
    });

    try {
      const rateLimitCheck = await this.canMakeRequest(userId, CONSTANTS.AI.DEFAULT_TOKENS.STUDY_PLAN.total);
      if (!rateLimitCheck.can_proceed) {
        await this.updateRequestLog(requestId, { status: 'rate_limited', errorMessage: rateLimitCheck.reason });
        throw new Error(rateLimitCheck.reason);
      }

      const systemPrompt = 'You are a study planning expert. Generate study plans in valid JSON format.';
      const userPrompt = `${prompt}\n\nRespond with JSON: {"title": "string", "description": "string", "duration_weeks": number, "tasks": [{"title": "string", "description": "string", "week": number}]}`;

      const { result, tokensUsed, _provider } = await this._callWithFallback(async (provider) => {
        const res = await provider.complete(userPrompt, { systemPrompt });
        const parsed = safeJSONParse(res.message || res.response, 'object');
        return { result: parsed, tokensUsed: res.tokensUsed || CONSTANTS.AI.DEFAULT_TOKENS.STUDY_PLAN.total };
      });

      await this.updateRequestLog(requestId, {
        status: 'success',
        responseText: JSON.stringify(result),
        responseData: result,
        tokensUsed,
      });
      await this.recordUsage(userId, tokensUsed);

      logger.info('AI study plan generated', { userId, requestId, provider: _provider, tokensUsed });
      return result;
    } catch (error) {
      await this.updateRequestLog(requestId, { status: 'failed', errorMessage: error.message });
      throw error;
    }
  }

  /**
   * Summarize content using AI
   */
  async summarizeContent(userId, content, options = {}, metadata = {}) {
    const requestId = await this.logRequest({
      userId,
      provider: process.env.AI_PROVIDER || 'groq',
      requestType: 'content_summary',
      prompt: content.substring(0, 500),
      requestParams: options,
      ...metadata
    });

    try {
      const rateLimitCheck = await this.canMakeRequest(userId, CONSTANTS.AI.DEFAULT_TOKENS.SUMMARY.total);
      if (!rateLimitCheck.can_proceed) {
        await this.updateRequestLog(requestId, { status: 'rate_limited', errorMessage: rateLimitCheck.reason });
        throw new Error(rateLimitCheck.reason);
      }

      const { result, tokensUsed, _provider } = await this._callWithFallback(async (provider) => {
        const res = await provider.summarize(content, options);
        return { result: res, tokensUsed: res.tokensUsed || CONSTANTS.AI.DEFAULT_TOKENS.SUMMARY.total };
      });

      await this.updateRequestLog(requestId, {
        status: 'success',
        responseText: JSON.stringify(result),
        responseData: result,
        tokensUsed,
      });
      await this.recordUsage(userId, tokensUsed);

      logger.info('AI content summarized', { userId, requestId, provider: _provider, tokensUsed });
      return result;
    } catch (error) {
      await this.updateRequestLog(requestId, { status: 'failed', errorMessage: error.message });
      throw error;
    }
  }

  /**
   * Chat completion using AI
   */
  async chatCompletion(userId, messages, options = {}, metadata = {}) {
    const requestId = await this.logRequest({
      userId,
      provider: process.env.AI_PROVIDER || 'groq',
      requestType: 'chat_completion',
      prompt: JSON.stringify(messages),
      requestParams: options,
      ...metadata
    });

    try {
      const rateLimitCheck = await this.canMakeRequest(userId, CONSTANTS.AI.DEFAULT_TOKENS.CHAT.total);
      if (!rateLimitCheck.can_proceed) {
        await this.updateRequestLog(requestId, { status: 'rate_limited', errorMessage: rateLimitCheck.reason });
        throw new Error(rateLimitCheck.reason);
      }

      const { result, tokensUsed, _provider } = await this._callWithFallback(async (provider) => {
        const res = await provider.chat(messages, options);
        return {
          result: { message: res.message || res.response, finishReason: res.finishReason || 'stop', tokensUsed: res.tokensUsed || 0 },
          tokensUsed: res.tokensUsed || CONSTANTS.AI.DEFAULT_TOKENS.CHAT.total,
        };
      });

      await this.updateRequestLog(requestId, {
        status: 'success',
        responseText: result.message,
        responseData: result,
        tokensUsed,
      });
      await this.recordUsage(userId, tokensUsed);

      logger.info('AI chat completion', { userId, requestId, provider: _provider, tokensUsed });
      return result;
    } catch (error) {
      await this.updateRequestLog(requestId, { status: 'failed', errorMessage: error.message });
      throw error;
    }
  }

  /**
   * Get user's AI request history
   */
  async getUserRequestHistory(userId, options = {}) {
    const { page = 1, limit = 50, requestType } = options;

    try {
      let query = supabaseAdmin
        .from('ai_requests')
        .select('*', { count: 'exact' })
        .eq('user_id', userId);

      if (requestType) {
        query = query.eq('request_type', requestType);
      }

      query = query.order('created_at', { ascending: false });

      const offset = (page - 1) * limit;
      query = query.range(offset, offset + limit - 1);

      const { data, error, count } = await query;

      if (error) throw new Error(`Failed to get request history: ${error.message}`);

      return {
        requests: data || [],
        pagination: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      };
    } catch (error) {
      logger.error('Get user request history error:', error);
      throw error;
    }
  }

  /**
   * Get user's AI usage stats
   */
  async getUserUsageStats(userId) {
    try {
      const { data: rateLimit } = await supabaseAdmin
        .from('ai_rate_limits')
        .select('*')
        .eq('user_id', userId)
        .single();

      return rateLimit || {
        requests_today: 0,
        requests_this_hour: 0,
        tokens_today: 0,
        tokens_this_hour: 0
      };
    } catch (error) {
      logger.error('Get user usage stats error:', error);
      throw error;
    }
  }

  // ============================================
  // NEW METHODS FOR TASK 7: AI CHAT & SUMMARY
  // ============================================

  /**
   * Summarize a material using AI
   * @param {string} userId - User ID
   * @param {string} materialId - Material ID to summarize
   * @param {Object} options - Options (length, style, subject)
   */
  async summarizeMaterial(userId, materialId, options = {}) {
    const { length = 'medium', style = 'paragraph', subject } = options;

    try {
      // Check for cached summary (scoped to user to prevent cross-user data leakage)
      const { data: cachedSummary } = await supabaseAdmin
        .from('ai_summaries')
        .select('*')
        .eq('user_id', userId)
        .eq('material_id', materialId)
        .eq('length', length)
        .eq('style', style)
        .single();

      if (cachedSummary) {
        logger.info('Returning cached summary', { materialId, length, style });
        return {
          summary: cachedSummary.summary,
          keywords: cachedSummary.keywords,
          material_id: materialId,
          generated_at: cachedSummary.generated_at,
          model_used: cachedSummary.model_used,
          cached: true
        };
      }

      // Get material and extract text
      const material = await materialService.getMaterialById(materialId, userId);
      if (!material) {
        throw new MaterialNotFoundError(materialId);
      }

      // Get file content and extract text
      let textContent = '';
      if (ocrService && ['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(material.file_type)) {
        try {
          const fileBuffer = await storageService.downloadFile(material.file_path);
          const ocrResult = await ocrService.extractTextFromBuffer(fileBuffer, material.original_filename);
          textContent = ocrResult.text;
          
          // Log OCR results for debugging
          logger.info('OCR extraction completed', {
            material_id: material.id,
            filename: material.original_filename,
            extracted_length: textContent?.length || 0,
            preview: textContent?.substring(0, 200) || 'No text extracted'
          });
        } catch (ocrError) {
          logger.warn('OCR extraction failed, using fallback content', {
            material_id: material.id,
            filename: material.original_filename,
            error: ocrError.message
          });
          textContent = material.description || material.title || '';
        }
      } else {
        textContent = material.description || material.title || 'No content available';
      }

      if (!textContent || textContent.length < CONSTANTS.AI.MIN_CONTENT_LENGTH_FOR_SUMMARY) {
        logger.warn('Insufficient content for summarization', {
          material_id: material.id,
          content_length: textContent?.length || 0,
          min_required: CONSTANTS.AI.MIN_CONTENT_LENGTH_FOR_SUMMARY,
          is_file_based: !!material.file_path,
          file_type: material.file_type,
          has_description: !!material.description,
          has_title: !!material.title
        });
        
        // Try to use title as fallback content if available
        const fallbackContent = material.title || material.original_filename || 'Untitled document';
        const canProceedWithFallback = fallbackContent && fallbackContent.length >= 10;
        
        if (canProceedWithFallback) {
          logger.info('Using title/filename as fallback content for summarization', {
            material_id: material.id,
            fallback_content: fallbackContent
          });
          textContent = `Document: ${fallbackContent}. This document appears to contain minimal extractable text. The summary will be based on the available metadata.`;
        } else {
          throw new InvalidInputError('content', `Not enough content to summarize (minimum ${CONSTANTS.AI.MIN_CONTENT_LENGTH_FOR_SUMMARY} characters). Extracted: ${textContent?.length || 0} characters. This may happen with scanned documents, images, or PDFs that require better OCR processing.`, {
            content_length: textContent?.length || 0,
            min_length: CONSTANTS.AI.MIN_CONTENT_LENGTH_FOR_SUMMARY,
            material_id: material.id,
            file_type: material.file_type,
            suggestions: [
              'Try uploading a text-based document (PDF with embedded text, DOCX, TXT)',
              'Ensure the document is clear and not scanned images',
              'Check if the document contains readable text',
              'For images or scanned PDFs, try using a higher quality document',
              'Add a description to the material to provide context for summarization'
            ]
          });
        }
      }

      // Build appropriate prompt based on style
      const lengthInstruction = {
        short: `Keep the summary under ${CONSTANTS.AI.SUMMARY_LENGTH_LIMITS.short} words.`,
        medium: `Keep the summary between 150-${CONSTANTS.AI.SUMMARY_LENGTH_LIMITS.medium} words.`,
        long: `Provide a comprehensive summary up to ${CONSTANTS.AI.SUMMARY_LENGTH_LIMITS.long} words.`
      };

      const styleInstruction = style === 'bullet'
        ? 'Format the summary as bullet points.'
        : 'Write the summary in paragraph form.';

      const fullPrompt = buildPrompt('summarize', subject, textContent) +
        `\n\n${lengthInstruction[length]} ${styleInstruction}`;

      // Check rate limit
      const rateLimitCheck = await this.canMakeRequest(userId, 2000);
      if (!rateLimitCheck.can_proceed) {
        if (rateLimitCheck.reason?.includes('quota')) {
          throw new QuotaExceededError('ai_requests', {
            current: rateLimitCheck.usage?.totalRequests,
            limit: rateLimitCheck.usage?.requestLimit
          });
        } else if (rateLimitCheck.reason?.includes('rate limit')) {
          throw new RateLimitError(rateLimitCheck.retry_after);
        } else {
          throw new AIServiceError(rateLimitCheck.reason);
        }
      }

      // Generate summary via fallback chain
      const { result, tokensUsed: summaryTokens, _provider: usedProvider } = await this._callWithFallback(async (provider) => {
        const res = await provider.summarize(textContent, {
          subject,
          maxTokens: CONSTANTS.AI.SUMMARY_TOKEN_LIMITS[length] || CONSTANTS.AI.SUMMARY_TOKEN_LIMITS.medium
        });
        return { result: res, tokensUsed: res.tokensUsed || CONSTANTS.AI.DEFAULT_TOKENS.SUMMARY.total };
      });

      // Store in cache
      const modelUsed = usedProvider || process.env.AI_PROVIDER || 'groq';
      const { data: savedSummary, error: saveError } = await supabaseAdmin
        .from('ai_summaries')
        .upsert({
          user_id: userId,
          material_id: materialId,
          summary: result.summary,
          keywords: result.keywords || [],
          length,
          style,
          model_used: modelUsed,
          tokens_used: summaryTokens,
          generated_at: new Date().toISOString()
        }, { onConflict: 'user_id,material_id,length,style' })
        .select()
        .single();

      if (saveError) {
        logger.warn('Failed to cache summary', { error: saveError.message });
      }

      await this.recordUsage(userId, summaryTokens);

      return {
        summary: result.summary,
        keywords: result.keywords || [],
        material_id: materialId,
        generated_at: new Date().toISOString(),
        model_used: modelUsed,
        cached: false
      };
    } catch (error) {
      logger.error('Summarize material error:', error);
      throw error;
    }
  }

  /**
   * Chat with AI, optionally with material context
   * @param {string} userId - User ID
   * @param {string} message - User message
   * @param {Object} options - Options (conversationId, materialIds, subject)
   */
  async chatWithContext(userId, message, options = {}) {
    const { conversationId, materialIds = [], subject } = options;

    try {
      let conversation = null;
      let messages = [];

      // Get or create conversation
      if (conversationId) {
        const { data, error } = await supabaseAdmin
          .from('ai_conversations')
          .select('*')
          .eq('id', conversationId)
          .eq('user_id', userId)
          .single();

        if (error || !data) {
          throw new Error('Conversation not found or access denied');
        }
        conversation = data;

        // Get conversation history
        const { data: historyMessages } = await supabaseAdmin
          .from('ai_conversation_messages')
          .select('role, content')
          .eq('conversation_id', conversationId)
          .order('created_at', { ascending: true })
          .limit(CONSTANTS.AI.CONVERSATION_HISTORY_LIMIT);

        messages = historyMessages || [];
      } else {
        // Create new conversation
        const conversationData = {
          user_id: userId,
          title: message.substring(0, 100),
          subject,
          material_id: materialIds.length > 0 ? materialIds[0] : null,
          material_ids: materialIds.length > 0 ? JSON.stringify(materialIds) : '[]',
          model_used: process.env.AI_MODEL || process.env.AI_PROVIDER || 'mock'
        };

        const { data: newConversation, error } = await supabaseAdmin
          .from('ai_conversations')
          .insert(conversationData)
          .select()
          .single();

        if (error) {
          throw new Error(`Failed to create conversation: ${error.message}`);
        }
        conversation = newConversation;
      }

      // Build context from materials if provided
      let materialContext = '';
      if (materialIds.length > 0) {
        const contextParts = [];
        const maxCharsPerMaterial = Math.floor(CONSTANTS.AI.MATERIAL_CONTEXT_MAX_CHARS / materialIds.length);

        for (const matId of materialIds) {
          try {
            const material = await materialService.getMaterialById(matId, userId);
            if (!material) continue;

            let text = '';
            if (ocrService && ['application/pdf', 'image/jpeg', 'image/png'].includes(material.file_type)) {
              const fileBuffer = await storageService.downloadFile(material.file_path);
              const ocrResult = await ocrService.extractTextFromBuffer(fileBuffer, material.original_filename);
              text = ocrResult.text;
            } else {
              text = material.description || '';
            }

            if (text) {
              contextParts.push(`--- ${material.title} ---\n${text.substring(0, maxCharsPerMaterial)}`);
            }
          } catch (err) {
            logger.warn('Failed to get material context', { materialId: matId, error: err.message });
          }
        }

        materialContext = contextParts.join('\n\n').substring(0, CONSTANTS.AI.MATERIAL_CONTEXT_MAX_CHARS);
      }

      // Build messages for AI
      const systemMessage = materialContext
        ? { role: 'system', content: `You are a helpful educational assistant. Use the following material as context for answering questions:\n\n${materialContext}` }
        : { role: 'system', content: buildPrompt('qa', subject, '') };

      const aiMessages = [
        systemMessage,
        ...messages,
        { role: 'user', content: message }
      ];

      // Check rate limit
      const rateLimitCheck = await this.canMakeRequest(userId, CONSTANTS.AI.DEFAULT_TOKENS.CHAT.total);
      if (!rateLimitCheck.can_proceed) {
        throw new Error(rateLimitCheck.reason);
      }

      // Call AI with fallback
      const { result, tokensUsed, _provider: usedProvider } = await this._callWithFallback(async (provider) => {
        const res = await provider.chat(aiMessages, { temperature: 0.7 });
        return {
          result: { message: res.message || res.response, tokensUsed: res.tokensUsed || 0 },
          tokensUsed: res.tokensUsed || CONSTANTS.AI.DEFAULT_TOKENS.CHAT.total,
        };
      });

      const actualModel = usedProvider || process.env.AI_PROVIDER || 'groq';

      // Save user message
      await supabaseAdmin
        .from('ai_conversation_messages')
        .insert({
          conversation_id: conversation.id,
          role: 'user',
          content: message,
          model_used: actualModel
        });

      // Save assistant response
      await supabaseAdmin
        .from('ai_conversation_messages')
        .insert({
          conversation_id: conversation.id,
          role: 'assistant',
          content: result.message,
          tokens_used: tokensUsed,
          model_used: actualModel
        });

      await this.recordUsage(userId, tokensUsed);

      return {
        success: true,
        response: result.message,
        conversation_id: conversation.id,
        material_ids: materialIds,
        model_used: actualModel
      };
    } catch (error) {
      logger.error('Chat with context error:', error);
      throw error;
    }
  }

  /**
   * Get conversation history with pagination
   * @param {string} userId - User ID
   * @param {string} conversationId - Conversation ID
   * @param {Object} options - Pagination options
   */
  async getConversationHistory(userId, conversationId, options = {}) {
    const { page = 1, limit = 50, courseId } = options;

    try {
      let query = supabaseAdmin
        .from('ai_conversations')
        .select('*')
        .eq('id', conversationId)
        .eq('user_id', userId);

      // If courseId is specified, verify conversation belongs to that course
      if (courseId) {
        query = query.select(`
          *,
          materials!inner(
            course_materials!inner(
              course_id
            )
          )
        `).eq('materials.course_materials.course_id', courseId);
      }

      const { data: conversation, error: convError } = await query.single();

      if (convError || !conversation) {
        throw new Error('Conversation not found or access denied');
      }

      // Get messages with pagination
      const offset = (page - 1) * limit;
      const { data: messages, error, count } = await supabaseAdmin
        .from('ai_conversation_messages')
        .select('*', { count: 'exact' })
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })
        .range(offset, offset + limit - 1);

      if (error) {
        throw new Error(`Failed to get messages: ${error.message}`);
      }

      return {
        conversation,
        messages: messages || [],
        pagination: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      };
    } catch (error) {
      logger.error('Get conversation history error:', error);
      throw error;
    }
  }

  /**
   * Delete a conversation and all its messages
   * @param {string} userId - User ID
   * @param {string} conversationId - Conversation ID
   */
  async deleteConversation(userId, conversationId) {
    try {
      // Verify ownership
      const { data: conversation, error: checkError } = await supabaseAdmin
        .from('ai_conversations')
        .select('id')
        .eq('id', conversationId)
        .eq('user_id', userId)
        .single();

      if (checkError || !conversation) {
        throw new Error('Conversation not found or access denied');
      }

      // Delete conversation (messages will cascade)
      const { error: deleteError } = await supabaseAdmin
        .from('ai_conversations')
        .delete()
        .eq('id', conversationId)
        .eq('user_id', userId);

      if (deleteError) {
        throw new Error(`Failed to delete conversation: ${deleteError.message}`);
      }

      logger.info('Conversation deleted', { conversationId, userId });

      return {
        success: true,
        message: 'Conversation deleted successfully',
        conversation_id: conversationId
      };
    } catch (error) {
      logger.error('Delete conversation error:', error);
      throw error;
    }
  }

  /**
   * List user's conversations
   * @param {string} userId - User ID
   * @param {Object} options - Pagination and filter options
   */
  async listConversations(userId, options = {}) {
    const { page = 1, limit = 20, includeArchived = false, includeMessages = false, messageLimit = 10, courseId } = options;

    try {
      let query;

      if (courseId) {
        // Filter conversations by course through materials
        query = supabaseAdmin
          .from('ai_conversations')
          .select(`
            *,
            materials!inner(
              course_materials!inner(
                course_id
              )
            )
          `, { count: 'exact' })
          .eq('user_id', userId)
          .eq('materials.course_materials.course_id', courseId);
      } else {
        // Regular query without course filtering
        query = supabaseAdmin
          .from('ai_conversations')
          .select('*', { count: 'exact' })
          .eq('user_id', userId);
      }

      if (!includeArchived) {
        query = query.eq('is_archived', false);
      }

      query = query.order('updated_at', { ascending: false });

      const offset = (page - 1) * limit;
      query = query.range(offset, offset + limit - 1);

      const { data, error, count } = await query;

      if (error) {
        throw new Error(`Failed to list conversations: ${error.message}`);
      }

      let conversations = data || [];

      // If includeMessages is true, fetch messages for each conversation
      if (includeMessages && conversations.length > 0) {
        const conversationIds = conversations.map(conv => conv.id);
        
        const { data: messages, error: messagesError } = await supabaseAdmin
          .from('ai_conversation_messages')
          .select('*')
          .in('conversation_id', conversationIds)
          .order('created_at', { ascending: true });

        if (messagesError) {
          throw new Error(`Failed to fetch messages: ${messagesError.message}`);
        }

        // Group messages by conversation_id and limit to recent messages
        const messagesByConversation = {};
        messages.forEach(msg => {
          if (!messagesByConversation[msg.conversation_id]) {
            messagesByConversation[msg.conversation_id] = [];
          }
          messagesByConversation[msg.conversation_id].push(msg);
        });

        // Apply message limit to each conversation (keep most recent messages)
        Object.keys(messagesByConversation).forEach(convId => {
          const convMessages = messagesByConversation[convId];
          if (convMessages.length > messageLimit) {
            // Keep the last messageLimit messages
            messagesByConversation[convId] = convMessages.slice(-messageLimit);
          }
        });

        // Attach limited messages to conversations
        conversations = conversations.map(conv => ({
          ...conv,
          messages: messagesByConversation[conv.id] || []
        }));
      }

      return {
        conversations,
        pagination: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      };
    } catch (error) {
      logger.error('List conversations error:', error);
      throw error;
    }
  }

  // ============================================
  // TASK 8: CACHE MANAGEMENT METHODS
  // ============================================

  /**
   * Get cached summary for a material without generating new one
   * @param {string} userId - User ID
   * @param {string} materialId - Material ID
   * @param {Object} options - Options (length, style)
   */
  async getCachedSummary(userId, materialId, options = {}) {
    const { length = 'medium', style = 'paragraph' } = options;

    try {
      const { data: cachedSummary, error } = await supabaseAdmin
        .from('ai_summaries')
        .select('*')
        .eq('material_id', materialId)
        .eq('length', length)
        .eq('style', style)
        .single();

      if (error || !cachedSummary) {
        return {
          cached: false,
          material_id: materialId,
          message: 'No cached summary available'
        };
      }

      return {
        cached: true,
        summary: cachedSummary.summary,
        keywords: cachedSummary.keywords,
        material_id: materialId,
        generated_at: cachedSummary.generated_at,
        model_used: cachedSummary.model_used,
        length: cachedSummary.length,
        style: cachedSummary.style
      };
    } catch (error) {
      logger.error('Get cached summary error:', error);
      throw error;
    }
  }

  /**
   * Invalidate cached summary for a material
   * @param {string} materialId - Material ID
   */
  async invalidateSummaryCache(materialId) {
    try {
      const { data, error } = await supabaseAdmin
        .from('ai_summaries')
        .delete()
        .eq('material_id', materialId)
        .select();

      if (error) {
        logger.error('Failed to invalidate cache:', error);
        throw new Error(`Failed to invalidate cache: ${error.message}`);
      }

      const deletedCount = data ? data.length : 0;
      logger.info('Summary cache invalidated', { materialId, deletedCount });

      return {
        success: true,
        material_id: materialId,
        deleted_count: deletedCount,
        message: `Invalidated ${deletedCount} cached summaries`
      };
    } catch (error) {
      logger.error('Invalidate summary cache error:', error);
      throw error;
    }
  }

  /**
   * Get all cached summaries for a material
   * @param {string} userId - User ID
   * @param {string} materialId - Material ID
   * @param {number} limit - Maximum number of results (default: 50)
   */
  async getAllCachedSummaries(userId, materialId, limit = CONSTANTS.PAGINATION.DEFAULT_LIMIT) {
    try {
      // Enforce maximum limit to prevent memory issues
      const safeLimit = Math.min(limit, CONSTANTS.AI.MAX_CACHED_SUMMARIES_LIMIT);

      const { data, error } = await supabaseAdmin
        .from('ai_summaries')
        .select('*')
        .eq('material_id', materialId)
        .order('created_at', { ascending: false })
        .limit(safeLimit);

      if (error) {
        throw new Error(`Failed to get cached summaries: ${error.message}`);
      }

      return {
        material_id: materialId,
        summaries: data || [],
        count: data ? data.length : 0
      };
    } catch (error) {
      logger.error('Get all cached summaries error:', error);
      throw error;
    }
  }
}

module.exports = new AIService();

