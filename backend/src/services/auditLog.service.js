const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const fs = require('fs').promises;
const path = require('path');

/**
 * Audit Log Service
 * Handles logging of all parent-link related actions for compliance and security
 *
 * PRODUCTION HARDENING (2026-01-21):
 * - Adds retry queue for failed audit logs
 * - Persists failed logs to disk as fallback
 * - Ensures compliance logs are never silently dropped
 */

// Retry configuration
const RETRY_CONFIG = {
  maxRetries: 3,
  retryDelayMs: 5000,       // 5 seconds between retries
  maxQueueSize: 1000,       // Max items in memory queue
  flushIntervalMs: 30000,   // Flush queue every 30 seconds
  persistPath: process.env.AUDIT_LOG_PERSIST_PATH || './data/audit-log-queue.json'
};

// In-memory retry queue
const retryQueue = [];
let flushTimer = null;
let isProcessingQueue = false;

class AuditLogService {
  constructor() {
    // Start queue processor on initialization
    this._startQueueProcessor();
    // Load any persisted failed logs
    this._loadPersistedQueue();
  }

  /**
   * Start periodic queue processing
   */
  _startQueueProcessor() {
    if (flushTimer) return;

    flushTimer = setInterval(() => {
      this._processRetryQueue();
    }, RETRY_CONFIG.flushIntervalMs);

    // Don't keep process alive just for this timer
    if (flushTimer.unref) {
      flushTimer.unref();
    }

    logger.info('Audit log retry processor started', {
      flushInterval: RETRY_CONFIG.flushIntervalMs
    });
  }

  /**
   * Load persisted queue from disk on startup
   */
  async _loadPersistedQueue() {
    try {
      const data = await fs.readFile(RETRY_CONFIG.persistPath, 'utf8');
      const persistedItems = JSON.parse(data);

      if (Array.isArray(persistedItems) && persistedItems.length > 0) {
        retryQueue.push(...persistedItems);
        logger.info('Loaded persisted audit logs for retry', {
          count: persistedItems.length
        });

        // Clear the file after loading
        await fs.unlink(RETRY_CONFIG.persistPath).catch(() => {});
      }
    } catch (error) {
      // File doesn't exist or is invalid - that's fine
      if (error.code !== 'ENOENT') {
        logger.debug('Could not load persisted audit queue', { error: error.message });
      }
    }
  }

  /**
   * Persist queue to disk (called on shutdown or when queue is full)
   */
  async _persistQueue() {
    if (retryQueue.length === 0) return;

    try {
      // Ensure directory exists
      const dir = path.dirname(RETRY_CONFIG.persistPath);
      await fs.mkdir(dir, { recursive: true }).catch(() => {});

      await fs.writeFile(
        RETRY_CONFIG.persistPath,
        JSON.stringify(retryQueue, null, 2),
        'utf8'
      );

      logger.info('Persisted audit log queue to disk', {
        count: retryQueue.length,
        path: RETRY_CONFIG.persistPath
      });
    } catch (error) {
      logger.error('Failed to persist audit log queue', {
        error: error.message,
        queueSize: retryQueue.length
      });
    }
  }

  /**
   * Process retry queue - attempt to insert failed logs
   */
  async _processRetryQueue() {
    if (isProcessingQueue || retryQueue.length === 0) return;

    isProcessingQueue = true;
    const processedCount = { success: 0, failed: 0, dropped: 0 };

    try {
      const itemsToProcess = [...retryQueue];
      retryQueue.length = 0; // Clear queue

      for (const item of itemsToProcess) {
        try {
          const { error } = await supabaseAdmin
            .from('parent_link_audit_logs')
            .insert(item.data);

          if (error) {
            throw error;
          }

          processedCount.success++;
        } catch (error) {
          item.retryCount = (item.retryCount || 0) + 1;

          if (item.retryCount < RETRY_CONFIG.maxRetries) {
            // Re-queue for another attempt
            retryQueue.push(item);
            processedCount.failed++;
          } else {
            // Max retries exceeded - log and drop
            logger.error('Audit log permanently failed after max retries', {
              action: item.data.action,
              actorUserId: item.data.actor_user_id,
              retryCount: item.retryCount,
              error: error.message
            });
            processedCount.dropped++;
          }
        }
      }

      if (processedCount.success > 0 || processedCount.dropped > 0) {
        logger.info('Audit log retry queue processed', processedCount);
      }

      // Persist remaining items if queue is getting large
      if (retryQueue.length > RETRY_CONFIG.maxQueueSize / 2) {
        await this._persistQueue();
      }
    } catch (error) {
      logger.error('Error processing audit log retry queue', {
        error: error.message
      });
    } finally {
      isProcessingQueue = false;
    }
  }

  /**
   * Add item to retry queue
   */
  _addToRetryQueue(logData) {
    if (retryQueue.length >= RETRY_CONFIG.maxQueueSize) {
      // Queue is full - persist to disk and log warning
      logger.warn('Audit log retry queue full, persisting to disk', {
        queueSize: retryQueue.length
      });
      this._persistQueue();

      // Make room by removing oldest items
      retryQueue.splice(0, Math.floor(RETRY_CONFIG.maxQueueSize / 4));
    }

    retryQueue.push({
      data: logData,
      retryCount: 0,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Graceful shutdown - persist queue and stop processor
   */
  async shutdown() {
    if (flushTimer) {
      clearInterval(flushTimer);
      flushTimer = null;
    }

    // Final queue processing attempt
    await this._processRetryQueue();

    // Persist any remaining items
    await this._persistQueue();

    logger.info('Audit log service shut down', {
      remainingQueueSize: retryQueue.length
    });
  }

  /**
   * Get retry queue statistics
   */
  getQueueStats() {
    return {
      queueSize: retryQueue.length,
      maxQueueSize: RETRY_CONFIG.maxQueueSize,
      isProcessing: isProcessingQueue
    };
  }
  /**
   * Log an audit event
   * @param {Object} params - Audit log parameters
   * @param {string} params.actorUserId - User performing the action
   * @param {string} params.actorRole - Role of the actor (parent, student, admin)
   * @param {string} params.action - Action type (from audit_action_type enum)
   * @param {string} [params.targetType] - Type of target (request, link)
   * @param {string} [params.targetId] - ID of the target
   * @param {string} [params.parentUserId] - Parent user involved
   * @param {string} [params.studentUserId] - Student user involved
   * @param {Object} [params.metadata] - Additional context
   * @param {boolean} [params.success=true] - Whether the action succeeded
   * @param {string} [params.errorMessage] - Error message if failed
   * @returns {Promise<Object>} Created audit log entry
   */
  async log({
    actorUserId,
    actorRole,
    action,
    targetType = null,
    targetId = null,
    parentUserId = null,
    studentUserId = null,
    metadata = {},
    success = true,
    errorMessage = null
  }) {
    // Prepare log data
    const logData = {
      actor_user_id: actorUserId,
      actor_role: actorRole,
      action,
      target_type: targetType,
      target_id: targetId,
      parent_user_id: parentUserId,
      student_user_id: studentUserId,
      metadata,
      success,
      error_message: errorMessage
    };

    try {
      const { data, error } = await supabaseAdmin
        .from('parent_link_audit_logs')
        .insert(logData)
        .select()
        .single();

      if (error) {
        logger.error('Failed to create audit log, queuing for retry:', {
          error: error.message,
          action
        });
        // Queue for retry instead of silently dropping
        this._addToRetryQueue(logData);
        return null;
      }

      logger.info(`Audit log created: ${action} by ${actorUserId}`, {
        auditId: data.audit_id,
        action,
        success
      });

      return data;
    } catch (error) {
      logger.error('Error in audit log service, queuing for retry:', {
        error: error.message,
        action
      });
      // Queue for retry instead of silently dropping
      this._addToRetryQueue(logData);
      // Don't throw - audit logging should not break main operations
      return null;
    }
  }

  /**
   * Log request creation
   */
  async logRequestCreated({ parentUserId, studentUserId, requestId, metadata = {} }) {
    return this.log({
      actorUserId: parentUserId,
      actorRole: 'parent',
      action: 'request_created',
      targetType: 'request',
      targetId: requestId,
      parentUserId,
      studentUserId,
      metadata
    });
  }

  /**
   * Log request approval
   */
  async logRequestApproved({ studentUserId, parentUserId, requestId, metadata = {} }) {
    return this.log({
      actorUserId: studentUserId,
      actorRole: 'student',
      action: 'request_approved',
      targetType: 'request',
      targetId: requestId,
      parentUserId,
      studentUserId,
      metadata
    });
  }

  /**
   * Log request rejection
   */
  async logRequestRejected({ studentUserId, parentUserId, requestId, metadata = {} }) {
    return this.log({
      actorUserId: studentUserId,
      actorRole: 'student',
      action: 'request_rejected',
      targetType: 'request',
      targetId: requestId,
      parentUserId,
      studentUserId,
      metadata
    });
  }

  /**
   * Log request expiration
   */
  async logRequestExpired({ parentUserId, studentUserId, requestId, metadata = {} }) {
    return this.log({
      actorUserId: parentUserId,
      actorRole: 'parent',
      action: 'request_expired',
      targetType: 'request',
      targetId: requestId,
      parentUserId,
      studentUserId,
      metadata
    });
  }

  /**
   * Log link creation
   */
  async logLinkCreated({ parentUserId, studentUserId, linkId, actorUserId, actorRole = null, metadata = {} }) {
    const resolvedActorRole = actorRole
      || (actorUserId === parentUserId ? 'parent' : (actorUserId === studentUserId ? 'student' : 'unknown'));

    return this.log({
      actorUserId,
      actorRole: resolvedActorRole,
      action: 'link_created',
      targetType: 'link',
      targetId: linkId,
      parentUserId,
      studentUserId,
      metadata
    });
  }

  /**
   * Log link revocation
   */
  async logLinkRevoked({ actorUserId, actorRole, parentUserId, studentUserId, linkId, metadata = {} }) {
    return this.log({
      actorUserId,
      actorRole,
      action: 'link_revoked',
      targetType: 'link',
      targetId: linkId,
      parentUserId,
      studentUserId,
      metadata
    });
  }

  /**
   * Log OTP generation
   */
  async logOtpGenerated({ parentUserId, studentUserId, requestId, metadata = {} }) {
    return this.log({
      actorUserId: parentUserId,
      actorRole: 'parent',
      action: 'otp_generated',
      targetType: 'request',
      targetId: requestId,
      parentUserId,
      studentUserId,
      metadata
    });
  }

  /**
   * Log successful OTP verification
   */
  async logOtpVerified({ parentUserId, studentUserId, requestId, metadata = {} }) {
    return this.log({
      actorUserId: parentUserId,
      actorRole: 'parent',
      action: 'otp_verified',
      targetType: 'request',
      targetId: requestId,
      parentUserId,
      studentUserId,
      metadata,
      success: true
    });
  }

  /**
   * Log failed OTP verification
   */
  async logOtpFailed({ parentUserId, studentUserId, requestId, errorMessage, metadata = {} }) {
    return this.log({
      actorUserId: parentUserId,
      actorRole: 'parent',
      action: 'otp_failed',
      targetType: 'request',
      targetId: requestId,
      parentUserId,
      studentUserId,
      metadata,
      success: false,
      errorMessage
    });
  }

  /**
   * Log active child change
   */
  async logActiveChildChanged({ parentUserId, studentUserId, linkId, metadata = {} }) {
    return this.log({
      actorUserId: parentUserId,
      actorRole: 'parent',
      action: 'active_child_changed',
      targetType: 'link',
      targetId: linkId,
      parentUserId,
      studentUserId,
      metadata
    });
  }

  /**
   * Get audit logs for a user
   * @param {string} userId - User ID to get logs for
   * @param {Object} options - Query options
   * @param {number} [options.limit=50] - Number of logs to return
   * @param {number} [options.offset=0] - Offset for pagination
   * @param {string[]} [options.actions] - Filter by specific actions
   * @param {Date} [options.startDate] - Filter logs after this date
   * @param {Date} [options.endDate] - Filter logs before this date
   * @returns {Promise<Object>} Audit logs and count
   */
  async getUserLogs(userId, options = {}) {
    try {
      const {
        limit = 50,
        offset = 0,
        actions = null,
        startDate = null,
        endDate = null
      } = options;

      let query = supabaseAdmin
        .from('parent_link_audit_logs')
        .select('*', { count: 'exact' })
        .or(`actor_user_id.eq.${userId},parent_user_id.eq.${userId},student_user_id.eq.${userId}`)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (actions && actions.length > 0) {
        query = query.in('action', actions);
      }

      if (startDate) {
        query = query.gte('created_at', startDate.toISOString());
      }

      if (endDate) {
        query = query.lte('created_at', endDate.toISOString());
      }

      const { data, error, count } = await query;

      if (error) {
        logger.error('Failed to fetch audit logs:', error);
        throw error;
      }

      return {
        logs: data || [],
        count: count || 0,
        limit,
        offset
      };
    } catch (error) {
      logger.error('Error fetching audit logs:', error);
      throw new Error(`Failed to fetch audit logs: ${error.message}`);
    }
  }

  /**
   * Get audit logs for a specific link
   * @param {string} linkId - Link ID
   * @param {number} limit - Maximum number of results (default: 100)
   * @returns {Promise<Array>} Audit logs for the link
   */
  async getLinkLogs(linkId, limit = 100) {
    try {
      // Enforce maximum limit to prevent memory issues
      const safeLimit = Math.min(limit, 500);

      const { data, error } = await supabaseAdmin
        .from('parent_link_audit_logs')
        .select('*')
        .eq('target_id', linkId)
        .eq('target_type', 'link')
        .order('created_at', { ascending: false })
        .limit(safeLimit);

      if (error) {
        logger.error('Failed to fetch link audit logs:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      logger.error('Error fetching link audit logs:', error);
      throw new Error(`Failed to fetch link audit logs: ${error.message}`);
    }
  }

  /**
   * Get audit logs for a specific request
   * @param {string} requestId - Request ID
   * @param {number} limit - Maximum number of results (default: 100)
   * @returns {Promise<Array>} Audit logs for the request
   */
  async getRequestLogs(requestId, limit = 100) {
    try {
      // Enforce maximum limit to prevent memory issues
      const safeLimit = Math.min(limit, 500);

      const { data, error } = await supabaseAdmin
        .from('parent_link_audit_logs')
        .select('*')
        .eq('target_id', requestId)
        .eq('target_type', 'request')
        .order('created_at', { ascending: false })
        .limit(safeLimit);

      if (error) {
        logger.error('Failed to fetch request audit logs:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      logger.error('Error fetching request audit logs:', error);
      throw new Error(`Failed to fetch request audit logs: ${error.message}`);
    }
  }

  /**
   * Get security-related audit logs (failed OTPs, suspicious activity)
   * @param {Object} options - Query options
   * @returns {Promise<Array>} Security-related audit logs
   */
  async getSecurityLogs(options = {}) {
    try {
      const { limit = 100, offset = 0 } = options;

      const { data, error } = await supabaseAdmin
        .from('parent_link_audit_logs')
        .select('*')
        .in('action', ['otp_failed', 'request_rejected'])
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        logger.error('Failed to fetch security logs:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      logger.error('Error fetching security logs:', error);
      throw new Error(`Failed to fetch security logs: ${error.message}`);
    }
  }
}

module.exports = new AuditLogService();
