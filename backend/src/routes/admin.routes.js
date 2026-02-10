const express = require('express');
const multer = require('multer');
const { body, param, query, validationResult } = require('express-validator');
const { authenticate, requireAdmin, requirePermission } = require('../middleware/auth.middleware');
const { createRateLimiter } = require('../middleware/rateLimiter.middleware');
const { localizationMiddleware } = require('../middleware/localization.middleware');

// Services
const storageService = require('../services/storage.service');
const bannerService = require('../services/banner.service');
const logger = require('../config/logger');

// Controllers
const adminRBACController = require('../controllers/adminRBAC.controller');
const adminUserController = require('../controllers/adminUser.controller');
const adminAnalyticsController = require('../controllers/adminAnalytics.controller');
const adminAuditController = require('../controllers/adminAudit.controller');
const adminFeatureFlagController = require('../controllers/adminFeatureFlag.controller');
const adminModerationController = require('../controllers/adminModeration.controller');
const adminComplianceController = require('../controllers/adminCompliance.controller');
const adminRateLimitController = require('../controllers/adminRateLimit.controller');
const adminSettingsController = require('../controllers/adminSettings.controller');
const adminSystemController = require('../controllers/adminSystem.controller');
const bannerController = require('../controllers/banner.controller');

const router = express.Router();

// Configure multer for memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    // Allow only image files
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

// Rate limiters
const adminReadLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many admin requests, please try again later',
  standardHeaders: true,
  legacyHeaders: false,
});

const adminWriteLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50, // limit each IP to 50 requests per windowMs
  message: 'Too many admin write requests, please try again later',
  standardHeaders: true,
  legacyHeaders: false,
});

// ============================================
// Global auth — ALL admin routes require authentication + admin role
// ============================================
router.use(authenticate);
router.use(requireAdmin);

// ============================================
// RBAC - Roles & Permissions
// ============================================
router.get('/rbac/me', localizationMiddleware, adminReadLimiter, adminRBACController.getMyPermissions);
router.get('/rbac/roles', requirePermission('roles:manage'), localizationMiddleware, adminReadLimiter, adminRBACController.getRoles);
router.get('/rbac/roles/:id', requirePermission('roles:manage'), localizationMiddleware, adminReadLimiter, adminRBACController.getRoleById);
router.post('/rbac/roles', requirePermission('roles:manage'), adminWriteLimiter, [
  body('name').notEmpty().isLength({ max: 50 }),
  body('displayName').notEmpty().isLength({ max: 100 }),
  body('level').isInt({ min: 1, max: 100 }),
  body('permissionIds').optional().isArray()
], adminRBACController.createRole);
router.put('/rbac/roles/:id/permissions', requirePermission('roles:manage'), adminWriteLimiter, [
  body('permissionIds').isArray()
], adminRBACController.updateRolePermissions);
router.get('/rbac/permissions', requirePermission('roles:manage'), localizationMiddleware, adminReadLimiter, adminRBACController.getPermissions);
router.post('/rbac/assign', requirePermission('roles:manage'), adminWriteLimiter, [
  body('userId').isUUID(),
  body('roleId').isUUID(),
  body('expiresAt').optional().isISO8601()
], adminRBACController.assignRole);
router.post('/rbac/remove', requirePermission('roles:manage'), adminWriteLimiter, [
  body('userId').isUUID(),
  body('roleId').isUUID()
], adminRBACController.removeRole);
router.get('/rbac/users/:userId/roles', requirePermission('users:read'), localizationMiddleware, adminReadLimiter, adminRBACController.getUserRoles);

// ============================================
// User Management
// ============================================
router.get('/users', requirePermission('users:read'), localizationMiddleware, adminReadLimiter, adminUserController.getUsers);
router.get('/users/locked', requirePermission('users:read'), localizationMiddleware, adminReadLimiter, adminUserController.getLockedAccounts);
router.get('/users/export', requirePermission('users:read'), localizationMiddleware, adminReadLimiter, adminUserController.exportUsers);
router.get('/users/:id', requirePermission('users:read'), localizationMiddleware, adminReadLimiter, adminUserController.getUserDetails);
router.post('/users', requirePermission('users:write'), adminWriteLimiter, [
  body('email').isEmail(),
  body('password').isLength({ min: 8 }),
  body('name').notEmpty(),
  body('role').isIn(['student', 'parent', 'teacher', 'admin'])
], adminUserController.createUser);
router.post('/users/:id/suspend', requirePermission('users:suspend'), adminWriteLimiter, [
  body('reason').notEmpty(),
  body('expiresAt').optional().isISO8601()
], adminUserController.suspendUser);
router.post('/users/:id/reactivate', requirePermission('users:suspend'), adminWriteLimiter, [
  body('reason').notEmpty()
], adminUserController.reactivateUser);
router.delete('/users/:id', requirePermission('users:delete'), adminWriteLimiter, [
  body('reason').notEmpty(),
  body('confirmationEmail').notEmpty()
], adminUserController.deleteUser);
router.delete('/users/:id/hard', requirePermission('users:delete'), adminWriteLimiter, adminUserController.hardDeleteUser);
router.post('/users/:id/restore', requirePermission('users:write'), adminWriteLimiter, adminUserController.restoreUser);
router.post('/users/bulk', requirePermission('users:write'), adminWriteLimiter, [
  body('userIds').isArray(),
  body('action').isIn(['suspend', 'reactivate', 'delete', 'hard_delete', 'change_role']),
  body('options').optional().isObject()
], adminUserController.bulkAction);
router.post('/users/:id/unlock', requirePermission('users:write'), adminWriteLimiter, [
  body('reason').notEmpty()
], adminUserController.unlockAccount);
router.post('/users/import', requirePermission('users:write'), adminWriteLimiter, [
  body('users').isArray()
], adminUserController.bulkImport);

// ============================================
// Analytics & Dashboard
// ============================================
router.get('/analytics/kpi', requirePermission('analytics:read'), localizationMiddleware, adminReadLimiter, adminAnalyticsController.getKPIDashboard);
router.get('/analytics/system-health', requirePermission('system:read'), localizationMiddleware, adminReadLimiter, adminAnalyticsController.getSystemHealth);
router.get('/analytics/engagement', requirePermission('analytics:read'), localizationMiddleware, adminReadLimiter, adminAnalyticsController.getStudentEngagement);
router.get('/analytics/ai', requirePermission('ai:read'), localizationMiddleware, adminReadLimiter, adminAnalyticsController.getAIAnalytics);
router.get('/analytics/learning', requirePermission('analytics:read'), localizationMiddleware, adminReadLimiter, adminAnalyticsController.getLearningOutcomes);
router.get('/analytics/parents', requirePermission('analytics:read'), localizationMiddleware, adminReadLimiter, adminAnalyticsController.getParentMetrics);

// ============================================
// AI Management
// ============================================
router.get('/ai/kpi', requirePermission('ai:read'), adminReadLimiter, adminAnalyticsController.getAIAnalytics);
router.get('/ai/providers', requirePermission('ai:read'), adminReadLimiter, adminAnalyticsController.getAIProviders);
router.get('/ai/costs', requirePermission('ai:read'), adminReadLimiter, adminAnalyticsController.getAICosts);
router.get('/ai/usage-limits', requirePermission('ai:read'), adminReadLimiter, adminRateLimitController.getConfigs);
router.post('/ai/kill-switch', requirePermission('ai:kill'), adminWriteLimiter, [
  body('reason').notEmpty(),
  body('autoReenableMinutes').optional().isInt()
], adminFeatureFlagController.emergencyKillSwitch);
router.post('/ai/resume', requirePermission('ai:kill'), adminWriteLimiter, adminFeatureFlagController.resumeAIFeatures);

// ============================================
// Audit Logs
// ============================================
router.get('/audit-logs', requirePermission('audit:read'), adminReadLimiter, adminAuditController.getLogs);
router.get('/audit-logs/stats', requirePermission('audit:read'), adminReadLimiter, adminAuditController.getStats);
router.get('/audit-logs/export', requirePermission('audit:read'), adminReadLimiter, adminAuditController.exportLogs);
router.get('/audit-logs/resource/:resourceType/:resourceId', requirePermission('audit:read'), adminReadLimiter, adminAuditController.getResourceHistory);
router.get('/audit-logs/admin/:adminId', requirePermission('audit:read'), adminReadLimiter, adminAuditController.getAdminActions);
router.get('/audit-logs/:id', requirePermission('audit:read'), adminReadLimiter, adminAuditController.getLogById);

// ============================================
// Feature Flags
// ============================================
router.get('/feature-flags', requirePermission('system:read'), adminReadLimiter, adminFeatureFlagController.getFlags);
router.post('/feature-flags/check', requirePermission('system:read'), adminReadLimiter, [
  body('keys').isArray()
], adminFeatureFlagController.checkFlags);
router.get('/feature-flags/:key', requirePermission('system:read'), adminReadLimiter, adminFeatureFlagController.getFlagByKey);
router.post('/feature-flags', requirePermission('system:write'), adminWriteLimiter, [
  body('key').notEmpty(),
  body('name').notEmpty(),
  body('scope').isIn(['global', 'role', 'user'])
], adminFeatureFlagController.createFlag);
router.put('/feature-flags/:id', requirePermission('system:write'), adminWriteLimiter, adminFeatureFlagController.updateFlag);
router.patch('/feature-flags/:id/toggle', requirePermission('system:write'), adminWriteLimiter, [
  body('isEnabled').isBoolean()
], adminFeatureFlagController.toggleFlag);
router.delete('/feature-flags/:id', requirePermission('system:write'), adminWriteLimiter, adminFeatureFlagController.deleteFlag);

// ============================================
// Moderation & Safety
// ============================================
router.get('/moderation/queue', requirePermission('content:moderate'), adminReadLimiter, adminModerationController.getQueue);
router.get('/moderation/queue/stats', requirePermission('content:moderate'), adminReadLimiter, adminModerationController.getQueueStats);
router.get('/moderation/queue/:id', requirePermission('content:moderate'), adminReadLimiter, adminModerationController.getItemById);
router.post('/moderation/queue/:id/assign', requirePermission('content:moderate'), adminWriteLimiter, adminModerationController.assignItem);
router.post('/moderation/queue/:id/resolve', requirePermission('content:moderate'), adminWriteLimiter, [
  body('resolution').isIn(['approved', 'rejected', 'warning_suspended', 'suspend_user', 'remove_content', 'escalated']),
  body('notes').notEmpty()
], adminModerationController.resolveItem);
router.post('/moderation/queue/:id/escalate', requirePermission('content:moderate'), adminWriteLimiter, [
  body('level').isInt({ min: 1, max: 4 }),
  body('reason').notEmpty()
], adminModerationController.escalateItem);
router.get('/moderation/rules', requirePermission('content:moderate'), adminReadLimiter, adminModerationController.getRules);
router.post('/moderation/rules', requirePermission('content:moderate'), adminWriteLimiter, [
  body('name').notEmpty(),
  body('ruleType').isIn(['keyword', 'pattern', 'ai_classification', 'anomaly']),
  body('target').isIn(['chat_prompt', 'chat_response', 'quiz_content', 'user_upload']),
  body('conditions').isObject(),
  body('severity').isIn(['low', 'medium', 'high', 'critical'])
], adminModerationController.createRule);
router.put('/moderation/rules/:id', requirePermission('content:moderate'), adminWriteLimiter, adminModerationController.updateRule);
router.patch('/moderation/rules/:id/toggle', requirePermission('content:moderate'), adminWriteLimiter, [
  body('isActive').isBoolean()
], adminModerationController.toggleRule);
router.delete('/moderation/rules/:id', requirePermission('content:moderate'), adminWriteLimiter, adminModerationController.deleteRule);
router.post('/moderation/detect', requirePermission('content:moderate'), adminWriteLimiter, [
  body('contentType').notEmpty(),
  body('contentId').isUUID()
], adminModerationController.runDetection);
router.get('/moderation/users/:userId/history', requirePermission('content:moderate'), adminReadLimiter, adminModerationController.getUserHistory);

// ============================================
// Compliance & Data
// ============================================
router.get('/compliance/data-requests', requirePermission('compliance:read'), adminReadLimiter, adminComplianceController.getDataRequests);
router.post('/compliance/data-requests', requirePermission('compliance:write'), adminWriteLimiter, [
  body('requestType').isIn(['access', 'erasure', 'portability']),
  body('userId').isUUID(),
  body('notes').optional()
], adminComplianceController.createDSAR);
router.get('/compliance/data-requests/:id', requirePermission('compliance:read'), adminReadLimiter, adminComplianceController.getDataRequestById);
router.post('/compliance/data-requests/:id/process', requirePermission('compliance:write'), adminWriteLimiter, adminComplianceController.processDataRequest);
router.post('/compliance/data-requests/:id/erasure', requirePermission('compliance:write'), adminWriteLimiter, [
  body('anonymize').optional().isBoolean()
], adminComplianceController.executeErasure);
router.get('/compliance/retention', requirePermission('compliance:read'), adminReadLimiter, adminComplianceController.getRetentionPolicies);
router.put('/compliance/retention/:id', requirePermission('compliance:admin'), adminWriteLimiter, adminComplianceController.updateRetentionPolicy);
router.post('/compliance/purge', requirePermission('compliance:admin'), adminWriteLimiter, [
  body('dryRun').optional().isBoolean()
], adminComplianceController.runDataPurge);
router.get('/compliance/users/:userId/consent', requirePermission('compliance:read'), adminReadLimiter, adminComplianceController.getConsentRecords);
router.post('/compliance/users/:userId/consent', requirePermission('compliance:write'), adminWriteLimiter, [
  body('consentType').notEmpty(),
  body('version').notEmpty(),
  body('isGranted').isBoolean()
], adminComplianceController.recordConsent);
router.post('/compliance/consent/:id/revoke', requirePermission('compliance:write'), adminWriteLimiter, [
  body('reason').notEmpty()
], adminComplianceController.revokeConsent);

// ============================================
// Rate Limit Configuration
// ============================================
router.get('/rate-limits', requirePermission('system:read'), adminReadLimiter, adminRateLimitController.getConfigs);
router.post('/rate-limits', requirePermission('system:write'), adminWriteLimiter, [
  body('name').notEmpty(),
  body('scope').isIn(['global', 'role', 'user', 'ip']),
  body('limitType').notEmpty(),
  body('maxValue').isInt({ min: 1 })
], adminRateLimitController.createConfig);
router.put('/rate-limits/:id', requirePermission('system:write'), adminWriteLimiter, adminRateLimitController.updateConfig);

// ============================================
// System Monitoring
// ============================================
router.get('/system/services', requirePermission('system:read'), adminReadLimiter, adminSystemController.getServiceStatus);
router.get('/system/errors', requirePermission('system:read'), adminReadLimiter, adminSystemController.getSystemErrors);
router.get('/system/incidents', requirePermission('system:read'), adminReadLimiter, adminSystemController.getSystemIncidents);

// ============================================
// Notifications (admin view)
// ============================================
router.get('/notifications', adminReadLimiter, adminSystemController.getAdminNotifications);

// ============================================
// Reports
// ============================================
router.get('/reports', requirePermission('analytics:read'), adminReadLimiter, adminSystemController.getReportTemplates);
router.post('/reports/:reportId/generate', requirePermission('analytics:read'), adminWriteLimiter, adminSystemController.generateReport);

// ============================================
// Content Management
// ============================================
router.get('/content', requirePermission('content:moderate'), adminReadLimiter, adminSystemController.getContent);

// ============================================
// Settings & Configuration
// ============================================
router.get('/settings', requirePermission('system:read'), adminReadLimiter, adminSettingsController.getSettings);
router.put('/settings', requirePermission('system:write'), adminWriteLimiter, [
  body('category').notEmpty(),
  body('settings').isObject()
], adminSettingsController.updateSettings);
router.get('/settings/system-info', requirePermission('system:read'), adminReadLimiter, adminSettingsController.getSystemInfo);

// ============================================
// Banner Management
// ============================================
router.get('/banners', requirePermission('banners:read'), adminReadLimiter, bannerController.getBanners);
router.post('/banners', requirePermission('banners:create'), adminWriteLimiter, bannerController.createBanner);
router.put('/banners/:id', requirePermission('banners:update'), adminWriteLimiter, bannerController.updateBanner);
router.delete('/banners/:id', requirePermission('banners:delete'), adminWriteLimiter, bannerController.deleteBanner);

// Banner Upload Routes
router.post('/banners/upload-only', requirePermission('banners:create'), adminWriteLimiter, upload.single('image'), async (req, res, next) => {
  try {
    console.log('🔥 DEBUG: Admin upload route hit!');
    console.log('🔥 DEBUG: req.file:', req.file);
    console.log('🔥 DEBUG: req.user:', req.user);
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Image file is required'
      });
    }

    console.log('🔥 DEBUG: Uploading banner image...');
    // Upload image to banner storage
    const uploadResult = await storageService.uploadBanner(
      req.user.id,
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );

    console.log('🔥 DEBUG: Upload result:', uploadResult);

    res.json({
      success: true,
      message: 'Banner image uploaded successfully',
      data: uploadResult
    });
  } catch (error) {
    console.error('🔥 DEBUG: Banner upload error:', error);
    logger.error('Banner upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Upload failed: ' + error.message
    });
  }
});

router.post('/banners/upload', requirePermission('banners:create'), adminWriteLimiter, upload.single('image'), [
  body('title').notEmpty().withMessage('Title is required'),
  body('description').optional().isString(),
  body('action_url').optional().isString(),
  body('action_type').optional().isIn(['none', 'url', 'screen', 'course']),
  body('target_role').optional().isIn(['all', 'student', 'teacher', 'admin']),
  body('is_active').optional().isBoolean(),
  body('display_order').optional().isInt({ min: 0 })
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Image file is required'
      });
    }

    // Upload image first
    const uploadResult = await storageService.uploadBanner(
      req.user.id,
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );

    // Create banner with image URL
    const bannerData = {
      ...req.body,
      image_url: uploadResult.url,
      image_path: uploadResult.path
    };

    const banner = await bannerService.createBanner(req.user.id, bannerData);

    res.status(201).json({
      success: true,
      message: 'Banner created successfully with image',
      data: banner
    });
  } catch (error) {
    logger.error('Banner upload with data error:', error);
    next(error);
  }
});

module.exports = router;
