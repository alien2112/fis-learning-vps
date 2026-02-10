const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');

class AdminFeatureFlagService {
  /**
   * Get all feature flags
   */
  async getFlags({ scope, isEnabled } = {}) {
    let query = supabaseAdmin
      .from('feature_flags')
      .select('*')
      .order('key');

    if (scope) query = query.eq('scope', scope);
    if (isEnabled !== undefined) query = query.eq('is_enabled', isEnabled);

    const { data, error } = await query;
    if (error) throw error;
    return data;
  }

  /**
   * Get flag by key
   */
  async getFlagByKey(key) {
    const { data, error } = await supabaseAdmin
      .from('feature_flags')
      .select('*')
      .eq('key', key)
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Get flag value for a user (evaluates scope)
   */
  async getFlagValue(key, userId = null, userRole = null) {
    const { data: flag, error } = await supabaseAdmin
      .from('feature_flags')
      .select('*')
      .eq('key', key)
      .single();

    if (error) throw error;
    if (!flag) return null;

    // Global scope
    if (flag.scope === 'global') {
      return flag.is_enabled ? flag.default_value : null;
    }

    // Role scope
    if (flag.scope === 'role' && userRole) {
      const roles = flag.scope_targets?.roles || [];
      const enabled = flag.is_enabled && (roles.length === 0 || roles.includes(userRole));
      return enabled ? flag.default_value : null;
    }

    // User scope
    if (flag.scope === 'user' && userId) {
      const users = flag.scope_targets?.users || [];
      const enabled = flag.is_enabled && (users.length === 0 || users.includes(userId));
      return enabled ? flag.default_value : null;
    }

    return flag.is_enabled ? flag.default_value : null;
  }

  /**
   * Check multiple flags at once
   */
  async checkFlags(keys, userId = null, userRole = null) {
    const results = {};
    for (const key of keys) {
      results[key] = await this.getFlagValue(key, userId, userRole);
    }
    return results;
  }

  /**
   * Create feature flag
   */
  async createFlag(flagData, createdBy) {
    const { data, error } = await supabaseAdmin
      .from('feature_flags')
      .insert({
        ...flagData,
        created_by: createdBy,
        updated_by: createdBy
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Update feature flag
   */
  async updateFlag(flagId, updates, updatedBy) {
    const { data, error } = await supabaseAdmin
      .from('feature_flags')
      .update({
        ...updates,
        updated_by: updatedBy,
        updated_at: new Date().toISOString()
      })
      .eq('id', flagId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Toggle feature flag
   */
  async toggleFlag(flagId, isEnabled, updatedBy) {
    return this.updateFlag(flagId, { is_enabled: isEnabled }, updatedBy);
  }

  /**
   * Delete feature flag
   */
  async deleteFlag(flagId) {
    const { error } = await supabaseAdmin
      .from('feature_flags')
      .delete()
      .eq('id', flagId);

    if (error) throw error;
    return { success: true };
  }

  /**
   * Emergency kill switch - disable all AI features
   */
  async emergencyKillSwitch(adminId, reason) {
    const aiFeatures = [
      'ai_chat',
      'ai_quiz_generate',
      'ai_summarize',
      'ai_study_plan',
      'ai_questions'
    ];

    const results = [];
    for (const key of aiFeatures) {
      try {
        const { data: flag, error: findError } = await supabaseAdmin
          .from('feature_flags')
          .select('id')
          .eq('key', key)
          .single();

        if (flag) {
          await this.updateFlag(flag.id, {
            is_enabled: false,
            metadata: { disabled_at: new Date().toISOString(), reason }
          }, adminId);
          results.push({ key, success: true });
        }
      } catch (err) {
        results.push({ key, success: false, error: err.message });
      }
    }

    return results;
  }

  /**
   * Resume AI features after kill switch
   */
  async resumeAIFeatures(adminId) {
    const aiFeatures = [
      'ai_chat',
      'ai_quiz_generate',
      'ai_summarize',
      'ai_study_plan',
      'ai_questions'
    ];

    const results = [];
    for (const key of aiFeatures) {
      try {
        const { data: flag, error: findError } = await supabaseAdmin
          .from('feature_flags')
          .select('id')
          .eq('key', key)
          .single();

        if (flag) {
          await this.updateFlag(flag.id, {
            is_enabled: true,
            metadata: { resumed_at: new Date().toISOString() }
          }, adminId);
          results.push({ key, success: true });
        }
      } catch (err) {
        results.push({ key, success: false, error: err.message });
      }
    }

    return results;
  }
}

module.exports = new AdminFeatureFlagService();
