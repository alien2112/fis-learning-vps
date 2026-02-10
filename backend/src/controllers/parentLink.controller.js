const parentLinkService = require('../services/parentLink.service');
const auditLogService = require('../services/auditLog.service');
const authService = require('../services/auth.service');
const bannerService = require('../services/banner.service');
const { validationResult } = require('express-validator');
const logger = require('../config/logger');
const { supabaseAdmin } = require('../config/supabase');

/**
 * Parent-Student Link Controller
 * Handles HTTP requests for parent-student linking functionality
 */
class ParentLinkController {
  constructor() {
    // Bind all methods to this instance to preserve 'this' context when used in routes
    this.requestLink = this.requestLink.bind(this);
    this.getPendingRequests = this.getPendingRequests.bind(this);
    this.confirmInApp = this.confirmInApp.bind(this);
    this.rejectRequest = this.rejectRequest.bind(this);
    this.generateQr = this.generateQr.bind(this);
    this.confirmCode = this.confirmCode.bind(this);
    this.confirmQr = this.confirmQr.bind(this);
    this.getLinkedChildren = this.getLinkedChildren.bind(this);
    this.setActiveChild = this.setActiveChild.bind(this);
    this.revokeLink = this.revokeLink.bind(this);
    this.getAuditLogs = this.getAuditLogs.bind(this);
    this.getPreferences = this.getPreferences.bind(this);
    this.updatePreferences = this.updatePreferences.bind(this);
    this.getMyLinks = this.getMyLinks.bind(this);
    this.getChildDashboard = this.getChildDashboard.bind(this);
    this.getChildProgress = this.getChildProgress.bind(this);
    this.getChildQuizHistory = this.getChildQuizHistory.bind(this);
    this.getChildActivity = this.getChildActivity.bind(this);
    this.getChildGamificationStats = this.getChildGamificationStats.bind(this);
    this.getParentHome = this.getParentHome.bind(this);
    this.getChildReports = this.getChildReports.bind(this);
    this.getChildSchedule = this.getChildSchedule.bind(this);
    this.getChildUpcomingExams = this.getChildUpcomingExams.bind(this);
    this.getChildExamHistory = this.getChildExamHistory.bind(this);
    this.getParentNotifications = this.getParentNotifications.bind(this);
    this.getParentSettings = this.getParentSettings.bind(this);
    this.getChildSummary = this.getChildSummary.bind(this);
    this.getChildrenOverview = this.getChildrenOverview.bind(this);
  }
  // =====================================================
  // HELPER METHODS
  // =====================================================

  /**
   * Get user role from request object (set by auth middleware)
   * Falls back to database lookup only if not available on request
   * @param {object} req - Express request object
   * @returns {Promise<string|null>} User role or null if not found
   */
  async _getUserRole(req) {
    // Prefer role computed by `requireRole` middleware when used.
    // Note: Supabase Auth user objects also have a `role` field ("authenticated"/"anon"),
    // which is NOT the application role ("student"/"parent"/"admin"). Do not use it here.
    if (req.userRole) {
      return req.userRole;
    }

    // Some auth setups may embed the app role in metadata.
    const metaRole = req.user?.user_metadata?.role || req.user?.app_metadata?.role;
    if (metaRole) {
      return metaRole;
    }

    // Fallback: fetch from database (should rarely happen)
    const userId = req.user?.id;
    if (!userId) {
      return null;
    }

    const { data: user, error } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('id', userId)
      .single();

    if (error || !user) {
      logger.warn('Failed to fetch user role from database', { userId, error: error?.message });
      return null;
    }

    return user.role;
  }

  /**
   * Verify user has required role using request object
   * Uses role from auth middleware to avoid redundant DB queries
   * @param {object} req - Express request object
   * @param {string|string[]} requiredRoles - Required role(s)
   * @returns {Promise<{valid: boolean, role: string|null}>}
   */
  async _verifyRole(req, requiredRoles) {
    const role = await this._getUserRole(req);
    const roles = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];
    return {
      valid: role && roles.includes(role),
      role
    };
  }

  /**
   * Standardized success response
   * @param {object} res - Express response
   * @param {object} data - Response data
   * @param {number} statusCode - HTTP status code (default 200)
   */
  _success(res, data, statusCode = 200) {
    return res.status(statusCode).json({
      success: true,
      data
    });
  }

  /**
   * Standardized error response
   * @param {object} res - Express response
   * @param {string} code - Error code
   * @param {string} message - Error message
   * @param {number} statusCode - HTTP status code
   */
  _error(res, code, message, statusCode = 400) {
    return res.status(statusCode).json({
      success: false,
      error: { code, message }
    });
  }

  /**
   * Validation error response
   * @param {object} res - Express response
   * @param {array} errors - Validation errors array
   */
  _validationError(res, errors) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: errors.array()
      }
    });
  }

  // =====================================================
  // LINK REQUEST METHODS
  // =====================================================

  /**
   * POST /parents/request-link
   * Create a new parent-student link request
   * @access Private (Parent)
   */
  async requestLink(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const { student_phone, message } = req.body;
      const parentUserId = req.user.id;
      const ipAddress = req.ip || req.connection.remoteAddress;
      const userAgent = req.get('user-agent');

      // Verify user is a parent
      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can create link requests', 403);
      }

      const result = await parentLinkService.createLinkRequest({
        parentUserId,
        studentPhone: student_phone,
        requestMessage: message,
        ipAddress,
        userAgent
      });

      this._success(res, {
        message: 'Link request created. Student must approve in their app.',
        request: result.request
      }, 201);
    } catch (error) {
      logger.error('Error in requestLink:', error);
      next(error);
    }
  }

  /**
   * GET /parents/link-requests
   * Get pending link requests for student
   * @access Private (Student)
   */
  async getPendingRequests(req, res, next) {
    try {
      const studentUserId = req.user.id;

      // Verify user is a student
      const { valid } = await this._verifyRole(req, 'student');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only students can view link requests', 403);
      }

      const requests = await parentLinkService.getStudentPendingRequests(studentUserId);

      this._success(res, {
        requests,
        count: requests.length
      });
    } catch (error) {
      logger.error('Error in getPendingRequests:', error);
      next(error);
    }
  }

  /**
   * POST /parents/confirm-inapp
   * Student approves link request in-app
   * @access Private (Student)
   */
  async confirmInApp(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const { request_id } = req.body;
      const studentUserId = req.user.id;

      // Verify user is a student
      const { valid } = await this._verifyRole(req, 'student');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only students can approve link requests', 403);
      }

      const link = await parentLinkService.approveRequest({
        requestId: request_id,
        studentUserId
      });

      this._success(res, {
        link: {
          link_id: link.link_id,
          parent_user_id: link.parent_user_id,
          student_user_id: link.student_user_id,
          is_active: link.is_active,
          created_at: link.created_at,
          linked_via: link.linked_via
        }
      }, 201);
    } catch (error) {
      logger.error('Error in confirmInApp:', error);
      next(error);
    }
  }

  /**
   * POST /parents/reject-request
   * Student rejects link request
   * @access Private (Student)
   */
  async rejectRequest(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const { request_id, reason } = req.body;
      const studentUserId = req.user.id;

      // Verify user is a student
      const { valid } = await this._verifyRole(req, 'student');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only students can reject link requests', 403);
      }

      const request = await parentLinkService.rejectRequest({
        requestId: request_id,
        studentUserId,
        reason
      });

      this._success(res, {
        request: {
          request_id: request.request_id,
          status: request.status,
          rejected_at: request.rejected_at
        }
      });
    } catch (error) {
      logger.error('Error in rejectRequest:', error);
      next(error);
    }
  }

  /**
   * POST /parents/qr/generate
   * Student generates QR payload for parent linking
   * @access Private (Student)
   */
  async generateQr(req, res, next) {
    try {
      const studentUserId = req.user.id;
      const ipAddress = req.ip || req.connection.remoteAddress;
      const userAgent = req.get('user-agent');

      // Verify user is a student
      const { valid } = await this._verifyRole(req, 'student');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only students can generate QR codes', 403);
      }

      const result = await parentLinkService.generateStudentQrLink({
        studentUserId,
        ipAddress,
        userAgent
      });

      this._success(res, {
        qr_data: result.qr_data,
        link_code: result.link_code,  // 6-character alphanumeric code for manual entry
        expires_in_minutes: result.expires_in_minutes,
        message: 'QR code generated. Parent can scan the QR or enter the 6-character code manually.'
      }, 201);
    } catch (error) {
      logger.error('Error in generateQr:', error);
      next(error);
    }
  }

  /**
   * POST /parents/confirm-code
   * Parent confirms link by entering 6-character code manually
   * Alternative to QR scanning for easier manual entry
   * @access Public
   */
  async confirmCode(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const { link_code, student_phone, parent_phone } = req.body;
      const ipAddress = req.ip || req.connection.remoteAddress;
      const userAgent = req.get('user-agent');

      // Find or create parent user
      const parentUser = await parentLinkService.findOrCreateParentByPhone(parent_phone);
      const parentUserId = parentUser.id;

      const link = await parentLinkService.confirmLinkWithCode({
        parentUserId,
        linkCode: link_code,
        studentPhone: student_phone,
        ipAddress,
        userAgent
      });

      // Generate proper JWT token for auto-login
      const tokenData = authService.generateTokenForUser(parentUserId, {
        role: 'parent',
        phone_number: parentUser.phone_number
      });

      // Get student info for response
      const { data: student } = await supabaseAdmin
        .from('users')
        .select('id, name, email')
        .eq('id', link.student_user_id)
        .single();

      this._success(res, {
        message: 'Successfully linked to student',
        token: tokenData.access_token,
        token_type: tokenData.token_type,
        expires_in: tokenData.expires_in,
        user: {
          id: parentUser.id,
          role: 'parent',
          phone_number: parentUser.phone_number
        },
        link: {
          link_id: link.link_id,
          parent_user_id: link.parent_user_id,
          student_user_id: link.student_user_id,
          is_active: link.is_active,
          created_at: link.created_at,
          linked_via: link.linked_via
        },
        student: {
          id: student?.id,
          name: student?.name
        }
      }, 201);
    } catch (error) {
      logger.error('Error in confirmCode:', error);

      // Handle specific error messages
      if (error.message.includes('Invalid link code') ||
        error.message.includes('expired') ||
        error.message.includes('already used')) {
        return this._error(res, 'INVALID_CODE', error.message, 400);
      }
      if (error.message.includes('Cannot link to yourself')) {
        return this._error(res, 'SELF_LINK_NOT_ALLOWED', error.message, 400);
      }
      if (error.message.includes('Link already exists')) {
        return this._error(res, 'LINK_EXISTS', error.message, 409);
      }

      if (error.message.includes('Link code does not match')) {
        return this._error(res, 'PHONE_MISMATCH', error.message, 400);
      }

      next(error);
    }
  }


  /**
   * POST /parents/confirm-qr
   * Parent confirms link by submitting scanned QR payload
   * @access Public (Auto Login/Register - finds or creates parent by phone)
   */
  async confirmQr(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      if (!req.body || Object.keys(req.body).length === 0) {
        return this._error(res, 'INVALID_REQUEST', 'Request body is empty. Please ensure QR data and phone number are sent with Content-Type: application/json', 400);
      }

      const { qr_data, parent_phone } = req.body;
      const ipAddress = req.ip || req.connection.remoteAddress;
      const userAgent = req.get('user-agent');

      if (!qr_data || typeof qr_data !== 'string') {
        return this._error(res, 'INVALID_QR', 'QR data is required', 400);
      }

      // Find or create parent user by phone number
      const parentUser = await parentLinkService.findOrCreateParentByPhone(parent_phone);
      const parentUserId = parentUser.id;

      // Determine if this is a full QR token or a short manual link code
      const trimmedQrData = qr_data.trim();
      const isFullQrToken = trimmedQrData.startsWith('FISLINK:v1:') && trimmedQrData.length > 17;
      const isShortCode = trimmedQrData.length <= 6 && /^[A-Z0-9]+$/i.test(trimmedQrData);

      logger.info('confirmQr: QR data analysis', {
        qrDataLength: trimmedQrData.length,
        isFullQrToken,
        isShortCode,
        prefix: trimmedQrData.substring(0, Math.min(15, trimmedQrData.length)),
      });

      // Build lookup strategies — primary + fallback
      const lookupStrategies = [];

      if (isFullQrToken) {
        const qrToken = trimmedQrData.slice('FISLINK:v1:'.length);
        // Primary: look up by token_hash (correct for full QR tokens)
        lookupStrategies.push({
          column: 'token_hash',
          hash: parentLinkService.hashQrToken(qrToken),
          desc: 'full QR token → token_hash',
        });
        // Fallback: also try as link_code_hash (in case QR encoded just the 6-char code with prefix)
        if (qrToken.length === 6 && /^[A-Z0-9]+$/i.test(qrToken)) {
          lookupStrategies.push({
            column: 'link_code_hash',
            hash: parentLinkService.hashLinkCode(qrToken.toUpperCase()),
            desc: 'fallback 6-char code → link_code_hash',
          });
        }
      } else if (isShortCode) {
        // Primary: look up by link_code_hash (correct for manual codes)
        lookupStrategies.push({
          column: 'link_code_hash',
          hash: parentLinkService.hashLinkCode(trimmedQrData.toUpperCase()),
          desc: 'short code → link_code_hash',
        });
      } else {
        // Try to parse as QR data (may have different prefix format)
        const parsed = parentLinkService.parseQrData(trimmedQrData);
        if (parsed && parsed.length > 6) {
          lookupStrategies.push({
            column: 'token_hash',
            hash: parentLinkService.hashQrToken(parsed),
            desc: 'parsed QR token → token_hash',
          });
        } else if (parsed && parsed.length >= 4 && parsed.length <= 6 && /^[A-Z0-9]+$/i.test(parsed)) {
          lookupStrategies.push({
            column: 'link_code_hash',
            hash: parentLinkService.hashLinkCode(parsed.toUpperCase()),
            desc: 'parsed short code → link_code_hash',
          });
        }
      }

      if (lookupStrategies.length === 0) {
        return this._error(res, 'INVALID_QR_FORMAT', 'Could not extract link code from QR data', 400);
      }

      // Try each lookup strategy until one succeeds
      let qrTokenData = null;
      let tokenError = null;

      for (const strategy of lookupStrategies) {
        logger.info(`confirmQr: Trying lookup strategy: ${strategy.desc}`, {
          column: strategy.column,
          hashPrefix: strategy.hash.substring(0, 12) + '...',
        });

        const { data: tokenData, error: tErr } = await supabaseAdmin
          .from('student_link_qr_tokens')
          .update({
            used_at: new Date().toISOString(),
            used_by_parent_user_id: parentUserId,
            used_ip_address: ipAddress,
            used_user_agent: userAgent,
          })
          .eq(strategy.column, strategy.hash)
          .is('used_at', null)
          .gt('expires_at', new Date().toISOString())
          .select()
          .single();

        if (!tErr && tokenData) {
          logger.info(`confirmQr: Token found via ${strategy.desc}`, { tokenId: tokenData.token_id });
          qrTokenData = tokenData;
          tokenError = null;
          break;
        }

        logger.warn(`confirmQr: Strategy ${strategy.desc} failed`, {
          error: tErr?.message || 'no matching row',
        });
        tokenError = tErr;
      }

      if (tokenError || !qrTokenData) {
        // Token not found, expired, or already used — check if link already exists
        // Try all strategies to find any matching token (including used/expired ones)
        let anyToken = null;
        for (const strategy of lookupStrategies) {
          const { data } = await supabaseAdmin
            .from('student_link_qr_tokens')
            .select('student_user_id, used_at, expires_at')
            .eq(strategy.column, strategy.hash)
            .single();
          if (data) {
            anyToken = data;
            break;
          }
        }

        if (anyToken) {
          // Token exists — check if already linked
          const { data: existingLink } = await supabaseAdmin
            .from('parent_links')
            .select('*')
            .eq('parent_user_id', parentUserId)
            .eq('student_user_id', anyToken.student_user_id)
            .is('revoked_at', null)
            .single();

          if (existingLink) {
            // Already linked — return existing link info
            const [{ data: studentProfile }, { data: studentGrade }, { count: existingChildrenCount }] = await Promise.all([
              supabaseAdmin.from('users').select('id, name, email, avatar_url').eq('id', anyToken.student_user_id).single(),
              supabaseAdmin.from('user_profiles').select('grade_level, school_name').eq('user_id', anyToken.student_user_id).single(),
              supabaseAdmin.from('parent_links').select('*', { count: 'exact', head: true }).eq('parent_user_id', parentUserId).eq('is_active', true).is('revoked_at', null),
            ]);

            const jwtTokenData = authService.generateTokenForUser(parentUserId, {
              role: 'parent',
              phone_number: parentUser.phone_number
            });

            return this._success(res, {
              message: 'Already linked to student. Logged in successfully.',
              token: jwtTokenData.access_token,
              token_type: jwtTokenData.token_type,
              expires_in: jwtTokenData.expires_in,
              user: { id: parentUser.id, role: 'parent', phone_number: parentUser.phone_number },
              link_id: existingLink.link_id,
              child_number: existingChildrenCount || 0,
              is_active_child: existingLink.is_active_child,
              already_linked: true,
              student: {
                id: anyToken.student_user_id,
                name: studentProfile?.name || 'Student',
                email: studentProfile?.email || null,
                avatar_url: studentProfile?.avatar_url || null,
                grade: studentGrade?.grade_level
                  ? `${studentGrade.grade_level}${studentGrade.school_name ? ' - ' + studentGrade.school_name : ''}`
                  : null,
              },
              permissions: {
                can_view_progress: existingLink.can_view_progress,
                can_view_quizzes: existingLink.can_view_quizzes,
                can_view_study_plans: existingLink.can_view_study_plans,
                can_view_gamification: existingLink.can_view_gamification,
              },
            });
          }
        }

        return this._error(res, 'INVALID_QR', 'Invalid or expired QR code', 400);
      }

      const studentId = qrTokenData.student_user_id;

      // Check if parent is trying to link to themselves
      if (parentUserId === studentId) {
        // Rollback token usage
        await supabaseAdmin.from('student_link_qr_tokens')
          .update({ used_at: null, used_by_parent_user_id: null, used_ip_address: null, used_user_agent: null })
          .eq('token_id', qrTokenData.token_id);
        return this._error(res, 'SELF_LINK', 'Cannot link to your own account', 400);
      }

      // Check if link already exists
      const { data: existingLink } = await supabaseAdmin
        .from('parent_links')
        .select('*')
        .eq('parent_user_id', parentUserId)
        .eq('student_user_id', studentId)
        .is('revoked_at', null)
        .single();

      if (existingLink) {
        const [{ data: studentProfile }, { data: studentGrade }, { count: existingChildrenCount }] = await Promise.all([
          supabaseAdmin.from('users').select('id, name, email, avatar_url').eq('id', studentId).single(),
          supabaseAdmin.from('user_profiles').select('grade_level, school_name').eq('user_id', studentId).single(),
          supabaseAdmin.from('parent_links').select('*', { count: 'exact', head: true }).eq('parent_user_id', parentUserId).eq('is_active', true).is('revoked_at', null),
        ]);

        const jwtTokenData = authService.generateTokenForUser(parentUserId, {
          role: 'parent',
          phone_number: parentUser.phone_number
        });

        return this._success(res, {
          message: 'Already linked to student. Logged in successfully.',
          token: jwtTokenData.access_token,
          token_type: jwtTokenData.token_type,
          expires_in: jwtTokenData.expires_in,
          user: { id: parentUser.id, role: 'parent', phone_number: parentUser.phone_number },
          link_id: existingLink.link_id,
          child_number: existingChildrenCount || 0,
          is_active_child: existingLink.is_active_child,
          already_linked: true,
          student: {
            id: studentId,
            name: studentProfile?.name || 'Student',
            email: studentProfile?.email || null,
            avatar_url: studentProfile?.avatar_url || null,
            grade: studentGrade?.grade_level
              ? `${studentGrade.grade_level}${studentGrade.school_name ? ' - ' + studentGrade.school_name : ''}`
              : null,
          },
          permissions: {
            can_view_progress: existingLink.can_view_progress,
            can_view_quizzes: existingLink.can_view_quizzes,
            can_view_study_plans: existingLink.can_view_study_plans,
            can_view_gamification: existingLink.can_view_gamification,
          },
        });
      }

      // Get the next child number for this parent (count active links + 1)
      const { count: existingChildrenCount } = await supabaseAdmin
        .from('parent_links')
        .select('*', { count: 'exact', head: true })
        .eq('parent_user_id', parentUserId)
        .eq('is_active', true)
        .is('revoked_at', null);

      const childNumber = (existingChildrenCount || 0) + 1;

      // Create new link (token already marked as used atomically above)
      const { data: newLink, error: linkError } = await supabaseAdmin
        .from('parent_links')
        .insert({
          parent_user_id: parentUserId,
          student_user_id: studentId,
          is_active: true,
          is_active_child: childNumber === 1,
          linked_via: 'qr',
          can_view_progress: true,
          can_view_quizzes: true,
          can_view_study_plans: true,
          can_view_gamification: true,
        })
        .select()
        .single();

      if (linkError) {
        logger.error('Error creating link:', linkError);
        throw new Error('Failed to create link');
      }

      // Get student profile info
      const [{ data: studentProfile }, { data: studentGrade }] = await Promise.all([
        supabaseAdmin.from('users').select('id, name, email, avatar_url').eq('id', studentId).single(),
        supabaseAdmin.from('user_profiles').select('grade_level, school_name').eq('user_id', studentId).single(),
      ]);

      // Generate JWT token for auto-login
      const jwtTokenData = authService.generateTokenForUser(parentUserId, {
        role: 'parent',
        phone_number: parentUser.phone_number
      });

      logger.info('Successfully created new parent-student link via QR', { parentUserId, studentId });

      this._success(res, {
        message: 'Successfully linked to student',
        token: jwtTokenData.access_token,
        token_type: jwtTokenData.token_type,
        expires_in: jwtTokenData.expires_in,
        user: {
          id: parentUser.id,
          role: 'parent',
          phone_number: parentUser.phone_number
        },
        link_id: newLink.link_id,
        child_number: childNumber,
        is_active_child: newLink.is_active_child,
        student: {
          id: studentId,
          name: studentProfile?.name || 'Student',
          email: studentProfile?.email || null,
          avatar_url: studentProfile?.avatar_url || null,
          grade: studentGrade?.grade_level
            ? `${studentGrade.grade_level}${studentGrade.school_name ? ' - ' + studentGrade.school_name : ''}`
            : null,
        },
        permissions: {
          can_view_progress: newLink.can_view_progress,
          can_view_quizzes: newLink.can_view_quizzes,
          can_view_study_plans: newLink.can_view_study_plans,
          can_view_gamification: newLink.can_view_gamification,
        },
      });

    } catch (error) {
      logger.error('Error in confirmQr:', error);
      next(error);
    }
  }

  /**
   * Extract student ID from QR data without consuming the token
   * @param {string} qrData - QR data from request
   * @returns {Promise<string|null>} Student user ID or null
   */
  async getStudentIdFromQrData(qrData) {
    try {
      if (!qrData || typeof qrData !== 'string') {
        throw new Error("Invalid QR code format");
      }

      const trimmed = qrData.trim();
      let lookupColumn, lookupHash;

      if (trimmed.startsWith("FISLINK:v1:") && trimmed.length > 17) {
        // Full QR token — look up by token_hash
        const qrToken = trimmed.slice("FISLINK:v1:".length);
        lookupHash = parentLinkService.hashQrToken(qrToken);
        lookupColumn = 'token_hash';
      } else if (trimmed.length <= 6 && /^[A-Z0-9]+$/i.test(trimmed)) {
        // Short manual code — look up by link_code_hash
        lookupHash = parentLinkService.hashLinkCode(trimmed.toUpperCase());
        lookupColumn = 'link_code_hash';
      } else {
        throw new Error("Invalid QR code format");
      }

      const { data, error } = await supabaseAdmin
        .from("student_link_qr_tokens")
        .select("student_user_id")
        .eq(lookupColumn, lookupHash)
        .is("used_at", null)
        .single();

      if (error || !data) {
        throw new Error("Invalid or expired QR code");
      }

      return data.student_user_id;
    } catch (error) {
      logger.error('Error extracting student ID from QR data:', error.message);
      return null;
    }
  }

  /**
   * GET /parents/my-links
   * Get links for current user (parent or student)
   * @access Private
   */
  async getMyLinks(req, res, next) {
    try {
      const userId = req.user.id;

      // Get user role (parent or student both allowed)
      const { valid, role } = await this._verifyRole(req, ['parent', 'student']);
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents and students can view links', 403);
      }

      let links;

      if (role === 'parent') {
        links = await parentLinkService.getLinkedChildren(userId);
      } else {
        // Get links where student is the child
        const { data, error } = await supabaseAdmin
          .from('parent_links')
          .select('link_id,parent_user_id,is_active,created_at,linked_via')
          .eq('student_user_id', userId)
          .is('revoked_at', null)
          .eq('is_active', true)
          .order('created_at', { ascending: false });

        if (error) {
          throw error;
        }

        const parentIds = [...new Set((data || []).map(l => l.parent_user_id).filter(Boolean))];
        let parentById = new Map();

        if (parentIds.length > 0) {
          const { data: parents, error: parentError } = await supabaseAdmin
            .from('users')
            .select('id,email,name')
            .in('id', parentIds);

          if (parentError) {
            logger.error('Error fetching parent users for student links:', parentError);
          } else {
            parentById = new Map((parents || []).map(p => [p.id, p]));
          }
        }

        links = data.map(link => ({
          link_id: link.link_id,
          parent_id: link.parent_user_id,
          parent_email: parentById.get(link.parent_user_id)?.email || null,
          parent_name: parentById.get(link.parent_user_id)?.name || null,
          linked_at: link.created_at,
          linked_via: link.linked_via
        }));
      }

      this._success(res, {
        role,
        links,
        count: links.length
      });
    } catch (error) {
      logger.error('Error in getMyLinks:', error);
      next(error);
    }
  }

  // =====================================================
  // PARENT DASHBOARD DATA METHODS (Phase 1 Gap Implementation)
  // =====================================================

  /**
   * Handle permission errors from service layer
   * @param {object} res - Express response
   * @param {Error} error - Error object
   * @returns {boolean} True if error was handled
   */
  _handlePermissionError(res, error) {
    if (error.message.includes('No active link') || error.message.includes('Permission denied')) {
      this._error(res, 'FORBIDDEN', error.message, 403);
      return true;
    }
    return false;
  }

  /**
   * GET /parents/children/:childId/dashboard
   * Get comprehensive child dashboard data
   * @access Private (Parent)
   */
  async getChildDashboard(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const parentUserId = req.user.id;
      const { childId } = req.params;
      const locale = req.locale || 'en';

      // Verify user is a parent
      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access child dashboard', 403);
      }

      const dashboard = await parentLinkService.getChildDashboard(parentUserId, childId, locale);

      this._success(res, dashboard);
    } catch (error) {
      logger.error('Error in getChildDashboard:', error);
      if (this._handlePermissionError(res, error)) return;
      next(error);
    }
  }

  /**
   * GET /parents/children/:childId/progress
   * Get child's learning progress
   * @access Private (Parent)
   */
  async getChildProgress(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const parentUserId = req.user.id;
      const { childId } = req.params;
      const locale = req.locale || 'en';

      // Verify user is a parent
      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access child progress', 403);
      }

      const progress = await parentLinkService.getChildProgress(parentUserId, childId, locale);

      this._success(res, progress);
    } catch (error) {
      logger.error('Error in getChildProgress:', error);
      if (this._handlePermissionError(res, error)) return;
      next(error);
    }
  }

  /**
   * GET /parents/children/:childId/quizzes
   * Get child's quiz history
   * @access Private (Parent)
   */
  async getChildQuizHistory(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const parentUserId = req.user.id;
      const { childId } = req.params;
      const { page = 1, limit = 20 } = req.query;
      const locale = req.locale || 'en';

      // Verify user is a parent
      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access child quiz history', 403);
      }

      const quizHistory = await parentLinkService.getChildQuizHistory(parentUserId, childId, {
        page: parseInt(page, 10),
        limit: Math.min(parseInt(limit, 10), 100)
      }, locale);

      this._success(res, {
        statistics: quizHistory.statistics,
        attempts: quizHistory.attempts,
        pagination: quizHistory.pagination
      });
    } catch (error) {
      logger.error('Error in getChildQuizHistory:', error);
      if (this._handlePermissionError(res, error)) return;
      next(error);
    }
  }

  /**
   * GET /parents/children/:childId/activity
   * Get child's recent activity
   * @access Private (Parent)
   */
  async getChildActivity(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const parentUserId = req.user.id;
      const { childId } = req.params;
      const { days = 7 } = req.query;
      const locale = req.locale || 'en';

      // Verify user is a parent
      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access child activity', 403);
      }

      const activity = await parentLinkService.getChildActivity(parentUserId, childId, {
        days: Math.min(parseInt(days, 10), 30)
      }, locale);

      this._success(res, activity);
    } catch (error) {
      logger.error('Error in getChildActivity:', error);
      if (this._handlePermissionError(res, error)) return;
      next(error);
    }
  }

  /**
   * GET /parents/children/:childId/gamification
   * Get child's gamification stats
   * @access Private (Parent)
   */
  async getChildGamificationStats(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const parentUserId = req.user.id;
      const { childId } = req.params;
      const locale = req.locale || 'en';

      // Verify user is a parent
      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access child gamification stats', 403);
      }

      const stats = await parentLinkService.getChildGamificationStats(parentUserId, childId, locale);

      this._success(res, stats);
    } catch (error) {
      logger.error('Error in getChildGamificationStats:', error);
      if (this._handlePermissionError(res, error)) return;
      next(error);
    }
  }

  // =====================================================
  // PARENT SCREEN ENDPOINTS (New Implementation)
  // =====================================================

  /**
   * GET /parents/home
   * Get parent home screen data
   * @access Private (Parent)
   */
  async getParentHome(req, res, next) {
    try {
      const parentUserId = req.user.id;
      const locale = req.locale || 'en';
      const { child_id } = req.query;

      // Verify user is a parent
      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access this endpoint', 403);
      }

      // Get home data and banners in parallel
      const [homeData, banners] = await Promise.all([
        parentLinkService.getParentHome(parentUserId, locale, child_id),
        bannerService.getActiveBanners('parent')
      ]);

      // Add banners to the response
      const responseWithBanners = {
        ...homeData,
        banners
      };

      this._success(res, responseWithBanners);
    } catch (error) {
      logger.error('Error in getParentHome:', error);
      next(error);
    }
  }

  /**
   * GET /parents/children/:childId/reports
   * Get child reports screen data
   * @access Private (Parent)
   */
  async getChildReports(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const parentUserId = req.user.id;
      const { childId } = req.params;
      const { period = 'weekly' } = req.query;
      const locale = req.locale || 'en';

      // Verify user is a parent
      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access child reports', 403);
      }

      const reports = await parentLinkService.getChildReports(parentUserId, childId, { period, locale });

      this._success(res, reports);
    } catch (error) {
      logger.error('Error in getChildReports:', error);
      if (this._handlePermissionError(res, error)) return;
      next(error);
    }
  }

  /**
   * GET /parents/children/:childId/schedule
   * Get child schedule screen data
   * @access Private (Parent)
   */
  async getChildSchedule(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const parentUserId = req.user.id;
      const { childId } = req.params;
      const { start_date, end_date } = req.query;
      const locale = req.locale || 'en';

      // Verify user is a parent
      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access child schedule', 403);
      }

      const schedule = await parentLinkService.getChildSchedule(parentUserId, childId, {
        start_date,
        end_date
      }, locale);

      this._success(res, schedule);
    } catch (error) {
      logger.error('Error in getChildSchedule:', error);

      // Handle specific validation errors
      if (error.message.includes('Invalid') || error.message.includes('must be')) {
        return this._error(res, 'VALIDATION_ERROR', error.message, 400);
      }
      if (error.message.includes('cannot exceed')) {
        return this._error(res, 'DATE_RANGE_TOO_LARGE', error.message, 400);
      }

      if (this._handlePermissionError(res, error)) return;
      next(error);
    }
  }

  /**
   * GET /parents/children/:childId/exams/upcoming
   * Get all upcoming exams
   */
  async getChildUpcomingExams(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const parentUserId = req.user.id;
      const { childId } = req.params;
      const locale = req.locale || 'en';

      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access this endpoint', 403);
      }

      const exams = await parentLinkService.getChildUpcomingExams(parentUserId, childId, locale);
      this._success(res, exams);
    } catch (error) {
      logger.error('Error in getChildUpcomingExams:', error);
      if (this._handlePermissionError(res, error)) return;
      next(error);
    }
  }

  /**
   * GET /parents/children/:childId/exams/history
   * Get exam/quiz history
   */
  async getChildExamHistory(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const parentUserId = req.user.id;
      const { childId } = req.params;
      const { page = 1, limit = 20 } = req.query;
      const locale = req.locale || 'en';

      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access this endpoint', 403);
      }

      const history = await parentLinkService.getChildExamHistory(parentUserId, childId, {
        page: parseInt(page, 10),
        limit: Math.min(parseInt(limit, 10), 100)
      }, locale);

      this._success(res, history);
    } catch (error) {
      logger.error('Error in getChildExamHistory:', error);
      if (this._handlePermissionError(res, error)) return;
      next(error);
    }
  }

  /**
   * GET /parents/notifications
   * Get parent notifications
   * @access Private (Parent)
   */
  async getParentNotifications(req, res, next) {
    try {
      const parentUserId = req.user.id;
      const { limit = 50, offset = 0, type } = req.query;
      const locale = req.locale || 'en';

      // Verify user is a parent
      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access this endpoint', 403);
      }

      const notifications = await parentLinkService.getParentNotifications(parentUserId, {
        limit: parseInt(limit, 10),
        offset: parseInt(offset, 10),
        type
      }, locale);

      this._success(res, notifications);
    } catch (error) {
      logger.error('Error in getParentNotifications:', error);
      next(error);
    }
  }

  /**
   * GET /parents/settings
   * Get parent settings screen data
   * @access Private (Parent)
   */
  async getParentSettings(req, res, next) {
    try {
      const parentUserId = req.user.id;
      const locale = req.locale || 'en';

      // Verify user is a parent
      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access this endpoint', 403);
      }

      const settings = await parentLinkService.getParentSettings(parentUserId, locale);

      this._success(res, settings);
    } catch (error) {
      logger.error('Error in getParentSettings:', error);
      next(error);
    }
  }

  // =============================================================================
  // SCALABILITY OPTIMIZATION (2026-01-31)
  // Phase 2: Composite endpoints to eliminate N+1 API calls
  // =============================================================================

  /**
   * GET /parents/children/:childId/summary
   * Lightweight child stats (no lists) for cards/widgets
   * @access Private (Parent)
   */
  async getChildSummary(req, res, next) {
    try {
      const parentUserId = req.user.id;
      const { childId } = req.params;

      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access child summary', 403);
      }

      const summary = await parentLinkService.getChildSummary(parentUserId, childId);

      this._success(res, summary);
    } catch (error) {
      logger.error('Error in getChildSummary:', error);
      if (this._handlePermissionError(res, error)) return;
      next(error);
    }
  }

  /**
   * GET /parents/children-overview
   * All children summaries in one request (batch fetched)
   * @access Private (Parent)
   */
  async getChildrenOverview(req, res, next) {
    try {
      const parentUserId = req.user.id;

      const { valid } = await this._verifyRole(req, 'parent');
      if (!valid) {
        return this._error(res, 'FORBIDDEN', 'Only parents can access children overview', 403);
      }

      const overview = await parentLinkService.getChildrenOverview(parentUserId);

      this._success(res, overview);
    } catch (error) {
      logger.error('Error in getChildrenOverview:', error);
      next(error);
    }
  }

  /**
   * Get linked children for a parent
   * @access Private (Parent)
   */
  async getLinkedChildren(req, res, next) {
    try {
      const parentUserId = req.user.id;
      const { data, error } = await supabaseAdmin
        .from('parent_links')
        .select(`
          *,
          student:users(id, name, email, avatar_url)
        `)
        .eq('parent_user_id', parentUserId)
        .eq('is_active', true)
        .is('revoked_at', null);

      if (error) {
        logger.error('Error getting linked children:', error);
        throw new Error('Failed to get linked children');
      }

      this._success(res, { children: data });
    } catch (error) {
      logger.error('Error in getLinkedChildren:', error);
      next(error);
    }
  }

  /**
   * Set active child for parent
   * @access Private (Parent)
   */
  async setActiveChild(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const parentUserId = req.user.id;
      const { childId } = req.params;

      // Update all children to inactive, then set the requested one as active
      await supabaseAdmin
        .from('parent_links')
        .update({ is_active_child: false })
        .eq('parent_user_id', parentUserId);

      const { data, error } = await supabaseAdmin
        .from('parent_links')
        .update({ is_active_child: true })
        .eq('parent_user_id', parentUserId)
        .eq('student_user_id', childId)
        .select()
        .single();

      if (error) {
        logger.error('Error setting active child:', error);
        throw new Error('Failed to set active child');
      }

      this._success(res, { link: data });
    } catch (error) {
      logger.error('Error in setActiveChild:', error);
      next(error);
    }
  }

  /**
   * Revoke a parent-student link
   * @access Private (Parent)
   */
  async revokeLink(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const parentUserId = req.user.id;
      const { childId } = req.params;

      const { data, error } = await supabaseAdmin
        .from('parent_links')
        .update({ 
          revoked_at: new Date(),
          is_active: false
        })
        .eq('parent_user_id', parentUserId)
        .eq('student_user_id', childId)
        .select()
        .single();

      if (error) {
        logger.error('Error revoking link:', error);
        throw new Error('Failed to revoke link');
      }

      this._success(res, { link: data });
    } catch (error) {
      logger.error('Error in revokeLink:', error);
      next(error);
    }
  }

  /**
   * Get audit logs for parent links
   * @access Private (Admin)
   */
  async getAuditLogs(req, res, next) {
    try {
      const { limit = 100, offset = 0, userId } = req.query;

      let query = supabaseAdmin
        .from('parent_link_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit)
        .range(offset, offset + limit - 1);

      if (userId) {
        query = query.or(`parent_user_id.eq.${userId},student_user_id.eq.${userId}`);
      }

      const { data, error } = await query;

      if (error) {
        logger.error('Error getting audit logs:', error);
        throw new Error('Failed to get audit logs');
      }

      this._success(res, { logs: data });
    } catch (error) {
      logger.error('Error in getAuditLogs:', error);
      next(error);
    }
  }

  /**
   * Get student link preferences
   * @access Private (Student)
   */
  async getPreferences(req, res, next) {
    try {
      const studentUserId = req.user.id;

      const { data, error } = await supabaseAdmin
        .from('student_link_preferences')
        .select('*')
        .eq('user_id', studentUserId)
        .single();

      if (error && error.code !== 'PGRST116') { // Not found error
        logger.error('Error getting preferences:', error);
        throw new Error('Failed to get preferences');
      }

      this._success(res, { preferences: data || {} });
    } catch (error) {
      logger.error('Error in getPreferences:', error);
      next(error);
    }
  }

  /**
   * Update student link preferences
   * @access Private (Student)
   */
  async updatePreferences(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return this._validationError(res, errors);
      }

      const studentUserId = req.user.id;
      const { 
        allow_parent_requests,
        require_approval,
        auto_reject_unknown,
        notify_on_request,
        notify_on_link_created,
        notify_on_link_revoked
      } = req.body;

      const updateData = {};
      if (allow_parent_requests !== undefined) updateData.allow_parent_requests = allow_parent_requests;
      if (require_approval !== undefined) updateData.require_approval = require_approval;
      if (auto_reject_unknown !== undefined) updateData.auto_reject_unknown = auto_reject_unknown;
      if (notify_on_request !== undefined) updateData.notify_on_request = notify_on_request;
      if (notify_on_link_created !== undefined) updateData.notify_on_link_created = notify_on_link_created;
      if (notify_on_link_revoked !== undefined) updateData.notify_on_link_revoked = notify_on_link_revoked;

      const { data: prefs, error } = await supabaseAdmin
        .from('student_link_preferences')
        .upsert({
          user_id: studentUserId,
          ...updateData,
          updated_at: new Date()
        }, {
          onConflict: 'user_id'
        })
        .select()
        .single();

      if (error) {
        logger.error('Error updating preferences:', error);
        throw new Error('Failed to update preferences');
      }

      this._success(res, { preferences: prefs });
    } catch (error) {
      logger.error('Error in updatePreferences:', error);
      next(error);
    }
  }
}

module.exports = new ParentLinkController();

