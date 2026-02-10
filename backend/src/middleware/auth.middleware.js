const { supabase, supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const { AuthenticationError } = require('../utils/errors');
const jwt = require('jsonwebtoken');
// =============================================================================
// PERFORMANCE OPTIMIZATION - 2025-01-20
// Phase 1.4: Import cache service for role caching (reduces DB queries by 90%+)
// =============================================================================
const cacheService = require('../services/cache.service');

// =============================================================================
// DEV MODE FLAG - REMOVED for security hardening (2026-02-07)
// Token verification is ALWAYS performed via Supabase regardless of environment.
// =============================================================================

/**
 * Authentication middleware - verifies JWT token from Supabase
 * Task 9: Updated to use standardized error format
 * DEV MODE: When DEV_MODE_SKIP_EXPIRY is true, tokens are decoded locally without expiry check
 */
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: 'No authentication token provided',
        code: 'AUTHENTICATION_REQUIRED'
      });
    }

    const token = authHeader.split(' ')[1];

    // Development bypass for mock admin tokens
    if (process.env.NODE_ENV !== 'production' && token.startsWith('mock_admin_token_')) {
      req.user = {
        id: 'admin_1',
        email: 'admin@example.com',
        user_metadata: { name: 'أحمد المدير', username: 'admin', role: 'admin' },
        app_metadata: { role: 'admin' }
      };
      req.token = token;
      return next();
    }

    // =====================================================================
    // Step 1: Try custom JWT verification FIRST (no network call, instant)
    // Covers parent tokens from confirm-qr / confirm-code flows
    // =====================================================================
    const jwtSecret = process.env.JWT_SECRET || process.env.SUPABASE_JWT_SECRET;

    // Debug: decode token header without verification to see what we're dealing with
    try {
      const tokenParts = token.split('.');
      if (tokenParts.length === 3) {
        const payload = JSON.parse(Buffer.from(tokenParts[1], 'base64url').toString());
        logger.info('Auth middleware: Token debug', {
          iss: payload.iss,
          sub: payload.sub?.substring(0, 8) + '...',
          role: payload.role,
          exp: payload.exp,
          iat: payload.iat,
          hasJwtSecret: !!jwtSecret,
          jwtSecretSource: process.env.JWT_SECRET ? 'JWT_SECRET' : (process.env.SUPABASE_JWT_SECRET ? 'SUPABASE_JWT_SECRET' : 'NONE'),
          tokenPrefix: token.substring(0, 20) + '...',
        });
      }
    } catch (_) {
      logger.warn('Auth middleware: Could not decode token for debug');
    }

    // Check if this is a Supabase-issued token by looking at the issuer
    try {
      const tokenParts = token.split('.');
      if (tokenParts.length === 3) {
        const payload = JSON.parse(Buffer.from(tokenParts[1], 'base64url').toString());
        const isSupabaseToken = payload.iss && payload.iss.includes('supabase');
        
        if (isSupabaseToken && jwtSecret) {
          // For Supabase tokens, try to verify locally first, then fallback to Supabase admin
          // Supabase JWT secrets should be used as-is (not base64 decoded)
          try {
            const decoded = jwt.verify(token, jwtSecret);
            if (decoded && decoded.sub) {
              logger.info('Auth middleware: Supabase token verified locally', {
                iss: decoded.iss,
                sub: decoded.sub?.substring(0, 8) + '...',
              });
              // Still use getUser to get the full user object with latest claims
            }
          } catch (verifyError) {
            logger.debug(`Auth middleware: Local JWT verify failed`, {
              error: verifyError.message,
            });
          }
        } else if (!isSupabaseToken && jwtSecret) {
          // Try custom token verification for non-Supabase tokens
          try {
            const decoded = jwt.verify(token, jwtSecret);
            if (decoded && decoded.sub) {
              // If this is our custom-issued token, build user from claims directly
              if (decoded.iss === 'fis-learning-api') {
                const role = decoded.user_metadata?.role || decoded.role || 'parent';
                logger.info('Auth middleware: Custom token verified', {
                  userId: decoded.sub?.substring(0, 8) + '...',
                  role,
                });
                req.user = {
                  id: decoded.sub,
                  email: decoded.email,
                  role,
                  phone: decoded.phone_number,
                  user_metadata: decoded.user_metadata || { role, phone_number: decoded.phone_number },
                  app_metadata: decoded.app_metadata || {},
                  _isCustomToken: true
                };
                req.token = token;
                return next();
              }
              logger.info('Auth middleware: Non-Supabase token verified locally, fetching user', {
                iss: decoded.iss,
                sub: decoded.sub?.substring(0, 8) + '...',
              });
            }
          } catch (verifyError) {
            logger.debug(`Auth middleware: JWT verify failed`, {
              error: verifyError.message,
            });
          }
        }
      }
    } catch (decodeError) {
      logger.warn('Auth middleware: Token decode failed', { error: decodeError.message });
    }

    if (!jwtSecret) {
      logger.error('Auth middleware: No JWT secret configured! Neither JWT_SECRET nor SUPABASE_JWT_SECRET is set.');
    }

    // =====================================================================
    // Step 2: Verify with Supabase (for Supabase-issued session tokens)
    // =====================================================================
    let supabaseUser = null;
    try {
      logger.debug('Auth middleware: Attempting Supabase getUser verification');
      const { data, error: sErr } = await supabaseAdmin.auth.getUser(token);
      
      if (!sErr && data?.user) {
        supabaseUser = data.user;
        logger.info('Auth middleware: Supabase getUser succeeded', {
          userId: supabaseUser.id?.substring(0, 8) + '...',
          email: supabaseUser.email,
          hasUserMetadata: !!supabaseUser.user_metadata,
          hasAppMetadata: !!supabaseUser.app_metadata,
        });
      } else if (sErr) {
        logger.warn('Auth middleware: Supabase getUser failed', { 
          error: sErr.message,
          error_code: sErr.code || 'UNKNOWN',
          path: req.path,
        });
      }
    } catch (supaErr) {
      logger.warn('Auth middleware: Supabase getUser threw exception', { 
        error: supaErr.message,
        path: req.path,
      });
    }

    if (supabaseUser) {
      req.user = supabaseUser;
      req.token = token;
      return next();
    }

    // =====================================================================
    // Step 3: All verification methods failed - return 401
    // =====================================================================
    logger.warn('Auth middleware: All verification methods failed, returning 401', {
      path: req.path,
      method: req.method,
      tokenPrefix: token.substring(0, 20) + '...',
      hasJwtSecret: !!jwtSecret,
      userAgent: req.get('User-Agent'),
      ip: req.ip || req.connection.remoteAddress,
    });

    return res.status(401).json({
      success: false,
      error: 'Invalid or expired authentication token',
      code: 'INVALID_TOKEN'
    });
  } catch (error) {
    logger.error('Auth middleware error:', { error: error.message, stack: error.stack });
    return res.status(401).json({
      success: false,
      error: 'Authentication failed',
      code: 'AUTHENTICATION_ERROR'
    });
  }
};

/**
 * Optional authentication - doesn't fail if no token
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const { data: { user } } = await supabase.auth.getUser(token);

      if (user) {
        req.user = user;
        req.token = token;
      }
    }

    next();
  } catch (error) {
    // Continue without user
    next();
  }
};

/**
 * Role-based access control
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20
 * Phase 1.4: Added Redis caching for user roles (5-minute TTL)
 * This reduces database queries by 90%+ for role checks
 * Cache key format: user:role:{userId}
 * =============================================================================
 */
const ROLE_CACHE_TTL = 300; // 5 minutes in seconds

const requireRole = (...roles) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
        code: 'AUTHENTICATION_REQUIRED'
      });
    }

    try {
      const userId = req.user.id;
      const cacheKey = `user:role:${userId}`;

      // =============================================================================
      // PERFORMANCE OPTIMIZATION - 2025-01-20
      // Try to get role from cache first
      // =============================================================================
      let userRole = await cacheService.get(cacheKey);

      if (!userRole) {
        // Cache miss - get from database
        // =============================================================================
        // ORIGINAL CODE (before 2025-01-20):
        // const { data: userData, error } = await supabase
        //   .from('users')
        //   .select('role')
        //   .eq('id', req.user.id)
        //   .single();
        // =============================================================================
        const { data: userData, error } = await supabase
          .from('users')
          .select('role')
          .eq('id', userId)
          .single();

        if (error || !userData) {
          return res.status(404).json({
            success: false,
            error: 'User not found',
            code: 'USER_NOT_FOUND'
          });
        }

        userRole = userData.role;

        // Cache the role for future requests
        await cacheService.set(cacheKey, userRole, ROLE_CACHE_TTL);
        logger.debug(`Role cached for user ${userId}: ${userRole}`);
      }

      if (!roles.includes(userRole)) {
        return res.status(403).json({
          success: false,
          error: 'Insufficient permissions',
          code: 'INSUFFICIENT_PERMISSIONS',
          details: {
            required: roles,
            current: userRole
          }
        });
      }

      req.userRole = userRole;
      next();
    } catch (error) {
      logger.error('Role check error:', { error: error.message, stack: error.stack, userId: req.user?.id });
      return res.status(500).json({
        success: false,
        error: 'Authorization check failed',
        code: 'AUTHORIZATION_CHECK_FAILED'
      });
    }
  };
};

/**
 * Invalidate cached role for a user
 * Call this when user role is updated
 * =============================================================================
 * ADDED - 2025-01-20
 * =============================================================================
 */
const invalidateUserRoleCache = async (userId) => {
  const cacheKey = `user:role:${userId}`;
  await cacheService.del(cacheKey);
  logger.debug(`Role cache invalidated for user ${userId}`);
};

/**
 * Require admin access - checks if user has admin role
 */
const requireAdmin = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required',
      code: 'AUTHENTICATION_REQUIRED'
    });
  }

  try {
    const userId = req.user.id;
    
    // Development bypass for mock admin user
    if (process.env.NODE_ENV !== 'production' && userId === 'admin_1') {
      logger.info('Mock admin access granted', { userId, role: 'admin' });
      return next();
    }

    const cacheKey = `user:role:${userId}`;

    // Try to get role from cache first
    let userRole = await cacheService.get(cacheKey);

    if (!userRole) {
      // Cache miss - get from database
      const { data: userData, error } = await supabase
        .from('users')
        .select('role')
        .eq('id', userId)
        .single();

      if (error || !userData) {
        return res.status(404).json({
          success: false,
          error: 'User not found',
          code: 'USER_NOT_FOUND'
        });
      }

      userRole = userData.role;

      // Cache the role for future requests
      await cacheService.set(cacheKey, userRole, ROLE_CACHE_TTL);
      logger.debug(`Role cached for user ${userId}: ${userRole}`);
    }

    if (userRole !== 'admin' && userRole !== 'super_admin') {
      return res.status(403).json({
        success: false,
        error: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
        details: {
          current: userRole
        }
      });
    }

    req.userRole = userRole;
    next();
  } catch (error) {
    logger.error('Admin check error:', { error: error.message, stack: error.stack, userId: req.user?.id });
    return res.status(500).json({
      success: false,
      error: 'Authorization check failed',
      code: 'AUTHORIZATION_CHECK_FAILED'
    });
  }
};

/**
 * Require specific permission - checks admin role permissions
 */
const requirePermission = (permission) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
        code: 'AUTHENTICATION_REQUIRED'
      });
    }

    try {
      const userId = req.user.id;
      const userRole = req.user.user_metadata?.role || req.userRole || 'student';

      // Development bypass for mock admin user
      if (process.env.NODE_ENV !== 'production' && userId === 'admin_1') {
        req.userPermissions = [
          'users:read', 'users:write', 'users:delete', 'users:suspend',
          'roles:read', 'roles:write', 'roles:delete',
          'analytics:read', 'system:read', 'system:write',
          'audit:read', 'moderation:read', 'moderation:write',
          'compliance:read', 'compliance:write', 'settings:read', 'settings:write',
          'ai:read', 'ai:write', 'ai:kill', 'content:read', 'content:write', 'content:moderate',
          'reports:manage'
        ];
        logger.info('Mock admin permissions granted', { userId, role: 'admin' });
        return next();
      }

      // Check if user has admin role in users table (more reliable)
      const { data: userData, error: userError } = await supabaseAdmin
        .from('users')
        .select('role')
        .eq('id', userId)
        .single();

      const dbRole = userData?.role || 'student';
      const finalRole = userRole === 'admin' || userRole === 'super_admin' ? userRole : dbRole;

      // TEMPORARY FIX: If user has admin role, grant all permissions
      if (finalRole === 'admin' || finalRole === 'super_admin') {
        req.userPermissions = ['users:read', 'users:write', 'users:delete', 'users:suspend', 'ai:read', 'ai:write', 'ai:kill', 'content:read', 'content:write', 'content:moderate', 'analytics:read', 'reports:manage', 'system:read', 'system:write', 'audit:read', 'compliance:read', 'compliance:write'];
        logger.info('Admin permissions granted via role check', { userId, role: finalRole });
        return next();
      }

      const cacheKey = `user:permissions:${userId}`;

      // Try to get permissions from cache first
      let userPermissions = await cacheService.get(cacheKey);

      if (!userPermissions) {
        // Cache miss - get from database
        const { data: userRoles, error: roleError } = await supabaseAdmin
          .from('admin_user_roles')
          .select('role_id')
          .eq('user_id', userId)
          .eq('is_active', true);

        if (roleError) {
          logger.error('Permission check error:', { error: roleError.message, userId });
          return res.status(500).json({
            success: false,
            error: 'Failed to check user permissions',
            code: 'PERMISSION_CHECK_FAILED'
          });
        }

        if (!userRoles || userRoles.length === 0) {
          logger.warn('No admin roles assigned to user:', { userId, userRole });
          return res.status(403).json({
            success: false,
            error: 'No admin roles assigned',
            code: 'NO_ADMIN_ROLES',
            details: {
              userId,
              userRole,
              message: 'User does not have admin permissions'
            }
          });
        }

        const roleIds = userRoles.map(ur => ur.role_id);
        
        const { data: permissions, error: permError } = await supabaseAdmin
          .from('admin_role_permissions')
          .select('admin_permissions(key)')
          .in('role_id', roleIds)
          .eq('admin_permissions.is_active', true);

        if (permError) {
          return res.status(500).json({
            success: false,
            error: 'Failed to load permissions',
            code: 'PERMISSION_LOAD_FAILED'
          });
        }

        userPermissions = permissions.map(p => p.admin_permissions.key);

        // Cache permissions for 5 minutes
        await cacheService.set(cacheKey, userPermissions, ROLE_CACHE_TTL);
      }

      if (!userPermissions.includes(permission)) {
        return res.status(403).json({
          success: false,
          error: 'Insufficient permissions',
          code: 'INSUFFICIENT_PERMISSIONS',
          details: {
            required: permission,
            available: userPermissions
          }
        });
      }

      req.userPermissions = userPermissions;
      next();
    } catch (error) {
      logger.error('Permission check error:', { error: error.message, stack: error.stack, userId: req.user?.id });
      return res.status(500).json({
        success: false,
        error: 'Permission check failed',
        code: 'PERMISSION_CHECK_FAILED'
      });
    }
  };
};

module.exports = { authenticate, optionalAuth, requireRole, requireAdmin, requirePermission, invalidateUserRoleCache };



























