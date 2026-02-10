/**
 * Feedback Controller
 * Handles HTTP requests for feedback, FAQ, help articles, and app ratings
 */

const feedbackService = require('../services/feedback.service');
const { validationResult } = require('express-validator');
const logger = require('../config/logger');

/**
 * Submit feedback
 * POST /api/v1/feedback
 */
async function submitFeedback(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const {
      type,
      category,
      subject,
      description,
      isAnonymous,
      contactEmail,
      attachments,
      metadata,
    } = req.body;

    const feedback = await feedbackService.submitFeedback({
      userId,
      type,
      category,
      subject,
      description,
      isAnonymous,
      contactEmail,
      userAgent: req.headers['user-agent'],
      appVersion: req.headers['x-app-version'],
      osVersion: req.headers['x-os-version'],
      deviceInfo: req.body.deviceInfo,
      pageUrl: req.body.pageUrl,
      attachments,
      metadata,
    });

    res.status(201).json({
      success: true,
      message: 'Feedback submitted successfully',
      data: feedback,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get user's feedback history
 * GET /api/v1/feedback
 */
async function getUserFeedback(req, res, next) {
  try {
    const userId = req.user.id;
    const { page, limit, status, type } = req.query;

    const result = await feedbackService.getUserFeedback(userId, {
      page: parseInt(page) || 1,
      limit: parseInt(limit) || 20,
      status,
      type,
    });

    res.json({
      success: true,
      data: result.feedback,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get feedback by ID
 * GET /api/v1/feedback/:feedbackId
 */
async function getFeedbackById(req, res, next) {
  try {
    const { feedbackId } = req.params;
    const userId = req.user.id;

    const feedback = await feedbackService.getFeedbackById(feedbackId, userId);

    res.json({
      success: true,
      data: feedback,
    });
  } catch (error) {
    if (error.message === 'Unauthorized') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'You do not have access to this feedback' },
      });
    }
    next(error);
  }
}

/**
 * Add response to feedback
 * POST /api/v1/feedback/:feedbackId/responses
 */
async function addResponse(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const { feedbackId } = req.params;
    const userId = req.user.id;
    const { message, isInternal, attachments } = req.body;

    const response = await feedbackService.addResponse(feedbackId, userId, {
      message,
      isInternal,
      attachments,
    });

    res.status(201).json({
      success: true,
      message: 'Response added successfully',
      data: response,
    });
  } catch (error) {
    if (error.message === 'Unauthorized') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'You do not have access to this feedback' },
      });
    }
    if (error.message === 'Feedback not found') {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Feedback not found' },
      });
    }
    if (error.message === 'Only admins can post internal notes') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: error.message },
      });
    }
    next(error);
  }
}

/**
 * Rate feedback resolution
 * POST /api/v1/feedback/:feedbackId/rate
 */
async function rateFeedbackResolution(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const { feedbackId } = req.params;
    const userId = req.user.id;
    const { rating, comment } = req.body;

    const feedback = await feedbackService.rateFeedbackResolution(
      feedbackId,
      userId,
      rating,
      comment
    );

    res.json({
      success: true,
      message: 'Rating submitted successfully',
      data: feedback,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get FAQ list
 * GET /api/v1/feedback/faq
 */
async function getFAQ(req, res, next) {
  try {
    const locale = req.locale || 'en';
    const { category, featured } = req.query;

    const faq = await feedbackService.getFAQ({
      locale,
      category,
      featured: featured === 'true',
    });

    res.json({
      success: true,
      data: faq,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get FAQ by slug
 * GET /api/v1/feedback/faq/:slug
 */
async function getFAQBySlug(req, res, next) {
  try {
    const locale = req.locale || 'en';
    const { slug } = req.params;

    const faq = await feedbackService.getFAQBySlug(slug, locale);

    res.json({
      success: true,
      data: faq,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Search FAQ
 * GET /api/v1/feedback/faq/search
 */
async function searchFAQ(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const locale = req.locale || 'en';
    const { q, category, limit } = req.query;

    const results = await feedbackService.searchFAQ(q, {
      locale,
      category,
      limit: parseInt(limit) || 10,
    });

    res.json({
      success: true,
      data: results,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Mark FAQ as helpful/not helpful
 * POST /api/v1/feedback/faq/:faqId/helpful
 */
async function markFAQHelpful(req, res, next) {
  try {
    const { faqId } = req.params;
    const { isHelpful } = req.body;

    const faq = await feedbackService.markFAQHelpful(faqId, isHelpful);

    res.json({
      success: true,
      message: 'Feedback recorded',
      data: faq,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get help articles
 * GET /api/v1/feedback/help
 */
async function getHelpArticles(req, res, next) {
  try {
    const locale = req.locale || 'en';
    const { category, parentId } = req.query;

    const articles = await feedbackService.getHelpArticles({
      locale,
      category,
      parentId: parentId || null,
    });

    res.json({
      success: true,
      data: articles,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get help article by slug
 * GET /api/v1/feedback/help/:slug
 */
async function getHelpArticleBySlug(req, res, next) {
  try {
    const locale = req.locale || 'en';
    const { slug } = req.params;

    const article = await feedbackService.getHelpArticleBySlug(slug, locale);

    res.json({
      success: true,
      data: article,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Submit app rating
 * POST /api/v1/feedback/ratings
 */
async function submitAppRating(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { rating, review, platform } = req.body;

    const ratingData = await feedbackService.submitAppRating(userId, {
      rating,
      review,
      platform,
      appVersion: req.headers['x-app-version'],
    });

    res.status(201).json({
      success: true,
      message: 'Rating submitted successfully',
      data: ratingData,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get app ratings summary
 * GET /api/v1/feedback/ratings/summary
 */
async function getAppRatingsSummary(req, res, next) {
  try {
    const summary = await feedbackService.getAppRatingsSummary();

    res.json({
      success: true,
      data: summary,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get recent reviews
 * GET /api/v1/feedback/ratings/reviews
 */
async function getRecentReviews(req, res, next) {
  try {
    const { limit, featured } = req.query;

    const reviews = await feedbackService.getRecentReviews({
      limit: parseInt(limit) || 10,
      featured: featured === 'true',
    });

    res.json({
      success: true,
      data: reviews,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  submitFeedback,
  getUserFeedback,
  getFeedbackById,
  addResponse,
  rateFeedbackResolution,
  getFAQ,
  getFAQBySlug,
  searchFAQ,
  markFAQHelpful,
  getHelpArticles,
  getHelpArticleBySlug,
  submitAppRating,
  getAppRatingsSummary,
  getRecentReviews,
};
