const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');

class AdminComplianceService {
  /**
   * Create a data subject access request (DSAR)
   */
  async createDSAR({ requestType, userId, requestedBy, notes }) {
    const deadlineAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    const { data, error } = await supabaseAdmin
      .from('data_requests')
      .insert({
        request_type: requestType,
        user_id: userId,
        status: 'pending',
        requested_at: new Date().toISOString(),
        deadline_at: deadlineAt.toISOString(),
        notes
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Get all data requests
   */
  async getDataRequests({
    page = 1,
    limit = 20,
    status,
    requestType,
    overdue
  }) {
    let query = supabaseAdmin
      .from('data_requests')
      .select(`
        *,
        user:users!user_id (id, name, email, role)
      `, { count: 'exact' });

    if (status) query = query.eq('status', status);
    if (requestType) query = query.eq('request_type', requestType);
    if (overdue) {
      query = query.lt('deadline_at', new Date().toISOString())
                     .neq('status', 'completed');
    }

    query = query.order('deadline_at', { ascending: true });

    const from = (page - 1) * limit;
    const to = from + limit - 1;
    query = query.range(from, to);

    const { data, error, count } = await query;

    if (error) throw error;

    return {
      requests: data,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil((count || 0) / limit)
      }
    };
  }

  /**
   * Get data request by ID
   */
  async getDataRequestById(requestId) {
    const { data, error } = await supabaseAdmin
      .from('data_requests')
      .select(`
        *,
        user:users!user_id (id, name, email, role)
      `)
      .eq('id', requestId)
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Process data request - generate export for access/portability
   */
  async processDataRequest(requestId, processedBy) {
    const request = await this.getDataRequestById(requestId);
    const userId = request.user_id;

    // Collect all user data
    const userData = await this.collectUserData(userId);

    // Store result
    const { data, error } = await supabaseAdmin
      .from('data_requests')
      .update({
        status: 'completed',
        processed_at: new Date().toISOString(),
        processed_by: processedBy,
        result_url: userData.exportUrl // Would be a signed URL to a file
      })
      .eq('id', requestId)
      .select()
      .single();

    if (error) throw error;

    return { request: data, userData };
  }

  /**
   * Execute erasure (right to be forgotten)
   */
  async executeErasure(requestId, processedBy, options = {}) {
    const request = await this.getDataRequestById(requestId);
    const userId = request.user_id;

    // Anonymize rather than delete if requested
    if (options.anonymize) {
      await this.anonymizeUser(userId);
    } else {
      // Full deletion
      await this.deleteUserData(userId);
    }

    const { data, error } = await supabaseAdmin
      .from('data_requests')
      .update({
        status: 'completed',
        processed_at: new Date().toISOString(),
        processed_by: processedBy
      })
      .eq('id', requestId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Collect all user data for export
   */
  async collectUserData(userId) {
    const data = {
      profile: null,
      auth: null,
      aiInteractions: [],
      quizzes: [],
      studyPlans: [],
      materials: [],
      gamification: null,
      notifications: [],
      parentLinks: [],
      consentRecords: [],
      auditLogs: [],
      devices: []
    };

    // Profile
    const { data: profile } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();
    data.profile = profile;

    // AI interactions
    const { data: aiData } = await supabaseAdmin
      .from('ai_requests')
      .select('*')
      .eq('user_id', userId);
    data.aiInteractions = aiData || [];

    // Chat messages
    const { data: chatData } = await supabaseAdmin
      .from('ai_chat_messages')
      .select('*')
      .eq('user_id', userId);
    data.chatMessages = chatData || [];

    // Quizzes
    const { data: quizData } = await supabaseAdmin
      .from('quiz_attempts')
      .select('*, quizzes(*)')
      .eq('user_id', userId);
    data.quizzes = quizData || [];

    // Study plans
    const { data: planData } = await supabaseAdmin
      .from('study_plans')
      .select('*, study_tasks(*)')
      .eq('user_id', userId);
    data.studyPlans = planData || [];

    // Materials
    const { data: materialData } = await supabaseAdmin
      .from('materials')
      .select('*')
      .eq('user_id', userId);
    data.materials = materialData || [];

    // Gamification
    const { data: gamification } = await supabaseAdmin
      .from('user_gamification_stats')
      .select('*')
      .eq('user_id', userId)
      .single();
    data.gamification = gamification;

    // Parent links
    const { data: links } = await supabaseAdmin
      .from('parent_student_links')
      .select('*')
      .or(`student_id.eq.${userId},parent_id.eq.${userId}`);
    data.parentLinks = links || [];

    // Consent records
    const { data: consents } = await supabaseAdmin
      .from('consent_records')
      .select('*')
      .eq('user_id', userId);
    data.consentRecords = consents || [];

    // Audit logs where user is actor
    const { data: auditLogs } = await supabaseAdmin
      .from('admin_audit_logs')
      .select('*')
      .eq('actor_id', userId);
    data.auditLogs = auditLogs || [];

    // Devices
    const { data: devices } = await supabaseAdmin
      .from('user_devices')
      .select('*')
      .eq('user_id', userId);
    data.devices = devices || [];

    return {
      userId,
      exportedAt: new Date().toISOString(),
      data
    };
  }

  /**
   * Anonymize user data (for erasure requests)
   */
  async anonymizeUser(userId) {
    const anonymizedEmail = `deleted_${userId.substring(0, 8)}@deleted.local`;
    const anonymizedName = 'Deleted User';

    // Anonymize profile
    await supabaseAdmin
      .from('users')
      .update({
        email: anonymizedEmail,
        name: anonymizedName,
        username: null,
        phone: null,
        avatar_url: null,
        bio: null,
        school: null,
        is_anonymized: true,
        anonymized_at: new Date().toISOString()
      })
      .eq('id', userId);

    // Anonymize chat messages
    await supabaseAdmin
      .from('ai_chat_messages')
      .update({
        content: '[REDACTED - USER DATA DELETED]',
        is_anonymized: true
      })
      .eq('user_id', userId);

    // Delete PII from AI requests
    await supabaseAdmin
      .from('ai_requests')
      .update({
        prompt: '[REDACTED]',
        response: '[REDACTED]',
        metadata: {}
      })
      .eq('user_id', userId);

    logger.info('User anonymized', { userId });
  }

  /**
   * Full user data deletion
   */
  async deleteUserData(userId) {
    // Delete from all tables
    const tables = [
      'ai_requests',
      'ai_chat_messages',
      'ai_chat_conversations',
      'quiz_attempts',
      'study_plans',
      'study_tasks',
      'materials',
      'user_devices',
      'notifications',
      'gamification_events',
      'student_profiles',
      'parent_student_links',
      'consent_records',
      'admin_user_roles'
    ];

    for (const table of tables) {
      try {
        await supabaseAdmin
          .from(table)
          .delete()
          .eq('user_id', userId);
      } catch (err) {
        logger.error(`Failed to delete from ${table}`, { userId, error: err.message });
      }
    }

    // Anonymize audit logs
    await supabaseAdmin
      .from('admin_audit_logs')
      .update({
        actor_id: null,
        actor_role: 'deleted_user',
        details: { anonymized: true }
      })
      .eq('actor_id', userId);

    // Delete user profile
    await supabaseAdmin
      .from('users')
      .delete()
      .eq('id', userId);

    // Delete auth user
    await supabaseAdmin.auth.admin.deleteUser(userId);

    logger.info('User data deleted', { userId });
  }

  /**
   * Get consent records for a user
   */
  async getConsentRecords(userId) {
    const { data, error } = await supabaseAdmin
      .from('consent_records')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data;
  }

  /**
   * Record consent
   */
  async recordConsent({ userId, consentType, version, isGranted, metadata, ipAddress, userAgent }) {
    const { data, error } = await supabaseAdmin
      .from('consent_records')
      .insert({
        user_id: userId,
        consent_type: consentType,
        version,
        is_granted: isGranted,
        granted_at: isGranted ? new Date().toISOString() : null,
        ip_address: ipAddress,
        user_agent: userAgent,
        metadata
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Revoke consent
   */
  async revokeConsent(consentId, reason) {
    const { data, error } = await supabaseAdmin
      .from('consent_records')
      .update({
        is_granted: false,
        revoked_at: new Date().toISOString(),
        metadata: { reason }
      })
      .eq('id', consentId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Get data retention policies
   */
  async getRetentionPolicies() {
    const { data, error } = await supabaseAdmin
      .from('retention_policies')
      .select('*')
      .order('data_type');

    if (error) throw error;
    return data;
  }

  /**
   * Update retention policy
   */
  async updateRetentionPolicy(policyId, updates) {
    const { data, error } = await supabaseAdmin
      .from('retention_policies')
      .update({
        ...updates,
        updated_at: new Date().toISOString()
      })
      .eq('id', policyId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Run data purge based on retention policies
   */
  async runDataPurge(adminId, dryRun = true) {
    const policies = await this.getRetentionPolicies();
    const results = [];

    for (const policy of policies) {
      if (!policy.is_active) continue;

      const cutoffDate = new Date(Date.now() - policy.retention_days * 24 * 60 * 60 * 1000);

      // Estimate count
      const { count, error: countError } = await supabaseAdmin
        .from(policy.data_type)
        .select('*', { count: 'exact', head: true })
        .lt('created_at', cutoffDate.toISOString());

      results.push({
        dataType: policy.data_type,
        retentionDays: policy.retention_days,
        cutoffDate: cutoffDate.toISOString(),
        estimatedRecords: count || 0,
        wouldDelete: !dryRun
      });

      if (!dryRun && count > 0) {
        // Execute purge
        const { error: deleteError } = await supabaseAdmin
          .from(policy.data_type)
          .delete()
          .lt('created_at', cutoffDate.toISOString());

        if (deleteError) {
          logger.error('Purge failed', { dataType: policy.data_type, error: deleteError.message });
        } else {
          await supabaseAdmin
            .from('retention_policies')
            .update({ last_purge_at: new Date().toISOString() })
            .eq('id', policy.id);
        }
      }
    }

    return {
      dryRun,
      executedBy: adminId,
      timestamp: new Date().toISOString(),
      results
    };
  }
}

module.exports = new AdminComplianceService();
