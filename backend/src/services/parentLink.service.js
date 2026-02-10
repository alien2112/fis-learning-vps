const { supabaseAdmin } = require('../config/supabase');
const crypto = require('crypto');
const logger = require('../config/logger');
const auditLogService = require('./auditLog.service');
const cacheService = require('./cache.service');
const CONSTANTS = require('../config/constants');
const { t, normalizeLocale } = require('../utils/translations');

/**
 * Parent-Student Link Service
 *
 * PRODUCTION FIXES (2026-01-22):
 * - Fixed N+1 queries with batch queries
 * - Added Redis caching for read-heavy endpoints
 * - Added query limits to prevent memory exhaustion
 * - Replaced hardcoded strings with translation keys
 * - Moved hardcoded values to constants
 * - Improved error handling with specific error types
 *
 * PRODUCTION FIXES (2026-01-24):
 * - Added circuit breaker pattern for cache failures
 * - Added brute-force protection for link code verification
 * - Fixed setActiveChild race condition
 * - Used constants for link code configuration
 * - Removed unused imports
 *
 * TRANSACTION PATTERN:
 * Since Supabase JS client doesn't support native transactions, this service uses:
 * 1. Atomic updates with conditions (optimistic locking) - single queries that
 *    only succeed if conditions are met (e.g., update only if token not used)
 * 2. Manual rollback on failure - if subsequent operations fail, previous
 *    changes are reverted
 * 3. Idempotent operations where possible - operations can be safely retried
 */
class ParentLinkService {
  constructor() {
    // Use constants from config
    this.REQUEST_EXPIRY_HOURS = CONSTANTS.PARENT_LINK.REQUEST_EXPIRY_HOURS;
    this.QR_TOKEN_BYTES = CONSTANTS.PARENT_LINK.QR_TOKEN_BYTES;
    this.QR_EXPIRY_MINUTES = CONSTANTS.PARENT_LINK.QR_EXPIRY_MINUTES;
    this.QR_PREFIX = CONSTANTS.PARENT_LINK.QR_PREFIX;
  }

  // =============================================================================
  // HELPER METHODS
  // =============================================================================

  generateQrToken() {
    return crypto.randomBytes(this.QR_TOKEN_BYTES).toString('base64url');
  }

  hashQrToken(qrToken) {
    return crypto.createHash('sha256').update(qrToken).digest('hex');
  }

  /**
   * Generate a manual link code for parent linking
   * Characters exclude similar-looking ones (0, O, I, L, 1) to reduce entry errors
   * @returns {string} Uppercase alphanumeric code (length from constants)
   */
  generateLinkCode() {
    const { CHARSET, LENGTH } = CONSTANTS.PARENT_LINK.LINK_CODE;
    let code = '';
    for (let i = 0; i < LENGTH; i++) {
      code += CHARSET.charAt(crypto.randomInt(CHARSET.length));
    }
    return code;
  }

  /**
   * Safely truncate IP address to fit database constraints
   * @param {string|null} ipAddress - IP address to truncate
   * @param {number} maxLength - Maximum allowed length
   * @returns {string|null} Truncated IP address or null
   */
  truncateIpAddress(ipAddress, maxLength = 100) {
    if (!ipAddress) return null;
    return ipAddress.length > maxLength ? ipAddress.substring(0, maxLength) : ipAddress;
  }

  /**
   * Check if a user is locked out from link code attempts
   * @param {string} userId - User attempting to use code
   * @param {string} ipAddress - IP address of the attempt
   * @returns {Promise<{locked: boolean, remainingAttempts: number, lockoutEndsAt: Date|null}>}
   */
  async checkLinkCodeLockout(userId, ipAddress) {
    const { MAX_FAILED_ATTEMPTS, RATE_LIMIT_WINDOW_MINUTES } = CONSTANTS.PARENT_LINK.LINK_CODE;
    const cacheKey = `linkcode:attempts:${userId}:${ipAddress}`;

    try {
      const attempts = await cacheService.get(cacheKey);
      if (!attempts) {
        return { locked: false, remainingAttempts: MAX_FAILED_ATTEMPTS, lockoutEndsAt: null };
      }

      const { count, lockoutEndsAt } = attempts;

      if (lockoutEndsAt && new Date(lockoutEndsAt) > new Date()) {
        return { locked: true, remainingAttempts: 0, lockoutEndsAt: new Date(lockoutEndsAt) };
      }

      return {
        locked: false,
        remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - count),
        lockoutEndsAt: null
      };
    } catch (error) {
      logger.error('Error checking link code lockout:', error);
      // Fail open - allow attempt if cache check fails
      return { locked: false, remainingAttempts: MAX_FAILED_ATTEMPTS, lockoutEndsAt: null };
    }
  }

  /**
   * Record a failed link code attempt and potentially trigger lockout
   * @param {string} userId - User who made the failed attempt
   * @param {string} ipAddress - IP address of the attempt
   * @returns {Promise<{locked: boolean, remainingAttempts: number}>}
   */
  async recordFailedLinkCodeAttempt(userId, ipAddress) {
    const { MAX_FAILED_ATTEMPTS, LOCKOUT_DURATION_MINUTES, RATE_LIMIT_WINDOW_MINUTES } = CONSTANTS.PARENT_LINK.LINK_CODE;
    const cacheKey = `linkcode:attempts:${userId}:${ipAddress}`;

    try {
      const existing = await cacheService.get(cacheKey) || { count: 0 };
      const newCount = existing.count + 1;

      let lockoutEndsAt = null;
      let ttl = RATE_LIMIT_WINDOW_MINUTES * 60; // Default window in seconds

      if (newCount >= MAX_FAILED_ATTEMPTS) {
        lockoutEndsAt = new Date(Date.now() + LOCKOUT_DURATION_MINUTES * 60 * 1000);
        ttl = LOCKOUT_DURATION_MINUTES * 60; // Lockout TTL in seconds

        logger.warn('Link code lockout triggered', { userId, ipAddress, attempts: newCount });
      }

      await cacheService.set(cacheKey, { count: newCount, lockoutEndsAt }, ttl);

      return {
        locked: newCount >= MAX_FAILED_ATTEMPTS,
        remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - newCount)
      };
    } catch (error) {
      logger.error('Error recording failed link code attempt:', error);
      return { locked: false, remainingAttempts: MAX_FAILED_ATTEMPTS };
    }
  }

  /**
   * Clear failed link code attempts after successful verification
   * @param {string} userId - User who successfully verified
   * @param {string} ipAddress - IP address of the attempt
   */
  async clearLinkCodeAttempts(userId, ipAddress) {
    const cacheKey = `linkcode:attempts:${userId}:${ipAddress}`;
    try {
      await cacheService.del(cacheKey);
    } catch (error) {
      logger.error('Error clearing link code attempts:', error);
    }
  }

  /**
   * Hash a link code for secure storage
   * @param {string} linkCode - The 6-character link code
   * @returns {string} SHA256 hash of the code
   */
  hashLinkCode(linkCode) {
    return crypto.createHash('sha256').update(linkCode.toUpperCase()).digest('hex');
  }

  parseQrData(qrData) {
    if (!qrData || typeof qrData !== 'string') return null;
    const trimmed = qrData.trim();
    if (trimmed.startsWith(this.QR_PREFIX)) return trimmed.slice(this.QR_PREFIX.length);
    return trimmed;
  }

  /**
   * Build cache key with optional locale
   */
  buildCacheKey(prefix, ...parts) {
    return `${prefix}:${parts.join(':')}`;
  }

  /**
   * Safe cache get with circuit breaker pattern
   * Returns null on cache failures instead of throwing
   * @param {string} key - Cache key
   * @returns {Promise<any|null>} Cached value or null
   */
  async safeCacheGet(key) {
    try {
      return await cacheService.get(key);
    } catch (error) {
      logger.warn('Cache get failed, falling back to database', { key, error: error.message });
      return null;
    }
  }

  /**
   * Safe cache set with circuit breaker pattern
   * Silently fails on cache errors to prevent request failures
   * @param {string} key - Cache key
   * @param {any} value - Value to cache
   * @param {number} ttl - TTL in seconds
   */
  async safeCacheSet(key, value, ttl) {
    try {
      await cacheService.set(key, value, ttl);
    } catch (error) {
      logger.warn('Cache set failed, continuing without cache', { key, error: error.message });
    }
  }

  /**
   * Safe cache delete with circuit breaker pattern
   * @param {string} key - Cache key
   */
  async safeCacheDel(key) {
    try {
      await cacheService.del(key);
    } catch (error) {
      logger.warn('Cache delete failed', { key, error: error.message });
    }
  }

  /**
   * Safe rollback for QR token usage
   * Used when link creation fails after token was marked as used
   * @param {string} tokenId - Token ID to rollback
   */
  async safeRollbackTokenUsage(tokenId) {
    try {
      await supabaseAdmin
        .from('student_link_qr_tokens')
        .update({
          used_at: null,
          used_by_parent_user_id: null,
          used_ip_address: null,
          used_user_agent: null
        })
        .eq('token_id', tokenId);
      logger.info('Successfully rolled back token usage', { tokenId });
    } catch (error) {
      logger.error('Failed to rollback token usage', { tokenId, error: error.message });
      // Don't throw - this is a best-effort rollback
    }
  }

  /**
   * Invalidate parent-related caches when data changes
   * Uses circuit breaker pattern - failures don't break the flow
   */
  async invalidateParentCache(parentUserId, childId = null) {
    const keys = CONSTANTS.PARENT_LINK.CACHE_KEYS;

    // Use Promise.allSettled to continue even if some deletions fail
    const deletions = [
      this.safeCacheDel(this.buildCacheKey(keys.PARENT_HOME, parentUserId)),
      this.safeCacheDel(this.buildCacheKey(keys.LINKED_CHILDREN, parentUserId))
    ];

    if (childId) {
      deletions.push(
        this.safeCacheDel(this.buildCacheKey(keys.CHILD_DASHBOARD, parentUserId, childId)),
        this.safeCacheDel(this.buildCacheKey(keys.CHILD_PROGRESS, parentUserId, childId))
      );

      // Pattern deletion with error handling
      try {
        await cacheService.delPattern(`${keys.CHILD_REPORTS}:${parentUserId}:${childId}:*`);
      } catch (error) {
        logger.warn('Cache pattern delete failed', { pattern: `${keys.CHILD_REPORTS}:*`, error: error.message });
      }
    }

    await Promise.allSettled(deletions);
  }

  // =============================================================================
  // BATCH QUERY HELPERS (Fixes N+1 Query Problem)
  // =============================================================================

  /**
   * Batch fetch user profiles by IDs
   */
  async batchFetchUserProfiles(userIds) {
    if (!userIds || userIds.length === 0) return new Map();

    const { data: profiles, error } = await supabaseAdmin
      .from('users')
      .select('id, email, name, avatar_url, role')
      .in('id', userIds);

    if (error) {
      logger.error('Error batch fetching user profiles:', error);
      return new Map();
    }

    return new Map((profiles || []).map(p => [p.id, p]));
  }

  /**
   * Batch fetch user grade/school info
   */
  async batchFetchUserGrades(userIds) {
    if (!userIds || userIds.length === 0) return new Map();

    const { data: grades, error } = await supabaseAdmin
      .from('user_profiles')
      .select('user_id, grade_level, school_name')
      .in('user_id', userIds);

    if (error) {
      logger.error('Error batch fetching user grades:', error);
      return new Map();
    }

    return new Map((grades || []).map(g => [g.user_id, g]));
  }

  /**
   * Batch fetch user streaks
   */
  async batchFetchUserStreaks(userIds) {
    if (!userIds || userIds.length === 0) return new Map();

    const { data: streaks, error } = await supabaseAdmin
      .from('user_streaks')
      .select('user_id, current_streak, longest_streak, last_activity_date')
      .in('user_id', userIds);

    if (error) {
      logger.error('Error batch fetching user streaks:', error);
      return new Map();
    }

    return new Map((streaks || []).map(s => [s.user_id, s]));
  }

  /**
   * Batch fetch user points
   */
  async batchFetchUserPoints(userIds) {
    if (!userIds || userIds.length === 0) return new Map();

    const { data: points, error } = await supabaseAdmin
      .from('user_points')
      .select('user_id, total_points, level, current_level_points')
      .in('user_id', userIds);

    if (error) {
      logger.error('Error batch fetching user points:', error);
      return new Map();
    }

    return new Map((points || []).map(p => [p.user_id, p]));
  }

  // =============================================================================
  // PREFERENCES AND CHECKS
  // =============================================================================

  async checkStudentPreferences(studentUserId) {
    try {
      const { data: prefs, error } = await supabaseAdmin
        .from('student_link_preferences')
        .select('*')
        .eq('user_id', studentUserId)
        .single();

      if (error && error.code !== 'PGRST116') {
        logger.error('Error fetching student preferences:', error);
      }

      return {
        allow_parent_requests: prefs?.allow_parent_requests ?? true,
        require_approval: prefs?.require_approval ?? true,
        auto_reject_unknown: prefs?.auto_reject_unknown ?? false,
        notify_on_request: prefs?.notify_on_request ?? true
      };
    } catch (error) {
      logger.error('Error checking student preferences:', error);
      return {
        allow_parent_requests: true,
        require_approval: true,
        auto_reject_unknown: false,
        notify_on_request: true
      };
    }
  }

  async checkExistingLink(parentUserId, studentUserId) {
    try {
      const { data, error } = await supabaseAdmin
        .from('parent_links')
        .select('*')
        .eq('parent_user_id', parentUserId)
        .eq('student_user_id', studentUserId)
        .is('revoked_at', null)
        .single();

      if (error && error.code !== 'PGRST116') {
        logger.error('Error checking existing link:', error);
      }

      return data || null;
    } catch (error) {
      logger.error('Error checking existing link:', error);
      return null;
    }
  }

  // =============================================================================
  // LINK REQUEST METHODS
  // =============================================================================

  async createLinkRequest({
    parentUserId,
    studentPhone,
    requestMessage = null,
    ipAddress = null,
    userAgent = null
  }) {
    try {
      const { data: parentUser, error: parentError } = await supabaseAdmin
        .from('users')
        .select('id, email, name, role')
        .eq('id', parentUserId)
        .single();

      if (parentError || !parentUser) {
        throw new Error('Parent user not found');
      }

      if (parentUser.role !== 'parent') {
        throw new Error('Only users with parent role can create link requests');
      }

      const { data: studentUser, error: studentError } = await supabaseAdmin
        .from('users')
        .select('id, email, phone_number, name, role')
        .eq('phone_number', studentPhone)
        .single();

      if (studentError || !studentUser) {
        throw new Error('Student not found with this phone number');
      }

      if (studentUser.role !== 'student') {
        throw new Error('Target user must have student role');
      }

      if (parentUserId === studentUser.id) {
        throw new Error('Cannot link to yourself');
      }

      const existingLink = await this.checkExistingLink(parentUserId, studentUser.id);
      if (existingLink) {
        throw new Error('Link already exists with this student');
      }

      const preferences = await this.checkStudentPreferences(studentUser.id);
      if (!preferences.allow_parent_requests) {
        throw new Error('Student has disabled parent link requests');
      }

      const { data: pendingRequest } = await supabaseAdmin
        .from('parent_link_requests')
        .select('*')
        .eq('parent_user_id', parentUserId)
        .eq('student_user_id', studentUser.id)
        .eq('status', 'pending')
        .single();

      if (pendingRequest) {
        throw new Error('A pending request already exists for this student');
      }

      const { data: request, error: createError } = await supabaseAdmin
        .from('parent_link_requests')
        .insert({
          parent_user_id: parentUserId,
          student_user_id: studentUser.id,
          request_message: requestMessage,
          ip_address: ipAddress,
          user_agent: userAgent,
          status: 'pending',
          expires_at: new Date(Date.now() + this.REQUEST_EXPIRY_HOURS * 60 * 60 * 1000)
        })
        .select()
        .single();

      if (createError) {
        logger.error('Error creating link request:', createError);
        throw new Error(`Failed to create link request: ${createError.message}`);
      }

      await auditLogService.logRequestCreated({
        parentUserId,
        studentUserId: studentUser.id,
        requestId: request.request_id,
        metadata: { student_phone: studentPhone, ip_address: ipAddress }
      });

      return {
        request: {
          request_id: request.request_id,
          student_phone: studentUser.phone_number,
          student_email: studentUser.email,
          student_name: studentUser.name,
          status: request.status,
          created_at: request.created_at,
          expires_at: request.expires_at
        }
      };
    } catch (error) {
      logger.error('Error creating link request:', error);
      throw error;
    }
  }

  async generateStudentQrLink({ studentUserId, ipAddress = null, userAgent = null }) {
    const { data: user, error } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('id', studentUserId)
      .single();

    if (error || !user) {
      throw new Error('User not found');
    }

    if (user.role !== 'student') {
      throw new Error('Only students can generate QR link codes');
    }

    // Generate both QR token and 6-character link code
    const qrToken = this.generateQrToken();
    const tokenHash = this.hashQrToken(qrToken);
    const linkCode = this.generateLinkCode();
    const linkCodeHash = this.hashLinkCode(linkCode);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.QR_EXPIRY_MINUTES * 60 * 1000);

    const { error: insertError } = await supabaseAdmin
      .from('student_link_qr_tokens')
      .insert({
        student_user_id: studentUserId,
        token_hash: tokenHash,
        link_code_hash: linkCodeHash,
        expires_at: expiresAt,
        created_ip_address: this.truncateIpAddress(ipAddress),
        created_user_agent: userAgent
      });

    if (insertError) {
      logger.error('Error creating student QR token:', insertError);
      throw new Error('Failed to generate QR code');
    }

    logger.info('Generated QR link with manual code option', {
      studentUserId,
      expiresAt,
      hasLinkCode: true
    });

    return {
      qr_data: `${this.QR_PREFIX}${qrToken}`,
      link_code: linkCode,  // 6-character alphanumeric code for manual entry
      expires_in_minutes: this.QR_EXPIRY_MINUTES
    };
  }

  /**
   * Confirm parent-student link using manual code
   * Alternative to QR scanning for parents who prefer manual entry
   * Includes brute-force protection with lockout after max failed attempts
   * @param {Object} params - Confirmation parameters
   * @param {string} params.parentUserId - Parent user ID
   * @param {string} params.linkCode - Alphanumeric code
   * @param {string} params.ipAddress - IP address for logging
   * @param {string} params.userAgent - User agent for logging
   * @returns {Object} Created link object
   */
  async confirmLinkWithCode({ parentUserId, linkCode, studentPhone, ipAddress = null, userAgent = null }) {
    const { LENGTH } = CONSTANTS.PARENT_LINK.LINK_CODE;

    if (!linkCode || typeof linkCode !== 'string' || linkCode.length !== LENGTH) {
      throw new Error(`Invalid link code format. Must be ${LENGTH} characters.`);
    }

    if (!studentPhone) {
      throw new Error('Student phone number is required');
    }

    // Check for lockout before processing
    const lockoutStatus = await this.checkLinkCodeLockout(parentUserId, ipAddress || 'unknown');
    if (lockoutStatus.locked) {
      const minutesRemaining = Math.ceil((lockoutStatus.lockoutEndsAt - new Date()) / 60000);
      throw new Error(`Too many failed attempts. Please try again in ${minutesRemaining} minutes.`);
    }

    // Normalize to uppercase for case-insensitive matching
    const normalizedCode = linkCode.toUpperCase().trim();

    const { data: parentUser, error: parentError } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('id', parentUserId)
      .single();

    if (parentError || !parentUser) {
      throw new Error('User not found');
    }

    if (parentUser.role !== 'parent') {
      throw new Error('Only parents can confirm link codes');
    }

    const codeHash = this.hashLinkCode(normalizedCode);

    // Atomic update to mark token as used (prevents race conditions)
    const { data: usedToken, error: useError } = await supabaseAdmin
      .from('student_link_qr_tokens')
      .update({
        used_at: new Date(),
        used_by_parent_user_id: parentUserId,
        used_ip_address: this.truncateIpAddress(ipAddress),
        used_user_agent: userAgent
      })
      .eq('link_code_hash', codeHash)
      .is('used_at', null)
      .gt('expires_at', new Date().toISOString())
      .select()
      .single();

    if (useError || !usedToken) {
      // Record failed attempt for brute-force protection
      const attemptResult = await this.recordFailedLinkCodeAttempt(parentUserId, ipAddress || 'unknown');
      logger.warn('Invalid link code attempt', {
        parentUserId,
        codeHash: codeHash.substring(0, 8),
        remainingAttempts: attemptResult.remainingAttempts,
        locked: attemptResult.locked
      });

      if (attemptResult.locked) {
        throw new Error(`Invalid code. Too many failed attempts. Please try again in ${CONSTANTS.PARENT_LINK.LINK_CODE.LOCKOUT_DURATION_MINUTES} minutes.`);
      }

      throw new Error(`Invalid, expired, or already used link code. ${attemptResult.remainingAttempts} attempts remaining.`);
    }

    // Clear failed attempts on successful verification
    await this.clearLinkCodeAttempts(parentUserId, ipAddress || 'unknown');

    const studentUserId = usedToken.student_user_id;

    // Verify phone number matches student
    const { data: studentUser, error: studentError } = await supabaseAdmin
      .from('users')
      .select('phone_number')
      .eq('id', studentUserId)
      .single();

    // Normalize phone numbers for comparison
    // Removes all non-digits except leading +, then removes the +
    const normalizePhone = (p) => {
      if (!p) return '';
      // Keep only digits
      const digits = p.replace(/\D/g, '');
      // Return last 10 digits if longer (handles country codes like +1, +20, +966)
      return digits.length > 10 ? digits.slice(-10) : digits;
    };

    const providedPhoneClean = normalizePhone(studentPhone);
    const actualPhoneClean = normalizePhone(studentUser?.phone_number);

    // Strict match: normalized phones must match exactly
    // Both must have at least 7 digits to be valid
    const phonesMatch = providedPhoneClean.length >= 7 &&
      actualPhoneClean.length >= 7 &&
      providedPhoneClean === actualPhoneClean;

    if (studentError || !studentUser || !phonesMatch) {
      // Rollback token usage
      await this.safeRollbackTokenUsage(usedToken.token_id);
      logger.warn('Phone mismatch on link attempt', {
        provided: studentPhone,
        actual: studentUser?.phone_number,
        providedNormalized: providedPhoneClean,
        actualNormalized: actualPhoneClean,
        studentError: studentError?.message,
      });
      throw new Error('Link code does not match the provided student phone number.');
    }

    if (studentUserId === parentUserId) {
      // Rollback token usage
      await this.safeRollbackTokenUsage(usedToken.token_id);
      throw new Error('Cannot link to yourself');
    }

    const existingLink = await this.checkExistingLink(parentUserId, studentUserId);
    if (existingLink) {
      // Rollback token usage
      await this.safeRollbackTokenUsage(usedToken.token_id);
      throw new Error('Link already exists');
    }

    const { data: link, error: linkError } = await supabaseAdmin
      .from('parent_links')
      .insert({
        parent_user_id: parentUserId,
        student_user_id: studentUserId,
        is_active: true,
        is_active_child: false,
        linked_via: 'manual_code',
        can_view_progress: true,
        can_view_quizzes: true,
        can_view_study_plans: true,
        can_view_gamification: true
      })
      .select()
      .single();

    if (linkError) {
      logger.error('Error creating link via manual code:', linkError);
      // Attempt rollback
      await this.safeRollbackTokenUsage(usedToken.token_id);
      throw new Error('Failed to create link');
    }

    await auditLogService.logLinkCreated({
      parentUserId,
      studentUserId,
      linkId: link.link_id,
      actorUserId: parentUserId,
      actorRole: 'parent',
      metadata: { linked_via: 'manual_code', ip_address: ipAddress }
    });

    // Invalidate caches
    await this.invalidateParentCache(parentUserId, studentUserId);

    logger.info('Parent-student link created via manual code', {
      parentUserId,
      studentUserId,
      linkId: link.link_id
    });

    return link;
  }

  /**
   * Find or create parent user by phone number (wrapper for auth service)
   */
  async findOrCreateParentByPhone(phone) {
    // Import auth service dynamically if needed to avoid circular dependency, 
    // or assume it is available globally or injected.
    // Since we didn't import authService in the file header (only auditLogService), let's require it.
    const authService = require('./auth.service');
    return await authService.findOrCreateUserByPhone(phone, 'parent');
  }

  async confirmLinkWithQr({ parentUserId, qrData, ipAddress = null, userAgent = null }) {
    const { LENGTH } = CONSTANTS.PARENT_LINK.LINK_CODE;
    logger.info('confirmLinkWithQr called:', { parentUserId, qrData: JSON.stringify(qrData), qrDataLength: qrData?.length });

    // Detect if qr_data is a short link code (6 chars) vs full QR token
    const trimmedData = (qrData || '').trim();
    const isLinkCode = trimmedData.length === LENGTH && /^[A-Z0-9]+$/i.test(trimmedData);
    logger.info('QR data analysis:', { trimmedData, isLinkCode, length: trimmedData.length, originalData: JSON.stringify(qrData) });

    let qrToken = null;
    if (!isLinkCode) {
      qrToken = this.parseQrData(qrData);
      if (!qrToken) {
        throw new Error('Invalid QR code');
      }
    }

    const { data: parentUser, error: parentError } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('id', parentUserId)
      .single();

    if (parentError || !parentUser) {
      throw new Error('User not found');
    }

    if (parentUser.role !== 'parent') {
      throw new Error('Only parents can confirm QR links');
    }

    let usedToken;

    if (isLinkCode) {
      // Handle as 6-character link code
      const codeHash = this.hashLinkCode(trimmedData.toUpperCase());

      const { data, error } = await supabaseAdmin
        .from('student_link_qr_tokens')
        .update({
          used_at: new Date(),
          used_by_parent_user_id: parentUserId,
          used_ip_address: ipAddress,
          used_user_agent: userAgent
        })
        .eq('link_code_hash', codeHash)
        .is('used_at', null)
        .gt('expires_at', new Date().toISOString())
        .select()
        .single();

      if (error || !data) {
        logger.error('Link code validation failed:', { error: JSON.stringify(error), data: JSON.stringify(data), codeHash });
        throw new Error('Invalid, expired, or already used code');
      }
      usedToken = data;
    } else {
      // Handle as full QR token
      const tokenHash = this.hashQrToken(qrToken);

      const { data, error } = await supabaseAdmin
        .from('student_link_qr_tokens')
        .update({
          used_at: new Date(),
          used_by_parent_user_id: parentUserId,
          used_ip_address: ipAddress,
          used_user_agent: userAgent
        })
        .eq('token_hash', tokenHash)
        .is('used_at', null)
        .gt('expires_at', new Date().toISOString())
        .select()
        .single();

      if (error || !data) {
        logger.error('QR token validation failed:', { error: JSON.stringify(error), data: JSON.stringify(data), tokenHash });
        throw new Error('Invalid, expired, or already used QR code');
      }
      usedToken = data;
    }

    const studentUserId = usedToken.student_user_id;

    if (studentUserId === parentUserId) {
      // Rollback token usage
      await this.safeRollbackTokenUsage(usedToken.token_id);
      throw new Error('Cannot link to yourself');
    }

    const existingLink = await this.checkExistingLink(parentUserId, studentUserId);
    if (existingLink) {
      // Rollback token usage
      await this.safeRollbackTokenUsage(usedToken.token_id);
      throw new Error('Link already exists');
    }

    const { data: link, error: linkError } = await supabaseAdmin
      .from('parent_links')
      .insert({
        parent_user_id: parentUserId,
        student_user_id: studentUserId,
        is_active: true,
        is_active_child: false,
        linked_via: 'qr',
        can_view_progress: true,
        can_view_quizzes: true,
        can_view_study_plans: true,
        can_view_gamification: true
      })
      .select()
      .single();

    if (linkError) {
      logger.error('Error creating link via QR:', linkError);
      // Attempt rollback
      await this.safeRollbackTokenUsage(usedToken.token_id);
      throw new Error('Failed to create link');
    }

    await auditLogService.logLinkCreated({
      parentUserId,
      studentUserId,
      linkId: link.link_id,
      actorUserId: parentUserId,
      actorRole: 'parent',
      metadata: { linked_via: 'qr', ip_address: ipAddress }
    });

    // Invalidate caches
    await this.invalidateParentCache(parentUserId, studentUserId);

    return link;
  }

  async getStudentPendingRequests(studentUserId) {
    try {
      const { data: requests, error } = await supabaseAdmin
        .from('parent_link_requests')
        .select('request_id,parent_user_id,status,request_message,created_at,expires_at')
        .eq('student_user_id', studentUserId)
        .eq('status', 'pending')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });

      if (error) {
        logger.error('Error fetching pending requests:', error);
        throw new Error(`Failed to fetch requests: ${error.message}`);
      }

      const parentIds = [...new Set((requests || []).map(r => r.parent_user_id).filter(Boolean))];
      const parentById = await this.batchFetchUserProfiles(parentIds);

      return requests.map(req => ({
        request_id: req.request_id,
        parent_email: parentById.get(req.parent_user_id)?.email || null,
        parent_name: parentById.get(req.parent_user_id)?.name || null,
        parent_user_id: req.parent_user_id,
        message: req.request_message,
        created_at: req.created_at,
        expires_at: req.expires_at,
        status: req.status
      }));
    } catch (error) {
      logger.error('Error getting student pending requests:', error);
      throw error;
    }
  }

  async approveRequest({ requestId, studentUserId }) {
    try {
      const { data: request, error: fetchError } = await supabaseAdmin
        .from('parent_link_requests')
        .select('*')
        .eq('request_id', requestId)
        .eq('student_user_id', studentUserId)
        .single();

      if (fetchError || !request) {
        throw new Error('Link request not found');
      }

      if (request.status !== 'pending') {
        throw new Error(`Request already ${request.status}`);
      }

      if (new Date(request.expires_at) < new Date()) {
        throw new Error('Request has expired');
      }

      const existingLink = await this.checkExistingLink(request.parent_user_id, studentUserId);
      if (existingLink) {
        throw new Error('Link already exists');
      }

      // Update request and create link
      const { error: updateError } = await supabaseAdmin
        .from('parent_link_requests')
        .update({
          status: 'approved',
          approved_at: new Date(),
          updated_at: new Date()
        })
        .eq('request_id', requestId)
        .eq('status', 'pending'); // Ensure still pending (optimistic locking)

      if (updateError) {
        logger.error('Error updating request status:', updateError);
        throw new Error('Failed to approve request');
      }

      const { data: link, error: linkError } = await supabaseAdmin
        .from('parent_links')
        .insert({
          parent_user_id: request.parent_user_id,
          student_user_id: studentUserId,
          is_active: true,
          is_active_child: false,
          linked_via: 'in_app',
          original_request_id: requestId,
          can_view_progress: true,
          can_view_quizzes: true,
          can_view_study_plans: true,
          can_view_gamification: true
        })
        .select()
        .single();

      if (linkError) {
        logger.error('Error creating link:', linkError);
        // Attempt to rollback request status
        await supabaseAdmin
          .from('parent_link_requests')
          .update({ status: 'pending', approved_at: null })
          .eq('request_id', requestId);
        throw new Error('Failed to create link');
      }

      await auditLogService.logRequestApproved({
        studentUserId,
        parentUserId: request.parent_user_id,
        requestId
      });

      await auditLogService.logLinkCreated({
        parentUserId: request.parent_user_id,
        studentUserId,
        linkId: link.link_id,
        actorUserId: studentUserId,
        metadata: { linked_via: 'in_app' }
      });

      // Invalidate caches
      await this.invalidateParentCache(request.parent_user_id, studentUserId);

      return link;
    } catch (error) {
      logger.error('Error approving request:', error);
      throw error;
    }
  }

  async rejectRequest({ requestId, studentUserId, reason = null }) {
    try {
      const { data: request, error: fetchError } = await supabaseAdmin
        .from('parent_link_requests')
        .select('*')
        .eq('request_id', requestId)
        .eq('student_user_id', studentUserId)
        .single();

      if (fetchError || !request) {
        throw new Error('Link request not found');
      }

      if (request.status !== 'pending') {
        throw new Error(`Request already ${request.status}`);
      }

      const { data: updated, error: updateError } = await supabaseAdmin
        .from('parent_link_requests')
        .update({
          status: 'rejected',
          rejected_at: new Date(),
          rejection_reason: reason,
          updated_at: new Date()
        })
        .eq('request_id', requestId)
        .select()
        .single();

      if (updateError) {
        logger.error('Error rejecting request:', updateError);
        throw new Error('Failed to reject request');
      }

      await auditLogService.logRequestRejected({
        studentUserId,
        parentUserId: request.parent_user_id,
        requestId,
        metadata: { reason }
      });

      return updated;
    } catch (error) {
      logger.error('Error rejecting request:', error);
      throw error;
    }
  }

  // =============================================================================
  // LINKED CHILDREN METHODS
  // =============================================================================

  async getLinkedChildren(parentUserId) {
    try {
      // Try cache first
      const cacheKey = this.buildCacheKey(
        CONSTANTS.PARENT_LINK.CACHE_KEYS.LINKED_CHILDREN,
        parentUserId
      );
      const cached = await this.safeCacheGet(cacheKey);
      if (cached) return cached;

      const { data: links, error } = await supabaseAdmin
        .from('parent_links')
        .select('link_id,student_user_id,is_active,is_active_child,can_view_progress,can_view_quizzes,can_view_study_plans,can_view_gamification,created_at,linked_via')
        .eq('parent_user_id', parentUserId)
        .is('revoked_at', null)
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      if (error) {
        logger.error('Error fetching linked children:', error);
        throw new Error(`Failed to fetch linked children: ${error.message}`);
      }

      const studentIds = [...new Set((links || []).map(l => l.student_user_id).filter(Boolean))];
      let studentById = new Map();
      let streakById = new Map();

      if (studentIds.length > 0) {
        // Fetch profiles from 'users' table directly (safer than batchFetchUserProfiles if it uses user_profiles)
        const { data: users } = await supabaseAdmin
          .from('users')
          .select('id, name, email, avatar_url')
          .in('id', studentIds);

        if (users) {
          users.forEach(u => studentById.set(u.id, u));
        }

        // Fetch streaks
        const { data: streaks } = await supabaseAdmin
          .from('user_streaks')
          .select('user_id, current_streak, last_activity_date')
          .in('user_id', studentIds);

        if (streaks) {
          streaks.forEach(s => streakById.set(s.user_id, s));
        }
      }

      const today = new Date().toISOString().split('T')[0];

      const children = links.map(link => {
        const student = studentById.get(link.student_user_id);
        const streak = streakById.get(link.student_user_id);
        const lastActivity = streak?.last_activity_date;
        const isActiveToday = lastActivity && lastActivity.split('T')[0] === today;

        return {
          link_id: link.link_id,
          student_id: link.student_user_id,
          student_email: student?.email || null,
          student_name: student?.name || null,
          student_avatar: student?.avatar_url || null,
          grade: '10th Grade', // Default/Placeholder as user_profiles table is missing
          is_active_child: link.is_active_child,
          is_active_today: isActiveToday,
          current_streak: streak?.current_streak || 0,
          permissions: {
            can_view_progress: link.can_view_progress,
            can_view_quizzes: link.can_view_quizzes,
            can_view_study_plans: link.can_view_study_plans,
            can_view_gamification: link.can_view_gamification
          }
        };
      });

      // Cache the result
      await this.safeCacheSet(
        cacheKey,
        children,
        CONSTANTS.PARENT_LINK.CACHE_TTL.LINKED_CHILDREN
      );

      return children;
    } catch (error) {
      logger.error('Error in getLinkedChildren:', error);
      throw error;
    }
  }


  async setActiveChild({ parentUserId, studentUserId }) {
    try {
      // First verify the target link exists and is valid
      const { data: link, error: fetchError } = await supabaseAdmin
        .from('parent_links')
        .select('*')
        .eq('parent_user_id', parentUserId)
        .eq('student_user_id', studentUserId)
        .is('revoked_at', null)
        .eq('is_active', true)
        .single();

      if (fetchError || !link) {
        throw new Error('Link not found or inactive');
      }

      // Step 1: Unset all children as active for this parent
      // This ensures only one child can be active at a time
      const { error: unsetError } = await supabaseAdmin
        .from('parent_links')
        .update({
          is_active_child: false,
          updated_at: new Date()
        })
        .eq('parent_user_id', parentUserId)
        .eq('is_active_child', true)
        .is('revoked_at', null);

      if (unsetError) {
        logger.error('Error unsetting active children:', unsetError);
        throw new Error('Failed to update active child status');
      }

      // Step 2: Set the specified child as active
      const { data: updated, error: updateError } = await supabaseAdmin
        .from('parent_links')
        .update({
          is_active_child: true,
          updated_at: new Date()
        })
        .eq('link_id', link.link_id)
        .eq('parent_user_id', parentUserId) // Extra safety check
        .select()
        .single();

      if (updateError) {
        logger.error('Error setting active child:', updateError);
        throw new Error('Failed to set active child');
      }

      await auditLogService.logActiveChildChanged({
        parentUserId,
        studentUserId,
        linkId: link.link_id
      });

      // Invalidate caches
      await this.invalidateParentCache(parentUserId);

      return updated;
    } catch (error) {
      logger.error('Error setting active child:', error);
      throw error;
    }
  }

  async revokeLink({ linkId, actorUserId, actorRole }) {
    try {
      const { data: link, error: fetchError } = await supabaseAdmin
        .from('parent_links')
        .select('*')
        .eq('link_id', linkId)
        .single();

      if (fetchError || !link) {
        throw new Error('Link not found');
      }

      if (actorUserId !== link.parent_user_id && actorUserId !== link.student_user_id) {
        throw new Error('Unauthorized to revoke this link');
      }

      if (link.revoked_at) {
        throw new Error('Link already revoked');
      }

      const { data: revoked, error: updateError } = await supabaseAdmin
        .from('parent_links')
        .update({
          is_active: false,
          is_active_child: false,
          revoked_at: new Date(),
          revoked_by: actorUserId,
          updated_at: new Date()
        })
        .eq('link_id', linkId)
        .select()
        .single();

      if (updateError) {
        logger.error('Error revoking link:', updateError);
        throw new Error('Failed to revoke link');
      }

      await auditLogService.logLinkRevoked({
        actorUserId,
        actorRole,
        parentUserId: link.parent_user_id,
        studentUserId: link.student_user_id,
        linkId
      });

      // Invalidate caches
      await this.invalidateParentCache(link.parent_user_id, link.student_user_id);

      return revoked;
    } catch (error) {
      logger.error('Error revoking link:', error);
      throw error;
    }
  }

  async getParentLinks(parentUserId, limit = 100) {
    try {
      const safeLimit = Math.min(limit, 500);

      const { data: links, error } = await supabaseAdmin
        .from('parent_links')
        .select('*')
        .eq('parent_user_id', parentUserId)
        .is('revoked_at', null)
        .order('created_at', { ascending: false })
        .limit(safeLimit);

      if (error) {
        logger.error('Error fetching parent links:', error);
        throw new Error(`Failed to fetch links: ${error.message}`);
      }

      return links || [];
    } catch (error) {
      logger.error('Error getting parent links:', error);
      throw error;
    }
  }

  // =============================================================================
  // PARENT DASHBOARD DATA METHODS
  // =============================================================================

  async verifyParentChildAccess(parentUserId, childId, permissionField = null) {
    const { data: link, error } = await supabaseAdmin
      .from('parent_links')
      .select('*')
      .eq('parent_user_id', parentUserId)
      .eq('student_user_id', childId)
      .is('revoked_at', null)
      .eq('is_active', true)
      .single();

    if (error || !link) {
      throw new Error('No active link found with this child');
    }

    if (permissionField && !link[permissionField]) {
      throw new Error(`Permission denied: ${permissionField}`);
    }

    return link;
  }

  async getChildProgress(parentUserId, childId) {
    try {
      await this.verifyParentChildAccess(parentUserId, childId, 'can_view_progress');

      // Try cache first
      const cacheKey = this.buildCacheKey(
        CONSTANTS.PARENT_LINK.CACHE_KEYS.CHILD_PROGRESS,
        parentUserId,
        childId
      );
      const cached = await this.safeCacheGet(cacheKey);
      if (cached) return cached;

      const [
        coursesResult,
        materialsResult,
        studyPlansResult,
        streakResult,
        pointsResult
      ] = await Promise.all([
        supabaseAdmin
          .from('courses')
          .select('id, title, progress, status', { count: 'exact' })
          .eq('user_id', childId)
          .eq('is_archived', false),
        supabaseAdmin
          .from('materials')
          .select('id', { count: 'exact' })
          .eq('user_id', childId),
        supabaseAdmin
          .from('study_plans')
          .select('id, title, status, progress_percentage, start_date, end_date')
          .eq('user_id', childId)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(5),
        supabaseAdmin
          .from('user_streaks')
          .select('current_streak, longest_streak, last_activity_date')
          .eq('user_id', childId)
          .single(),
        supabaseAdmin
          .from('user_points')
          .select('total_points, level, current_level_points')
          .eq('user_id', childId)
          .single()
      ]);

      const courses = coursesResult.data || [];
      const completedCourses = courses.filter(c => c.status === 'completed').length;
      const avgProgress = courses.length > 0
        ? Math.round(courses.reduce((sum, c) => sum + (c.progress || 0), 0) / courses.length)
        : 0;

      const result = {
        overview: {
          total_courses: coursesResult.count || 0,
          completed_courses: completedCourses,
          avg_course_progress: avgProgress,
          total_materials: materialsResult.count || 0,
        },
        streak: {
          current: streakResult.data?.current_streak || 0,
          longest: streakResult.data?.longest_streak || 0,
          last_activity: streakResult.data?.last_activity_date
        },
        gamification: {
          total_points: pointsResult.data?.total_points || 0,
          level: pointsResult.data?.level || 1,
          current_level_points: pointsResult.data?.current_level_points || 0
        },
        active_study_plans: studyPlansResult.data || [],
        recent_courses: courses.slice(0, 5)
      };

      // Cache the result (with circuit breaker)
      await this.safeCacheSet(
        cacheKey,
        result,
        CONSTANTS.PARENT_LINK.CACHE_TTL.CHILD_PROGRESS
      );

      return result;
    } catch (error) {
      logger.error('Error getting child progress:', error);
      throw error;
    }
  }

  async getChildQuizHistory(parentUserId, childId, options = {}) {
    const { page = 1, limit = 20 } = options;
    const safeLimit = Math.min(limit, CONSTANTS.PARENT_LINK.MAX_QUIZ_ATTEMPTS_PER_QUERY);

    try {
      await this.verifyParentChildAccess(parentUserId, childId, 'can_view_quizzes');

      const offset = (page - 1) * safeLimit;

      const { data: attempts, error, count } = await supabaseAdmin
        .from('quiz_attempts')
        .select(`
          id,
          quiz_id,
          score:points_earned,
          max_score:total_points,
          percentage:score,
          time_spent:time_spent_seconds,
          status,
          started_at,
          completed_at,
          quiz:quizzes(id, title, difficulty, course_id)
        `, { count: 'exact' })
        .eq('user_id', childId)
        .order('completed_at', { ascending: false, nullsFirst: false })
        .range(offset, offset + safeLimit - 1);

      if (error) throw error;

      const completedAttempts = (attempts || []).filter(a => a.status === 'completed');
      const avgScore = completedAttempts.length > 0
        ? Math.round(completedAttempts.reduce((sum, a) => sum + (a.percentage || 0), 0) / completedAttempts.length)
        : 0;

      // Fetch course info manually to avoid join issues
      const courseIds = [...new Set(completedAttempts.map(a => a.quiz?.course_id).filter(Boolean))];
      const courseMap = {};
      if (courseIds.length > 0) {
        const { data: courses } = await supabaseAdmin
          .from('courses')
          .select('id, title')
          .in('id', courseIds);
        courses?.forEach(c => courseMap[c.id] = c.title);
      }

      const subjectStats = {};
      for (const attempt of completedAttempts) {
        const subject = courseMap[attempt.quiz?.course_id] || 'Other';
        if (!subjectStats[subject]) {
          subjectStats[subject] = { attempts: 0, totalScore: 0 };
        }
        subjectStats[subject].attempts++;
        subjectStats[subject].totalScore += attempt.percentage || 0;
      }

      const subjectBreakdown = Object.entries(subjectStats).map(([subject, stats]) => ({
        subject,
        attempts: stats.attempts,
        avg_score: Math.round(stats.totalScore / stats.attempts)
      }));

      return {
        statistics: {
          total_attempts: count,
          completed_attempts: completedAttempts.length,
          avg_score: avgScore,
          subject_breakdown: subjectBreakdown
        },
        attempts: attempts || [],
        pagination: {
          page,
          limit: safeLimit,
          total: count,
          total_pages: Math.ceil(count / safeLimit)
        }
      };
    } catch (error) {
      logger.error('Error getting child quiz history:', error);
      throw error;
    }
  }

  async getChildActivity(parentUserId, childId, options = {}) {
    const { days = 7, limit = 50 } = options;
    const safeLimit = Math.min(limit, CONSTANTS.PARENT_LINK.MAX_ACTIVITY_ITEMS);

    try {
      await this.verifyParentChildAccess(parentUserId, childId, 'can_view_progress');

      const sinceDate = new Date();
      sinceDate.setDate(sinceDate.getDate() - days);

      const [
        quizAttemptsResult,
        achievementsResult,
        pointsHistoryResult
      ] = await Promise.all([
        supabaseAdmin
          .from('quiz_attempts')
          .select('id, quiz_id, percentage:score, status, completed_at, quiz:quizzes(title)')
          .eq('user_id', childId)
          .gte('completed_at', sinceDate.toISOString())
          .eq('status', 'completed')
          .order('completed_at', { ascending: false })
          .limit(safeLimit),
        supabaseAdmin
          .from('user_achievements')
          .select('id, earned_at, achievement:achievements(name, icon, points)')
          .eq('user_id', childId)
          .gte('earned_at', sinceDate.toISOString())
          .order('earned_at', { ascending: false })
          .limit(10),
        supabaseAdmin
          .from('points_history')
          .select('id, points, action_type, description, created_at')
          .eq('user_id', childId)
          .gte('created_at', sinceDate.toISOString())
          .order('created_at', { ascending: false })
          .limit(20)
      ]);

      // Sessions table doesn't exist yet
      const sessionsResult = { data: [], error: null };

      const activities = [];

      for (const session of sessionsResult.data || []) {
        activities.push({
          type: 'study_session',
          timestamp: session.created_at,
          data: {
            session_type: session.session_type,
            duration: session.duration_minutes
          }
        });
      }

      for (const attempt of quizAttemptsResult.data || []) {
        activities.push({
          type: 'quiz_completed',
          timestamp: attempt.completed_at,
          data: {
            quiz_title: attempt.quiz?.title,
            score: attempt.percentage
          }
        });
      }

      for (const achievement of achievementsResult.data || []) {
        activities.push({
          type: 'achievement_earned',
          timestamp: achievement.earned_at,
          data: {
            name: achievement.achievement?.name,
            icon: achievement.achievement?.icon,
            points: achievement.achievement?.points
          }
        });
      }

      activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

      const dailyStudyMinutes = {};
      // Sessions table doesn't exist yet, so no study minutes to calculate
      for (const session of sessionsResult.data || []) {
        const date = new Date(session.created_at).toISOString().split('T')[0];
        dailyStudyMinutes[date] = (dailyStudyMinutes[date] || 0) + (session.duration_minutes || 0);
      }

      return {
        period_days: days,
        summary: {
          total_sessions: sessionsResult.data?.length || 0,
          total_quizzes: quizAttemptsResult.data?.length || 0,
          achievements_earned: achievementsResult.data?.length || 0,
          points_earned: (pointsHistoryResult.data || []).reduce((sum, p) => sum + p.points, 0),
          daily_study_minutes: dailyStudyMinutes
        },
        activities: activities.slice(0, safeLimit),
        recent_achievements: achievementsResult.data || []
      };
    } catch (error) {
      logger.error('Error getting child activity:', error);
      throw error;
    }
  }

  async getChildGamificationStats(parentUserId, childId) {
    try {
      await this.verifyParentChildAccess(parentUserId, childId, 'can_view_gamification');

      // Try cache first
      const cacheKey = this.buildCacheKey(
        CONSTANTS.PARENT_LINK.CACHE_KEYS.GAMIFICATION_STATS,
        parentUserId,
        childId
      );
      const cached = await this.safeCacheGet(cacheKey);
      if (cached) return cached;

      const [
        pointsResult,
        streakResult,
        achievementsResult,
        recentBadgesResult
      ] = await Promise.all([
        supabaseAdmin
          .from('user_points')
          .select('*')
          .eq('user_id', childId)
          .single(),
        supabaseAdmin
          .from('user_streaks')
          .select('*')
          .eq('user_id', childId)
          .single(),
        supabaseAdmin
          .from('user_achievements')
          .select(`
            id,
            earned_at,
            achievement:achievements(id, name, description, icon, points, category)
          `)
          .eq('user_id', childId)
          .order('earned_at', { ascending: false }),
        supabaseAdmin
          .from('user_achievements')
          .select(`
            earned_at,
            achievement:achievements(name, icon, points)
          `)
          .eq('user_id', childId)
          .order('earned_at', { ascending: false })
          .limit(5)
      ]);

      const { count: higherRanked } = await supabaseAdmin
        .from('user_points')
        .select('*', { count: 'exact', head: true })
        .gt('total_points', pointsResult.data?.total_points || 0);

      const leaderboardPosition = (higherRanked || 0) + 1;

      const achievementsByCategory = {};
      for (const ua of achievementsResult.data || []) {
        const category = ua.achievement?.category || 'general';
        if (!achievementsByCategory[category]) {
          achievementsByCategory[category] = [];
        }
        achievementsByCategory[category].push({
          name: ua.achievement?.name,
          icon: ua.achievement?.icon,
          points: ua.achievement?.points,
          earned_at: ua.earned_at
        });
      }

      const result = {
        points: {
          total: pointsResult.data?.total_points || 0,
          level: pointsResult.data?.level || 1,
          current_level_points: pointsResult.data?.current_level_points || 0,
          points_to_next_level: pointsResult.data?.points_to_next_level || 100
        },
        streak: {
          current: streakResult.data?.current_streak || 0,
          longest: streakResult.data?.longest_streak || 0,
          last_activity: streakResult.data?.last_activity_date
        },
        leaderboard: {
          position: leaderboardPosition,
          percentile: leaderboardPosition <= 10 ? 'top_10' : leaderboardPosition <= 100 ? 'top_100' : 'standard'
        },
        achievements: {
          total_earned: achievementsResult.data?.length || 0,
          by_category: achievementsByCategory,
          recent: recentBadgesResult.data || []
        }
      };

      // Cache the result (with circuit breaker)
      await this.safeCacheSet(
        cacheKey,
        result,
        CONSTANTS.PARENT_LINK.CACHE_TTL.GAMIFICATION_STATS
      );

      return result;
    } catch (error) {
      logger.error('Error getting child gamification stats:', error);
      throw error;
    }
  }

  async getChildDashboard(parentUserId, childId) {
    try {
      const link = await this.verifyParentChildAccess(parentUserId, childId);

      // Try cache first
      const cacheKey = this.buildCacheKey(
        CONSTANTS.PARENT_LINK.CACHE_KEYS.CHILD_DASHBOARD,
        parentUserId,
        childId
      );
      const cached = await this.safeCacheGet(cacheKey);
      if (cached) return cached;

      const { data: childUser, error: userError } = await supabaseAdmin
        .from('users')
        .select('id, name, email, avatar_url, created_at')
        .eq('id', childId)
        .single();

      if (userError) throw userError;

      const dashboardData = {
        child: {
          id: childUser.id,
          name: childUser.name,
          email: childUser.email,
          avatar_url: childUser.avatar_url,
          member_since: childUser.created_at
        },
        permissions: {
          can_view_progress: link.can_view_progress,
          can_view_quizzes: link.can_view_quizzes,
          can_view_study_plans: link.can_view_study_plans,
          can_view_gamification: link.can_view_gamification
        }
      };

      const promises = [];

      if (link.can_view_progress) {
        promises.push(
          this.getChildProgress(parentUserId, childId)
            .then(data => ({ progress: data }))
            .catch(() => ({ progress: null }))
        );
      }

      if (link.can_view_quizzes) {
        promises.push(
          this.getChildQuizHistory(parentUserId, childId, { limit: 10 })
            .then(data => ({ quizzes: data }))
            .catch(() => ({ quizzes: null }))
        );
      }

      if (link.can_view_gamification) {
        promises.push(
          this.getChildGamificationStats(parentUserId, childId)
            .then(data => ({ gamification: data }))
            .catch(() => ({ gamification: null }))
        );
      }

      if (link.can_view_progress) {
        promises.push(
          this.getChildActivity(parentUserId, childId, { days: 7 })
            .then(data => ({ activity: data }))
            .catch(() => ({ activity: null }))
        );
      }

      const results = await Promise.all(promises);

      for (const result of results) {
        Object.assign(dashboardData, result);
      }

      // Cache the result (with circuit breaker)
      await this.safeCacheSet(
        cacheKey,
        dashboardData,
        CONSTANTS.PARENT_LINK.CACHE_TTL.CHILD_DASHBOARD
      );

      return dashboardData;
    } catch (error) {
      logger.error('Error getting child dashboard:', error);
      throw error;
    }
  }

  // =============================================================================
  // PARENT SCREEN ENDPOINTS
  // =============================================================================

  async getParentHome(parentUserId, locale = 'en', targetChildId = null) {
    try {
      // Try cache first
      const cacheKey = this.buildCacheKey(
        CONSTANTS.PARENT_LINK.CACHE_KEYS.PARENT_HOME,
        parentUserId
      );
      let cached = await this.safeCacheGet(cacheKey);

      // If target child requested, verify cache matches
      if (targetChildId && cached && cached.active_child?.id !== targetChildId) {
        cached = null; // Force refresh if mismatch
      }

      if (cached) return cached;

      let children = await this.getLinkedChildren(parentUserId);

      if (!children || children.length === 0) {
        return {
          children: [],
          active_child: null,
          has_children: false
        };
      }

      // Handle child switching if requested
      if (targetChildId) {
        const targetChild = children.find(c => c.student_id === targetChildId);
        if (targetChild && !targetChild.is_active_child) {
          // Update DB (this also invalidates cache)
          await this.setActiveChild({ parentUserId, studentUserId: targetChildId });

          // Update local state to reflect change
          children = children.map(c => ({
            ...c,
            is_active_child: c.student_id === targetChildId
          }));
        }
      }

      let activeChild = children.find(c => c.is_active_child);
      if (!activeChild) {
        activeChild = children[0];
        // Auto-set first child as active if none set
        if (!targetChildId) {
          // Optional: Persist this default? Maybe distinct task.
          // For now just treat as active for display.
        }
      }

      const childId = activeChild.student_id;
      const childIds = children.map(c => c.student_id);
      const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const now = new Date().toISOString();
      const today = new Date().toISOString().split('T')[0];
      const todayEnd = today + 'T23:59:59.999Z';
      const todayStart = today + 'T00:00:00.000Z';

      // Batch fetch data for active child
      const [
        pointsResult,
        streakResult,
        quizAttemptsResult,
        sessionsResult,
        upcomingExamsResult,
        todayEventsResult
      ] = await Promise.all([
        supabaseAdmin
          .from('user_points')
          .select('total_points, level')
          .eq('user_id', childId)
          .single(),
        supabaseAdmin
          .from('user_streaks')
          .select('current_streak, last_activity_date')
          .eq('user_id', childId)
          .single(),
        supabaseAdmin
          .from('quiz_attempts')
          .select('id, percentage:score, completed_at, quiz:quizzes(title)')
          .eq('user_id', childId)
          .eq('status', 'completed')
          .order('completed_at', { ascending: false })
          .limit(5), // Fetch last 5 exams
        supabaseAdmin
          .from('sessions')
          .select('id, duration_minutes, created_at')
          .eq('user_id', childId)
          .gte('created_at', oneWeekAgo)
          .limit(100),
        supabaseAdmin
          .from('calendar_events')
          .select('id, title, start_time, course:courses(title, color)')
          .eq('user_id', childId)
          .eq('event_type', 'exam')
          .gte('start_time', now)
          .order('start_time', { ascending: true })
          .limit(3),
        supabaseAdmin
          .from('calendar_events')
          .select('id, title, description, event_type, start_time, end_time, all_day, status, course:courses(id, title, color)')
          .eq('user_id', childId)
          .gte('start_time', todayStart)
          .lte('start_time', todayEnd)
          .order('start_time', { ascending: true })
          .limit(10)
      ]);

      if (quizAttemptsResult.error) {
        logger.error('Error fetching quiz attempts:', quizAttemptsResult.error);
      }

      const upcomingExams = (upcomingExamsResult.data || []).map(e => ({
        id: e.id,
        title: e.title,
        subject: e.course?.title || 'General',
        color: e.course?.color || '#4A90E2',
        date: e.start_time
      }));

      const todayEvents = (todayEventsResult.data || []).map(event => ({
        id: event.id,
        title: event.title,
        description: event.description,
        type: event.event_type,
        start_time: event.start_time,
        end_time: event.end_time,
        all_day: event.all_day,
        status: event.status,
        course: event.course ? {
          id: event.course.id,
          name: event.course.title,
          color: event.course.color
        } : null
      }));

      const weeklySessions = sessionsResult.data || [];
      const totalStudyMinutes = weeklySessions.reduce((sum, s) => sum + (s.duration_minutes || 0), 0);
      const totalStudyHours = Math.round((totalStudyMinutes / 60) * 10) / 10; // Round to 1 decimal place

      const lastActivity = streakResult.data?.last_activity_date;
      const isActiveToday = lastActivity && lastActivity.split('T')[0] === today;

      const normalizedLocale = normalizeLocale(locale);
      const weeklyGoals = CONSTANTS.PARENT_LINK.WEEKLY_GOALS;

      // Calculate average from recent quizzes for overall score
      const recentQuizzes = quizAttemptsResult.data || [];
      const avgScore = recentQuizzes.length > 0
        ? Math.round(recentQuizzes.reduce((sum, q) => sum + (q.percentage || 0), 0) / recentQuizzes.length)
        : 0;

      const result = {
        active_child: {
          id: childId,
          name: activeChild.student_name,
          avatar_url: activeChild.student_avatar,
          grade: activeChild.grade,
          is_active_today: isActiveToday,
          stats: {
            average_score: avgScore,
            total_points: pointsResult.data?.total_points || 0,
            current_streak: streakResult.data?.current_streak || 0
          },
          weekly_progress: {
            study_time: {
              current_hours: totalStudyHours,
              goal_hours: Math.round(weeklyGoals.STUDY_TIME_MINUTES / 60)
            },
            quizzes_completed: {
              current: recentQuizzes.length,
              goal: weeklyGoals.QUIZZES_COMPLETED
            }
          },
          events: todayEvents,
          upcoming_exams: upcomingExams
        }
      };

      // Cache the result (with circuit breaker)
      await this.safeCacheSet(
        cacheKey,
        result,
        CONSTANTS.PARENT_LINK.CACHE_TTL.PARENT_HOME
      );

      return result;
    } catch (error) {
      logger.error('Error getting parent home:', error);
      throw error;
    }
  }

  async getChildReports(parentUserId, childId, options = {}) {
    const { period = 'weekly', locale = 'en' } = options;

    try {
      await this.verifyParentChildAccess(parentUserId, childId, 'can_view_progress');

      const normalizedLocale = normalizeLocale(locale);

      // Try cache first (include locale in cache key)
      const cacheKey = this.buildCacheKey(
        CONSTANTS.PARENT_LINK.CACHE_KEYS.CHILD_REPORTS,
        parentUserId,
        childId,
        period,
        normalizedLocale
      );
      const cached = await this.safeCacheGet(cacheKey);
      if (cached) return cached;

      const now = new Date();
      let startDate;
      let periodDays;

      switch (period) {
        case 'monthly':
          periodDays = 30;
          startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          break;
        case 'all_time':
          // Cap "all_time" to 1 year to prevent unbounded queries
          periodDays = 365;
          startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
          break;
        default: // weekly
          periodDays = 7;
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      }

      const maxQuizAttempts = CONSTANTS.PARENT_LINK.MAX_QUIZ_ATTEMPTS_PER_QUERY;
      const maxActivityItems = CONSTANTS.PARENT_LINK.MAX_ACTIVITY_ITEMS;

      // Run queries in parallel for better performance
      // Note: sessions table doesn't exist yet, so we skip this query
      const [quizAttemptsResult, streakResult] = await Promise.all([
        supabaseAdmin
          .from('quiz_attempts')
          .select(`
            id, percentage:score, completed_at,
            quiz:quizzes(id, title, course_id)
          `)
          .eq('user_id', childId)
          .eq('status', 'completed')
          .gte('completed_at', startDate.toISOString())
          .order('completed_at', { ascending: false })
          .limit(maxQuizAttempts),
        supabaseAdmin
          .from('user_streaks')
          .select('current_streak, longest_streak')
          .eq('user_id', childId)
          .single()
      ]);

      // Handle errors
      if (quizAttemptsResult.error) {
        logger.error('Error fetching quiz attempts for reports:', quizAttemptsResult.error);
        throw new Error('Failed to fetch quiz data');
      }

      // Sessions query skipped - table doesn't exist yet
      const sessionsResult = { data: [], error: null };

      const quizAttempts = quizAttemptsResult.data || [];

      // Fetch course info in single query
      const courseIds = [...new Set(quizAttempts.map(a => a.quiz?.course_id).filter(Boolean))];
      const courseMap = {};

      if (courseIds.length > 0) {
        const { data: courses, error: coursesError } = await supabaseAdmin
          .from('courses')
          .select('id, title, color')
          .in('id', courseIds);

        if (!coursesError && courses) {
          courses.forEach(c => {
            courseMap[c.id] = { title: c.title, color: c.color };
          });
        }
      }

      // Build subject statistics with improved trend calculation
      const subjectStats = {};
      for (const attempt of quizAttempts) {
        const courseId = attempt.quiz?.course_id;
        const courseInfo = courseMap[courseId];
        const subject = courseInfo?.title || t(normalizedLocale, 'other');

        if (!subjectStats[subject]) {
          subjectStats[subject] = {
            name: subject,
            color: courseInfo?.color || '#4A90E2',
            scores: [],
            quizzes_completed: 0,
            timestamps: [] // For trend calculation
          };
        }
        subjectStats[subject].scores.push(attempt.percentage || 0);
        subjectStats[subject].timestamps.push(new Date(attempt.completed_at).getTime());
        subjectStats[subject].quizzes_completed++;
      }

      // Calculate subjects with improved trend analysis
      const subjects = Object.values(subjectStats).map(subject => {
        const avgScore = subject.scores.length > 0
          ? Math.round(subject.scores.reduce((a, b) => a + b, 0) / subject.scores.length)
          : 0;

        // Improved trend: compare first half vs second half of period (by time, not count)
        let changePercent = 0;
        let trend = 'stable';

        if (subject.scores.length >= 2) {
          const midpoint = startDate.getTime() + (now.getTime() - startDate.getTime()) / 2;

          const recentScores = [];
          const olderScores = [];

          for (let i = 0; i < subject.scores.length; i++) {
            if (subject.timestamps[i] >= midpoint) {
              recentScores.push(subject.scores[i]);
            } else {
              olderScores.push(subject.scores[i]);
            }
          }

          if (recentScores.length > 0 && olderScores.length > 0) {
            const recentAvg = recentScores.reduce((a, b) => a + b, 0) / recentScores.length;
            const olderAvg = olderScores.reduce((a, b) => a + b, 0) / olderScores.length;
            changePercent = Math.round(recentAvg - olderAvg);
            trend = changePercent > 5 ? 'improving' : changePercent < -5 ? 'declining' : 'stable';
          }
        }

        return {
          name: subject.name,
          color: subject.color,
          average_score: avgScore,
          quizzes_completed: subject.quizzes_completed,
          change_percent: changePercent,
          trend
        };
      });

      subjects.sort((a, b) => b.quizzes_completed - a.quizzes_completed);

      // Build recent activity with date labels
      const recentActivity = [];
      const todayStr = t(normalizedLocale, 'today');
      const yesterdayStr = t(normalizedLocale, 'yesterday_label');
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

      const formatDateLabel = (dateStr) => {
        const date = new Date(dateStr);
        if (date.toDateString() === now.toDateString()) return todayStr;
        if (date.toDateString() === yesterday.toDateString()) return yesterdayStr;
        return date.toLocaleDateString(normalizedLocale === 'ar' ? 'ar-EG' : 'en-US', {
          month: 'short',
          day: 'numeric'
        });
      };

      // Add quiz activities (limit to 5)
      for (const attempt of quizAttempts.slice(0, 5)) {
        recentActivity.push({
          type: 'quiz',
          title: attempt.quiz?.title || t(normalizedLocale, 'quiz'),
          score: attempt.percentage,
          date: attempt.completed_at,
          date_label: formatDateLabel(attempt.completed_at)
        });
      }

      // Add study session activities (limit to 5)
      for (const session of (sessionsResult.data || []).slice(0, 5)) {
        recentActivity.push({
          type: 'study_session',
          title: session.course?.title || t(normalizedLocale, 'studySession'),
          duration_minutes: session.duration_minutes,
          date: session.created_at,
          date_label: formatDateLabel(session.created_at)
        });
      }

      // Add streak milestone if applicable
      if (streakResult.data?.current_streak >= 7) {
        recentActivity.push({
          type: 'streak_milestone',
          title: t(normalizedLocale, 'streakDays', streakResult.data.current_streak),
          streak_days: streakResult.data.current_streak,
          date: now.toISOString(),
          date_label: todayStr
        });
      }

      // Sort by date descending
      recentActivity.sort((a, b) => new Date(b.date) - new Date(a.date));

      // Calculate summary statistics
      const sessions = sessionsResult.data || [];
      const totalStudyMinutes = sessions.reduce((sum, s) => sum + (s.duration_minutes || 0), 0);
      const totalStudyHours = Math.round((totalStudyMinutes / 60) * 10) / 10; // 1 decimal place

      const overallAvgScore = subjects.length > 0
        ? Math.round(subjects.reduce((sum, s) => sum + s.average_score * s.quizzes_completed, 0) /
          subjects.reduce((sum, s) => sum + s.quizzes_completed, 0))
        : 0;

      const result = {
        period,
        period_days: periodDays,
        date_range: {
          start: startDate.toISOString(),
          end: now.toISOString()
        },
        subjects,
        recent_activity: recentActivity.slice(0, 10),
        summary: {
          total_study_time_minutes: totalStudyMinutes,
          total_study_time_hours: totalStudyHours,
          study_time_display: totalStudyHours >= 1 ? `${totalStudyHours}h` : `${totalStudyMinutes}m`,
          total_sessions: sessions.length,
          quizzes_completed: quizAttempts.length,
          average_score: overallAvgScore,
          current_streak: streakResult.data?.current_streak || 0,
          longest_streak: streakResult.data?.longest_streak || 0
        }
      };

      // Cache the result
      await this.safeCacheSet(
        cacheKey,
        result,
        CONSTANTS.PARENT_LINK.CACHE_TTL.CHILD_REPORTS
      );

      return result;
    } catch (error) {
      logger.error('Error getting child reports:', error);
      throw error;
    }
  }

  async getChildSchedule(parentUserId, childId, options = {}, locale = 'en') {
    try {
      await this.verifyParentChildAccess(parentUserId, childId, 'can_view_study_plans');

      const normalizedLocale = normalizeLocale(locale);
      const now = new Date();

      // Parse and validate date range
      let startDate, endDate;

      if (options.start_date) {
        startDate = new Date(options.start_date);
        if (isNaN(startDate.getTime())) {
          throw new Error('Invalid start_date format');
        }
      } else {
        // Default to first day of current month
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      }

      if (options.end_date) {
        // Check if it's a date-only string (YYYY-MM-DD) to ensure inclusive range
        const isDateOnly = typeof options.end_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(options.end_date);

        endDate = new Date(options.end_date);
        if (isNaN(endDate.getTime())) {
          throw new Error('Invalid end_date format');
        }

        if (isDateOnly) {
          // If only date is provided, assume inclusive of the entire day (UTC)
          endDate.setUTCHours(23, 59, 59, 999);
        }
      } else {
        // Default to last day of current month
        endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
      }

      // Validate date range
      if (endDate < startDate) {
        throw new Error('end_date must be after start_date');
      }

      // Cap max date range to 3 months to prevent abuse
      const maxRangeMs = 90 * 24 * 60 * 60 * 1000; // 90 days
      if (endDate.getTime() - startDate.getTime() > maxRangeMs) {
        throw new Error('Date range cannot exceed 90 days');
      }

      const startDateStr = startDate.toISOString();
      const endDateStr = endDate.toISOString();

      // Try cache first
      const cacheKey = this.buildCacheKey(
        CONSTANTS.PARENT_LINK.CACHE_KEYS.CHILD_SCHEDULE,
        parentUserId,
        childId,
        startDate.toISOString().split('T')[0],
        endDate.toISOString().split('T')[0]
      );
      const cached = await this.safeCacheGet(cacheKey);
      if (cached) return cached;

      const maxEvents = CONSTANTS.PARENT_LINK.MAX_EVENTS_PER_QUERY;

      // Fetch events and upcoming exams in parallel
      const [eventsResult, upcomingExamsResult] = await Promise.all([
        supabaseAdmin
          .from('calendar_events')
          .select(`
            id, title, description, event_type, start_time, end_time,
            status, location, all_day,
            course:courses(id, title, color),
            quiz:quizzes(id, title)
          `)
          .eq('user_id', childId)
          .gte('start_time', startDateStr)
          .lte('start_time', endDateStr)
          .order('start_time', { ascending: true })
          .limit(maxEvents),
        supabaseAdmin
          .from('calendar_events')
          .select(`
            id, title, description, event_type, start_time, end_time,
            status, course:courses(id, title, color)
          `)
          .eq('user_id', childId)
          .eq('event_type', 'exam')
          .gte('start_time', now.toISOString().split('T')[0] + 'T00:00:00.000Z')
          .order('start_time', { ascending: true })
          .limit(10)
      ]);

      if (eventsResult.error) {
        logger.error('Error fetching calendar events:', eventsResult.error);
        throw new Error('Failed to fetch schedule');
      }

      if (upcomingExamsResult.error) {
        logger.warn('Error fetching upcoming exams:', upcomingExamsResult.error);
        // Non-fatal: continue without upcoming exams
      }

      const events = eventsResult.data || [];
      const upcomingExams = upcomingExamsResult.data || [];

      // Format events with consistent structure
      const formattedEvents = events.map(event => ({
        id: event.id,
        title: event.title,
        description: event.description,
        type: event.event_type,
        start_time: event.start_time,
        end_time: event.end_time,
        all_day: event.all_day || false,
        status: event.status || 'scheduled',
        location: event.location,
        course: event.course ? {
          id: event.course.id,
          name: event.course.title,
          color: event.course.color || '#4A90E2'
        } : null,
        quiz: event.quiz ? {
          id: event.quiz.id,
          name: event.quiz.title
        } : null
      }));

      // Format upcoming exams
      const formattedUpcomingExams = upcomingExams.map(exam => {
        const examDate = new Date(exam.start_time);
        const daysUntil = Math.ceil((examDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));

        return {
          id: exam.id,
          title: exam.title,
          description: exam.description,
          subject: exam.course?.title || t(normalizedLocale, 'general'),
          color: exam.course?.color || '#4A90E2',
          date: exam.start_time,
          end_date: exam.end_time,
          status: exam.status || 'scheduled',
          days_until: daysUntil,
          is_urgent: daysUntil <= 3 // Flag exams within 3 days
        };
      });

      // Group events by date for calendar view
      const eventsByDate = {};
      for (const event of formattedEvents) {
        const date = event.start_time.split('T')[0];
        if (!eventsByDate[date]) {
          eventsByDate[date] = [];
        }
        eventsByDate[date].push(event);
      }

      // Calculate date range metadata
      const totalDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000)) + 1;
      const daysWithEvents = Object.keys(eventsByDate).length;

      // Count events by type
      const eventTypeCounts = {};
      for (const event of formattedEvents) {
        const type = event.type || 'other';
        eventTypeCounts[type] = (eventTypeCounts[type] || 0) + 1;
      }

      const result = {
        date_range: {
          start_date: startDateStr,
          end_date: endDateStr,
          total_days: totalDays,
          days_with_events: daysWithEvents
        },
        events: formattedEvents,
        events_by_date: eventsByDate,
        event_counts: {
          total: formattedEvents.length,
          by_type: eventTypeCounts
        },
        upcoming_exams: {
          items: formattedUpcomingExams,
          total: formattedUpcomingExams.length,
          urgent_count: formattedUpcomingExams.filter(e => e.is_urgent).length
        }
      };

      // Cache the result
      await this.safeCacheSet(
        cacheKey,
        result,
        CONSTANTS.PARENT_LINK.CACHE_TTL.CHILD_SCHEDULE
      );

      return result;
    } catch (error) {
      logger.error('Error getting child schedule:', error);
      throw error;
    }
  }

  async getChildUpcomingExams(parentUserId, childId, locale = 'en') {
    try {
      await this.verifyParentChildAccess(parentUserId, childId, 'can_view_quizzes');

      const today = new Date().toISOString().split('T')[0];
      const { data: events, error } = await supabaseAdmin
        .from('calendar_events')
        .select('id, title, start_time, end_time, event_type, course:courses(title, color)')
        .eq('user_id', childId)
        .eq('event_type', 'exam')
        .gte('start_time', today + 'T00:00:00.000Z')
        .order('start_time', { ascending: true });

      if (error) throw new Error(`Failed to fetch upcoming exams: ${error.message}`);

      return {
        exams: (events || []).map(e => ({
          id: e.id,
          title: e.title,
          subject: e.course?.title || 'General',
          color: e.course?.color || '#4A90E2',
          date: e.start_time,
          end_date: e.end_time
        })),
        count: events ? events.length : 0
      };
    } catch (error) {
      logger.error('Error getting upcoming exams:', error);
      throw error;
    }
  }

  async getChildExamHistory(parentUserId, childId, pagination, locale = 'en') {
    // Reuse existing quiz history logic as Quizzes = Exams currently
    return this.getChildQuizHistory(parentUserId, childId, pagination, locale);
  }

  async getParentNotifications(parentUserId, options = {}) {
    const { limit = 50, offset = 0, type = null } = options;
    const safeLimit = Math.min(limit, CONSTANTS.PARENT_LINK.MAX_NOTIFICATIONS_PER_QUERY);

    try {
      let query = supabaseAdmin
        .from('notifications')
        .select('*', { count: 'exact' })
        .eq('user_id', parentUserId)
        .order('created_at', { ascending: false })
        .range(offset, offset + safeLimit - 1);

      if (type) {
        query = query.eq('type', type);
      }

      const { data: notifications, error, count } = await query;

      if (error) throw error;

      const { data: typeCounts } = await supabaseAdmin
        .from('notifications')
        .select('type')
        .eq('user_id', parentUserId)
        .eq('is_read', false);

      const counts = {
        alerts: 0,
        achievements: 0,
        reminders: 0,
        total_unread: 0
      };

      for (const n of typeCounts || []) {
        counts.total_unread++;
        if (['low_score_alert', 'missed_session', 'low_activity'].includes(n.type)) {
          counts.alerts++;
        } else if (['achievement_unlocked', 'badge_earned', 'level_up'].includes(n.type)) {
          counts.achievements++;
        } else if (['upcoming_quiz', 'study_reminder', 'exam_reminder'].includes(n.type)) {
          counts.reminders++;
        }
      }

      const formattedNotifications = (notifications || []).map(n => ({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        data: n.data,
        is_read: n.is_read,
        created_at: n.created_at,
        action_url: n.action_url
      }));

      return {
        counts,
        notifications: formattedNotifications,
        pagination: {
          limit: safeLimit,
          offset,
          total: count,
          has_more: offset + safeLimit < count
        }
      };
    } catch (error) {
      logger.error('Error getting parent notifications:', error);
      throw error;
    }
  }

  async getParentSettings(parentUserId, locale = 'en') {
    try {
      const normalizedLocale = normalizeLocale(locale);
      const children = await this.getLinkedChildren(parentUserId);

      const { data: settings } = await supabaseAdmin
        .from('user_settings')
        .select('*')
        .eq('user_id', parentUserId)
        .single();

      const { data: profile } = await supabaseAdmin
        .from('users')
        .select('id, name, email, avatar_url')
        .eq('id', parentUserId)
        .single();

      const formattedChildren = children.map(child => ({
        id: child.student_id,
        name: child.student_name,
        avatar_url: child.student_avatar,
        grade: child.grade,
        is_active_child: child.is_active_child,
        status: child.is_active_today ? t(normalizedLocale, 'active') : t(normalizedLocale, 'inactive'),
        link_id: child.link_id
      }));

      return {
        profile: {
          id: profile?.id,
          name: profile?.name,
          email: profile?.email,
          avatar_url: profile?.avatar_url
        },
        children: formattedChildren,
        preferences: {
          push_notifications: settings?.push_notifications_enabled ?? true,
          email_notifications: settings?.email_notifications_enabled ?? true,
          dark_mode: settings?.theme === 'dark',
          language: settings?.language || (normalizedLocale === 'ar' ? 'العربية' : 'English')
        }
      };
    } catch (error) {
      logger.error('Error getting parent settings:', error);
      throw error;
    }
  }

  async expireStaleRequests() {
    try {
      const { data: expiredRequests, error } = await supabaseAdmin
        .from('parent_link_requests')
        .update({
          status: 'expired',
          updated_at: new Date()
        })
        .eq('status', 'pending')
        .lt('expires_at', new Date().toISOString())
        .select();

      if (error) {
        logger.error('Error expiring stale requests:', error);
        throw new Error('Failed to expire stale requests');
      }

      const count = expiredRequests?.length || 0;

      for (const request of expiredRequests || []) {
        await auditLogService.logRequestExpired({
          parentUserId: request.parent_user_id,
          studentUserId: request.student_user_id,
          requestId: request.request_id
        });
      }

      logger.info(`Expired ${count} stale link requests`);
      return count;
    } catch (error) {
      logger.error('Error in expireStaleRequests:', error);
      throw error;
    }
  }

  // =============================================================================
  // SCALABILITY OPTIMIZATION (2026-01-31)
  // Phase 2: Composite endpoints to eliminate N+1 API calls
  // =============================================================================

  /**
   * Get lightweight summary for a single child (stats only, no lists)
   * Used for child cards/widgets — avoids the overhead of full dashboard
   */
  async getChildSummary(parentUserId, childId) {
    try {
      await this.verifyParentChildAccess(parentUserId, childId);

      const cacheKey = this.buildCacheKey(
        CONSTANTS.PARENT_LINK.CACHE_KEYS.CHILD_SUMMARY,
        parentUserId,
        childId
      );
      const cached = await this.safeCacheGet(cacheKey);
      if (cached) return cached;

      // Batch fetch all stats in parallel — 3 queries total
      const [pointsResult, streakResult, quizResult] = await Promise.all([
        supabaseAdmin
          .from('user_points')
          .select('total_points, level')
          .eq('user_id', childId)
          .single(),
        supabaseAdmin
          .from('user_streaks')
          .select('current_streak, last_activity_date')
          .eq('user_id', childId)
          .single(),
        supabaseAdmin
          .from('quiz_attempts')
          .select('score')
          .eq('user_id', childId)
          .eq('status', 'completed')
          .order('completed_at', { ascending: false })
          .limit(10),
      ]);

      const today = new Date().toISOString().split('T')[0];
      const lastActivity = streakResult.data?.last_activity_date;

      const scores = (quizResult.data || []).map(q => q.score).filter(s => s != null);
      const avgScore = scores.length > 0
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null;

      const summary = {
        child_id: childId,
        total_points: pointsResult.data?.total_points || 0,
        level: pointsResult.data?.level || 1,
        current_streak: streakResult.data?.current_streak || 0,
        is_active_today: lastActivity ? lastActivity.split('T')[0] === today : false,
        last_activity: lastActivity || null,
        average_score: avgScore,
      };

      await this.safeCacheSet(
        cacheKey,
        summary,
        CONSTANTS.PARENT_LINK.CACHE_TTL.CHILD_SUMMARY
      );

      return summary;
    } catch (error) {
      logger.error('Error in getChildSummary:', error);
      throw error;
    }
  }

  /**
   * Get summaries for ALL linked children in one request
   * Eliminates N separate API calls from client — single batch fetch
   */
  async getChildrenOverview(parentUserId) {
    try {
      const cacheKey = this.buildCacheKey(
        CONSTANTS.PARENT_LINK.CACHE_KEYS.CHILDREN_OVERVIEW,
        parentUserId
      );
      const cached = await this.safeCacheGet(cacheKey);
      if (cached) return cached;

      // Get linked children (already cached and batch-fetched)
      const children = await this.getLinkedChildren(parentUserId);
      if (!children || children.length === 0) {
        return { children: [], count: 0 };
      }

      const childIds = children.map(c => c.student_id);

      // Batch fetch all stats for all children in 3 queries (not N*3)
      const [pointsResult, streaksResult, quizResult] = await Promise.all([
        supabaseAdmin
          .from('user_points')
          .select('user_id, total_points, level')
          .in('user_id', childIds),
        supabaseAdmin
          .from('user_streaks')
          .select('user_id, current_streak, last_activity_date')
          .in('user_id', childIds),
        supabaseAdmin
          .from('quiz_attempts')
          .select('user_id, score')
          .in('user_id', childIds)
          .eq('status', 'completed')
          .order('completed_at', { ascending: false })
          .limit(childIds.length * 10), // 10 recent quizzes per child
      ]);

      // Index by user_id
      const pointsMap = new Map();
      (pointsResult.data || []).forEach(p => pointsMap.set(p.user_id, p));

      const streaksMap = new Map();
      (streaksResult.data || []).forEach(s => streaksMap.set(s.user_id, s));

      // Group quiz scores by user_id, take avg of last 10
      const quizScoresMap = new Map();
      (quizResult.data || []).forEach(q => {
        if (!quizScoresMap.has(q.user_id)) quizScoresMap.set(q.user_id, []);
        const scores = quizScoresMap.get(q.user_id);
        if (scores.length < 10) scores.push(q.score);
      });

      const today = new Date().toISOString().split('T')[0];

      const overview = children.map(child => {
        const points = pointsMap.get(child.student_id);
        const streak = streaksMap.get(child.student_id);
        const scores = (quizScoresMap.get(child.student_id) || []).filter(s => s != null);
        const lastActivity = streak?.last_activity_date;

        return {
          ...child,
          total_points: points?.total_points || 0,
          level: points?.level || 1,
          current_streak: streak?.current_streak || 0,
          is_active_today: lastActivity ? lastActivity.split('T')[0] === today : false,
          last_activity: lastActivity || null,
          average_score: scores.length > 0
            ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
            : null,
        };
      });

      const result = { children: overview, count: overview.length };

      await this.safeCacheSet(
        cacheKey,
        result,
        CONSTANTS.PARENT_LINK.CACHE_TTL.CHILDREN_OVERVIEW
      );

      return result;
    } catch (error) {
      logger.error('Error in getChildrenOverview:', error);
      throw error;
    }
  }
}

module.exports = new ParentLinkService();
