const logger = require('../config/logger');

// Simple in-memory store for AI status (in production, use Redis or database)
let aiStatus = {
  isPaused: false,
  pausedAt: null,
  pausedBy: null,
  reason: null,
  autoResumeAt: null
};

/**
 * Check if AI is currently paused
 */
const isAIPaused = () => {
  // Check if auto-resume time has passed
  if (aiStatus.isPaused && aiStatus.autoResumeAt && new Date() > new Date(aiStatus.autoResumeAt)) {
    logger.info('Auto-resuming AI features');
    aiStatus.isPaused = false;
    aiStatus.pausedAt = null;
    aiStatus.pausedBy = null;
    aiStatus.reason = null;
    aiStatus.autoResumeAt = null;
  }
  
  return aiStatus.isPaused;
};

/**
 * Get current AI status
 */
const getAIStatus = () => {
  return { ...aiStatus };
};

/**
 * Pause AI features
 */
const pauseAI = (userId, reason, autoReenableMinutes = null) => {
  aiStatus.isPaused = true;
  aiStatus.pausedAt = new Date().toISOString();
  aiStatus.pausedBy = userId;
  aiStatus.reason = reason;
  
  if (autoReenableMinutes) {
    const resumeTime = new Date(Date.now() + autoReenableMinutes * 60 * 1000);
    aiStatus.autoResumeAt = resumeTime.toISOString();
    
    // Set timeout for auto-resume
    setTimeout(() => {
      logger.info('Auto-resuming AI features');
      aiStatus.isPaused = false;
      aiStatus.pausedAt = null;
      aiStatus.pausedBy = null;
      aiStatus.reason = null;
      aiStatus.autoResumeAt = null;
    }, autoReenableMinutes * 60 * 1000);
  }
  
  logger.warn('AI features paused', { userId, reason, autoReenableMinutes });
  return aiStatus;
};

/**
 * Resume AI features
 */
const resumeAI = (userId) => {
  aiStatus.isPaused = false;
  aiStatus.pausedAt = null;
  aiStatus.pausedBy = null;
  aiStatus.reason = null;
  aiStatus.autoResumeAt = null;
  
  logger.info('AI features resumed', { userId });
  return aiStatus;
};

/**
 * Middleware to check AI status before processing AI requests
 */
const checkAIStatus = (req, res, next) => {
  if (isAIPaused()) {
    return res.status(503).json({
      success: false,
      error: 'AI features are currently paused',
      message: aiStatus.reason || 'AI features have been temporarily disabled',
      pausedAt: aiStatus.pausedAt,
      autoResumeAt: aiStatus.autoResumeAt
    });
  }
  
  next();
};

module.exports = {
  isAIPaused,
  getAIStatus,
  pauseAI,
  resumeAI,
  checkAIStatus
};
