/**
 * Settings Controller
 * Handles HTTP requests for user settings management
 */

const settingsService = require('../services/settings.service');
const { validationResult } = require('express-validator');
const logger = require('../config/logger');

/**
 * Get user settings
 * GET /api/v1/settings
 */
async function getSettings(req, res, next) {
  try {
    const userId = req.user.id;
    const settings = await settingsService.getSettings(userId);

    res.json({
      success: true,
      data: settings,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update user settings
 * PUT /api/v1/settings
 */
async function updateSettings(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const settings = await settingsService.updateSettings(userId, req.body);

    res.json({
      success: true,
      data: settings,
      message: 'Settings updated successfully',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Reset settings to defaults
 * POST /api/v1/settings/reset
 */
async function resetSettings(req, res, next) {
  try {
    const userId = req.user.id;
    const settings = await settingsService.resetSettings(userId);

    res.json({
      success: true,
      data: settings,
      message: 'Settings reset to defaults',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get privacy consent settings
 * GET /api/v1/settings/privacy
 */
async function getPrivacyConsent(req, res, next) {
  try {
    const userId = req.user.id;
    const consent = await settingsService.getPrivacyConsent(userId);

    res.json({
      success: true,
      data: consent,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update privacy consent
 * PUT /api/v1/settings/privacy
 */
async function updatePrivacyConsent(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const consent = await settingsService.updatePrivacyConsent(userId, req.body);

    res.json({
      success: true,
      data: consent,
      message: 'Privacy settings updated',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get user devices
 * GET /api/v1/settings/devices
 */
async function getDevices(req, res, next) {
  try {
    const userId = req.user.id;
    const devices = await settingsService.getDevices(userId);

    res.json({
      success: true,
      data: devices,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Register a device
 * POST /api/v1/settings/devices
 */
async function registerDevice(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const device = await settingsService.registerDevice(userId, {
      deviceId: req.body.device_id,
      deviceName: req.body.device_name,
      deviceType: req.body.device_type,
      platform: req.body.platform,
      browser: req.body.browser,
      osVersion: req.body.os_version,
      appVersion: req.body.app_version,
      pushToken: req.body.push_token,
      pushTokenType: req.body.push_token_type,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    // Also save push_token to users table for efficient notification queries
    if (req.body.push_token) {
      try {
        const { supabaseAdmin } = require('../config/supabase');
        await supabaseAdmin
          .from('users')
          .update({
            push_token: req.body.push_token,
            push_token_updated_at: new Date().toISOString()
          })
          .eq('id', userId);
      } catch (e) {
        // Non-critical, don't fail the request
        const logger = require('../config/logger');
        logger.warn('Failed to update push_token on users table', { userId, error: e.message });
      }
    }

    res.status(201).json({
      success: true,
      data: device,
      message: 'Device registered',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Remove a device
 * DELETE /api/v1/settings/devices/:id
 */
async function removeDevice(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { id } = req.params;

    await settingsService.removeDevice(userId, id);

    res.json({
      success: true,
      message: 'Device removed',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Export user data (GDPR)
 * GET /api/v1/settings/export
 */
async function exportUserData(req, res, next) {
  try {
    const userId = req.user.id;
    const data = await settingsService.exportUserData(userId);

    res.json({
      success: true,
      data,
      message: 'User data exported successfully',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Request data deletion (GDPR)
 * POST /api/v1/settings/delete-request
 */
async function requestDataDeletion(req, res, next) {
  try {
    const userId = req.user.id;
    await settingsService.requestDataDeletion(userId);

    res.json({
      success: true,
      message: 'Data deletion request submitted. You will be contacted within 30 days.',
    });
  } catch (error) {
    next(error);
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
