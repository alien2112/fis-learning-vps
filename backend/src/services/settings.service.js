/**
 * Settings Service
 * Production-ready user settings management with caching
 */

const { supabaseAdmin } = require('../config/supabase');
const cacheService = require('./cache.service');
const logger = require('../config/logger');

// Cache TTLs
const CACHE_TTL = {
  SETTINGS: 600, // 10 minutes
  DEVICES: 300, // 5 minutes
};

// Cache key generators
const cacheKeys = {
  settings: (userId) => `settings:user:${userId}`,
  devices: (userId) => `settings:devices:${userId}`,
};

/**
 * Get user settings (with caching)
 * @param {string} userId - User ID
 * @returns {Promise<Object>} User settings
 */
async function getSettings(userId) {
  const cacheKey = cacheKeys.settings(userId);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    // Get or create settings
    const { data, error } = await supabaseAdmin.rpc('get_or_create_user_settings', {
      p_user_id: userId,
    });

    if (error) throw error;

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(data), CACHE_TTL.SETTINGS);

    return data;
  } catch (error) {
    logger.error('Failed to get user settings', { error: error.message, userId });
    throw error;
  }
}

/**
 * Update user settings
 * @param {string} userId - User ID
 * @param {Object} updates - Settings updates
 * @returns {Promise<Object>} Updated settings
 */
async function updateSettings(userId, updates) {
  try {
    // Filter to only allowed fields
    const allowedFields = [
      // Display
      'theme', 'accent_color', 'font_size', 'compact_mode',
      'animations_enabled', 'high_contrast',
      // Localization
      'language', 'date_format', 'time_format', 'timezone', 'first_day_of_week',
      // Study
      'default_study_duration', 'break_duration', 'daily_study_goal',
      'preferred_study_time', 'auto_schedule_tasks', 'show_study_tips', 'focus_mode_enabled',
      // Quiz
      'default_quiz_difficulty', 'show_correct_answers', 'enable_quiz_timer',
      'shuffle_questions', 'shuffle_options',
      // AI
      'ai_explanation_level', 'ai_response_language', 'ai_auto_suggestions', 'ai_voice_enabled',
      // Privacy
      'profile_visibility', 'show_on_leaderboard', 'share_achievements',
      'allow_parent_view', 'anonymous_mode',
      // Data
      'auto_save_enabled', 'offline_mode_enabled', 'data_sync_wifi_only', 'cache_materials',
      // Accessibility
      'screen_reader_optimized', 'reduced_motion', 'keyboard_navigation',
      'text_to_speech_enabled', 'dyslexia_friendly_font',
      // Custom
      'custom_settings',
    ];

    const filteredUpdates = {};
    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key) && value !== undefined) {
        filteredUpdates[key] = value;
      }
    }

    if (Object.keys(filteredUpdates).length === 0) {
      return getSettings(userId);
    }

    const { data, error } = await supabaseAdmin
      .from('user_settings')
      .upsert(
        { user_id: userId, ...filteredUpdates },
        { onConflict: 'user_id' }
      )
      .select()
      .single();

    if (error) throw error;

    // Invalidate cache
    await cacheService.del(cacheKeys.settings(userId));

    logger.info('User settings updated', { userId, fields: Object.keys(filteredUpdates) });

    return data;
  } catch (error) {
    logger.error('Failed to update user settings', { error: error.message, userId });
    throw error;
  }
}

/**
 * Reset settings to defaults
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Reset settings
 */
async function resetSettings(userId) {
  try {
    const { data, error } = await supabaseAdmin.rpc('reset_user_settings_to_default', {
      p_user_id: userId,
    });

    if (error) throw error;

    // Invalidate cache
    await cacheService.del(cacheKeys.settings(userId));

    logger.info('User settings reset to defaults', { userId });

    return data;
  } catch (error) {
    logger.error('Failed to reset user settings', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get privacy consent settings
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Privacy consent
 */
async function getPrivacyConsent(userId) {
  try {
    let { data, error } = await supabaseAdmin
      .from('user_privacy_consent')
      .select('*')
      .eq('user_id', userId)
      .single();

    // Create default if not exists
    if (error && error.code === 'PGRST116') {
      const { data: newConsent, error: insertError } = await supabaseAdmin
        .from('user_privacy_consent')
        .insert({ user_id: userId })
        .select()
        .single();

      if (insertError) throw insertError;
      data = newConsent;
    } else if (error) {
      throw error;
    }

    return data;
  } catch (error) {
    logger.error('Failed to get privacy consent', { error: error.message, userId });
    throw error;
  }
}

/**
 * Update privacy consent
 * @param {string} userId - User ID
 * @param {Object} updates - Consent updates
 * @returns {Promise<Object>} Updated consent
 */
async function updatePrivacyConsent(userId, updates) {
  try {
    const now = new Date().toISOString();
    const consentUpdates = {};

    // Track consent dates
    if ('analytics_consent' in updates) {
      consentUpdates.analytics_consent = updates.analytics_consent;
      consentUpdates.analytics_consent_date = now;
    }
    if ('marketing_consent' in updates) {
      consentUpdates.marketing_consent = updates.marketing_consent;
      consentUpdates.marketing_consent_date = now;
    }
    if ('data_sharing_consent' in updates) {
      consentUpdates.data_sharing_consent = updates.data_sharing_consent;
      consentUpdates.data_sharing_consent_date = now;
    }
    if ('third_party_consent' in updates) {
      consentUpdates.third_party_consent = updates.third_party_consent;
      consentUpdates.third_party_consent_date = now;
    }
    if ('gdpr_consent' in updates) {
      consentUpdates.gdpr_consent = updates.gdpr_consent;
      consentUpdates.gdpr_consent_date = now;
    }

    // Cookie preferences
    const cookieFields = [
      'essential_cookies', 'performance_cookies',
      'functional_cookies', 'targeting_cookies'
    ];
    for (const field of cookieFields) {
      if (field in updates) {
        consentUpdates[field] = updates[field];
      }
    }

    if ('data_retention_days' in updates) {
      consentUpdates.data_retention_days = updates.data_retention_days;
    }

    const { data, error } = await supabaseAdmin
      .from('user_privacy_consent')
      .upsert(
        { user_id: userId, ...consentUpdates },
        { onConflict: 'user_id' }
      )
      .select()
      .single();

    if (error) throw error;

    logger.info('Privacy consent updated', { userId });

    return data;
  } catch (error) {
    logger.error('Failed to update privacy consent', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get user devices
 * @param {string} userId - User ID
 * @returns {Promise<Array>} User devices
 */
async function getDevices(userId) {
  const cacheKey = cacheKeys.devices(userId);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const { data, error } = await supabaseAdmin
      .from('user_devices')
      .select('id, device_name, device_type, platform, browser, is_current, last_active_at, trusted, created_at')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('last_active_at', { ascending: false });

    if (error) throw error;

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(data), CACHE_TTL.DEVICES);

    return data;
  } catch (error) {
    logger.error('Failed to get user devices', { error: error.message, userId });
    throw error;
  }
}

/**
 * Register or update a device
 * @param {string} userId - User ID
 * @param {Object} deviceInfo - Device information
 * @returns {Promise<Object>} Device record
 */
async function registerDevice(userId, deviceInfo) {
  try {
    const {
      deviceId,
      deviceName,
      deviceType,
      platform,
      browser,
      osVersion,
      appVersion,
      pushToken,
      pushTokenType,
      ipAddress,
      userAgent,
    } = deviceInfo;

    // Upsert device
    const { data, error } = await supabaseAdmin
      .from('user_devices')
      .upsert(
        {
          user_id: userId,
          device_id: deviceId,
          device_name: deviceName,
          device_type: deviceType,
          platform,
          browser,
          os_version: osVersion,
          app_version: appVersion,
          push_token: pushToken,
          push_token_type: pushTokenType,
          ip_address: ipAddress,
          user_agent: userAgent,
          is_active: true,
          last_active_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,device_id' }
      )
      .select()
      .single();

    if (error) throw error;

    // Invalidate cache
    await cacheService.del(cacheKeys.devices(userId));

    logger.info('Device registered', { userId, deviceId });

    return data;
  } catch (error) {
    logger.error('Failed to register device', { error: error.message, userId });
    throw error;
  }
}

/**
 * Remove a device
 * @param {string} userId - User ID
 * @param {string} deviceId - Device ID
 * @returns {Promise<boolean>} Success
 */
async function removeDevice(userId, deviceId) {
  try {
    const { error } = await supabaseAdmin
      .from('user_devices')
      .update({ is_active: false })
      .eq('user_id', userId)
      .eq('id', deviceId);

    if (error) throw error;

    // Invalidate cache
    await cacheService.del(cacheKeys.devices(userId));

    logger.info('Device removed', { userId, deviceId });

    return true;
  } catch (error) {
    logger.error('Failed to remove device', { error: error.message, userId, deviceId });
    throw error;
  }
}

/**
 * Export user data (GDPR compliance)
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Exported data
 */
async function exportUserData(userId) {
  try {
    const { data, error } = await supabaseAdmin.rpc('export_user_settings', {
      p_user_id: userId,
    });

    if (error) throw error;

    logger.info('User data exported', { userId });

    return data;
  } catch (error) {
    logger.error('Failed to export user data', { error: error.message, userId });
    throw error;
  }
}

/**
 * Request right to be forgotten (GDPR)
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Updated consent
 */
async function requestDataDeletion(userId) {
  try {
    const { data, error } = await supabaseAdmin
      .from('user_privacy_consent')
      .upsert(
        {
          user_id: userId,
          right_to_be_forgotten_requested: true,
          right_to_be_forgotten_date: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select()
      .single();

    if (error) throw error;

    logger.warn('Data deletion requested', { userId });

    return data;
  } catch (error) {
    logger.error('Failed to request data deletion', { error: error.message, userId });
    throw error;
  }
}

module.exports = {
  getSettings,
  updateSettings,
  resetSettings,
  getPrivacyConsent,
  updatePrivacyConsent,
  getDevices,
  registerDevice,
  removeDevice,
  exportUserData,
  requestDataDeletion,
};
