/**
 * Feedback Service
 * Production-ready feedback and support management with localization support
 */

const { supabaseAdmin } = require('../config/supabase');
const cacheService = require('./cache.service');
const logger = require('../config/logger');
const { LOCALIZATION } = require('../config/constants');

// Cache TTLs
const CACHE_TTL = {
  FAQ: 3600, // 1 hour
  HELP_ARTICLES: 3600, // 1 hour
  RATINGS_SUMMARY: 600, // 10 minutes
};

// Cache key generators (with locale support)
const cacheKeys = {
  faq: (category, locale = 'en') => `faq:lang:${locale}:category:${category || 'all'}`,
  faqItem: (id, locale = 'en') => `faq:item:${id}:lang:${locale}`,
  helpArticles: (category, locale = 'en') => `help:lang:${locale}:category:${category || 'all'}`,
  helpArticle: (slug, locale = 'en') => `help:article:${slug}:lang:${locale}`,
  ratingsSummary: () => 'feedback:ratings:summary',
};

/**
 * Helper function to apply localization to FAQ item
 * Merges translation with fallback to English
 */
function applyLocalizedFAQ(item, locale = 'en') {
  if (!item || !item.translations) {
    return item;
  }

  // Find translation for requested locale
  const translation = item.translations.find(t => t.language === locale);

  // Fallback to English if locale not found
  const fallbackTranslation = item.translations.find(t => t.language === 'en');

  return {
    ...item,
    question: translation?.question || fallbackTranslation?.question || item.question,
    answer: translation?.answer || fallbackTranslation?.answer || item.answer,
    translations: undefined, // Remove translations array from response
  };
}

/**
 * Helper function to apply localization to help article
 * Merges translation with fallback to English
 */
function applyLocalizedArticle(item, locale = 'en') {
  if (!item || !item.translations) {
    return item;
  }

  // Find translation for requested locale
  const translation = item.translations.find(t => t.language === locale);

  // Fallback to English if locale not found
  const fallbackTranslation = item.translations.find(t => t.language === 'en');

  return {
    ...item,
    title: translation?.title || fallbackTranslation?.title || item.title,
    summary: translation?.summary || fallbackTranslation?.summary || item.summary,
    content: translation?.content || fallbackTranslation?.content || item.content,
    translations: undefined, // Remove translations array from response
  };
}

/**
 * Submit feedback
 * @param {Object} params - Feedback parameters
 * @returns {Promise<Object>} Created feedback
 */
async function submitFeedback(params) {
  const {
    userId,
    type,
    category = 'other',
    subject,
    description,
    isAnonymous = false,
    contactEmail,
    userAgent,
    appVersion,
    osVersion,
    deviceInfo = {},
    pageUrl,
    attachments = [],
    metadata = {},
  } = params;

  try {
    const { data, error } = await supabaseAdmin
      .from('feedback')
      .insert({
        user_id: isAnonymous ? null : userId,
        type,
        category,
        subject,
        description,
        is_anonymous: isAnonymous,
        contact_email: contactEmail,
        user_agent: userAgent,
        app_version: appVersion,
        os_version: osVersion,
        device_info: deviceInfo,
        page_url: pageUrl,
        attachments,
        metadata,
      })
      .select()
      .single();

    if (error) throw error;

    logger.info('Feedback submitted', {
      feedbackId: data.id,
      type,
      category,
      isAnonymous,
    });

    return data;
  } catch (error) {
    logger.error('Failed to submit feedback', { error: error.message });
    throw error;
  }
}

/**
 * Get user's feedback history
 * @param {string} userId - User ID
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Paginated feedback
 */
async function getUserFeedback(userId, options = {}) {
  const { page = 1, limit = 20, status, type } = options;

  try {
    const offset = (page - 1) * limit;

    let query = supabaseAdmin
      .from('feedback')
      .select(`
        id, type, category, subject, description, status, priority,
        created_at, updated_at, resolved_at, satisfaction_rating,
        responses:feedback_responses(id, message, created_at, is_internal)
      `, { count: 'exact' })
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (status) {
      query = query.eq('status', status);
    }

    if (type) {
      query = query.eq('type', type);
    }

    const { data, error, count } = await query;

    if (error) throw error;

    // Filter out internal responses for users
    const feedbackWithResponses = (data || []).map(fb => ({
      ...fb,
      responses: (fb.responses || []).filter(r => !r.is_internal),
    }));

    return {
      feedback: feedbackWithResponses,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    };
  } catch (error) {
    logger.error('Failed to get user feedback', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get feedback by ID
 * @param {string} feedbackId - Feedback ID
 * @param {string} userId - User ID (for authorization)
 * @returns {Promise<Object>} Feedback
 */
async function getFeedbackById(feedbackId, userId) {
  try {
    const { data, error } = await supabaseAdmin
      .from('feedback')
      .select(`
        *,
        responses:feedback_responses(
          id, message, created_at, is_internal,
          user:users(id, name, role)
        )
      `)
      .eq('id', feedbackId)
      .single();

    if (error) throw error;

    // Check authorization
    if (data.user_id !== userId && !data.is_anonymous) {
      throw new Error('Unauthorized');
    }

    // Filter out internal responses for non-admins
    const { data: user } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('id', userId)
      .single();

    if (user?.role !== 'admin') {
      data.responses = (data.responses || []).filter(r => !r.is_internal);
      delete data.internal_notes;
    }

    return data;
  } catch (error) {
    logger.error('Failed to get feedback by ID', { error: error.message, feedbackId });
    throw error;
  }
}

/**
 * Add response to feedback
 * @param {string} feedbackId - Feedback ID
 * @param {string} userId - User ID
 * @param {Object} params - Response parameters
 * @returns {Promise<Object>} Created response
 */
async function addResponse(feedbackId, userId, params) {
  const { message, isInternal = false, attachments = [] } = params;

  try {
    // Verify feedback exists and user has access
    const { data: feedback, error: fbError } = await supabaseAdmin
      .from('feedback')
      .select('id, user_id')
      .eq('id', feedbackId)
      .single();

    if (fbError || !feedback) {
      throw new Error('Feedback not found');
    }

    // Check if user owns the feedback or is admin
    const { data: user } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('id', userId)
      .single();

    const isAdmin = user?.role === 'admin';
    const isOwner = feedback.user_id === userId;

    if (!isOwner && !isAdmin) {
      throw new Error('Unauthorized');
    }

    // Only admins can post internal notes
    if (isInternal && !isAdmin) {
      throw new Error('Only admins can post internal notes');
    }

    const { data, error } = await supabaseAdmin
      .from('feedback_responses')
      .insert({
        feedback_id: feedbackId,
        user_id: userId,
        message,
        is_internal: isInternal,
        attachments,
      })
      .select()
      .single();

    if (error) throw error;

    logger.info('Feedback response added', {
      feedbackId,
      responseId: data.id,
      isInternal,
    });

    return data;
  } catch (error) {
    logger.error('Failed to add feedback response', { error: error.message, feedbackId });
    throw error;
  }
}

/**
 * Rate feedback resolution
 * @param {string} feedbackId - Feedback ID
 * @param {string} userId - User ID
 * @param {number} rating - Satisfaction rating (1-5)
 * @param {string} comment - Optional comment
 * @returns {Promise<Object>} Updated feedback
 */
async function rateFeedbackResolution(feedbackId, userId, rating, comment = null) {
  try {
    const { data, error } = await supabaseAdmin
      .from('feedback')
      .update({
        satisfaction_rating: rating,
        satisfaction_comment: comment,
      })
      .eq('id', feedbackId)
      .eq('user_id', userId)
      .eq('status', 'resolved')
      .select()
      .single();

    if (error) throw error;

    logger.info('Feedback resolution rated', {
      feedbackId,
      rating,
    });

    return data;
  } catch (error) {
    logger.error('Failed to rate feedback resolution', { error: error.message, feedbackId });
    throw error;
  }
}

/**
 * Get FAQ list
 * @param {Object} options - Query options (includes locale)
 * @returns {Promise<Array>} FAQ list
 */
async function getFAQ(options = {}) {
  const { locale = LOCALIZATION.DEFAULT_LOCALE, category, featured = false } = options;
  const cacheKey = cacheKeys.faq(category, locale);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return cached;
    }

    let query = supabaseAdmin
      .from('faq')
      .select(`
        id, slug, category, display_order, is_featured, view_count, helpful_count,
        translations:faq_translations(language, question, answer)
      `)
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (category) {
      query = query.eq('category', category);
    }

    if (featured) {
      query = query.eq('is_featured', true);
    }

    const { data, error } = await query;

    if (error) throw error;

    // Apply localization
    const localizedData = data.map(item => applyLocalizedFAQ(item, locale));

    // Cache the result
    await cacheService.set(cacheKey, localizedData, CACHE_TTL.FAQ);

    return localizedData;
  } catch (error) {
    logger.error('Failed to get FAQ', { error: error.message, locale });
    throw error;
  }
}

/**
 * Get FAQ by slug
 * @param {string} slug - FAQ slug
 * @param {string} locale - Language code
 * @returns {Promise<Object>} FAQ item
 */
async function getFAQBySlug(slug, locale = LOCALIZATION.DEFAULT_LOCALE) {
  const cacheKey = cacheKeys.faqItem(slug, locale);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return cached;
    }

    const { data, error } = await supabaseAdmin
      .from('faq')
      .select(`
        id, slug, category, display_order, is_featured, view_count,
        helpful_count, not_helpful_count,
        translations:faq_translations(language, question, answer)
      `)
      .eq('slug', slug)
      .eq('is_active', true)
      .single();

    if (error) throw error;

    // Apply localization
    const localizedItem = applyLocalizedFAQ(data, locale);

    // Increment view count
    await supabaseAdmin
      .from('faq')
      .update({ view_count: (data.view_count || 0) + 1 })
      .eq('id', data.id);

    // Cache the result
    await cacheService.set(cacheKey, localizedItem, CACHE_TTL.FAQ);

    return localizedItem;
  } catch (error) {
    logger.error('Failed to get FAQ by slug', { error: error.message, slug, locale });
    throw error;
  }
}

/**
 * Search FAQ
 * @param {string} query - Search query
 * @param {Object} options - Options (includes locale)
 * @returns {Promise<Array>} Search results
 */
async function searchFAQ(query, options = {}) {
  const { locale = LOCALIZATION.DEFAULT_LOCALE, category, limit = 10 } = options;

  try {
    const { data, error } = await supabaseAdmin.rpc('search_faq', {
      p_query: query,
      p_category: category,
      p_limit: limit,
    });

    if (error) throw error;

    // Apply localization to search results
    const localizedData = data.map(item => applyLocalizedFAQ(item, locale));

    return localizedData;
  } catch (error) {
    logger.error('Failed to search FAQ', { error: error.message, query, locale });
    throw error;
  }
}

/**
 * Mark FAQ as helpful/not helpful
 * @param {string} faqId - FAQ ID
 * @param {boolean} isHelpful - Whether helpful
 * @returns {Promise<Object>} Updated FAQ
 */
async function markFAQHelpful(faqId, isHelpful) {
  try {
    const field = isHelpful ? 'helpful_count' : 'not_helpful_count';

    const { data: current } = await supabaseAdmin
      .from('faq')
      .select(field)
      .eq('id', faqId)
      .single();

    const { data, error } = await supabaseAdmin
      .from('faq')
      .update({ [field]: (current?.[field] || 0) + 1 })
      .eq('id', faqId)
      .select()
      .single();

    if (error) throw error;

    // Invalidate FAQ cache for all locales
    await cacheService.invalidateLocalized(`faq:lang`);
    await cacheService.invalidateLocalized(`faq:item:${faqId}`);

    return data;
  } catch (error) {
    logger.error('Failed to mark FAQ helpful', { error: error.message, faqId });
    throw error;
  }
}

/**
 * Get help articles
 * @param {Object} options - Query options (includes locale)
 * @returns {Promise<Array>} Help articles
 */
async function getHelpArticles(options = {}) {
  const { locale = LOCALIZATION.DEFAULT_LOCALE, category, parentId = null } = options;
  const cacheKey = cacheKeys.helpArticles(category, locale);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return cached;
    }

    let query = supabaseAdmin
      .from('help_articles')
      .select(`
        id, slug, category, parent_id, display_order, view_count,
        translations:help_article_translations(language, title, summary)
      `)
      .eq('is_published', true)
      .order('display_order', { ascending: true });

    if (category) {
      query = query.eq('category', category);
    }

    if (parentId !== undefined) {
      query = parentId ? query.eq('parent_id', parentId) : query.is('parent_id', null);
    }

    const { data, error } = await query;

    if (error) throw error;

    // Apply localization
    const localizedData = data.map(item => applyLocalizedArticle(item, locale));

    // Cache the result
    await cacheService.set(cacheKey, localizedData, CACHE_TTL.HELP_ARTICLES);

    return localizedData;
  } catch (error) {
    logger.error('Failed to get help articles', { error: error.message, locale });
    throw error;
  }
}

/**
 * Get help article by slug
 * @param {string} slug - Article slug
 * @param {string} locale - Language code
 * @returns {Promise<Object>} Article
 */
async function getHelpArticleBySlug(slug, locale = LOCALIZATION.DEFAULT_LOCALE) {
  const cacheKey = cacheKeys.helpArticle(slug, locale);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return cached;
    }

    const { data, error } = await supabaseAdmin
      .from('help_articles')
      .select(`
        id, slug, category, display_order, view_count,
        translations:help_article_translations(language, title, summary, content),
        children:help_articles(
          id, slug,
          translations:help_article_translations(language, title, summary)
        )
      `)
      .eq('slug', slug)
      .eq('is_published', true)
      .single();

    if (error) throw error;

    // Apply localization
    const localizedItem = applyLocalizedArticle(data, locale);

    // Apply localization to children
    if (localizedItem.children && Array.isArray(localizedItem.children)) {
      localizedItem.children = localizedItem.children.map(child => applyLocalizedArticle(child, locale));
    }

    // Increment view count
    await supabaseAdmin
      .from('help_articles')
      .update({ view_count: (data.view_count || 0) + 1 })
      .eq('id', data.id);

    // Cache the result
    await cacheService.set(cacheKey, localizedItem, CACHE_TTL.HELP_ARTICLES);

    return localizedItem;
  } catch (error) {
    logger.error('Failed to get help article by slug', { error: error.message, slug, locale });
    throw error;
  }
}

/**
 * Submit app rating
 * @param {string} userId - User ID
 * @param {Object} params - Rating parameters
 * @returns {Promise<Object>} Created/updated rating
 */
async function submitAppRating(userId, params) {
  const { rating, review, platform = 'web', appVersion } = params;

  try {
    const { data, error } = await supabaseAdmin
      .from('app_ratings')
      .upsert(
        {
          user_id: userId,
          rating,
          review,
          platform,
          app_version: appVersion,
        },
        { onConflict: 'user_id,platform' }
      )
      .select()
      .single();

    if (error) throw error;

    // Invalidate cache
    await cacheService.del(cacheKeys.ratingsSummary());

    logger.info('App rating submitted', {
      userId,
      rating,
      platform,
    });

    return data;
  } catch (error) {
    logger.error('Failed to submit app rating', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get app ratings summary
 * @returns {Promise<Object>} Ratings summary
 */
async function getAppRatingsSummary() {
  const cacheKey = cacheKeys.ratingsSummary();

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return cached;
    }

    const { data, error } = await supabaseAdmin
      .from('app_ratings')
      .select('rating')
      .eq('is_approved', true);

    if (error) throw error;

    const ratings = data || [];
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    for (const r of ratings) {
      distribution[r.rating]++;
    }

    const summary = {
      total_ratings: ratings.length,
      average_rating: ratings.length > 0
        ? Math.round(ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length * 10) / 10
        : 0,
      distribution,
    };

    // Cache the result
    await cacheService.set(cacheKey, summary, CACHE_TTL.RATINGS_SUMMARY);

    return summary;
  } catch (error) {
    logger.error('Failed to get app ratings summary', { error: error.message });
    throw error;
  }
}

/**
 * Get recent app reviews
 * @param {Object} options - Query options
 * @returns {Promise<Array>} Recent reviews
 */
async function getRecentReviews(options = {}) {
  const { limit = 10, featured = false } = options;

  try {
    let query = supabaseAdmin
      .from('app_ratings')
      .select(`
        id, rating, review, platform, created_at,
        user:users(id, name, avatar_url)
      `)
      .eq('is_approved', true)
      .not('review', 'is', null)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (featured) {
      query = query.eq('is_featured', true);
    }

    const { data, error } = await query;

    if (error) throw error;

    return data;
  } catch (error) {
    logger.error('Failed to get recent reviews', { error: error.message });
    throw error;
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
