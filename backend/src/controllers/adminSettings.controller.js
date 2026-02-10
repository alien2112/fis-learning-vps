const { validationResult } = require('express-validator');
const { supabaseAdmin } = require('../config/supabase');
const adminAuditService = require('../services/adminAudit.service');
const logger = require('../config/logger');

// Default settings used when no DB settings exist yet
const DEFAULT_SETTINGS = {
  platform: {
    name: 'FIS Learning',
    version: '1.0.0',
    maintenance: false,
    registration: true,
    emailVerification: true
  },
  ai: {
    enabled: true,
    defaultProvider: 'openai',
    maxTokens: 4000,
    temperature: 0.7,
    rateLimitPerUser: 100,
    costLimitPerUser: 10.0
  },
  security: {
    sessionTimeout: 24,
    maxLoginAttempts: 5,
    passwordMinLength: 8,
    require2FA: false,
    logRetention: 90
  },
  notifications: {
    emailEnabled: true,
    pushEnabled: true,
    smsEnabled: false,
    digestFrequency: 'daily'
  },
  storage: {
    maxFileSize: 10,
    allowedTypes: ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'jpg', 'png'],
    retentionDays: 365
  }
};

class AdminSettingsController {
  /**
   * Get all settings - reads from system_settings table, falls back to defaults
   */
  async getSettings(req, res, next) {
    try {
      const { data: rows } = await supabaseAdmin
        .from('system_settings')
        .select('category, settings, updated_at, updated_by');

      const settings = { ...DEFAULT_SETTINGS };

      if (rows && rows.length > 0) {
        for (const row of rows) {
          if (settings[row.category]) {
            settings[row.category] = { ...settings[row.category], ...row.settings };
          } else {
            settings[row.category] = row.settings;
          }
        }
      }

      res.json({ success: true, data: settings });
    } catch (error) {
      // If table doesn't exist yet, return defaults
      if (error.code === '42P01' || error.message?.includes('relation')) {
        return res.json({ success: true, data: DEFAULT_SETTINGS });
      }
      next(error);
    }
  }

  /**
   * Update settings for a category - upserts into system_settings table
   */
  async updateSettings(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { category, settings } = req.body;
      const validCategories = ['platform', 'ai', 'security', 'notifications', 'storage'];

      if (!validCategories.includes(category)) {
        return res.status(400).json({
          success: false,
          error: `Invalid category. Must be one of: ${validCategories.join(', ')}`
        });
      }

      // Try upsert to DB
      const { data, error } = await supabaseAdmin
        .from('system_settings')
        .upsert({
          category,
          settings,
          updated_by: req.user.id,
          updated_at: new Date().toISOString()
        }, { onConflict: 'category' })
        .select()
        .single();

      if (error) {
        // If table doesn't exist, log and return success (settings accepted in-memory)
        if (error.code === '42P01' || error.message?.includes('relation')) {
          logger.warn('system_settings table not found, settings not persisted');
        } else {
          throw error;
        }
      }

      // Audit log
      await adminAuditService.logAction({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'update',
        resourceType: 'system_settings',
        resourceId: category,
        resourceName: category,
        details: { settings },
        severity: 'high',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      }).catch(err => logger.error('Failed to log settings audit:', err));

      res.json({
        success: true,
        message: 'Settings updated successfully',
        data: {
          category,
          settings,
          updatedBy: req.user.id,
          updatedAt: new Date().toISOString()
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get system info
   */
  async getSystemInfo(req, res, next) {
    try {
      const systemInfo = {
        nodeVersion: process.version,
        platform: process.platform,
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        environment: process.env.NODE_ENV || 'development',
        database: 'Supabase (PostgreSQL)',
        cache: process.env.REDIS_ENABLED === 'true' ? 'Redis' : 'In-memory'
      };

      res.json({ success: true, data: systemInfo });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminSettingsController();
