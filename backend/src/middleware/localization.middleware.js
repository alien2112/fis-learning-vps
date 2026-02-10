/**
 * Localization Middleware
 * Handles language query parameter validation and sets req.language
 */

const logger = require('../config/logger');

/**
 * Supported languages for localization
 */
const SUPPORTED_LANGUAGES = ['en', 'ar'];
const DEFAULT_LANGUAGE = 'en';

/**
 * Localization middleware
 * Validates and sets the language preference from query parameter
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
function localizationMiddleware(req, res, next) {
  try {
    // Get language from query parameter
    const { language } = req.query;
    
    // Validate and set language
    if (language && SUPPORTED_LANGUAGES.includes(language)) {
      req.language = language;
      req.locale = language; // For backward compatibility
    } else {
      req.language = DEFAULT_LANGUAGE;
      req.locale = DEFAULT_LANGUAGE; // For backward compatibility
    }
    
    // Log language preference for debugging
    logger.debug(`Language set to: ${req.language} (requested: ${language || 'none'})`);
    
    next();
  } catch (error) {
    logger.error('Localization middleware error:', error);
    // Fallback to default language
    req.language = DEFAULT_LANGUAGE;
    req.locale = DEFAULT_LANGUAGE;
    next();
  }
}

/**
 * Optional localization middleware
 * Only sets language if provided, doesn't enforce validation
 * Useful for endpoints where localization is optional
 */
function optionalLocalizationMiddleware(req, res, next) {
  try {
    const { language } = req.query;
    
    if (language && SUPPORTED_LANGUAGES.includes(language)) {
      req.language = language;
      req.locale = language;
    } else {
      req.language = DEFAULT_LANGUAGE;
      req.locale = DEFAULT_LANGUAGE;
    }
    
    next();
  } catch (error) {
    logger.error('Optional localization middleware error:', error);
    req.language = DEFAULT_LANGUAGE;
    req.locale = DEFAULT_LANGUAGE;
    next();
  }
}

module.exports = {
  localizationMiddleware,
  optionalLocalizationMiddleware,
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE
};
