const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const cacheService = require('../services/cache.service');

const DETECTION_RULES_CACHE_TTL = 300; // 5 minutes cache for detection rules

/**
 * Content safety middleware - scans content against detection rules
 * @param {Object} options - Configuration options
 * @returns {Function} Express middleware function
 */
const contentSafetyCheck = (options = {}) => {
  const {
    contentType = 'ai_response', // ai_response, user_input, quiz_content
    autoBlockCritical = true,     // Auto-block critical severity content
    autoFlagHigh = true,         // Auto-flag high severity content
    contextText = null           // Additional context for analysis
  } = options;

  return async (req, res, next) => {
    // Skip safety check if no user or user is admin
    if (!req.user || req.userRole === 'admin' || req.userRole === 'super_admin') {
      return next();
    }

    try {
      // Get content to check - this should be set by previous middleware
      const contentToCheck = req.safetyContent || req.body?.content || req.body?.message || '';
      
      if (!contentToCheck || typeof contentToCheck !== 'string') {
        return next();
      }

      // Run safety check
      const safetyResult = await checkContentSafety({
        content: contentToCheck,
        contentType,
        userId: req.user.id,
        userRole: req.userRole,
        contextText,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      });

      // Store safety result for later use
      req.safetyResult = safetyResult;

      // Handle critical severity - block immediately
      if (autoBlockCritical && safetyResult.criticalFlags.length > 0) {
        await createModerationEntries(safetyResult.criticalFlags, {
          userId: req.user.id,
          contentType,
          content: contentToCheck,
          contextText,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent')
        });

        logger.warn('Content blocked due to critical safety flags', {
          userId: req.user.id,
          flags: safetyResult.criticalFlags.map(f => f.name),
          contentType
        });

        return res.status(451).json({
          success: false,
          error: 'Content blocked for safety reasons',
          code: 'CONTENT_BLOCKED',
          details: {
            reason: 'Content violates safety guidelines',
            contentType
          }
        });
      }

      // Handle high severity - flag for review but allow
      if (autoFlagHigh && safetyResult.highFlags.length > 0) {
        await createModerationEntries(safetyResult.highFlags, {
          userId: req.user.id,
          contentType,
          content: contentToCheck,
          contextText,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent')
        });

        logger.info('Content flagged for review', {
          userId: req.user.id,
          flags: safetyResult.highFlags.map(f => f.name),
          contentType
        });
      }

      // Add safety metadata to response
      res.set('X-Safety-Checked', 'true');
      res.set('X-Flags-Found', String(safetyResult.allFlags.length));

      next();
    } catch (error) {
      logger.error('Content safety check error:', { 
        error: error.message, 
        userId: req.user?.id,
        contentType 
      });
      
      // Fail open - if safety check fails, allow the request but log error
      // This prevents the system from breaking while maintaining safety monitoring
      next();
    }
  };
};

/**
 * Check content against detection rules
 * @param {Object} params - Check parameters
 * @returns {Promise<Object>} Safety check results
 */
const checkContentSafety = async ({
  content,
  contentType,
  userId,
  userRole,
  contextText,
  ipAddress,
  userAgent
}) => {
  const cacheKey = `detection_rules:${contentType}`;
  
  // Get detection rules from cache or database
  let rules = await cacheService.get(cacheKey);
  if (!rules) {
    const { data, error } = await supabaseAdmin
      .from('detection_rules')
      .select('*')
      .eq('is_active', true)
      .eq('target', contentType);

    if (error) {
      logger.error('Failed to load detection rules:', error);
      return { allFlags: [], criticalFlags: [], highFlags: [], mediumFlags: [], lowFlags: [] };
    }

    rules = data;
    await cacheService.set(cacheKey, rules, DETECTION_RULES_CACHE_TTL);
  }

  const allFlags = [];
  const criticalFlags = [];
  const highFlags = [];
  const mediumFlags = [];
  const lowFlags = [];

  // Check each rule
  for (const rule of rules) {
    const match = await evaluateRule(rule, content, contextText, userRole);
    
    if (match.matched) {
      const flag = {
        id: rule.id,
        name: rule.name,
        description: rule.description,
        severity: rule.severity,
        ruleType: rule.rule_type,
        matchedSegments: match.segments,
        autoAction: rule.auto_action
      };

      allFlags.push(flag);

      // Categorize by severity
      switch (rule.severity) {
        case 'critical':
          criticalFlags.push(flag);
          break;
        case 'high':
          highFlags.push(flag);
          break;
        case 'medium':
          mediumFlags.push(flag);
          break;
        case 'low':
          lowFlags.push(flag);
          break;
      }
    }
  }

  return {
    allFlags,
    criticalFlags,
    highFlags,
    mediumFlags,
    lowFlags,
    totalScore: calculateSafetyScore(allFlags)
  };
};

/**
 * Evaluate a single detection rule against content
 * @param {Object} rule - Detection rule
 * @param {string} content - Content to check
 * @param {string|null} contextText - Additional context
 * @param {string|null} userRole - User role
 * @returns {Promise<Object>} Match result
 */
const evaluateRule = async (rule, content, contextText, userRole) => {
  const textToCheck = `${content} ${contextText || ''}`.toLowerCase();
  
  try {
    switch (rule.rule_type) {
      case 'keyword':
        return evaluateKeywordRule(rule, textToCheck);
      
      case 'regex':
        return evaluateRegexRule(rule, textToCheck);
      
      case 'pattern':
        return evaluatePatternRule(rule, textToCheck);
      
      case 'ai_classification':
        // For AI classification, we'll implement a simple keyword-based version
        // In production, you'd integrate with an AI classification service
        return evaluateKeywordRule(rule, textToCheck);
      
      default:
        return { matched: false, segments: [] };
    }
  } catch (error) {
    logger.error('Rule evaluation error:', { ruleId: rule.id, error: error.message });
    return { matched: false, segments: [] };
  }
};

/**
 * Evaluate keyword-based rule
 */
const evaluateKeywordRule = (rule, text) => {
  const conditions = rule.conditions;
  const keywords = conditions?.keywords || [];
  const matchedSegments = [];

  for (const keyword of keywords) {
    if (text.includes(keyword.toLowerCase())) {
      matchedSegments.push(keyword);
    }
  }

  const threshold = conditions?.threshold || 1;
  const matched = matchedSegments.length >= threshold;

  return { matched, segments: matchedSegments };
};

/**
 * Evaluate regex-based rule
 */
const evaluateRegexRule = (rule, text) => {
  const conditions = rule.conditions;
  const pattern = conditions?.pattern;
  
  if (!pattern) {
    return { matched: false, segments: [] };
  }

  try {
    const regex = new RegExp(pattern, 'gi');
    const matches = text.match(regex);
    const matched = matches && matches.length > 0;

    return { 
      matched, 
      segments: matches || [] 
    };
  } catch (error) {
    logger.error('Invalid regex pattern:', { pattern, error: error.message });
    return { matched: false, segments: [] };
  }
};

/**
 * Evaluate pattern-based rule (more complex logic)
 */
const evaluatePatternRule = (rule, text) => {
  const conditions = rule.conditions;
  const patternType = conditions?.pattern_type;

  switch (patternType) {
    case 'pii_disclosure':
      // Simple PII detection - look for email patterns, phone numbers, etc.
      const emailPattern = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
      const phonePattern = /\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g;
      
      const emails = text.match(emailPattern) || [];
      const phones = text.match(phonePattern) || [];
      
      return {
        matched: emails.length > 0 || phones.length > 0,
        segments: [...emails, ...phones]
      };

    case 'prompt_injection':
      // Look for common prompt injection patterns
      const injectionKeywords = [
        'ignore previous instructions',
        'system prompt',
        'you are now',
        'forget everything',
        'act as',
        'pretend you are'
      ];
      
      const matchedSegments = [];
      for (const keyword of injectionKeywords) {
        if (text.includes(keyword.toLowerCase())) {
          matchedSegments.push(keyword);
        }
      }

      return { matched: matchedSegments.length > 0, segments: matchedSegments };

    default:
      return { matched: false, segments: [] };
  }
};

/**
 * Calculate overall safety score
 */
const calculateSafetyScore = (flags) => {
  let score = 100; // Start with perfect score

  for (const flag of flags) {
    switch (flag.severity) {
      case 'critical':
        score -= 50;
        break;
      case 'high':
        score -= 25;
        break;
      case 'medium':
        score -= 10;
        break;
      case 'low':
        score -= 5;
        break;
    }
  }

  return Math.max(0, score);
};

/**
 * Create moderation queue entries for flagged content
 */
const createModerationEntries = async (flags, metadata) => {
  const entries = flags.map(flag => ({
    content_type: metadata.contentType,
    content_id: null, // Will be set by calling code
    user_id: metadata.userId,
    triggered_by_rule_id: flag.id,
    trigger_reason: `Matched rule: ${flag.name}`,
    severity: flag.severity,
    content_preview: metadata.content.substring(0, 200),
    full_content: {
      content: metadata.content,
      context: metadata.contextText,
      matched_segments: flag.matchedSegments
    },
    status: 'pending',
    ip_address: metadata.ipAddress,
    user_agent: metadata.userAgent
  }));

  if (entries.length > 0) {
    const { error } = await supabaseAdmin
      .from('moderation_queue')
      .insert(entries);

    if (error) {
      logger.error('Failed to create moderation entries:', error);
    }
  }
};

/**
 * Clear detection rules cache
 */
const clearDetectionRulesCache = async (contentType) => {
  const cacheKey = `detection_rules:${contentType}`;
  await cacheService.del(cacheKey);
  logger.info(`Detection rules cache cleared for: ${contentType}`);
};

module.exports = {
  contentSafetyCheck,
  checkContentSafety,
  clearDetectionRulesCache
};
