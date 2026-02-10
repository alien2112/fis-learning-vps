const { validationResult, body, param, query } = require('express-validator');
const adminComplianceService = require('../services/adminCompliance.service');
const adminAuditService = require('../services/adminAudit.service');
const logger = require('../config/logger');

class AdminComplianceController {
  /**
   * Create data subject access request
   */
  async createDSAR(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { requestType, userId, notes } = req.body;

      const dsar = await adminComplianceService.createDSAR({
        requestType,
        userId,
        requestedBy: req.user.id,
        notes
      });

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'create_dsar',
        resourceType: 'data_request',
        resourceId: dsar.id,
        details: { requestType, userId },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.status(201).json({ success: true, data: dsar });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get data requests
   */
  async getDataRequests(req, res, next) {
    try {
      const filters = {
        page: parseInt(req.query.page) || 1,
        limit: parseInt(req.query.limit) || 20,
        status: req.query.status,
        requestType: req.query.requestType,
        overdue: req.query.overdue === 'true'
      };

      const result = await adminComplianceService.getDataRequests(filters);
      res.json({ success: true, ...result });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get data request by ID
   */
  async getDataRequestById(req, res, next) {
    try {
      const { id } = req.params;
      const request = await adminComplianceService.getDataRequestById(id);
      res.json({ success: true, data: request });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Process data request
   */
  async processDataRequest(req, res, next) {
    try {
      const { id } = req.params;
      const { userData } = await adminComplianceService.processDataRequest(id, req.user.id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'process_dsar',
        resourceType: 'data_request',
        resourceId: id,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: userData });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Execute erasure
   */
  async executeErasure(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { id } = req.params;
      const { anonymize } = req.body;

      const result = await adminComplianceService.executeErasure(id, req.user.id, { anonymize });

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'execute_erasure',
        resourceType: 'data_request',
        resourceId: id,
        details: { anonymize },
        severity: 'critical',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get retention policies
   */
  async getRetentionPolicies(req, res, next) {
    try {
      const policies = await adminComplianceService.getRetentionPolicies();
      res.json({ success: true, data: policies });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update retention policy
   */
  async updateRetentionPolicy(req, res, next) {
    try {
      const { id } = req.params;
      const policy = await adminComplianceService.updateRetentionPolicy(id, req.body);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'update',
        resourceType: 'retention_policy',
        resourceId: id,
        details: req.body,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: policy });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Run data purge
   */
  async runDataPurge(req, res, next) {
    try {
      const { dryRun = true } = req.body;

      const result = await adminComplianceService.runDataPurge(req.user.id, dryRun);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: dryRun ? 'preview_purge' : 'execute_purge',
        resourceType: 'system',
        details: result,
        severity: dryRun ? 'info' : 'critical',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get consent records
   */
  async getConsentRecords(req, res, next) {
    try {
      const { userId } = req.params;
      const records = await adminComplianceService.getConsentRecords(userId);
      res.json({ success: true, data: records });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Record consent
   */
  async recordConsent(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { userId } = req.params;
      const { consentType, version, isGranted, metadata } = req.body;

      const record = await adminComplianceService.recordConsent({
        userId,
        consentType,
        version,
        isGranted,
        metadata,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.status(201).json({ success: true, data: record });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Revoke consent
   */
  async revokeConsent(req, res, next) {
    try {
      const { id } = req.params;
      const { reason } = req.body;

      const record = await adminComplianceService.revokeConsent(id, reason);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'revoke_consent',
        resourceType: 'consent',
        resourceId: id,
        details: { reason },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: record });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminComplianceController();
