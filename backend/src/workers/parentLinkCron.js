/**
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20
 * Phase 3.5: Distributed Cron with Redlock
 *
 * This module uses Redlock to prevent cron jobs from running on multiple
 * instances simultaneously in a clustered/containerized environment.
 *
 * At 50k users with multiple pods, without distributed locking:
 *   - 10 pods × cron job = 10 duplicate executions
 *   - Database inconsistencies, duplicate notifications, etc.
 *
 * With Redlock:
 *   - Only one pod acquires the lock and executes the job
 *   - Other pods skip execution gracefully
 *
 * Environment variables:
 *   CRON_USE_DISTRIBUTED_LOCK=true  - Enable distributed locking (default: true)
 *   CRON_LOCK_TTL=60000             - Lock TTL in ms (default: 60s)
 *
 * Rollback: Set CRON_USE_DISTRIBUTED_LOCK=false
 * =============================================================================
 */

const cron = require('node-cron');
const parentLinkService = require('../services/parentLink.service');
const notificationService = require('../services/notification.service');
const logger = require('../config/logger');
const { supabaseAdmin } = require('../config/supabase');
const { getRedisClient, isRedisAvailable } = require('../config/redis');

// Distributed locking configuration
const CRON_USE_DISTRIBUTED_LOCK = process.env.CRON_USE_DISTRIBUTED_LOCK !== 'false';
const CRON_LOCK_TTL = parseInt(process.env.CRON_LOCK_TTL) || 60000; // 60 seconds

// Redlock will be initialized lazily
let Redlock = null;
let redlock = null;

/**
 * Initialize Redlock for distributed locking
 */
async function initializeRedlock() {
  if (!CRON_USE_DISTRIBUTED_LOCK) {
    logger.info('Distributed cron locking DISABLED');
    return null;
  }

  try {
    // Dynamic import for Redlock (ESM module)
    const RedlockModule = await import('redlock');
    Redlock = RedlockModule.default;

    const redisClient = getRedisClient();
    if (!redisClient || !(await isRedisAvailable())) {
      logger.warn('Redis not available, distributed cron locking disabled');
      return null;
    }

    redlock = new Redlock([redisClient], {
      // Retry configuration
      driftFactor: 0.01,
      retryCount: 0,  // Don't retry - if lock fails, skip this execution
      retryDelay: 200,
      retryJitter: 200,
      automaticExtensionThreshold: 500
    });

    redlock.on('error', (error) => {
      // Ignore resource locked errors (expected when another instance has lock)
      if (error.message !== 'Exceeded the maximum number of attempts to lock the resource.') {
        logger.error('Redlock error:', { error: error.message });
      }
    });

    logger.info('Distributed cron locking ENABLED via Redlock', { ttl: CRON_LOCK_TTL });
    return redlock;
  } catch (error) {
    logger.warn('Failed to initialize Redlock, distributed locking disabled', {
      error: error.message
    });
    return null;
  }
}

/**
 * Execute a job with distributed locking
 * @param {string} lockKey - Unique key for this job
 * @param {Function} jobFn - Async function to execute
 * @param {number} ttl - Lock TTL in ms
 */
async function executeWithLock(lockKey, jobFn, ttl = CRON_LOCK_TTL) {
  // If distributed locking is disabled, just run the job
  if (!redlock) {
    return await jobFn();
  }

  let lock = null;
  try {
    // Try to acquire lock
    lock = await redlock.acquire([`cron:${lockKey}`], ttl);
    logger.debug(`Cron lock acquired: ${lockKey}`);

    // Execute the job
    const result = await jobFn();

    return result;
  } catch (error) {
    if (error.message === 'Exceeded the maximum number of attempts to lock the resource.') {
      // Another instance has the lock - this is expected behavior
      logger.debug(`Cron job skipped (lock held by another instance): ${lockKey}`);
      return null;
    }
    throw error;
  } finally {
    // Release lock if we have it
    if (lock) {
      try {
        await lock.release();
        logger.debug(`Cron lock released: ${lockKey}`);
      } catch (releaseError) {
        // Lock may have expired, which is fine
        logger.debug(`Cron lock release skipped (may have expired): ${lockKey}`);
      }
    }
  }
}

/**
 * Parent Link Cron Jobs
 * Handles scheduled tasks for parent-student link system
 *
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20
 * Updated to use distributed locking for multi-instance deployments
 * =============================================================================
 */
class ParentLinkCron {
  constructor() {
    this.jobs = [];
    this.isRunning = false;
    this.redlockInitialized = false;
  }

  /**
   * Start all cron jobs
   * =============================================================================
   * PERFORMANCE OPTIMIZATION - 2025-01-20
   * Updated to use distributed locking for multi-instance deployments
   * Original code preserved in comments for rollback
   * =============================================================================
   */
  async start() {
    if (this.isRunning) {
      logger.warn('Parent link cron jobs already running');
      return;
    }

    logger.info('Starting parent link cron jobs...');

    // Initialize distributed locking
    if (!this.redlockInitialized) {
      await initializeRedlock();
      this.redlockInitialized = true;
    }

    // Job 1: Expire stale requests every 15 minutes
    // =============================================================================
    // ORIGINAL CODE (before 2025-01-20):
    // const expireRequestsJob = cron.schedule('*/15 * * * *', async () => {
    //   try {
    //     logger.info('Running expire stale requests job...');
    //     const count = await parentLinkService.expireStaleRequests();
    //     logger.info(`Expired ${count} stale link requests`);
    //   } catch (error) {
    //     logger.error('Error in expire stale requests job:', error);
    //   }
    // }, { scheduled: false });
    // =============================================================================
    const expireRequestsJob = cron.schedule('*/15 * * * *', async () => {
      await executeWithLock('expire-stale-requests', async () => {
        try {
          logger.info('Running expire stale requests job...');
          const count = await parentLinkService.expireStaleRequests();
          logger.info(`Expired ${count} stale link requests`);
          return count;
        } catch (error) {
          logger.error('Error in expire stale requests job:', error);
          throw error;
        }
      });
    }, {
      scheduled: false
    });

    // Job 2: Clean up expired OTP rate limit records every hour
    const cleanupRateLimitsJob = cron.schedule('0 * * * *', async () => {
      await executeWithLock('cleanup-rate-limits', async () => {
        try {
          logger.info('Running OTP rate limit cleanup job...');
          const count = await this.cleanupExpiredRateLimits();
          logger.info(`Cleaned up ${count} expired OTP rate limit records`);
          return count;
        } catch (error) {
          logger.error('Error in OTP rate limit cleanup job:', error);
          throw error;
        }
      });
    }, {
      scheduled: false
    });

    // Job 3: Generate daily statistics report (runs at 1 AM daily)
    const dailyStatsJob = cron.schedule('0 1 * * *', async () => {
      await executeWithLock('daily-stats', async () => {
        try {
          logger.info('Running daily statistics job...');
          const stats = await this.generateDailyStats();
          logger.info('Daily parent-link statistics:', stats);
          return stats;
        } catch (error) {
          logger.error('Error in daily statistics job:', error);
          throw error;
        }
      });
    }, {
      scheduled: false
    });

    // Job 4: Clean up old audit logs (runs weekly on Sunday at 2 AM)
    const cleanupAuditLogsJob = cron.schedule('0 2 * * 0', async () => {
      await executeWithLock('cleanup-audit-logs', async () => {
        try {
          logger.info('Running audit log cleanup job...');
          const count = await this.cleanupOldAuditLogs();
          logger.info(`Cleaned up ${count} old audit log records`);
          return count;
        } catch (error) {
          logger.error('Error in audit log cleanup job:', error);
          throw error;
        }
      });
    }, {
      scheduled: false
    });

    // Job 5: Clean up expired student QR tokens every hour
    const cleanupQrTokensJob = cron.schedule('15 * * * *', async () => {
      await executeWithLock('cleanup-qr-tokens', async () => {
        try {
          logger.info('Running student QR token cleanup job...');
          const count = await this.cleanupExpiredQrTokens();
          logger.info(`Cleaned up ${count} expired student QR token records`);
          return count;
        } catch (error) {
          logger.error('Error in student QR token cleanup job:', error);
          throw error;
        }
      });
    }, {
      scheduled: false
    });

    // Job 6: Clean up old notifications (runs daily at 3 AM)
    const cleanupNotificationsJob = cron.schedule('0 3 * * *', async () => {
      await executeWithLock('cleanup-notifications', async () => {
        try {
          logger.info('Running notification cleanup job...');
          const retentionDays = parseInt(process.env.NOTIFICATION_RETENTION_DAYS) || 90;
          const count = await notificationService.cleanupOldNotifications(retentionDays);
          logger.info(`Cleaned up ${count} old notification records`);
          return count;
        } catch (error) {
          logger.error('Error in notification cleanup job:', error);
          throw error;
        }
      });
    }, {
      scheduled: false
    });

    // Start all jobs
    expireRequestsJob.start();
    cleanupRateLimitsJob.start();
    dailyStatsJob.start();
    cleanupAuditLogsJob.start();
    cleanupQrTokensJob.start();
    cleanupNotificationsJob.start();

    this.jobs = [
      expireRequestsJob,
      cleanupRateLimitsJob,
      dailyStatsJob,
      cleanupAuditLogsJob,
      cleanupQrTokensJob,
      cleanupNotificationsJob
    ];

    this.isRunning = true;
    logger.info('Parent link cron jobs started successfully', {
      distributedLocking: !!redlock
    });
  }

  /**
   * Stop all cron jobs
   */
  stop() {
    if (!this.isRunning) {
      logger.warn('Parent link cron jobs not running');
      return;
    }

    logger.info('Stopping parent link cron jobs...');

    this.jobs.forEach(job => job.stop());
    this.jobs = [];
    this.isRunning = false;

    logger.info('Parent link cron jobs stopped successfully');
  }

  /**
   * Clean up expired OTP rate limit records
   * @returns {Promise<number>} Number of records deleted
   */
  async cleanupExpiredRateLimits() {
    try {
      const { data: deleted, error } = await supabaseAdmin
        .from('parent_link_otp_rate_limits')
        .delete()
        .lt('window_end', new Date().toISOString())
        .select();

      if (error) {
        logger.error('Error cleaning up rate limits:', error);
        throw error;
      }

      return deleted?.length || 0;
    } catch (error) {
      logger.error('Error in cleanupExpiredRateLimits:', error);
      return 0;
    }
  }

  /**
   * Clean up expired student QR link tokens
   * @returns {Promise<number>} Number of records deleted
   */
  async cleanupExpiredQrTokens() {
    try {
      const { data: deleted, error } = await supabaseAdmin
        .from('student_link_qr_tokens')
        .delete()
        .lt('expires_at', new Date().toISOString())
        .select();

      if (error) {
        logger.error('Error cleaning up student QR tokens:', error);
        throw error;
      }

      return deleted?.length || 0;
    } catch (error) {
      logger.error('Error in cleanupExpiredQrTokens:', error);
      return 0;
    }
  }

  /**
   * Generate daily statistics
   * @returns {Promise<Object>} Statistics object
   */
  async generateDailyStats() {
    try {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      yesterday.setHours(0, 0, 0, 0);

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Count new requests
      const { data: newRequests, error: requestsError } = await supabaseAdmin
        .from('parent_link_requests')
        .select('request_id', { count: 'exact' })
        .gte('created_at', yesterday.toISOString())
        .lt('created_at', today.toISOString());

      // Count new links
      const { data: newLinks, error: linksError } = await supabaseAdmin
        .from('parent_links')
        .select('link_id', { count: 'exact' })
        .gte('created_at', yesterday.toISOString())
        .lt('created_at', today.toISOString());

      // Count approved requests
      const { data: approvedRequests, error: approvedError } = await supabaseAdmin
        .from('parent_link_requests')
        .select('request_id', { count: 'exact' })
        .eq('status', 'approved')
        .gte('approved_at', yesterday.toISOString())
        .lt('approved_at', today.toISOString());

      // Count rejected requests
      const { data: rejectedRequests, error: rejectedError } = await supabaseAdmin
        .from('parent_link_requests')
        .select('request_id', { count: 'exact' })
        .eq('status', 'rejected')
        .gte('rejected_at', yesterday.toISOString())
        .lt('rejected_at', today.toISOString());

      // Count revoked links
      const { data: revokedLinks, error: revokedError } = await supabaseAdmin
        .from('parent_links')
        .select('link_id', { count: 'exact' })
        .gte('revoked_at', yesterday.toISOString())
        .lt('revoked_at', today.toISOString());

      // Count OTP verifications (successful and failed)
      const { data: otpSuccess, error: otpSuccessError } = await supabaseAdmin
        .from('parent_link_audit_logs')
        .select('audit_id', { count: 'exact' })
        .eq('action', 'otp_verified')
        .gte('created_at', yesterday.toISOString())
        .lt('created_at', today.toISOString());

      const { data: otpFailed, error: otpFailedError } = await supabaseAdmin
        .from('parent_link_audit_logs')
        .select('audit_id', { count: 'exact' })
        .eq('action', 'otp_failed')
        .gte('created_at', yesterday.toISOString())
        .lt('created_at', today.toISOString());

      const stats = {
        date: yesterday.toISOString().split('T')[0],
        new_requests: newRequests?.length || 0,
        new_links: newLinks?.length || 0,
        approved_requests: approvedRequests?.length || 0,
        rejected_requests: rejectedRequests?.length || 0,
        revoked_links: revokedLinks?.length || 0,
        otp_verifications: {
          successful: otpSuccess?.length || 0,
          failed: otpFailed?.length || 0
        }
      };

      return stats;
    } catch (error) {
      logger.error('Error generating daily stats:', error);
      return {
        error: error.message
      };
    }
  }

  /**
   * Clean up old audit logs (older than 90 days)
   * @returns {Promise<number>} Number of records deleted
   */
  async cleanupOldAuditLogs() {
    try {
      // Only delete logs older than 90 days (configurable)
      const retentionDays = process.env.AUDIT_LOG_RETENTION_DAYS || 90;
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

      const { data: deleted, error } = await supabaseAdmin
        .from('parent_link_audit_logs')
        .delete()
        .lt('created_at', cutoffDate.toISOString())
        .select();

      if (error) {
        logger.error('Error cleaning up audit logs:', error);
        throw error;
      }

      return deleted?.length || 0;
    } catch (error) {
      logger.error('Error in cleanupOldAuditLogs:', error);
      return 0;
    }
  }

  /**
   * Manually trigger stale request expiration (useful for testing)
   */
  async manualExpireStaleRequests() {
    try {
      logger.info('Manually triggering expire stale requests...');
      const count = await parentLinkService.expireStaleRequests();
      logger.info(`Manually expired ${count} stale requests`);
      return count;
    } catch (error) {
      logger.error('Error in manual expire:', error);
      throw error;
    }
  }

  /**
   * Get cron job status
   */
  getStatus() {
    return {
      is_running: this.isRunning,
      active_jobs: this.jobs.length,
      jobs: [
        {
          name: 'Expire Stale Requests',
          schedule: '*/15 * * * *',
          description: 'Runs every 15 minutes'
        },
        {
          name: 'Cleanup OTP Rate Limits',
          schedule: '0 * * * *',
          description: 'Runs every hour'
        },
        {
          name: 'Daily Statistics',
          schedule: '0 1 * * *',
          description: 'Runs daily at 1 AM'
        },
        {
          name: 'Cleanup Old Audit Logs',
          schedule: '0 2 * * 0',
          description: 'Runs weekly on Sunday at 2 AM'
        },
        {
          name: 'Cleanup Old Notifications',
          schedule: '0 3 * * *',
          description: 'Runs daily at 3 AM'
        }
      ]
    };
  }
}

// Export singleton instance
const parentLinkCron = new ParentLinkCron();

module.exports = parentLinkCron;
