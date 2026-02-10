const aiService = require('../services/ai.service');
const materialService = require('../services/material.service');
const ocrService = require('../services/ocr.service');
const storageService = require('../services/storage.service');
const { validationResult } = require('express-validator');
const AI = require('../ai');
const { supabaseAdmin } = require('../config/supabase');

class AIController {
  /**
   * POST /ai/quiz/generate
   * Generate quiz using AI
   */
  async generateQuiz(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const { difficulty, questionCount, materialId, courseId } = req.body;
      const locale = req.locale || 'en';

      // Fetch material first (required now)
      const material = await materialService.getMaterialById(materialId, userId);
      if (!material) {
        return res.status(404).json({ error: 'Material not found' });
      }

      // Extract content from material
      let contentText = '';
      const ocrTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'image/webp'];
      if (material.file_type && ocrTypes.includes(material.file_type)) {
        try {
          const fileBuffer = await storageService.downloadFile(material.file_path);
          const ocrResult = await ocrService.extractTextFromBuffer(fileBuffer, material.original_filename);
          contentText = ocrResult.text;
        } catch (err) {
          console.warn('OCR extraction failed, using description:', err.message);
          contentText = material.description || material.title || '';
        }
      } else {
        contentText = material.description || material.title || '';
      }

      // Use material title as topic
      const quizTopic = material.title;

      // Build prompt
      let prompt = locale === 'ar' 
        ? `قم بإنشاء اختبار عن "${quizTopic}" يتكون من ${questionCount} سؤال بمستوى صعوبة ${difficulty}.` 
        : `Generate a quiz about "${quizTopic}" with ${questionCount} questions at ${difficulty} difficulty level.`;

      if (contentText) {
        // Truncate content if too long
        const maxContentLength = 3000;
        const truncatedContent = contentText.length > maxContentLength
          ? contentText.substring(0, maxContentLength) + '...'
          : contentText;

        prompt = locale === 'ar'
          ? `قم بإنشاء اختبار عن "${quizTopic}" يتكون من ${questionCount} سؤال بمستوى صعوبة ${difficulty} بناءً على المحتوى التالي من "${material.title}":\n\n${truncatedContent}\n\nأنشئ أسئلة تختبر فهم المفاهيم الرئيسية في هذا المحتوى.`
          : `Generate a quiz about "${quizTopic}" with ${questionCount} questions at ${difficulty} difficulty level based on the following content from "${material.title}":\n\n${truncatedContent}\n\nCreate questions that test understanding of the key concepts in this content.`;
      }

      const result = await aiService.generateQuiz(
        userId,
        prompt,
        { difficulty, count: questionCount, courseId, materialId },
        {
          referenceType: 'quiz',
          referenceId: materialId,
          ipAddress: req.ip,
          userAgent: req.get('user-agent')
        }
      );

      // Save quiz to database
      const { data: quiz, error: quizError } = await supabaseAdmin
        .from('quizzes')
        .insert({
          title: result.title,
          description: result.description,
          difficulty: result.difficulty,
          course_id: courseId,
          material_id: materialId,
          created_by: userId,
          status: 'published'
        })
        .select()
        .single();

      if (quizError) throw quizError;

      // Save questions to database
      let savedQuestions = [];
      if (result.questions && result.questions.length > 0) {
        const questionsToInsert = result.questions.map((q, index) => {
          // Map AI questionType to database enum values
          // AI uses: mcq, true_false, short_answer
          // DB enum: multiple_choice, true_false, short_answer
          const typeMapping = { mcq: 'multiple_choice', true_false: 'true_false', short_answer: 'short_answer' };
          let questionType = typeMapping[q.questionType] || 'multiple_choice';
          
          return {
            quiz_id: quiz.id,
            question_type: questionType,
            question_text: q.questionText,
            explanation: q.explanation,
            points: q.points || 1,
            order_number: index + 1
          };
        });

        const { data: questionsData, error: questionsError } = await supabaseAdmin
          .from('questions')
          .insert(questionsToInsert)
          .select();

        if (questionsError) throw questionsError;
        savedQuestions = questionsData;

        // Save options for each question
        for (let i = 0; i < result.questions.length; i++) {
          const q = result.questions[i];
          if (q.options && q.options.length > 0 && savedQuestions[i]) {
            const optionsToInsert = q.options.map((opt) => ({
              question_id: savedQuestions[i].id,
              option_text: opt.optionText,
              is_correct: opt.isCorrect
            }));

            const { data: savedOptions, error: optionsError } = await supabaseAdmin
              .from('question_options')
              .insert(optionsToInsert)
              .select();

            if (optionsError) throw optionsError;

            savedQuestions[i].options = savedOptions;
          } else {
            savedQuestions[i].options = [];
          }
        }
      }

      res.json({
        message: 'Quiz generated successfully',
        quizId: quiz.id,
        quiz: {
          id: quiz.id,
          title: result.title,
          description: result.description,
          difficulty: result.difficulty,
          course_id: courseId,
          material_id: materialId,
          questions: savedQuestions || []
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /ai/questions/generate
   * Generate questions using AI
   */
  async generateQuestions(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const { topic, questionCount, difficulty, questionType } = req.body;

      const prompt = `Generate ${questionCount} ${questionType || 'multiple choice'} questions about ${topic} at ${difficulty} difficulty.`;

      const result = await aiService.generateQuestions(
        userId,
        prompt,
        { count: questionCount, difficulty, questionType },
        {
          referenceType: 'questions',
          ipAddress: req.ip,
          userAgent: req.get('user-agent')
        }
      );

      res.json({
        message: 'Questions generated successfully',
        questions: result
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /ai/study-plan/generate
   * Generate study plan using AI
   */
  async generateStudyPlan(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const { goals, duration, subjects, level } = req.body;

      const prompt = `Generate a ${duration}-week study plan for ${goals}. Subjects: ${subjects.join(', ')}. Level: ${level}.`;

      const result = await aiService.generateStudyPlan(
        userId,
        prompt,
        { duration, subjects, level },
        {
          referenceType: 'study_plan',
          ipAddress: req.ip,
          userAgent: req.get('user-agent')
        }
      );

      res.json({
        message: 'Study plan generated successfully',
        studyPlan: result
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /ai/content/summarize
   * Summarize content using AI
   */
  async summarizeContent(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const { content, maxLength } = req.body;

      const result = await aiService.summarizeContent(
        userId,
        content,
        { maxLength },
        {
          referenceType: 'summary',
          ipAddress: req.ip,
          userAgent: req.get('user-agent')
        }
      );

      res.json({
        message: 'Content summarized successfully',
        summary: result
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /ai/chat
   * Chat completion using AI
   */
  async chatCompletion(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const { messages, temperature, maxTokens } = req.body;

      const result = await aiService.chatCompletion(
        userId,
        messages,
        { temperature, maxTokens },
        {
          referenceType: 'chat',
          ipAddress: req.ip,
          userAgent: req.get('user-agent')
        }
      );

      res.json({
        message: 'Chat response generated',
        response: result
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/requests/history
   * Get user's AI request history
   */
  async getRequestHistory(req, res, next) {
    try {
      const userId = req.user.id;
      const { page, limit, requestType } = req.query;

      const result = await aiService.getUserRequestHistory(userId, {
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 50,
        requestType
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/usage
   * Get user's AI usage stats
   */
  async getUsageStats(req, res, next) {
    try {
      const userId = req.user.id;
      const stats = await aiService.getUserUsageStats(userId);

      res.json({ stats });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/quota
   * Check if user can make AI request
   */
  async checkQuota(req, res, next) {
    try {
      const userId = req.user.id;
      const { estimatedTokens } = req.query;

      const result = await aiService.canMakeRequest(
        userId,
        parseInt(estimatedTokens) || 1000
      );

      res.json({ quota: result });
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // NEW ENDPOINTS FOR TASK 7: AI CHAT & SUMMARY
  // ============================================

  /**
   * POST /ai/summarize
   * Summarize one or more materials using AI
   * Accepts material_id (single) or material_ids (array) — normalized by middleware
   */
  async summarizeMaterial(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const { material_ids, length, style, subject } = req.body;
      const locale = req.locale || 'en';

      // Generate separate summary for each material (concurrency-limited)
      const results = await Promise.all(
        material_ids.map(id =>
          aiService.summarizeMaterial(userId, id, { length, style, subject, locale })
            .then(result => ({ success: true, ...result }))
            .catch(error => ({ success: false, material_id: id, error: error.message }))
        )
      );

      const successCount = results.filter(r => r.success).length;
      const failureCount = results.filter(r => !r.success).length;

      res.json({
        success: failureCount === 0,
        summaries: results,
        successCount,
        failureCount
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /ai/chat/message
   * Send a message with optional material context
   * Accepts material_id (single) or material_ids (array) — normalized by middleware
   */
  async chatWithMaterial(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const { message, material_ids, conversation_id, subject } = req.body;
      const locale = req.locale || 'en';

      const result = await aiService.chatWithContext(
        userId,
        message,
        { conversationId: conversation_id, materialIds: material_ids || [], subject, locale }
      );

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/chat/:conversationId
   * Get conversation history
   */
  async getConversationHistory(req, res, next) {
    try {
      const userId = req.user.id;
      const { conversationId } = req.params;
      const { page, limit, courseId } = req.query;

      const result = await aiService.getConversationHistory(
        userId,
        conversationId,
        { 
          page: parseInt(page) || 1, 
          limit: parseInt(limit) || 50,
          courseId: courseId ? courseId : undefined
        }
      );

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /ai/chat/:conversationId
   * Delete a conversation
   */
  async deleteConversation(req, res, next) {
    try {
      const userId = req.user.id;
      const { conversationId } = req.params;

      const result = await aiService.deleteConversation(userId, conversationId);

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/conversations
   * List user's conversations
   */
  async listConversations(req, res, next) {
    try {
      const userId = req.user.id;
      const { page, limit, includeArchived, includeMessages, messageLimit, courseId } = req.query;

      const result = await aiService.listConversations(userId, {
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 10, // Default to 10 conversations
        includeArchived: includeArchived === 'true',
        includeMessages: includeMessages === 'true',
        messageLimit: parseInt(messageLimit) || 10, // Default to 10 messages per conversation
        courseId: courseId ? courseId : undefined // Filter by course if provided
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // TASK 8: CACHE MANAGEMENT ENDPOINTS
  // ============================================

  /**
   * GET /ai/summary/cached/:materialId
   * Get cached summary for a material
   */
  async getCachedSummary(req, res, next) {
    try {
      const userId = req.user.id;
      const { materialId } = req.params;
      const { length, style } = req.query;

      const result = await aiService.getCachedSummary(
        userId,
        materialId,
        { length, style }
      );

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/summary/all/:materialId
   * Get all cached summaries for a material
   */
  async getAllCachedSummaries(req, res, next) {
    try {
      const userId = req.user.id;
      const { materialId } = req.params;

      const result = await aiService.getAllCachedSummaries(userId, materialId);

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /ai/summary/cache/:materialId
   * Invalidate cached summaries for a material
   */
  async invalidateSummaryCache(req, res, next) {
    try {
      const { materialId } = req.params;

      const result = await aiService.invalidateSummaryCache(materialId);

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // TASK 10: RATE LIMITING & COST TRACKING
  // ============================================

  /**
   * GET /ai/rate-limit/status
   * Get current rate limit status for user
   */
  async getRateLimitStatus(req, res, next) {
    try {
      const userId = req.user.id;
      const { getRateLimitStatus } = require('../middleware/rateLimiter.middleware');

      const status = await getRateLimitStatus(userId);

      res.json({
        success: true,
        rate_limits: status
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/cost/status
   * Get current cost usage for user
   */
  async getCostStatus(req, res, next) {
    try {
      const userId = req.user.id;
      const { getCostStatus } = require('../middleware/rateLimiter.middleware');

      const status = await getCostStatus(userId);

      res.json({
        success: true,
        cost_usage: status
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/usage/summary
   * Get comprehensive usage summary (rate limits + costs)
   */
  async getUsageSummary(req, res, next) {
    try {
      const userId = req.user.id;
      const { getRateLimitStatus, getCostStatus } = require('../middleware/rateLimiter.middleware');

      const [rateLimits, costs] = await Promise.all([
        getRateLimitStatus(userId),
        getCostStatus(userId)
      ]);

      res.json({
        success: true,
        user_id: userId,
        rate_limits: rateLimits,
        cost_usage: costs,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      next(error);
    }
  }


  // ============================================
  // MODULAR AI PROVIDER ENDPOINTS
  // ============================================

  /**
   * GET /ai/providers
   * List all available AI providers and their status
   */
  async listProviders(req, res, next) {
    try {
      const { modelConfig, getEnabledProviders } = require('../ai/config/models');
      const enabledProviders = getEnabledProviders();

      const providers = Object.entries(modelConfig.providers).map(([id, config]) => ({
        id,
        name: config.name,
        description: config.description,
        website: config.website,
        enabled: config.enabled,
        configured: enabledProviders.includes(id),
        requiresApiKey: !!config.apiKeyEnv,
      }));

      res.json({
        success: true,
        providers,
        enabledCount: enabledProviders.length,
        totalCount: providers.length,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/providers/health
   * Health check for all configured providers
   */
  async providersHealth(req, res, next) {
    try {
      const health = await AI.healthCheck();

      const summary = {
        healthy: 0,
        unhealthy: 0,
        unavailable: 0,
      };

      for (const status of Object.values(health)) {
        if (status.status === 'healthy') summary.healthy++;
        else if (status.status === 'unhealthy') summary.unhealthy++;
        else summary.unavailable++;
      }

      res.json({
        success: true,
        health,
        summary,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/models
   * List all available models
   */
  async listModels(req, res, next) {
    try {
      const { provider, capability } = req.query;
      const { modelConfig, getModelsByProvider, getModelsByCapability } = require('../ai/config/models');

      let models;

      if (provider) {
        models = getModelsByProvider(provider);
      } else if (capability) {
        models = getModelsByCapability(capability);
      } else {
        models = Object.values(modelConfig.models).filter(m => m.enabled);
      }

      // Group by provider for easier display
      const byProvider = {};
      for (const model of models) {
        if (!byProvider[model.provider]) {
          byProvider[model.provider] = [];
        }
        byProvider[model.provider].push({
          id: model.id,
          name: model.name,
          icon: model.icon,
          cost: model.cost,
          speed: model.speed,
          quality: model.quality,
          contextWindow: model.contextWindow,
          capabilities: model.capabilities,
          description: model.description,
        });
      }

      res.json({
        success: true,
        models,
        byProvider,
        totalCount: models.length,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /ai/complete
   * Complete a prompt using specified provider/model
   */
  async completeWithProvider(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const {
        prompt,
        provider,
        model,
        taskType,
        subject,
        temperature,
        maxTokens,
        systemPrompt,
      } = req.body;

      const result = await AI.complete(prompt, {
        provider,
        model,
        taskType,
        subject,
        temperature,
        maxTokens,
        systemPrompt,
      });

      // Log the request for tracking
      await aiService.logRequest({
        userId,
        requestType: 'completion',
        provider: result.provider,
        modelName: result.model,
        prompt: prompt.substring(0, 500), // Truncate for storage
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      }).catch(() => { }); // Don't fail if logging fails

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /ai/compare
   * Compare responses from multiple providers
   */
  async compareProviders(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const {
        prompt,
        providers,
        reference,
        taskType,
        subject,
        includeMetrics = true,
        timeout = 30000,
      } = req.body;

      const result = await AI.compare(prompt, providers, {
        reference,
        taskType,
        subject,
        includeMetrics,
        timeout,
      });

      // Log the comparison request
      await aiService.logRequest({
        userId,
        requestType: 'comparison',
        provider: 'multiple',
        modelName: providers.join(','),
        prompt: prompt.substring(0, 500),
        requestParams: { providers, successCount: result.successCount },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      }).catch(() => { });

      res.json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /ai/evaluate
   * Evaluate a response against a reference
   */
  async evaluateResponse(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { candidate, reference, weights } = req.body;

      const metrics = AI.evaluate(candidate, reference, { weights });

      res.json({
        success: true,
        metrics,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/providers/:providerId/models
   * Get models for a specific provider
   */
  async getProviderModels(req, res, next) {
    try {
      const { providerId } = req.params;
      const models = AI.getModels(providerId);

      if (!models || models.length === 0) {
        return res.status(404).json({
          success: false,
          error: `No models found for provider: ${providerId}`,
        });
      }

      res.json({
        success: true,
        provider: providerId,
        models: models.map(m => ({
          id: m.id,
          name: m.name,
          icon: m.icon,
          cost: m.cost,
          speed: m.speed,
          quality: m.quality,
          contextWindow: m.contextWindow,
          capabilities: m.capabilities,
          description: m.description,
        })),
        count: models.length,
      });
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // AI QUIZ MANAGEMENT METHODS
  // ============================================

  /**
   * GET /ai/quiz/list
   * Get all quizzes with filters
   */
  async getQuizzes(req, res, next) {
    try {
      const userId = req.user.id;
      const { page, limit, status, difficulty, courseId, search } = req.query;

      let query = supabaseAdmin
        .from('quizzes')
        .select('*', { count: 'exact' })
        .eq('created_by', userId);

      if (status) query = query.eq('status', status);
      if (difficulty) query = query.eq('difficulty', difficulty);
      if (courseId) query = query.eq('course_id', courseId);
      if (search) {
        // Escape SQL wildcards to prevent ilike injection
        const safeSearch = search.replace(/%/g, '\\%').replace(/_/g, '\\_');
        query = query.ilike('title', `%${safeSearch}%`);
      }

      const { data, error, count } = await query
        .order('created_at', { ascending: false })
        .range(
          ((parseInt(page) || 1) - 1) * (parseInt(limit) || 20),
          ((parseInt(page) || 1) * (parseInt(limit) || 20)) - 1
        );

      if (error) throw error;

      res.json({
        success: true,
        quizzes: data || [],
        pagination: {
          page: parseInt(page) || 1,
          limit: parseInt(limit) || 20,
          total: count || 0,
          pages: Math.ceil((count || 0) / (parseInt(limit) || 20))
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/quiz/:quizId
   * Get quiz by ID with questions
   */
  async getQuizById(req, res, next) {
    try {
      const { quizId } = req.params;
      const userId = req.user.id;
      const includeAnswers = req.query.includeAnswers === 'true';

      // Get quiz
      const { data: quiz, error: quizError } = await supabaseAdmin
        .from('quizzes')
        .select('*')
        .eq('id', quizId)
        .single();

      if (quizError || !quiz) {
        return res.status(404).json({
          success: false,
          error: 'Quiz not found'
        });
      }

      // Get questions
      const { data: questions, error: questionsError } = await supabaseAdmin
        .from('questions')
        .select('*')
        .eq('quiz_id', quizId)
        .order('order_number', { ascending: true });

      if (questionsError) throw questionsError;

      // Get options for each question (always include options, hide correct answers if needed)
      let questionsWithOptions = questions || [];
      for (let i = 0; i < questionsWithOptions.length; i++) {
        const { data: options } = await supabaseAdmin
          .from('question_options')
          .select('*')
          .eq('question_id', questionsWithOptions[i].id);
        
        // Always include options, but hide correct answers unless requested
        if (!includeAnswers) {
          questionsWithOptions[i].question_options = (options || []).map(opt => ({
            id: opt.id,
            option_text: opt.option_text,
            order_number: opt.order_number
          }));
        } else {
          questionsWithOptions[i].question_options = options || [];
        }
      }

      res.json({
        success: true,
        quiz: {
          ...quiz,
          questions: questionsWithOptions
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /ai/quiz/:quizId/start
   * Start a quiz attempt
   */
  async startQuizAttempt(req, res, next) {
    try {
      const { quizId } = req.params;
      const userId = req.user.id;

      // Check for existing active attempt
      const { data: existingAttempt } = await supabaseAdmin
        .from('quiz_attempts')
        .select('*')
        .eq('quiz_id', quizId)
        .eq('user_id', userId)
        .eq('status', 'in_progress')
        .single();

      if (existingAttempt) {
        // Return existing attempt with quiz data and duration info
        const quizService = require('../services/quiz.service');
        const quizWithQuestions = await quizService.getQuizById(quizId, userId, false);

        // duration_minutes is already calculated by getQuizById based on difficulty + question count
        const durationMinutes = quizWithQuestions.duration_minutes;

        const startTime = new Date(existingAttempt.started_at || existingAttempt.created_at);
        const lockTime = new Date(startTime.getTime() + (durationMinutes * 60 * 1000));

        return res.json({
          message: 'Existing attempt found',
          attempt: {
            ...existingAttempt,
            quiz: quizWithQuestions,
            examDuration: {
              durationMinutes,
              durationSeconds: durationMinutes * 60,
              startTime: existingAttempt.started_at || existingAttempt.created_at,
              lockTime: lockTime.toISOString(),
              timeRemainingSeconds: Math.floor((lockTime.getTime() - Date.now()) / 1000)
            }
          }
        });
      }

      // Use quiz service to create new attempt (handles duration calculation)
      const quizService = require('../services/quiz.service');
      const attempt = await quizService.startQuizAttempt(quizId, userId);

      res.json({
        message: 'Quiz attempt started',
        attempt
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/quiz/attempt/:attemptId
   * Get attempt details
   */
  async getQuizAttempt(req, res, next) {
    try {
      const { attemptId } = req.params;
      const userId = req.user.id;

      const { data: attempt, error } = await supabaseAdmin
        .from('quiz_attempts')
        .select('*, quiz_answers(*)')
        .eq('id', attemptId)
        .eq('user_id', userId)
        .single();

      if (error || !attempt) {
        return res.status(404).json({
          success: false,
          error: 'Attempt not found'
        });
      }

      res.json({
        success: true,
        attempt
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /ai/quiz/attempt/:attemptId/answer
   * Submit answer for a question
   */
  async submitQuizAnswer(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { attemptId } = req.params;
      const userId = req.user.id;
      const { questionId, optionId, answerText } = req.body;

      // Verify attempt exists and belongs to user
      const { data: attempt, error: attemptError } = await supabaseAdmin
        .from('quiz_attempts')
        .select('*')
        .eq('id', attemptId)
        .eq('user_id', userId)
        .single();

      if (attemptError || !attempt) {
        return res.status(404).json({
          success: false,
          error: 'Attempt not found'
        });
      }

      // Get correct answer
      const { data: option } = await supabaseAdmin
        .from('question_options')
        .select('*')
        .eq('id', optionId)
        .single();

      const isCorrect = option?.is_correct || false;

      // Save answer
      const { data: answer, error } = await supabaseAdmin
        .from('quiz_answers')
        .insert({
          attempt_id: attemptId,
          question_id: questionId,
          selected_option_id: optionId,
          answer_text: answerText,
          is_correct: isCorrect,
          points_earned: isCorrect ? 1 : 0
        })
        .select()
        .single();

      if (error) throw error;

      res.json({
        success: true,
        message: 'Answer submitted',
        answer
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /ai/quiz/attempt/:attemptId/submit
   * Submit/finalize quiz attempt with detailed results
   */
  async submitQuiz(req, res, next) {
    try {
      const { attemptId } = req.params;
      const userId = req.user.id;

      // Use the same quiz service to get detailed results
      const quizService = require('../services/quiz.service');
      const detailedResults = await quizService.submitQuizAttempt(attemptId, userId);

      // Return the result directly (Flutter expects this format)
      res.json({
        message: 'Quiz submitted successfully',
        success: true,
        result: detailedResults
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/quiz/attempt/:attemptId/results
   * Get quiz results with score
   */
  async getQuizResults(req, res, next) {
    try {
      const { attemptId } = req.params;
      const userId = req.user.id;
      const includeCorrectAnswers = req.query.includeCorrectAnswers === 'true';

      const { data: attempt, error } = await supabaseAdmin
        .from('quiz_attempts')
        .select('*, quiz_answers(*)')
        .eq('id', attemptId)
        .eq('user_id', userId)
        .single();

      if (error || !attempt) {
        return res.status(404).json({
          success: false,
          error: 'Attempt not found'
        });
      }

      // Get quiz details
      const { data: quiz } = await supabaseAdmin
        .from('quizzes')
        .select('title, description')
        .eq('id', attempt.quiz_id)
        .single();

      // Get questions with details
      const answers = attempt.quiz_answers || [];
      let detailedAnswers = answers;
      
      if (includeCorrectAnswers) {
        for (let i = 0; i < answers.length; i++) {
          const { data: question } = await supabaseAdmin
            .from('questions')
            .select('question_text, explanation')
            .eq('id', answers[i].question_id)
            .single();
          
          const { data: selectedOption } = await supabaseAdmin
            .from('question_options')
            .select('option_text, is_correct')
            .eq('id', answers[i].selected_option_id)
            .single();
          
          detailedAnswers[i] = {
            ...answers[i],
            question: question || {},
            selectedOption: selectedOption || {}
          };
        }
      }

      // Format results
      const results = {
        attemptId: attempt.id,
        quizId: attempt.quiz_id,
        quizTitle: quiz?.title,
        status: attempt.status,
        score: attempt.score,
        pointsEarned: attempt.points_earned,
        startedAt: attempt.started_at,
        completedAt: attempt.completed_at,
        answers: detailedAnswers
      };

      res.json({
        success: true,
        message: 'Quiz results retrieved',
        results
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /ai/quiz/history
   * Get user's quiz history
   */
  async getQuizHistory(req, res, next) {
    try {
      const userId = req.user.id;
      const { page, limit } = req.query;

      const { data, error, count } = await supabaseAdmin
        .from('quiz_attempts')
        .select('*, quizzes!inner(title, difficulty)', { count: 'exact' })
        .eq('user_id', userId)
        .eq('status', 'completed')
        .order('completed_at', { ascending: false })
        .range(
          ((parseInt(page) || 1) - 1) * (parseInt(limit) || 20),
          ((parseInt(page) || 1) * (parseInt(limit) || 20)) - 1
        );

      if (error) throw error;

      res.json({
        message: 'Quiz history retrieved',
        history: {
          attempts: data || [],
          pagination: {
            page: parseInt(page) || 1,
            limit: parseInt(limit) || 20,
            total: count || 0,
            pages: Math.ceil((count || 0) / (parseInt(limit) || 20))
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AIController();

