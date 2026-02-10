const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');

class AdminAuditService {
  /**
   * Get audit logs with filters and pagination
   */
  async getAuditLogs({
    page = 1,
    limit = 50,
    actorId,
    action,
    resourceType,
    resourceId,
    severity,
    dateFrom,
    dateTo,
    search,
    sortBy = 'created_at',
    sortOrder = 'desc'
  }) {
    let query = supabaseAdmin
      .from('admin_audit_logs')
      .select('*', { count: 'exact' });

    // Apply filters
    if (actorId) query = query.eq('actor_id', actorId);
    if (action) query = query.eq('action', action);
    if (resourceType) query = query.eq('resource_type', resourceType);
    if (resourceId) query = query.eq('resource_id', resourceId);
    if (severity) query = query.eq('severity', severity);
    if (dateFrom) query = query.gte('created_at', dateFrom);
    if (dateTo) query = query.lte('created_at', dateTo);

    // Search in details or resource_name
    if (search) {
      query = query.or(`resource_name.ilike.%${search}%,details::text.ilike.%${search}%`);
    }

    // Sort
    query = query.order(sortBy, { ascending: sortOrder === 'asc' });

    // Pagination
    const from = (page - 1) * limit;
    const to = from + limit - 1;
    query = query.range(from, to);

    const { data, error, count } = await query;

    if (error) throw error;

    return {
      logs: data,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil((count || 0) / limit)
      }
    };
  }

  /**
   * Get audit log by ID
   */
  async getAuditLogById(logId) {
    const { data, error } = await supabaseAdmin
      .from('admin_audit_logs')
      .select('*')
      .eq('id', logId)
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Get audit log statistics
   */
  async getAuditStats({ dateFrom, dateTo }) {
    // Actions count
    const { data: actionStats, error: actionError } = await supabaseAdmin
      .from('admin_audit_logs')
      .select('action, count')
      .gte('created_at', dateFrom)
      .lte('created_at', dateTo)
      .group('action');

    // Resource type stats
    const { data: resourceStats, error: resourceError } = await supabaseAdmin
      .from('admin_audit_logs')
      .select('resource_type, count')
      .gte('created_at', dateFrom)
      .lte('created_at', dateTo)
      .group('resource_type');

    // Daily activity
    const { data: dailyStats, error: dailyError } = await supabaseAdmin.rpc('get_audit_daily_stats', {
      p_date_from: dateFrom,
      p_date_to: dateTo
    });

    // Top actors
    const { data: topActors, error: actorsError } = await supabaseAdmin
      .from('admin_audit_logs')
      .select('actor_id, actor_role, count')
      .gte('created_at', dateFrom)
      .lte('created_at', dateTo)
      .not('actor_id', 'is', null)
      .group('actor_id, actor_role')
      .order('count', { ascending: false })
      .limit(10);

    return {
      actions: actionStats || [],
      resourceTypes: resourceStats || [],
      daily: dailyStats || [],
      topActors: topActors || []
    };
  }

  /**
   * Log an admin action
   */
  async logAction({
    actorId,
    actorRole,
    action,
    resourceType,
    resourceId,
    resourceName,
    details,
    ipAddress,
    userAgent,
    sessionId,
    severity = 'info'
  }) {
    const { data, error } = await supabaseAdmin
      .from('admin_audit_logs')
      .insert({
        actor_id: actorId,
        actor_role: actorRole,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        resource_name: resourceName,
        details,
        ip_address: ipAddress,
        user_agent: userAgent,
        session_id: sessionId,
        severity
      })
      .select()
      .single();

    if (error) {
      logger.error('Failed to log audit action', { error: error.message, action });
      throw error;
    }

    return data;
  }

  /**
   * Export audit logs
   */
  async exportLogs({
    format = 'csv',
    dateFrom,
    dateTo,
    filters = {}
  }) {
    const { logs } = await this.getAuditLogs({
      ...filters,
      dateFrom,
      dateTo,
      limit: 10000
    });

    if (format === 'json') {
      return logs;
    }

    // CSV format
    return logs.map(log => ({
      id: log.id,
      timestamp: log.created_at,
      actor_id: log.actor_id,
      actor_role: log.actor_role,
      action: log.action,
      resource_type: log.resource_type,
      resource_id: log.resource_id,
      resource_name: log.resource_name,
      severity: log.severity,
      ip_address: log.ip_address,
      details: JSON.stringify(log.details)
    }));
  }

  /**
   * Get resource change history
   */
  async getResourceHistory(resourceType, resourceId, { limit = 50 } = {}) {
    const { data, error } = await supabaseAdmin
      .from('admin_audit_logs')
      .select('*')
      .eq('resource_type', resourceType)
      .eq('resource_id', resourceId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data;
  }

  /**
   * Get actions by a specific admin
   */
  async getAdminActions(adminId, { page = 1, limit = 50, dateFrom, dateTo } = {}) {
    return this.getAuditLogs({
      actorId: adminId,
      dateFrom,
      dateTo,
      page,
      limit
    });
  }
}

module.exports = new AdminAuditService();
