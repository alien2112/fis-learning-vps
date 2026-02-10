const { validationResult, body, param, query } = require('express-validator');
const adminAuditService = require('../services/adminAudit.service');
const logger = require('../config/logger');

class AdminAuditController {
  /**
   * Get audit logs
   */
  async getLogs(req, res, next) {
    try {
      const filters = {
        page: parseInt(req.query.page) || 1,
        limit: parseInt(req.query.limit) || 50,
        actorId: req.query.actorId,
        action: req.query.action,
        resourceType: req.query.resourceType,
        resourceId: req.query.resourceId,
        severity: req.query.severity,
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo,
        search: req.query.search,
        sortBy: req.query.sortBy || 'created_at',
        sortOrder: req.query.sortOrder || 'desc'
      };

      const result = await adminAuditService.getAuditLogs(filters);
      res.json({ 
        success: true, 
        data: {
          logs: result.logs,
          pagination: result.pagination
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get audit log by ID
   */
  async getLogById(req, res, next) {
    try {
      const { id } = req.params;
      const log = await adminAuditService.getAuditLogById(id);
      res.json({ success: true, data: log });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get audit stats
   */
  async getStats(req, res, next) {
    try {
      const { dateFrom, dateTo } = req.query;

      const stats = await adminAuditService.getAuditStats({
        dateFrom: dateFrom || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
        dateTo: dateTo || new Date().toISOString()
      });

      res.json({ success: true, data: stats });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Export audit logs
   */
  async exportLogs(req, res, next) {
    try {
      const { format, dateFrom, dateTo } = req.query;

      const logs = await adminAuditService.exportLogs({
        format: format || 'csv',
        dateFrom,
        dateTo,
        filters: req.query
      });

      if (format === 'json') {
        res.json({ success: true, data: logs });
      } else {
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="audit_logs.csv"');

        if (logs.length > 0) {
          const headers = Object.keys(logs[0]).join(',');
          const rows = logs.map(l => Object.values(l).map(v => `"${v}"`).join(','));
          res.send([headers, ...rows].join('\n'));
        } else {
          res.send('No data');
        }
      }
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get resource history
   */
  async getResourceHistory(req, res, next) {
    try {
      const { resourceType, resourceId } = req.params;
      const { limit } = req.query;

      const history = await adminAuditService.getResourceHistory(
        resourceType,
        resourceId,
        { limit: parseInt(limit) || 50 }
      );

      res.json({ success: true, data: history });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get admin actions
   */
  async getAdminActions(req, res, next) {
    try {
      const { adminId } = req.params;
      const { page, limit, dateFrom, dateTo } = req.query;

      const result = await adminAuditService.getAdminActions(adminId, {
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 50,
        dateFrom,
        dateTo
      });

      res.json({ success: true, ...result });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminAuditController();
