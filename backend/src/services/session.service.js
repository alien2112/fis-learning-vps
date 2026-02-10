const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const crypto = require('crypto');

class SessionService {
  /**
   * Create active session
   */
  async createSession({ userId, deviceId, accessToken, refreshTokenId, ipAddress, expiresAt }) {
    try {
      const accessTokenHash = this.hashToken(accessToken);

      const { data, error } = await supabaseAdmin
        .from('active_sessions')
        .insert({
          user_id: userId,
          device_id: deviceId,
          access_token_hash: accessTokenHash,
          refresh_token_id: refreshTokenId,
          ip_address: ipAddress,
          expires_at: expiresAt,
        })
        .select()
        .single();

      if (error) throw error;

      logger.info('Session created', { userId, sessionId: data.id, deviceId });
      return data;
    } catch (error) {
      logger.error('Failed to create session:', { error: error.message, userId });
      throw error;
    }
  }

  /**
   * Get user's active sessions
   */
  async getUserSessions(userId) {
    try {
      const { data, error } = await supabaseAdmin
        .from('active_sessions')
        .select(`
          *,
          user_devices (
            id,
            device_name,
            device_type,
            os,
            browser,
            is_trusted,
            last_used_at
          )
        `)
        .eq('user_id', userId)
        .gte('expires_at', new Date().toISOString())
        .order('last_activity_at', { ascending: false });

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('Failed to get user sessions:', { error: error.message, userId });
      return [];
    }
  }

  /**
   * Update session activity
   */
  async updateActivity(sessionId) {
    try {
      await supabaseAdmin
        .from('active_sessions')
        .update({ last_activity_at: new Date().toISOString() })
        .eq('id', sessionId);
    } catch (error) {
      logger.error('Failed to update session activity:', { error: error.message, sessionId });
      // Don't throw - this is non-critical
    }
  }

  /**
   * Revoke a specific session
   */
  async revokeSession(userId, sessionId) {
    try {
      // Get session first to revoke refresh token
      const { data: session } = await supabaseAdmin
        .from('active_sessions')
        .select('refresh_token_id')
        .eq('id', sessionId)
        .eq('user_id', userId)
        .single();

      if (session?.refresh_token_id) {
        // Revoke refresh token
        await supabaseAdmin
          .from('refresh_tokens')
          .update({
            revoked: true,
            revoked_at: new Date().toISOString(),
            revoke_reason: 'User logged out from device',
          })
          .eq('id', session.refresh_token_id);
      }

      // Delete session
      const { error } = await supabaseAdmin
        .from('active_sessions')
        .delete()
        .eq('id', sessionId)
        .eq('user_id', userId);

      if (error) throw error;

      logger.info('Session revoked', { userId, sessionId });
    } catch (error) {
      logger.error('Failed to revoke session:', { error: error.message, userId, sessionId });
      throw error;
    }
  }

  /**
   * Revoke all user sessions except current
   */
  async revokeAllOtherSessions(userId, currentSessionId) {
    try {
      // Get all sessions except current
      const { data: sessions } = await supabaseAdmin
        .from('active_sessions')
        .select('id, refresh_token_id')
        .eq('user_id', userId)
        .neq('id', currentSessionId);

      if (sessions && sessions.length > 0) {
        // Revoke all refresh tokens
        const refreshTokenIds = sessions
          .filter(s => s.refresh_token_id)
          .map(s => s.refresh_token_id);

        if (refreshTokenIds.length > 0) {
          await supabaseAdmin
            .from('refresh_tokens')
            .update({
              revoked: true,
              revoked_at: new Date().toISOString(),
              revoke_reason: 'User logged out from all devices',
            })
            .in('id', refreshTokenIds);
        }

        // Delete all sessions
        await supabaseAdmin
          .from('active_sessions')
          .delete()
          .eq('user_id', userId)
          .neq('id', currentSessionId);

        logger.info('All other sessions revoked', { userId, count: sessions.length });
      }
    } catch (error) {
      logger.error('Failed to revoke all sessions:', { error: error.message, userId });
      throw error;
    }
  }

  /**
   * Revoke ALL user sessions (including current)
   */
  async revokeAllSessions(userId) {
    try {
      // Get all sessions
      const { data: sessions } = await supabaseAdmin
        .from('active_sessions')
        .select('refresh_token_id')
        .eq('user_id', userId);

      if (sessions && sessions.length > 0) {
        // Revoke all refresh tokens
        const refreshTokenIds = sessions
          .filter(s => s.refresh_token_id)
          .map(s => s.refresh_token_id);

        if (refreshTokenIds.length > 0) {
          await supabaseAdmin
            .from('refresh_tokens')
            .update({
              revoked: true,
              revoked_at: new Date().toISOString(),
              revoke_reason: 'Password changed / Security action',
            })
            .in('id', refreshTokenIds);
        }

        // Delete all sessions
        await supabaseAdmin
          .from('active_sessions')
          .delete()
          .eq('user_id', userId);

        logger.info('All sessions revoked', { userId, count: sessions.length });
      }
    } catch (error) {
      logger.error('Failed to revoke all sessions:', { error: error.message, userId });
      throw error;
    }
  }

  /**
   * Clean up expired sessions
   */
  async cleanupExpiredSessions() {
    try {
      const { data, error } = await supabaseAdmin
        .from('active_sessions')
        .delete()
        .lt('expires_at', new Date().toISOString())
        .select('id');

      if (error) throw error;

      const count = data?.length || 0;
      if (count > 0) {
        logger.info(`Cleaned up ${count} expired sessions`);
      }

      return count;
    } catch (error) {
      logger.error('Failed to cleanup expired sessions:', { error: error.message });
      return 0;
    }
  }

  /**
   * Hash token for storage
   */
  hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Get session statistics for user
   */
  async getSessionStats(userId) {
    try {
      const sessions = await this.getUserSessions(userId);

      const stats = {
        totalActiveSessions: sessions.length,
        trustedDevices: sessions.filter(s => s.user_devices?.is_trusted).length,
        newDevices: sessions.filter(s => !s.user_devices?.is_trusted).length,
        recentActivity: sessions[0]?.last_activity_at || null,
      };

      return stats;
    } catch (error) {
      logger.error('Failed to get session stats:', { error: error.message, userId });
      return null;
    }
  }
}

module.exports = new SessionService();
