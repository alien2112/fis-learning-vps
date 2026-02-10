const { validationResult, body, param, query } = require('express-validator');
const adminUserService = require('../services/adminUser.service');
const adminAuditService = require('../services/adminAudit.service');
const logger = require('../config/logger');

class AdminUserController {
  /**
   * Get users list
   */
  async getUsers(req, res, next) {
    try {
      const locale = req.locale || 'en';
      const filters = {
        page: parseInt(req.query.page) || 1,
        limit: parseInt(req.query.limit) || 20,
        role: req.query.role,
        status: req.query.status,
        search: req.query.search,
        school: req.query.school,
        sortBy: req.query.sortBy || 'created_at',
        sortOrder: req.query.sortOrder || 'desc',
        isSuspended: req.query.isSuspended === 'true' ? true : req.query.isSuspended === 'false' ? false : undefined,
        createdAfter: req.query.createdAfter,
        createdBefore: req.query.createdBefore,
        lastActiveAfter: req.query.lastActiveAfter,
        lastActiveBefore: req.query.lastActiveBefore
      };

      const result = await adminUserService.getUsers(filters, locale);
      res.json({ 
        success: true, 
        data: {
          users: result.users,
          pagination: result.pagination
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get user details
   */
  async getUserDetails(req, res, next) {
    try {
      const { id } = req.params;
      const details = await adminUserService.getUserDetails(id);
      res.json({ success: true, data: details });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create user
   */
  async createUser(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const user = await adminUserService.createUser(req.body, req.user.id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'create',
        resourceType: 'user',
        resourceId: user.user.id,
        resourceName: user.user.email,
        details: { role: req.body.role },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.status(201).json({ success: true, data: user });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Suspend user
   */
  async suspendUser(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { id } = req.params;
      const { reason, expiresAt } = req.body;

      const user = await adminUserService.suspendUser(id, reason, req.user.id, expiresAt);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'suspend',
        resourceType: 'user',
        resourceId: id,
        resourceName: user.email,
        details: { reason, expiresAt },
        severity: 'critical',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: user });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Reactivate user
   */
  async reactivateUser(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { id } = req.params;
      const { reason } = req.body;

      const user = await adminUserService.reactivateUser(id, req.user.id, reason);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'reactivate',
        resourceType: 'user',
        resourceId: id,
        resourceName: user.email,
        details: { reason },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: user });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete user (soft)
   */
  async deleteUser(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { id } = req.params;
      const { reason, confirmationEmail } = req.body;

      const user = await adminUserService.getUserDetails(id);
      if (user.user.email !== confirmationEmail) {
        return res.status(400).json({ success: false, error: 'Email confirmation does not match' });
      }

      const deleted = await adminUserService.softDeleteUser(id, req.user.id, reason);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'delete',
        resourceType: 'user',
        resourceId: id,
        resourceName: user.user.email,
        details: { reason, type: 'soft_delete' },
        severity: 'critical',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: deleted });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Hard delete user (GDPR erasure)
   */
  async hardDeleteUser(req, res, next) {
    try {
      const { id } = req.params;

      await adminUserService.hardDeleteUser(id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'hard_delete',
        resourceType: 'user',
        resourceId: id,
        details: { type: 'gdpr_erasure' },
        severity: 'critical',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, message: 'User data permanently deleted' });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Restore deleted user
   */
  async restoreUser(req, res, next) {
    try {
      const { id } = req.params;

      const user = await adminUserService.restoreUser(id, req.user.id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'restore',
        resourceType: 'user',
        resourceId: id,
        resourceName: user.email,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: user });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Bulk action on users
   */
  async bulkAction(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { userIds, action, options } = req.body;

      const results = await adminUserService.bulkAction(userIds, action, req.user.id, options);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'bulk_action',
        resourceType: 'user',
        details: { action, userCount: userIds.length, results },
        severity: 'warning',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: results });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get locked accounts
   */
  async getLockedAccounts(req, res, next) {
    try {
      const accounts = await adminUserService.getLockedAccounts();
      res.json({ success: true, data: accounts });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Unlock account
   */
  async unlockAccount(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { id } = req.params;
      const { reason } = req.body;

      const user = await adminUserService.unlockAccount(id, req.user.id, reason);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'unlock',
        resourceType: 'user',
        resourceId: id,
        resourceName: user.email,
        details: { reason },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: user });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Export users
   */
  async exportUsers(req, res, next) {
    try {
      const filters = {
        role: req.query.role,
        status: req.query.status,
        createdAfter: req.query.createdAfter,
        createdBefore: req.query.createdBefore
      };

      const users = await adminUserService.exportUsers(filters);

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="users_export.csv"');

      // Simple CSV conversion
      if (users.length > 0) {
        const headers = Object.keys(users[0]).join(',');
        const rows = users.map(u => Object.values(u).map(v => `"${v}"`).join(','));
        res.send([headers, ...rows].join('\n'));
      } else {
        res.send('No data');
      }
    } catch (error) {
      next(error);
    }
  }

  /**
   * Bulk import users
   */
  async bulkImport(req, res, next) {
    try {
      const { users } = req.body;

      const results = await adminUserService.bulkImport(users, req.user.id);

      await adminAuditService.logAction({
        actorId: req.user.id,
        action: 'bulk_import',
        resourceType: 'user',
        details: { importedCount: users.length, results },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: results });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminUserController();
