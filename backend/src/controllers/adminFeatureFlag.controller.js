const { validationResult, body, param } = require('express-validator');
const adminFeatureFlagService = require('../services/adminFeatureFlag.service');
const adminAuditService = require('../services/adminAudit.service');
const { pauseAI, resumeAI, getAIStatus } = require('../middleware/aiStatus.middleware');
const logger = require('../config/logger');

class AdminFeatureFlagController {
  /**
   * Get all feature flags
   */
  async getFlags(req, res, next) {
    try {
      const { scope, isEnabled } = req.query;
      const flags = await adminFeatureFlagService.getFlags({ scope, isEnabled });
      res.json({ success: true, data: flags });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get flag by key
   */
  async getFlagByKey(req, res, next) {
    try {
      const { key } = req.params;
      const { userId, role } = req.query;

      const flag = await adminFeatureFlagService.getFlagValue(key, userId, role);
      res.json({ success: true, data: { key, value: flag } });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Check multiple flags
   */
  async checkFlags(req, res, next) {
    try {
      const { keys } = req.body;
      const { userId, role } = req.query;

      const flags = await adminFeatureFlagService.checkFlags(keys, userId, role);
      res.json({ success: true, data: flags });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create feature flag
   */
  async createFlag(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const flag = await adminFeatureFlagService.createFlag(req.body, req.user.id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'create',
        resourceType: 'feature_flag',
        resourceId: flag.id,
        resourceName: flag.key,
        details: req.body,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.status(201).json({ success: true, data: flag });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update feature flag
   */
  async updateFlag(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { id } = req.params;
      const flag = await adminFeatureFlagService.updateFlag(id, req.body, req.user.id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'update',
        resourceType: 'feature_flag',
        resourceId: id,
        resourceName: flag.key,
        details: req.body,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: flag });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Toggle feature flag
   */
  async toggleFlag(req, res, next) {
    try {
      const { id } = req.params;
      const { isEnabled } = req.body;

      const flag = await adminFeatureFlagService.toggleFlag(id, isEnabled, req.user.id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: isEnabled ? 'enable' : 'disable',
        resourceType: 'feature_flag',
        resourceId: id,
        resourceName: flag.key,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: flag });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete feature flag
   */
  async deleteFlag(req, res, next) {
    try {
      const { id } = req.params;

      await adminFeatureFlagService.deleteFlag(id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'delete',
        resourceType: 'feature_flag',
        resourceId: id,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, message: 'Feature flag deleted' });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Emergency kill switch - disable all AI
   */
  async emergencyKillSwitch(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ 
          success: false, 
          errors: errors.array(),
          message: 'Validation failed'
        });
      }

      const { reason, autoReenableMinutes } = req.body;

      // Use the AI status middleware to pause AI
      const aiStatus = pauseAI(req.user.id, reason, autoReenableMinutes);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'kill_switch',
        resourceType: 'system',
        details: { reason, autoReenableMinutes },
        severity: 'critical',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      logger.warn('AI emergency kill switch activated', {
        userId: req.user.id,
        reason,
        autoReenableMinutes,
        timestamp: new Date().toISOString()
      });

      res.json({ 
        success: true, 
        message: 'AI features have been paused',
        data: aiStatus
      });
    } catch (error) {
      logger.error('Emergency kill switch error:', error);
      next(error);
    }
  }

  /**
   * Resume AI features
   */
  async resumeAIFeatures(req, res, next) {
    try {
      // Use the AI status middleware to resume AI
      const aiStatus = resumeAI(req.user.id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'resume_ai',
        resourceType: 'system',
        details: {},
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      logger.info('AI features resumed', {
        userId: req.user.id,
        timestamp: new Date().toISOString()
      });

      res.json({ 
        success: true, 
        message: 'AI features have been resumed',
        data: aiStatus
      });
    } catch (error) {
      logger.error('Resume AI features error:', error);
      next(error);
    }
  }
}

module.exports = new AdminFeatureFlagController();
