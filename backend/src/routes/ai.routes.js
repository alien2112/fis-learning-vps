const express = require('express');
const { body, param } = require('express-validator');
const aiController = require('../controllers/ai.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validateRequest } = require('../middleware/errorHandler.middleware');
const { requireFeature } = require('../middleware/featureFlag.middleware');
const { contentSafetyCheck } = require('../middleware/contentSafety.middleware');
const { checkAIStatus } = require('../middleware/aiStatus.middleware');
const {
  validateSummarizeRequest,
  validateChatRequest,
  validateConversationHistoryRequest,
  validateDeleteConversationRequest,
  validateMessageLength,
  validatePagination,
  validateMaterialAccess,
  validateUUID
} = require('../middleware/aiValidation.middleware');
const { rateLimiters } = require('../middleware/rateLimiter.middleware');

const router = express.Router();

/**
 * @route   POST /api/v1/ai/quiz/generate
 * @desc    Generate quiz using AI
 * @access  Private
 */
router.post('/quiz/generate', authenticate, requireFeature('ai_quiz_generate'), [
  body('difficulty')
    .isIn(['easy', 'medium', 'hard'])
    .withMessage('Difficulty must be easy, medium, or hard'),
  body('questionCount')
    .isInt({ min: 1, max: 50 })
    .withMessage('Question count must be between 1 and 50'),
  body('materialId')
    .isUUID()
    .withMessage('Valid material ID is required'),
  body('courseId')
    .isUUID()
    .withMessage('Valid course ID is required')
], contentSafetyCheck({ contentType: 'quiz_content' }), aiController.generateQuiz);

// ============================================
// AI QUIZ MANAGEMENT (Matching /ai/quiz/generate style)
// ============================================

/**
 * @route   GET /api/v1/ai/quiz/list
 * @desc    Get all quizzes with filters
 * @access  Private
 */
router.get('/quiz/list', authenticate, aiController.getQuizzes);

/**
 * @route   GET /api/v1/ai/quiz/history
 * @desc    Get user's quiz history
 * @access  Private
 */
router.get('/quiz/history', authenticate, aiController.getQuizHistory);

/**
 * @route   GET /api/v1/ai/quiz/:quizId
 * @desc    Get quiz by ID (with questions)
 * @access  Private
 */
router.get('/quiz/:quizId', authenticate, [
  param('quizId')
    .isUUID()
    .withMessage('Invalid quiz ID')
], aiController.getQuizById);

/**
 * @route   POST /api/v1/ai/quiz/:quizId/start
 * @desc    Start a quiz attempt
 * @access  Private
 */
router.post('/quiz/:quizId/start', authenticate, [
  param('quizId')
    .isUUID()
    .withMessage('Invalid quiz ID')
], aiController.startQuizAttempt);

/**
 * @route   GET /api/v1/ai/quiz/attempt/:attemptId
 * @desc    Get attempt details with answers
 * @access  Private
 */
router.get('/quiz/attempt/:attemptId', authenticate, [
  param('attemptId')
    .isUUID()
    .withMessage('Invalid attempt ID')
], aiController.getQuizAttempt);

/**
 * @route   POST /api/v1/ai/quiz/attempt/:attemptId/answer
 * @desc    Submit answer for a question
 * @access  Private
 */
router.post('/quiz/attempt/:attemptId/answer', authenticate, [
  param('attemptId')
    .isUUID()
    .withMessage('Invalid attempt ID'),
  body('questionId')
    .isUUID()
    .withMessage('Invalid question ID'),
  body('optionId')
    .optional()
    .isUUID()
    .withMessage('Invalid option ID'),
  body('answerText')
    .optional()
    .trim()
], aiController.submitQuizAnswer);

/**
 * @route   POST /api/v1/ai/quiz/attempt/:attemptId/submit
 * @desc    Submit/finalize quiz attempt
 * @access  Private
 */
router.post('/quiz/attempt/:attemptId/submit', authenticate, [
  param('attemptId')
    .isUUID()
    .withMessage('Invalid attempt ID')
], aiController.submitQuiz);

/**
 * @route   GET /api/v1/ai/quiz/attempt/:attemptId/results
 * @desc    Get quiz results with score
 * @access  Private
 */
router.get('/quiz/attempt/:attemptId/results', authenticate, [
  param('attemptId')
    .isUUID()
    .withMessage('Invalid attempt ID')
], aiController.getQuizResults);

/**
 * @route   POST /api/v1/ai/questions/generate
 * @desc    Generate questions using AI
 * @access  Private
 */
router.post('/questions/generate', authenticate, requireFeature('ai_questions'), [
  body('topic')
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage('Topic must be between 3 and 200 characters'),
  body('questionCount')
    .isInt({ min: 1, max: 50 })
    .withMessage('Question count must be between 1 and 50'),
  body('difficulty')
    .isIn(['easy', 'medium', 'hard'])
    .withMessage('Difficulty must be easy, medium, or hard'),
  body('questionType')
    .optional()
    .isIn(['mcq', 'true_false', 'short_answer'])
    .withMessage('Question type must be mcq, true_false, or short_answer')
], contentSafetyCheck({ contentType: 'quiz_content' }), aiController.generateQuestions);

/**
 * @route   POST /api/v1/ai/study-plan/generate
 * @desc    Generate study plan using AI
 * @access  Private
 */
router.post('/study-plan/generate', authenticate, requireFeature('ai_study_plan'), [
  body('goals')
    .trim()
    .isLength({ min: 5, max: 500 })
    .withMessage('Goals must be between 5 and 500 characters'),
  body('duration')
    .isInt({ min: 1, max: 52 })
    .withMessage('Duration must be between 1 and 52 weeks'),
  body('subjects')
    .isArray({ min: 1 })
    .withMessage('At least one subject is required'),
  body('level')
    .isIn(['beginner', 'intermediate', 'advanced'])
    .withMessage('Level must be beginner, intermediate, or advanced')
], contentSafetyCheck({ contentType: 'study_plan_content' }), aiController.generateStudyPlan);

/**
 * @route   POST /api/v1/ai/content/summarize
 * @desc    Summarize content using AI
 * @access  Private
 */
router.post('/content/summarize', authenticate, checkAIStatus, requireFeature('ai_summarize'), [
  body('content')
    .trim()
    .isLength({ min: 100 })
    .withMessage('Content must be at least 100 characters'),
  body('maxLength')
    .optional()
    .isInt({ min: 50, max: 1000 })
    .withMessage('Max length must be between 50 and 1000 characters')
], contentSafetyCheck({ contentType: 'summary_content' }), aiController.summarizeContent);

/**
 * @route   POST /api/v1/ai/chat
 * @desc    Chat completion using AI
 * @access  Private
 */
router.post('/chat', authenticate, checkAIStatus, requireFeature('ai_chat'), [
  body('messages')
    .isArray({ min: 1 })
    .withMessage('At least one message is required'),
  body('messages.*.role')
    .isIn(['user', 'assistant', 'system'])
    .withMessage('Message role must be user, assistant, or system'),
  body('messages.*.content')
    .trim()
    .isLength({ min: 1 })
    .withMessage('Message content is required'),
  body('temperature')
    .optional()
    .isFloat({ min: 0, max: 2 })
    .withMessage('Temperature must be between 0 and 2'),
  body('maxTokens')
    .optional()
    .isInt({ min: 1, max: 4000 })
    .withMessage('Max tokens must be between 1 and 4000')
], 
  // Content safety check for chat - check both user input and AI response
  contentSafetyCheck({ 
    contentType: 'user_input',
    contextText: 'Chat message input'
  }), 
  aiController.chatCompletion);

/**
 * @route   GET /api/v1/ai/requests/history
 * @desc    Get user's AI request history
 * @access  Private
 */
router.get('/requests/history', authenticate, aiController.getRequestHistory);

/**
 * @route   GET /api/v1/ai/usage
 * @desc    Get user's AI usage stats
 * @access  Private
 */
router.get('/usage', authenticate, aiController.getUsageStats);

/**
 * @route   GET /api/v1/ai/quota
 * @desc    Check if user can make AI request
 * @access  Private
 */
router.get('/quota', authenticate, aiController.checkQuota);

// ============================================
// NEW ROUTES FOR TASK 7: AI CHAT & SUMMARY
// ============================================

/**
 * @route   POST /api/v1/ai/summarize
 * @desc    Summarize a material using AI
 * @access  Private
 * Task 9: Enhanced with comprehensive validation and error handling
 * Task 10: Rate limited to 10 requests per hour
 */
router.post('/summarize', authenticate, checkAIStatus, requireFeature('ai_summarize'), rateLimiters.aiSummary, [
  body('material_id')
    .optional()
    .isUUID()
    .withMessage('material_id must be a valid UUID'),
  body('material_ids')
    .optional()
    .isArray({ min: 1, max: 10 })
    .withMessage('material_ids must be an array of 1-10 items'),
  body('material_ids.*')
    .isUUID()
    .withMessage('Each material_id must be a valid UUID'),
  body()
    .custom((value) => {
      if (!value.material_id && (!value.material_ids || value.material_ids.length === 0)) {
        throw new Error('Either material_id or material_ids is required');
      }
      return true;
    }),
  body('length')
    .optional()
    .isIn(['short', 'medium', 'long'])
    .withMessage('Length must be short, medium, or long'),
  body('style')
    .optional()
    .isIn(['paragraph', 'bullet'])
    .withMessage('Style must be paragraph or bullet'),
  body('subject')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Subject must be less than 100 characters')
], ...validateSummarizeRequest, 
  contentSafetyCheck({ 
    contentType: 'summary_content',
    contextText: 'Material summarization'
  }), 
  aiController.summarizeMaterial);

/**
 * @route   POST /api/v1/ai/chat/message
 * @desc    Send a chat message with optional material context
 * @access  Private
 * Task 9: Enhanced with comprehensive validation and error handling
 * Task 10: Rate limited to 50 requests per hour
 */
router.post('/chat/message', authenticate, checkAIStatus, requireFeature('ai_chat'), rateLimiters.aiChat, [
  body('message')
    .trim()
    .isLength({ min: 1, max: 2000 })
    .withMessage('Message must be between 1 and 2000 characters'),
  body('material_id')
    .optional()
    .isUUID()
    .withMessage('material_id must be a valid UUID'),
  body('material_ids')
    .optional()
    .isArray({ min: 1, max: 10 })
    .withMessage('material_ids must be an array of 1-10 items'),
  body('material_ids.*')
    .isUUID()
    .withMessage('Each material_id must be a valid UUID'),
  body('conversation_id')
    .optional()
    .isUUID()
    .withMessage('Valid conversation_id is required'),
  body('subject')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Subject must be less than 100 characters')
], ...validateChatRequest, 
  contentSafetyCheck({ 
    contentType: 'user_input',
    contextText: 'Chat message with material context'
  }), 
  aiController.chatWithMaterial);

/**
 * @route   GET /api/v1/ai/conversations
 * @desc    List user's conversations
 * @access  Private
 * Task 9: Enhanced with pagination validation
 */
router.get('/conversations', authenticate, validatePagination, aiController.listConversations);

/**
 * @route   GET /api/v1/ai/conversations/:conversationId
 * @desc    Get conversation history (alias for /chat/:conversationId)
 * @access  Private
 */
router.get('/conversations/:conversationId', authenticate, ...validateConversationHistoryRequest, aiController.getConversationHistory);

/**
 * @route   GET /api/v1/ai/chat/:conversationId
 * @desc    Get conversation history
 * @access  Private
 * Task 9: Enhanced with validation and error handling
 */
router.get('/chat/:conversationId', authenticate, ...validateConversationHistoryRequest, aiController.getConversationHistory);

/**
 * @route   DELETE /api/v1/ai/chat/:conversationId
 * @desc    Delete a conversation
 * @access  Private
 * Task 9: Enhanced with validation and error handling
 */
router.delete('/chat/:conversationId', authenticate, ...validateDeleteConversationRequest, aiController.deleteConversation);

// ============================================
// TASK 8: CACHE MANAGEMENT ROUTES
// ============================================

/**
 * @route   GET /api/v1/ai/summary/cached/:materialId
 * @desc    Get cached summary for a material (without generating new one)
 * @access  Private
 * Task 9: Enhanced with validation
 */
router.get('/summary/cached/:materialId', authenticate, validateUUID('materialId'), validateMaterialAccess, aiController.getCachedSummary);

/**
 * @route   GET /api/v1/ai/summary/all/:materialId
 * @desc    Get all cached summaries for a material
 * @access  Private
 * Task 9: Enhanced with validation
 */
router.get('/summary/all/:materialId', authenticate, validateUUID('materialId'), validateMaterialAccess, aiController.getAllCachedSummaries);

/**
 * @route   DELETE /api/v1/ai/summary/cache/:materialId
 * @desc    Invalidate cached summaries for a material
 * @access  Private
 * Task 9: Enhanced with validation
 */
router.delete('/summary/cache/:materialId', authenticate, validateUUID('materialId'), validateMaterialAccess, aiController.invalidateSummaryCache);

// ============================================
// TASK 10: RATE LIMITING & COST TRACKING
// ============================================

/**
 * @route   GET /api/v1/ai/rate-limit/status
 * @desc    Get current rate limit status for user
 * @access  Private
 */
router.get('/rate-limit/status', authenticate, aiController.getRateLimitStatus);

/**
 * @route   GET /api/v1/ai/cost/status
 * @desc    Get current cost usage for user
 * @access  Private
 */
router.get('/cost/status', authenticate, aiController.getCostStatus);

/**
 * @route   GET /api/v1/ai/usage/summary
 * @desc    Get comprehensive usage summary (rate limits + costs)
 * @access  Private
 */
router.get('/usage/summary', authenticate, aiController.getUsageSummary);

// ============================================
// MODULAR AI PROVIDER ROUTES
// ============================================

/**
 * @route   GET /api/v1/ai/providers
 * @desc    List all AI providers and their status
 * @access  Private
 */
router.get('/providers', authenticate, aiController.listProviders);

/**
 * @route   GET /api/v1/ai/providers/health
 * @desc    Health check for all configured providers
 * @access  Private
 */
router.get('/providers/health', authenticate, aiController.providersHealth);

/**
 * @route   GET /api/v1/ai/providers/:providerId/models
 * @desc    Get models for a specific provider
 * @access  Private
 */
router.get('/providers/:providerId/models', authenticate, aiController.getProviderModels);

/**
 * @route   GET /api/v1/ai/models
 * @desc    List all available models (optionally filter by provider or capability)
 * @access  Private
 */
router.get('/models', authenticate, aiController.listModels);

/**
 * @route   POST /api/v1/ai/complete
 * @desc    Complete a prompt using specified provider/model
 * @access  Private
 */
router.post('/complete', authenticate, checkAIStatus, rateLimiters.aiChat, [
  body('prompt')
    .trim()
    .isLength({ min: 1, max: 10000 })
    .withMessage('Prompt must be between 1 and 10000 characters'),
  body('provider')
    .optional()
    .isString()
    .withMessage('Provider must be a string'),
  body('model')
    .optional()
    .isString()
    .withMessage('Model must be a string'),
  body('taskType')
    .optional()
    .isIn(['qa', 'summarize', 'explain', 'chat', 'code'])
    .withMessage('Task type must be qa, summarize, explain, chat, or code'),
  body('subject')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Subject must be less than 100 characters'),
  body('temperature')
    .optional()
    .isFloat({ min: 0, max: 2 })
    .withMessage('Temperature must be between 0 and 2'),
  body('maxTokens')
    .optional()
    .isInt({ min: 1, max: 8000 })
    .withMessage('Max tokens must be between 1 and 8000'),
  body('systemPrompt')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('System prompt must be less than 2000 characters'),
], validateRequest, aiController.completeWithProvider);

/**
 * @route   POST /api/v1/ai/compare
 * @desc    Compare responses from multiple providers
 * @access  Private
 */
router.post('/compare', authenticate, checkAIStatus, rateLimiters.aiChat, [
  body('prompt')
    .trim()
    .isLength({ min: 1, max: 10000 })
    .withMessage('Prompt must be between 1 and 10000 characters'),
  body('providers')
    .isArray({ min: 2, max: 5 })
    .withMessage('Must specify 2-5 providers to compare'),
  body('providers.*')
    .isString()
    .withMessage('Each provider must be a string'),
  body('reference')
    .optional()
    .trim()
    .isLength({ max: 10000 })
    .withMessage('Reference must be less than 10000 characters'),
  body('taskType')
    .optional()
    .isIn(['qa', 'summarize', 'explain', 'chat', 'code'])
    .withMessage('Task type must be qa, summarize, explain, chat, or code'),
  body('includeMetrics')
    .optional()
    .isBoolean()
    .withMessage('Include metrics must be a boolean'),
  body('timeout')
    .optional()
    .isInt({ min: 5000, max: 60000 })
    .withMessage('Timeout must be between 5000 and 60000 ms'),
], validateRequest, aiController.compareProviders);

/**
 * @route   POST /api/v1/ai/evaluate
 * @desc    Evaluate a response against a reference
 * @access  Private
 */
router.post('/evaluate', authenticate, [
  body('candidate')
    .trim()
    .isLength({ min: 1, max: 10000 })
    .withMessage('Candidate must be between 1 and 10000 characters'),
  body('reference')
    .trim()
    .isLength({ min: 1, max: 10000 })
    .withMessage('Reference must be between 1 and 10000 characters'),
  body('weights')
    .optional()
    .isObject()
    .withMessage('Weights must be an object'),
], validateRequest, aiController.evaluateResponse);

module.exports = router;

