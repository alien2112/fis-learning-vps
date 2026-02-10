const { validationResult, body, param, query } = require('express-validator');
const adminRBACService = require('../services/adminRBAC.service');
const adminAuditService = require('../services/adminAudit.service');
const logger = require('../config/logger');

class AdminRBACController {
  /**
   * Get all roles
   */
  async getRoles(req, res, next) {
    try {
      const roles = await adminRBACService.getRoles();
      res.json({ success: true, data: roles });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get role by ID
   */
  async getRoleById(req, res, next) {
    try {
      const { id } = req.params;
      const role = await adminRBACService.getRoleById(id);
      res.json({ success: true, data: role });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create role
   */
  async createRole(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const role = await adminRBACService.createRole(req.body);

      // Log action
      await adminAuditService.logAction({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'create',
        resourceType: 'admin_role',
        resourceId: role.id,
        resourceName: role.name,
        details: req.body,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.status(201).json({ success: true, data: role });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update role permissions
   */
  async updateRolePermissions(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { id } = req.params;
      const { permissionIds } = req.body;

      await adminRBACService.updateRolePermissions(id, permissionIds);

      // Log action
      await adminAuditService.logAction({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'update',
        resourceType: 'admin_role',
        resourceId: id,
        resourceName: 'permissions',
        details: { permissionIds },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, message: 'Role permissions updated' });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get all permissions
   */
  async getPermissions(req, res, next) {
    try {
      const permissions = await adminRBACService.getPermissions();
      res.json({ success: true, data: permissions });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Assign role to user
   */
  async assignRole(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { userId, roleId, expiresAt } = req.body;

      const assignment = await adminRBACService.assignRoleToUser(
        userId,
        roleId,
        req.user.id,
        expiresAt
      );

      // Log action
      await adminAuditService.logAction({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'assign_role',
        resourceType: 'user',
        resourceId: userId,
        details: { roleId, expiresAt },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, data: assignment });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Remove role from user
   */
  async removeRole(req, res, next) {
    try {
      const { userId, roleId } = req.body;

      await adminRBACService.removeRoleFromUser(userId, roleId);

      // Log action
      await adminAuditService.logAction({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'remove_role',
        resourceType: 'user',
        resourceId: userId,
        details: { roleId },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({ success: true, message: 'Role removed from user' });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get user roles
   */
  async getUserRoles(req, res, next) {
    try {
      const { userId } = req.params;
      const roles = await adminRBACService.getUserRoles(userId);
      res.json({ success: true, data: roles });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Check current user permissions
   */
  async getMyPermissions(req, res, next) {
    try {
      // Development bypass for mock admin user
      if (process.env.NODE_ENV !== 'production' && req.user.id === 'admin_1') {
        return res.json({
          success: true,
          data: {
            level: 100,
            roles: ['super_admin'],
            permissions: [
              'users:read', 'users:write', 'users:delete',
              'roles:read', 'roles:write', 'roles:delete',
              'analytics:read', 'system:read', 'system:write',
              'audit:read', 'moderation:read', 'moderation:write',
              'compliance:read', 'compliance:write', 'settings:read', 'settings:write'
            ]
          }
        });
      }

      const roles = await adminRBACService.getUserRoles(req.user.id);
      const level = await adminRBACService.getUserLevel(req.user.id);

      // Extract all permissions from roles
      const permissions = new Set();
      roles.forEach(role => {
        role.admin_roles?.admin_role_permissions?.forEach(rp => {
          permissions.add(rp.admin_permissions?.key);
        });
      });

      res.json({
        success: true,
        data: {
          level,
          roles: roles.map(r => r.admin_roles?.name),
          permissions: Array.from(permissions)
        }
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminRBACController();
