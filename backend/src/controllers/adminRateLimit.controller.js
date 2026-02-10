const { validationResult, body, param, query } = require('express-validator');
const adminRateLimitService = require('../services/adminRateLimit.service');
const adminAuditService = require('../services/adminAudit.service');

class AdminRateLimitController {
  /**
   * Get all rate limit configs
   */
  async getConfigs(req, res, next) {
    try {
      const { scope, isActive } = req.query;
      const configs = await adminRateLimitService.getConfigs({ scope, isActive });
      res.json({ success: true, data: configs });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create rate limit config
   */
  async createConfig(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const config = await adminRateLimitService.createConfig(req.body, req.user.id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'create',
        resourceType: 'rate_limit_config',
        resourceId: config.id,
        details: req.body,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.status(201).json({ success: true, data: config });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update rate limit config
   */
  async updateConfig(req, res, next) {
    try {
      const { id } = req.params;
      const config = await adminRateLimitService.updateConfig(id, req.body, req.user.id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'update',
        resourceType: 'rate_limit_config',
        resourceId: id,
        details: req.body,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: config });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminRateLimitController();
