/**
 * Locale Detection Middleware
 * Detects and attaches the user's preferred locale to the request object
 *
 * Priority:
 * 1. Query parameter (?lang=ar)
 * 2. Accept-Language header
 * 3. User settings (for authenticated users)
 * 4. Default locale (en)
 */

const { LOCALIZATION } = require('../config/constants');
const logger = require('../config/logger');
const { supabaseAdmin } = require('../config/supabase');

const { SUPPORTED_LOCALES, DEFAULT_LOCALE } = LOCALIZATION;

/**
 * Parse Accept-Language header to extract preferred language
 * Format: "en-US,en;q=0.9,ar;q=0.8" => Extract first supported locale
 * @param {string} header - Accept-Language header value
 * @returns {string|null} - Supported locale or null
 */
function parseAcceptLanguageHeader(header) {
  if (!header || typeof header !== 'string') {
    return null;
  }

  try {
    // Split by comma and parse quality values
    const languages = header
      .split(',')
      .map(lang => {
        const [code, qValue] = lang.trim().split(';');
        const quality = qValue ? parseFloat(qValue.split('=')[1]) : 1.0;
        // Extract language code (e.g., 'en' from 'en-US')
        const langCode = code.trim().split('-')[0].toLowerCase();
        return { code: langCode, quality };
      })
      .sort((a, b) => b.quality - a.quality); // Sort by quality (highest first)

    // Find first supported language
    for (const { code } of languages) {
      if (SUPPORTED_LOCALES.includes(code)) {
        return code;
      }
    }

    return null;
  } catch (error) {
    logger.error('Error parsing Accept-Language header', {
      header,
      error: error.message
    });
    return null;
  }
}

/**
 * Fetch user's language preference from user_settings table
 * @param {string} userId - User ID
 * @returns {Promise<string|null>} - User's preferred language or null
 */
async function getUserLanguagePreference(userId) {
  if (!userId) {
    return null;
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('user_settings')
      .select('language')
      .eq('user_id', userId)
      .single();

    if (error) {
      // User settings might not exist yet - this is OK
      if (error.code !== 'PGRST116') { // PGRST116 = no rows returned
        logger.error('Error fetching user language preference', {
          userId,
          error: error.message
        });
      }
      return null;
    }

    if (data && data.language && SUPPORTED_LOCALES.includes(data.language)) {
      return data.language;
    }

    return null;
  } catch (error) {
    logger.error('Unexpected error fetching user language preference', {
      userId,
      error: error.message
    });
    return null;
  }
}

/**
 * Locale Detection Middleware
 * Attaches req.locale with the detected or default locale
 */
const localeMiddleware = async (req, res, next) => {
  let locale = DEFAULT_LOCALE;
  let source = 'default';

  try {
    // Priority 1: Query parameter (?lang=ar)
    if (req.query.lang && SUPPORTED_LOCALES.includes(req.query.lang)) {
      locale = req.query.lang;
      source = 'query';
    }
    // Priority 2: Accept-Language header
    else if (req.headers['accept-language']) {
      const headerLocale = parseAcceptLanguageHeader(req.headers['accept-language']);
      if (headerLocale) {
        locale = headerLocale;
        source = 'header';
      }
    }

    // Priority 3: User settings (only for authenticated users)
    // This is checked AFTER query/header because user might override via ?lang
    // But we still check in case query/header didn't provide a valid locale
    if (source === 'default' && req.user?.id) {
      const userLocale = await getUserLanguagePreference(req.user.id);
      if (userLocale) {
        locale = userLocale;
        source = 'user_settings';
      }
    }

    // Attach locale to request object
    req.locale = locale;

    // Log locale detection for monitoring (only in development or with debug flag)
    if (process.env.NODE_ENV === 'development' || process.env.LOG_LOCALE_DETECTION === 'true') {
      logger.debug('Locale detected', {
        locale,
        source,
        userId: req.user?.id,
        path: req.path
      });
    }

    next();
  } catch (error) {
    // On error, use default locale and continue
    logger.error('Error in locale middleware', {
      error: error.message,
      stack: error.stack,
      path: req.path
    });

    req.locale = DEFAULT_LOCALE;
    next();
  }
};

module.exports = localeMiddleware;
