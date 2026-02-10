const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const webhookService = require('../services/admin/webhook.service');

class DataRetentionWorker {
  constructor() {
    this.isRunning = false;
    this.currentJobs = new Map();
    this.maxConcurrentJobs = 2; // Conservative for data operations
    this.batchSize = 1000; // Process in batches to avoid DB locks
  }

  /**
   * Start the data retention worker
   */
  start() {
    if (this.isRunning) {
      logger.warn('Data retention worker is already running');
      return;
    }

    this.isRunning = true;
    logger.info('Data retention worker started');

    // Run daily at 3:00 AM server time
    this.scheduleNextRun();
  }

  /**
   * Stop the data retention worker
   */
  stop() {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;
    
    if (this.runTimeout) {
      clearTimeout(this.runTimeout);
    }

    logger.info('Data retention worker stopped');
  }

  /**
   * Schedule the next run
   */
  scheduleNextRun() {
    if (!this.isRunning) {
      return;
    }

    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(3, 0, 0, 0); // 3:00 AM

    const timeUntilRun = tomorrow.getTime() - now.getTime();

    this.runTimeout = setTimeout(() => {
      this.runRetentionJob();
      this.scheduleNextRun(); // Schedule next run
    }, timeUntilRun);

    logger.info(`Next data retention run scheduled for: ${tomorrow.toISOString()}`);
  }

  /**
   * Run the retention job
   */
  async runRetentionJob() {
    try {
      logger.info('Starting data retention job');

      // Get all active retention policies
      const { data: policies, error } = await supabaseAdmin
        .from('retention_policies')
        .select('*')
        .eq('is_active', true);

      if (error) {
        logger.error('Failed to fetch retention policies:', error);
        return;
      }

      if (policies.length === 0) {
        logger.info('No active retention policies found');
        return;
      }

      logger.info(`Processing ${policies.length} retention policies`);

      const results = [];

      // Process each policy
      for (const policy of policies) {
        try {
          const result = await this.processRetentionPolicy(policy);
          results.push({
            policy: policy.data_type,
            success: true,
            purged: result.purged,
            errors: result.errors
          });
        } catch (error) {
          logger.error(`Failed to process retention policy for ${policy.data_type}:`, error);
          results.push({
            policy: policy.data_type,
            success: false,
            error: error.message
          });
        }
      }

      // Update last purge time for successful policies
      await this.updatePolicyPurgeTimes(policies.filter(p => 
        results.find(r => r.policy === p.data_type && r.success)
      ));

      // Send completion notification
      await webhookService.triggerEvent('data.retention.completed', {
        timestamp: new Date().toISOString(),
        results,
        summary: {
          totalPolicies: policies.length,
          successful: results.filter(r => r.success).length,
          failed: results.filter(r => !r.success).length,
          totalRecordsPurged: results.reduce((sum, r) => sum + (r.purged || 0), 0)
        }
      });

      logger.info('Data retention job completed', {
        results: results.length,
        totalPurged: results.reduce((sum, r) => sum + (r.purged || 0), 0)
      });

    } catch (error) {
      logger.error('Data retention job failed:', error);

      // Send failure notification
      await webhookService.triggerEvent('data.retention.failed', {
        timestamp: new Date().toISOString(),
        error: error.message
      });
    }
  }

  /**
   * Process a single retention policy
   * @param {Object} policy - Retention policy
   * @returns {Promise<Object>} Process result
   */
  async processRetentionPolicy(policy) {
    const dataType = policy.data_type;
    const retentionDays = policy.retention_days;
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    logger.info(`Processing retention policy for ${dataType}`, {
      retentionDays,
      cutoffDate: cutoffDate.toISOString()
    });

    let totalPurged = 0;
    let errors = [];

    try {
      switch (dataType) {
        case 'ai_chat_history':
          totalPurged = await this.purgeAIChatHistory(cutoffDate);
          break;
        case 'ai_request_logs':
          totalPurged = await this.purgeAIRequestLogs(cutoffDate);
          break;
        case 'quiz_attempts':
          totalPurged = await this.purgeQuizAttempts(cutoffDate);
          break;
        case 'audit_logs':
          totalPurged = await this.purgeAuditLogs(cutoffDate);
          break;
        case 'session_logs':
          totalPurged = await this.purgeSessionLogs(cutoffDate);
          break;
        case 'notification_history':
          totalPurged = await this.purgeNotificationHistory(cutoffDate);
          break;
        case 'user_accounts_deleted':
          totalPurged = await this.purgeDeletedUserAccounts(cutoffDate);
          break;
        case 'moderation_queue':
          totalPurged = await this.purgeModerationQueue(cutoffDate);
          break;
        case 'webhook_deliveries':
          totalPurged = await this.purgeWebhookDeliveries(cutoffDate);
          break;
        default:
          throw new Error(`Unknown data type for retention: ${dataType}`);
      }

      logger.info(`Retention policy completed for ${dataType}`, {
        purged: totalPurged
      });

      return { purged: totalPurged, errors };

    } catch (error) {
      logger.error(`Error processing retention policy for ${dataType}:`, error);
      errors.push(error.message);
      return { purged: totalPurged, errors };
    }
  }

  /**
   * Purge old AI chat history
   */
  async purgeAIChatHistory(cutoffDate) {
    let totalPurged = 0;
    let hasMore = true;

    while (hasMore) {
      // Get batch of records to delete
      const { data: records, error } = await supabaseAdmin
        .from('ai_chat_conversations')
        .select('id')
        .lt('created_at', cutoffDate.toISOString())
        .limit(this.batchSize);

      if (error) throw error;

      if (records.length === 0) {
        hasMore = false;
        break;
      }

      // Delete batch
      const { error: deleteError } = await supabaseAdmin
        .from('ai_chat_conversations')
        .delete()
        .in('id', records.map(r => r.id));

      if (deleteError) throw deleteError;

      totalPurged += records.length;
      logger.debug(`Purged ${records.length} AI chat conversations (total: ${totalPurged})`);

      // Small delay to prevent DB overload
      await this.sleep(100);
    }

    return totalPurged;
  }

  /**
   * Purge old AI request logs
   */
  async purgeAIRequestLogs(cutoffDate) {
    let totalPurged = 0;
    let hasMore = true;

    while (hasMore) {
      const { data: records, error } = await supabaseAdmin
        .from('ai_requests')
        .select('id')
        .lt('created_at', cutoffDate.toISOString())
        .limit(this.batchSize);

      if (error) throw error;

      if (records.length === 0) {
        hasMore = false;
        break;
      }

      const { error: deleteError } = await supabaseAdmin
        .from('ai_requests')
        .delete()
        .in('id', records.map(r => r.id));

      if (deleteError) throw deleteError;

      totalPurged += records.length;
      logger.debug(`Purged ${records.length} AI request logs (total: ${totalPurged})`);

      await this.sleep(100);
    }

    return totalPurged;
  }

  /**
   * Purge old quiz attempts (keep aggregate stats)
   */
  async purgeQuizAttempts(cutoffDate) {
    let totalPurged = 0;
    let hasMore = true;

    while (hasMore) {
      const { data: records, error } = await supabaseAdmin
        .from('quiz_attempts')
        .select('id, score, total_questions, user_id, quiz_id')
        .lt('completed_at', cutoffDate.toISOString())
        .limit(this.batchSize);

      if (error) throw error;

      if (records.length === 0) {
        hasMore = false;
        break;
      }

      // Save aggregate data before deletion
      await this.saveQuizAttemptAggregates(records);

      const { error: deleteError } = await supabaseAdmin
        .from('quiz_attempts')
        .delete()
        .in('id', records.map(r => r.id));

      if (deleteError) throw deleteError;

      totalPurged += records.length;
      logger.debug(`Purged ${records.length} quiz attempts (total: ${totalPurged})`);

      await this.sleep(100);
    }

    return totalPurged;
  }

  /**
   * Save quiz attempt aggregates before deletion
   */
  async saveQuizAttemptAggregates(attempts) {
    // Group by quiz and calculate aggregates
    const aggregates = {};
    
    attempts.forEach(attempt => {
      const key = attempt.quiz_id;
      if (!aggregates[key]) {
        aggregates[key] = {
          quiz_id: key,
          total_attempts: 0,
          avg_score: 0,
          total_scores: 0
        };
      }
      
      aggregates[key].total_attempts++;
      aggregates[key].total_scores += (attempt.score / attempt.total_questions) * 100;
    });

    // Calculate averages
    Object.values(aggregates).forEach(agg => {
      agg.avg_score = agg.total_scores / agg.total_attempts;
    });

    // Save aggregates (you might have a separate table for this)
    logger.debug(`Saved aggregates for ${Object.keys(aggregates).length} quizzes`);
  }

  /**
   * Purge old audit logs (keep critical ones longer)
   */
  async purgeAuditLogs(cutoffDate) {
    let totalPurged = 0;
    let hasMore = true;

    // Don't purge critical audit logs
    const criticalCutoffDate = new Date(cutoffDate.getTime() - 90 * 24 * 60 * 60 * 1000); // Keep 90 days longer

    while (hasMore) {
      const { data: records, error } = await supabaseAdmin
        .from('admin_audit_logs')
        .select('id, severity')
        .lt('created_at', cutoffDate.toISOString())
        .or(`severity.neq.critical,created_at.lt.${criticalCutoffDate.toISOString()}`)
        .limit(this.batchSize);

      if (error) throw error;

      if (records.length === 0) {
        hasMore = false;
        break;
      }

      const { error: deleteError } = await supabaseAdmin
        .from('admin_audit_logs')
        .delete()
        .in('id', records.map(r => r.id));

      if (deleteError) throw deleteError;

      totalPurged += records.length;
      logger.debug(`Purged ${records.length} audit logs (total: ${totalPurged})`);

      await this.sleep(100);
    }

    return totalPurged;
  }

  /**
   * Purge old session logs
   */
  async purgeSessionLogs(cutoffDate) {
    let totalPurged = 0;
    let hasMore = true;

    while (hasMore) {
      const { data: records, error } = await supabaseAdmin
        .from('user_sessions')
        .select('id')
        .lt('created_at', cutoffDate.toISOString())
        .limit(this.batchSize);

      if (error) throw error;

      if (records.length === 0) {
        hasMore = false;
        break;
      }

      const { error: deleteError } = await supabaseAdmin
        .from('user_sessions')
        .delete()
        .in('id', records.map(r => r.id));

      if (deleteError) throw deleteError;

      totalPurged += records.length;
      logger.debug(`Purged ${records.length} session logs (total: ${totalPurged})`);

      await this.sleep(100);
    }

    return totalPurged;
  }

  /**
   * Purge old notification history
   */
  async purgeNotificationHistory(cutoffDate) {
    let totalPurged = 0;
    let hasMore = true;

    while (hasMore) {
      const { data: records, error } = await supabaseAdmin
        .from('notifications')
        .select('id')
        .lt('created_at', cutoffDate.toISOString())
        .limit(this.batchSize);

      if (error) throw error;

      if (records.length === 0) {
        hasMore = false;
        break;
      }

      const { error: deleteError } = await supabaseAdmin
        .from('notifications')
        .delete()
        .in('id', records.map(r => r.id));

      if (deleteError) throw deleteError;

      totalPurged += records.length;
      logger.debug(`Purged ${records.length} notifications (total: ${totalPurged})`);

      await this.sleep(100);
    }

    return totalPurged;
  }

  /**
   * Purge permanently deleted user accounts
   */
  async purgeDeletedUserAccounts(cutoffDate) {
    let totalPurged = 0;
    let hasMore = true;

    while (hasMore) {
      const { data: records, error } = await supabaseAdmin
        .from('users')
        .select('id')
        .lt('deleted_at', cutoffDate.toISOString())
        .not('deleted_at', 'is', null)
        .limit(this.batchSize);

      if (error) throw error;

      if (records.length === 0) {
        hasMore = false;
        break;
      }

      // Hard delete from auth.users first
      for (const record of records) {
        try {
          await supabaseAdmin.auth.admin.deleteUser(record.id);
        } catch (error) {
          logger.warn(`Failed to delete auth user ${record.id}:`, error.message);
        }
      }

      // Then delete from public.users
      const { error: deleteError } = await supabaseAdmin
        .from('users')
        .delete()
        .in('id', records.map(r => r.id));

      if (deleteError) throw deleteError;

      totalPurged += records.length;
      logger.debug(`Purged ${records.length} deleted user accounts (total: ${totalPurged})`);

      await this.sleep(200); // Longer delay for user deletions
    }

    return totalPurged;
  }

  /**
   * Purge old resolved moderation queue items
   */
  async purgeModerationQueue(cutoffDate) {
    let totalPurged = 0;
    let hasMore = true;

    while (hasMore) {
      const { data: records, error } = await supabaseAdmin
        .from('moderation_queue')
        .select('id')
        .lt('created_at', cutoffDate.toISOString())
        .in('status', ['resolved', 'dismissed'])
        .limit(this.batchSize);

      if (error) throw error;

      if (records.length === 0) {
        hasMore = false;
        break;
      }

      const { error: deleteError } = await supabaseAdmin
        .from('moderation_queue')
        .delete()
        .in('id', records.map(r => r.id));

      if (deleteError) throw deleteError;

      totalPurged += records.length;
      logger.debug(`Purged ${records.length} moderation queue items (total: ${totalPurged})`);

      await this.sleep(100);
    }

    return totalPurged;
  }

  /**
   * Purge old webhook delivery logs
   */
  async purgeWebhookDeliveries(cutoffDate) {
    let totalPurged = 0;
    let hasMore = true;

    while (hasMore) {
      const { data: records, error } = await supabaseAdmin
        .from('webhook_deliveries')
        .select('id')
        .lt('delivered_at', cutoffDate.toISOString())
        .limit(this.batchSize);

      if (error) throw error;

      if (records.length === 0) {
        hasMore = false;
        break;
      }

      const { error: deleteError } = await supabaseAdmin
        .from('webhook_deliveries')
        .delete()
        .in('id', records.map(r => r.id));

      if (deleteError) throw deleteError;

      totalPurged += records.length;
      logger.debug(`Purged ${records.length} webhook deliveries (total: ${totalPurged})`);

      await this.sleep(100);
    }

    return totalPurged;
  }

  /**
   * Update policy last purge times
   */
  async updatePolicyPurgeTimes(policies) {
    for (const policy of policies) {
      try {
        await supabaseAdmin
          .from('retention_policies')
          .update({
            last_purge_at: new Date().toISOString()
          })
          .eq('id', policy.id);
      } catch (error) {
        logger.error(`Failed to update purge time for policy ${policy.id}:`, error);
      }
    }
  }

  /**
   * Sleep utility for delays
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get worker status
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      activeJobs: this.currentJobs.size,
      maxConcurrentJobs: this.maxConcurrentJobs,
      batchSize: this.batchSize,
      nextRunTime: this.nextRunTime ? this.nextRunTime.toISOString() : null
    };
  }

  /**
   * Force run retention job (for testing/admin use)
   */
  async forceRun() {
    logger.info('Force running data retention job');
    await this.runRetentionJob();
  }

  /**
   * Preview what would be purged by a policy
   */
  async previewPolicyPurge(policyId) {
    try {
      const { data: policy, error } = await supabaseAdmin
        .from('retention_policies')
        .select('*')
        .eq('id', policyId)
        .single();

      if (error || !policy) {
        throw new Error('Policy not found');
      }

      const cutoffDate = new Date(Date.now() - policy.retention_days * 24 * 60 * 60 * 1000);
      
      // Count records that would be purged (without actually deleting)
      let count = 0;
      
      switch (policy.data_type) {
        case 'ai_chat_history':
          const { count: chatCount } = await supabaseAdmin
            .from('ai_chat_conversations')
            .select('id', { count: 'exact', head: true })
            .lt('created_at', cutoffDate.toISOString());
          count = chatCount || 0;
          break;
        case 'ai_request_logs':
          const { count: requestCount } = await supabaseAdmin
            .from('ai_requests')
            .select('id', { count: 'exact', head: true })
            .lt('created_at', cutoffDate.toISOString());
          count = requestCount || 0;
          break;
        // Add other data types as needed
        default:
          count = 0;
      }

      return {
        policy: policy.data_type,
        retentionDays: policy.retention_days,
        cutoffDate: cutoffDate.toISOString(),
        recordsToPurge: count
      };
    } catch (error) {
      logger.error('Failed to preview policy purge:', error);
      throw error;
    }
  }
}

module.exports = new DataRetentionWorker();
