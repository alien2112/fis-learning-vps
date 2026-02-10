const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');

class AdminRateLimitService {
  /**
   * Get all rate limit configurations
   */
  async getConfigs({ scope, isActive } = {}) {
    let query = supabaseAdmin
      .from('rate_limit_configs')
      .select('*')
      .order('scope')
      .order('limit_type');

    if (scope) query = query.eq('scope', scope);
    if (isActive !== undefined) query = query.eq('is_active', isActive);

    const { data, error } = await query;
    if (error) throw error;
    return data;
  }

  /**
   * Get config by ID
   */
  async getConfigById(configId) {
    const { data, error } = await supabaseAdmin
      .from('rate_limit_configs')
      .select('*')
      .eq('id', configId)
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Create rate limit config
   */
  async createConfig(configData, createdBy) {
    const { data, error } = await supabaseAdmin
      .from('rate_limit_configs')
      .insert({
        ...configData,
        created_by: createdBy,
        updated_by: createdBy
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Update rate limit config
   */
  async updateConfig(configId, updates, updatedBy) {
    const { data, error } = await supabaseAdmin
      .from('rate_limit_configs')
      .update({
        ...updates,
        updated_by: updatedBy,
        updated_at: new Date().toISOString()
      })
      .eq('id', configId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Get effective limits for a user
   */
  async getEffectiveLimits(userId, userRole) {
    const configs = await this.getConfigs({ isActive: true });

    const limits = {
      global: {},
      role: {},
      user: {}
    };

    for (const config of configs) {
      switch (config.scope) {
        case 'global':
          limits.global[config.limit_type] = config;
          break;
        case 'role':
          if (config.scope_target === userRole || config.scope_target === 'default') {
            limits.role[config.limit_type] = config;
          }
          break;
        case 'user':
          if (config.scope_target === userId) {
            limits.user[config.limit_type] = config;
          }
          break;
      }
    }

    return limits;
  }

  /**
   * Get rate limit status summary
   */
  async getStatusSummary() {
    // Get currently rate-limited users/IPs from Redis or fallback store
    // This is a placeholder - actual implementation would query Redis
    return {
      currentlyLimited: [],
      summary: {
        usersLimitedToday: 0,
        ipsBlockedToday: 0,
        globalBudgetStatus: 'healthy'
      }
    };
  }
}

module.exports = new AdminRateLimitService();
