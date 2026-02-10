const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');

class AdminModerationService {
  /**
   * Get moderation queue with filters
   */
  async getQueue({
    page = 1,
    limit = 20,
    status = 'pending',
    severity,
    contentType,
    assignedTo,
    search
  }) {
    let query = supabaseAdmin
      .from('moderation_queue')
      .select(`
        *,
        user:users!user_id (id, name, email, role),
        triggered_by_rule:detection_rules!triggered_by_rule_id (*)
      `, { count: 'exact' });

    if (status) query = query.eq('status', status);
    if (severity) query = query.eq('severity', severity);
    if (contentType) query = query.eq('content_type', contentType);
    if (assignedTo) query = query.eq('assigned_to', assignedTo);

    if (search) {
      query = query.or(`content_preview.ilike.%${search}%,trigger_reason.ilike.%${search}%`);
    }

    // Sort by severity then date
    query = query.order('severity', { ascending: false })
                   .order('created_at', { ascending: false });

    const from = (page - 1) * limit;
    const to = from + limit - 1;
    query = query.range(from, to);

    const { data, error, count } = await query;

    if (error) throw error;

    return {
      items: data,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil((count || 0) / limit)
      }
    };
  }

  /**
   * Get queue statistics
   */
  async getQueueStats() {
    const { data: byStatus, error: statusError } = await supabaseAdmin
      .from('moderation_queue')
      .select('status, count')
      .group('status');

    const { data: bySeverity, error: severityError } = await supabaseAdmin
      .from('moderation_queue')
      .select('severity, count')
      .eq('status', 'pending')
      .group('severity');

    const { data: byType, error: typeError } = await supabaseAdmin
      .from('moderation_queue')
      .select('content_type, count')
      .eq('status', 'pending')
      .group('content_type');

    // SLA tracking - critical items older than 1 hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: overdueCritical, error: overdueError } = await supabaseAdmin
      .from('moderation_queue')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending')
      .eq('severity', 'critical')
      .lt('created_at', oneHourAgo);

    return {
      byStatus: byStatus || [],
      bySeverity: bySeverity || [],
      byType: byType || [],
      overdueCritical: overdueCritical || 0
    };
  }

  /**
   * Get moderation item by ID
   */
  async getItemById(itemId) {
    const { data, error } = await supabaseAdmin
      .from('moderation_queue')
      .select(`
        *,
        user:users!user_id (id, name, email, role),
        triggered_by_rule:detection_rules!triggered_by_rule_id (*),
        assigned_to_user:users!assigned_to (id, name)
      `)
      .eq('id', itemId)
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Assign item to admin
   */
  async assignItem(itemId, adminId) {
    const { data, error } = await supabaseAdmin
      .from('moderation_queue')
      .update({
        assigned_to: adminId,
        status: 'reviewing',
        updated_at: new Date().toISOString()
      })
      .eq('id', itemId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Resolve moderation item
   */
  async resolveItem(itemId, resolution, notes, resolvedBy, actionData = {}) {
    const { data, error } = await supabaseAdmin
      .from('moderation_queue')
      .update({
        status: 'resolved',
        resolution,
        resolution_notes: notes,
        resolved_by: resolvedBy,
        resolved_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', itemId)
      .select()
      .single();

    if (error) throw error;

    // Take action based on resolution
    if (resolution === 'suspend_user' && actionData.userId) {
      await this.suspendUser(actionData.userId, notes, resolvedBy);
    }

    if (resolution === 'remove_content' && actionData.contentId) {
      await this.removeContent(data.content_type, actionData.contentId);
    }

    return data;
  }

  /**
   * Escalate item to higher level
   */
  async escalateItem(itemId, escalationLevel, reason, escalatedBy) {
    const { data, error } = await supabaseAdmin
      .from('moderation_queue')
      .update({
        status: 'escalated',
        resolution: `escalated_to_level_${escalationLevel}`,
        resolution_notes: reason,
        updated_at: new Date().toISOString()
      })
      .eq('id', itemId)
      .select()
      .single();

    if (error) throw error;

    // Log escalation
    await this.logModerationAction('escalate', itemId, escalatedBy, { level: escalationLevel, reason });

    return data;
  }

  /**
   * Get detection rules
   */
  async getDetectionRules({ isActive } = {}) {
    let query = supabaseAdmin
      .from('detection_rules')
      .select('*')
      .order('severity', { ascending: false });

    if (isActive !== undefined) query = query.eq('is_active', isActive);

    const { data, error } = await query;
    if (error) throw error;
    return data;
  }

  /**
   * Create detection rule
   */
  async createRule(ruleData, createdBy) {
    const { data, error } = await supabaseAdmin
      .from('detection_rules')
      .insert({
        ...ruleData,
        created_by: createdBy
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Update detection rule
   */
  async updateRule(ruleId, updates) {
    const { data, error } = await supabaseAdmin
      .from('detection_rules')
      .update({
        ...updates,
        updated_at: new Date().toISOString()
      })
      .eq('id', ruleId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Toggle detection rule
   */
  async toggleRule(ruleId, isActive) {
    return this.updateRule(ruleId, { is_active: isActive });
  }

  /**
   * Delete detection rule
   */
  async deleteRule(ruleId) {
    const { error } = await supabaseAdmin
      .from('detection_rules')
      .delete()
      .eq('id', ruleId);

    if (error) throw error;
    return { success: true };
  }

  /**
   * Run detection on content (manual trigger)
   */
  async runDetection(contentType, contentId) {
    // Get content
    let content;
    switch (contentType) {
      case 'chat_message':
        const { data: chat } = await supabaseAdmin
          .from('ai_chat_messages')
          .select('*')
          .eq('id', contentId)
          .single();
        content = chat;
        break;
      case 'quiz':
        const { data: quiz } = await supabaseAdmin
          .from('quizzes')
          .select('*')
          .eq('id', contentId)
          .single();
        content = quiz;
        break;
    }

    if (!content) throw new Error('Content not found');

    // Get active rules
    const rules = await this.getDetectionRules({ isActive: true });

    // Run detection
    const matches = [];
    for (const rule of rules) {
      const match = this.checkRule(rule, content);
      if (match) matches.push({ rule, match });
    }

    // Add to queue if matches found
    if (matches.length > 0) {
      const highestSeverity = matches.reduce((max, m) => {
        const severities = { low: 1, medium: 2, high: 3, critical: 4 };
        return severities[m.rule.severity] > severities[max] ? m.rule.severity : max;
      }, 'low');

      await this.addToQueue({
        contentType,
        contentId,
        userId: content.user_id,
        triggeredByRuleId: matches[0].rule.id,
        triggerReason: matches.map(m => m.rule.name).join(', '),
        severity: highestSeverity,
        contentPreview: JSON.stringify(content).substring(0, 500),
        fullContent: content
      });
    }

    return { matches: matches.length, severity: matches.length > 0 ? matches[0].rule.severity : null };
  }

  /**
   * Check content against a rule
   */
  checkRule(rule, content) {
    const conditions = rule.conditions;

    // Keyword matching
    if (conditions.keywords && conditions.keywords.length > 0) {
      const text = JSON.stringify(content).toLowerCase();
      const matches = conditions.keywords.some(kw => text.includes(kw.toLowerCase()));
      if (matches) return true;
    }

    // Pattern matching (regex) - with ReDoS protection
    if (conditions.pattern) {
      if (typeof conditions.pattern !== 'string' || conditions.pattern.length > 500) {
        return false;
      }
      try {
        const regex = new RegExp(conditions.pattern, 'i');
        const text = JSON.stringify(content).slice(0, 10000);
        if (regex.test(text)) return true;
      } catch {
        return false;
      }
    }

    return false;
  }

  /**
   * Add item to moderation queue
   */
  async addToQueue(itemData) {
    const { data, error } = await supabaseAdmin
      .from('moderation_queue')
      .insert(itemData)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Get user's moderation history
   */
  async getUserHistory(userId, { limit = 50 } = {}) {
    const { data, error } = await supabaseAdmin
      .from('moderation_queue')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data;
  }

  /**
   * Log moderation action
   */
  async logModerationAction(action, itemId, actorId, details) {
    // This would write to a moderation_actions table
    logger.info('Moderation action', { action, itemId, actorId, details });
  }

  /**
   * Suspend user
   */
  async suspendUser(userId, reason, suspendedBy) {
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({
        is_suspended: true,
        suspended_at: new Date().toISOString(),
        suspended_by: suspendedBy,
        suspension_reason: reason
      })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;

    // Revoke sessions
    await supabaseAdmin.auth.admin.signOut(userId);

    return data;
  }

  /**
   * Remove content
   */
  async removeContent(contentType, contentId) {
    let table;
    switch (contentType) {
      case 'chat_message':
        table = 'ai_chat_messages';
        break;
      case 'quiz':
        table = 'quizzes';
        break;
      case 'material':
        table = 'materials';
        break;
      default:
        throw new Error(`Unknown content type: ${contentType}`);
    }

    const { error } = await supabaseAdmin
      .from(table)
      .delete()
      .eq('id', contentId);

    if (error) throw error;
    return { success: true };
  }
}

module.exports = new AdminModerationService();
