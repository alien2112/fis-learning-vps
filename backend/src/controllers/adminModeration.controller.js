const { validationResult, body, param, query } = require('express-validator');
const adminModerationService = require('../services/adminModeration.service');
const adminAuditService = require('../services/adminAudit.service');
const logger = require('../config/logger');

class AdminModerationController {
  /**
   * Get moderation queue
   */
  async getQueue(req, res, next) {
    try {
      const filters = {
        page: parseInt(req.query.page) || 1,
        limit: parseInt(req.query.limit) || 20,
        status: req.query.status || 'pending',
        severity: req.query.severity,
        contentType: req.query.contentType,
        assignedTo: req.query.assignedTo,
        search: req.query.search
      };

      const result = await adminModerationService.getQueue(filters);
      res.json({ success: true, ...result });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get queue statistics
   */
  async getQueueStats(req, res, next) {
    try {
      const stats = await adminModerationService.getQueueStats();
      res.json({ success: true, data: stats });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get moderation item by ID
   */
  async getItemById(req, res, next) {
    try {
      const { id } = req.params;
      const item = await adminModerationService.getItemById(id);
      res.json({ success: true, data: item });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Assign item to admin
   */
  async assignItem(req, res, next) {
    try {
      const { id } = req.params;
      const item = await adminModerationService.assignItem(id, req.user.id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'assign',
        resourceType: 'moderation_item',
        resourceId: id,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: item });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Resolve moderation item
   */
  async resolveItem(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { id } = req.params;
      const { resolution, notes, actionData } = req.body;

      const item = await adminModerationService.resolveItem(
        id,
        resolution,
        notes,
        req.user.id,
        actionData
      );

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'resolve',
        resourceType: 'moderation_item',
        resourceId: id,
        details: { resolution, notes },
        severity: resolution === 'suspend_user' ? 'critical' : 'warning',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: item });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Escalate item
   */
  async escalateItem(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { id } = req.params;
      const { level, reason } = req.body;

      const item = await adminModerationService.escalateItem(
        id,
        level,
        reason,
        req.user.id
      );

      res.json({ success: true, data: item });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get detection rules
   */
  async getRules(req, res, next) {
    try {
      const { isActive } = req.query;
      const rules = await adminModerationService.getDetectionRules({ isActive });
      res.json({ success: true, data: rules });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create detection rule
   */
  async createRule(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const rule = await adminModerationService.createRule(req.body, req.user.id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'create',
        resourceType: 'detection_rule',
        resourceId: rule.id,
        resourceName: rule.name,
        details: req.body,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.status(201).json({ success: true, data: rule });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update detection rule
   */
  async updateRule(req, res, next) {
    try {
      const { id } = req.params;
      const rule = await adminModerationService.updateRule(id, req.body);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'update',
        resourceType: 'detection_rule',
        resourceId: id,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: rule });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Toggle detection rule
   */
  async toggleRule(req, res, next) {
    try {
      const { id } = req.params;
      const { isActive } = req.body;

      const rule = await adminModerationService.toggleRule(id, isActive);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: isActive ? 'enable' : 'disable',
        resourceType: 'detection_rule',
        resourceId: id,
        resourceName: rule.name,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: rule });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete detection rule
   */
  async deleteRule(req, res, next) {
    try {
      const { id } = req.params;
      await adminModerationService.deleteRule(id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'delete',
        resourceType: 'detection_rule',
        resourceId: id,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, message: 'Rule deleted' });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Run manual detection
   */
  async runDetection(req, res, next) {
    try {
      const { contentType, contentId } = req.body;
      const result = await adminModerationService.runDetection(contentType, contentId);
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get user moderation history
   */
  async getUserHistory(req, res, next) {
    try {
      const { userId } = req.params;
      const { limit } = req.query;

      const history = await adminModerationService.getUserHistory(userId, {
        limit: parseInt(limit) || 50
      });

      res.json({ success: true, data: history });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminModerationController();
