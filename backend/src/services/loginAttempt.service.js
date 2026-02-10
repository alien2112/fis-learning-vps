const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const { AccountLockedError } = require('../utils/errors/CustomError');

class LoginAttemptService {
  /**
   * Record a login attempt
   */
  async recordAttempt({ email, userId = null, success, ipAddress = null, userAgent = null, failureReason = null }) {
    try {
      await supabaseAdmin.rpc('record_login_attempt', {
        p_email: email,
        p_user_id: userId,
        p_success: success,
        p_ip_address: ipAddress,
        p_user_agent: userAgent,
        p_failure_reason: failureReason,
      });

      logger.info('Login attempt recorded', {
        email,
        userId,
        success,
        ipAddress,
        failureReason,
      });
    } catch (error) {
      logger.error('Failed to record login attempt:', { error: error.message });
      // Don't throw - this shouldn't block login flow
    }
  }

  /**
   * Check if account is locked
   */
  async isAccountLocked(userId) {
    try {
      const { data, error } = await supabaseAdmin.rpc('is_account_locked', {
        p_user_id: userId,
      });

      if (error) throw error;

      return data === true;
    } catch (error) {
      logger.error('Failed to check account lock status:', { error: error.message, userId });
      return false; // Fail open for availability
    }
  }

  /**
   * Get account lock details
   */
  async getAccountLock(userId) {
    try {
      const { data, error } = await supabaseAdmin
        .from('account_locks')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (error && error.code !== 'PGRST116') { // Not found is OK
        throw error;
      }

      return data;
    } catch (error) {
      logger.error('Failed to get account lock:', { error: error.message, userId });
      return null;
    }
  }

  /**
   * Lock an account
   */
  async lockAccount(userId, durationMinutes = 15, reason = 'Too many failed login attempts') {
    try {
      await supabaseAdmin.rpc('lock_account', {
        p_user_id: userId,
        p_duration_minutes: durationMinutes,
        p_reason: reason,
      });

      logger.warn('Account locked', { userId, durationMinutes, reason });
    } catch (error) {
      logger.error('Failed to lock account:', { error: error.message, userId });
    }
  }

  /**
   * Unlock an account (admin action)
   */
  async unlockAccount(userId) {
    try {
      await supabaseAdmin.rpc('unlock_account', {
        p_user_id: userId,
      });

      logger.info('Account unlocked', { userId });
    } catch (error) {
      logger.error('Failed to unlock account:', { error: error.message, userId });
      throw error;
    }
  }

  /**
   * Get failed login attempts count (last 15 minutes)
   */
  async getRecentFailedAttempts(userId) {
    try {
      const { data, error } = await supabaseAdmin
        .from('login_attempts')
        .select('id')
        .eq('user_id', userId)
        .eq('success', false)
        .gte('attempted_at', new Date(Date.now() - 15 * 60 * 1000).toISOString())
        .order('attempted_at', { ascending: false });

      if (error) throw error;

      return data?.length || 0;
    } catch (error) {
      logger.error('Failed to get recent failed attempts:', { error: error.message, userId });
      return 0;
    }
  }

  /**
   * Get login history for user
   */
  async getLoginHistory(userId, limit = 10) {
    try {
      const { data, error } = await supabaseAdmin
        .from('login_attempts')
        .select('*')
        .eq('user_id', userId)
        .order('attempted_at', { ascending: false })
        .limit(limit);

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('Failed to get login history:', { error: error.message, userId });
      return [];
    }
  }

  /**
   * Check and enforce account lock before login
   */
  async checkAndEnforceLock(userId) {
    const isLocked = await this.isAccountLocked(userId);

    if (isLocked) {
      const lockDetails = await this.getAccountLock(userId);
      throw new AccountLockedError(lockDetails?.locked_until);
    }
  }
}

module.exports = new LoginAttemptService();
