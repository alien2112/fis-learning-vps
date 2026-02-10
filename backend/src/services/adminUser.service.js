const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');

class AdminUserService {
  /**
   * Get users with filters, search, and pagination
   */
  async getUsers({
    page = 1,
    limit = 20,
    role,
    status,
    search,
    school,
    sortBy = 'created_at',
    sortOrder = 'desc',
    isSuspended,
    createdAfter,
    createdBefore,
    lastActiveAfter,
    lastActiveBefore
  }) {
    let query = supabaseAdmin
      .from('users')
      .select('*, last_login', { count: 'exact' });

    // Apply filters
    if (role) query = query.eq('role', role);
    if (status) query = query.eq('status', status);
    if (school) query = query.ilike('school_name', `%${school}%`);
    if (createdAfter) query = query.gte('created_at', createdAfter);
    if (createdBefore) query = query.lte('created_at', createdBefore);
    
    // Note: is_suspended, last_active_at fields don't exist in current schema
    // These filters are commented out until the database schema is updated
    // if (isSuspended !== undefined) query = query.eq('is_suspended', isSuspended);
    // if (lastActiveAfter) query = query.gte('last_active_at', lastActiveAfter);
    // if (lastActiveBefore) query = query.lte('last_active_at', lastActiveBefore);

    // Search
    if (search) {
      query = query.or(`full_name.ilike.%${search}%,phone_number.ilike.%${search}%,role.ilike.%${search}%`);
    }

    // Sort
    query = query.order(sortBy, { ascending: sortOrder === 'asc' });

    // Pagination
    const from = (page - 1) * limit;
    const to = from + limit - 1;
    query = query.range(from, to);

    const { data, error, count } = await query;

    if (error) throw error;

    // Calculate online status based on last_login (active if logged in within last 5 minutes)
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const usersWithOnlineStatus = (data || []).map(user => ({
      ...user,
      // Map database fields to frontend interface
      name: user.full_name || 'Unknown',
      email: user.email || `${user.phone_number}@fis.local`, // Fallback email
      username: user.phone_number, // Use phone as username
      phone: user.phone_number,
      school: user.school_name,
      grade: user.grade_level ? parseInt(user.grade_level) : undefined,
      status: 'active', // Default status since status field doesn't exist
      createdAt: user.created_at,
      lastLogin: user.last_login,
      isOnline: user.last_login ? new Date(user.last_login) > fiveMinutesAgo : false
    }));

    return {
      users: usersWithOnlineStatus,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil((count || 0) / limit)
      }
    };
  }

  /**
   * Get user details with related data
   */
  async getUserDetails(userId) {
    // Get user profile
    const { data: user, error: userError } = await supabaseAdmin
      .from('users')
      .select(`
        *,
        student_profiles (*),
        admin_user_roles (
          admin_roles (*)
        )
      `)
      .eq('id', userId)
      .single();

    if (userError) throw userError;

    // Get devices
    const { data: devices, error: devicesError } = await supabaseAdmin
      .from('user_devices')
      .select('*')
      .eq('user_id', userId)
      .order('last_used_at', { ascending: false });

    // Get AI usage summary
    const { data: aiUsage, error: aiError } = await supabaseAdmin
      .from('ai_usage_analytics')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .limit(30);

    // Get gamification stats
    const { data: gamification, error: gamError } = await supabaseAdmin
      .from('user_gamification_stats')
      .select('*')
      .eq('user_id', userId)
      .single();

    // Get recent activity (audit logs)
    const { data: activity, error: actError } = await supabaseAdmin
      .from('admin_audit_logs')
      .select('*')
      .eq('actor_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    // Get parent links if student
    const { data: parentLinks, error: parentError } = await supabaseAdmin
      .from('parent_student_links')
      .select(`
        *,
        parent:users!parent_id (id, name, email, avatar_url)
      `)
      .eq('student_id', userId);

    return {
      user,
      devices: devices || [],
      aiUsage: aiUsage || [],
      gamification,
      activity: activity || [],
      parentLinks: parentLinks || []
    };
  }

  /**
   * Create user (admin-initiated)
   */
  async createUser(userData, createdBy) {
    const {
      email,
      password,
      name,
      username,
      role = 'student',
      phone,
      school,
      grade,
      sendWelcomeEmail = true
    } = userData;

    // Create auth user
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name, role }
    });

    if (authError) throw authError;

    // Create user profile
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('users')
      .insert({
        id: authUser.user.id,
        email,
        name,
        username,
        role,
        phone,
        school,
        grade,
        is_verified: true,
        created_by: createdBy
      })
      .select()
      .single();

    if (profileError) throw profileError;

    // Create student profile if student
    if (role === 'student') {
      await supabaseAdmin
        .from('student_profiles')
        .insert({ user_id: authUser.user.id });
    }

    return { user: profile, auth: authUser.user };
  }

  /**
   * Suspend user account
   */
  async suspendUser(userId, reason, suspendedBy, expiresAt = null) {
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({
        is_suspended: true,
        suspended_at: new Date().toISOString(),
        suspended_by: suspendedBy,
        suspension_reason: reason,
        suspension_expires_at: expiresAt
      })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;

    // Revoke all sessions
    await supabaseAdmin.auth.admin.signOut(userId);

    return data;
  }

  /**
   * Reactivate suspended user
   */
  async reactivateUser(userId, reactivatedBy, reason) {
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({
        is_suspended: false,
        suspended_at: null,
        suspended_by: null,
        suspension_reason: null,
        suspension_expires_at: null,
        reactivated_at: new Date().toISOString(),
        reactivated_by: reactivatedBy,
        reactivation_reason: reason
      })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Soft delete user (30-day recovery window)
   */
  async softDeleteUser(userId, deletedBy, reason) {
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({
        deleted_at: new Date().toISOString(),
        deleted_by: deletedBy,
        deletion_reason: reason,
        is_active: false
      })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;

    // Unlink parent relationships
    await supabaseAdmin
      .from('parent_student_links')
      .delete()
      .or(`student_id.eq.${userId},parent_id.eq.${userId}`);

    // Revoke sessions
    await supabaseAdmin.auth.admin.signOut(userId);

    return data;
  }

  /**
   * Hard delete user (GDPR erasure)
   */
  async hardDeleteUser(userId) {
    // Delete all user data in proper order to respect foreign key constraints
    
    // Materials and Learning Content
    await supabaseAdmin.from('materials').delete().eq('user_id', userId);
    await supabaseAdmin.from('courses').delete().eq('user_id', userId);
    await supabaseAdmin.from('study_plans').delete().eq('user_id', userId);
    await supabaseAdmin.from('study_tasks').delete().eq('user_id', userId);
    
    // Quiz and Assessment Data
    await supabaseAdmin.from('quiz_answers').delete().eq('user_id', userId);
    await supabaseAdmin.from('quiz_attempts').delete().eq('user_id', userId);
    await supabaseAdmin.from('quizzes').delete().eq('user_id', userId);
    
    // AI and Analytics
    await supabaseAdmin.from('ai_requests').delete().eq('user_id', userId);
    await supabaseAdmin.from('ai_usage_analytics').delete().eq('user_id', userId);
    await supabaseAdmin.from('ai_rate_limits').delete().eq('user_id', userId);
    await supabaseAdmin.from('ai_conversations').delete().eq('user_id', userId);
    await supabaseAdmin.from('ai_conversation_messages').delete().eq('user_id', userId);
    await supabaseAdmin.from('ai_summaries').delete().eq('user_id', userId);
    
    // Gamification and Points
    await supabaseAdmin.from('user_points_transactions').delete().eq('user_id', userId);
    await supabaseAdmin.from('user_streaks').delete().eq('user_id', userId);
    await supabaseAdmin.from('user_achievements').delete().eq('user_id', userId);
    await supabaseAdmin.from('gamification_events').delete().eq('user_id', userId);
    await supabaseAdmin.from('user_gamification_stats').delete().eq('user_id', userId);
    
    // Rewards and Shop
    await supabaseAdmin.from('user_purchases').delete().eq('user_id', userId);
    await supabaseAdmin.from('user_inventory').delete().eq('user_id', userId);
    await supabaseAdmin.from('code_redemptions').delete().eq('user_id', userId);
    await supabaseAdmin.from('user_daily_claims').delete().eq('user_id', userId);
    
    // Social Features
    await supabaseAdmin.from('user_social_profiles').delete().eq('user_id', userId);
    await supabaseAdmin.from('friendships').delete().or(`user_id.eq.${userId},friend_id.eq.${userId},initiated_by.eq.${userId}`);
    await supabaseAdmin.from('user_blocks').delete().or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);
    await supabaseAdmin.from('study_group_members').delete().eq('user_id', userId);
    await supabaseAdmin.from('study_groups').delete().eq('owner_id', userId);
    await supabaseAdmin.from('group_invitations').delete().or(`inviter_id.eq.${userId},invitee_id.eq.${userId}`);
    await supabaseAdmin.from('social_activities').delete().eq('user_id', userId);
    await supabaseAdmin.from('activity_likes').delete().eq('user_id', userId);
    await supabaseAdmin.from('activity_comments').delete().eq('user_id', userId);
    await supabaseAdmin.from('leaderboard_entries').delete().eq('user_id', userId);
    await supabaseAdmin.from('social_challenges').delete().or(`creator_id.eq.${userId},opponent_id.eq.${userId},winner_id.eq.${userId}`);
    
    // Parent Links
    await supabaseAdmin.from('parent_student_links').delete().or(`student_id.eq.${userId},parent_id.eq.${userId}`);
    await supabaseAdmin.from('parent_link_requests').delete().or(`parent_user_id.eq.${userId},student_user_id.eq.${userId}`);
    await supabaseAdmin.from('parent_link_audit_logs').delete().or(`actor_user_id.eq.${userId},parent_user_id.eq.${userId},student_user_id.eq.${userId}`);
    await supabaseAdmin.from('student_link_preferences').delete().eq('user_id', userId);
    await supabaseAdmin.from('student_link_qr_tokens').delete().eq('user_id', userId);
    await supabaseAdmin.from('parent_link_otp_rate_limits').delete().eq('user_id', userId);
    
    // Notifications and Communication
    await supabaseAdmin.from('notifications').delete().eq('user_id', userId);
    await supabaseAdmin.from('notification_preferences').delete().eq('user_id', userId);
    await supabaseAdmin.from('event_reminders_log').delete().eq('user_id', userId);
    
    // Calendar and Events
    await supabaseAdmin.from('calendar_events').delete().eq('user_id', userId);
    await supabaseAdmin.from('recurrence_rules').delete().eq('user_id', userId);
    
    // User Settings and Privacy
    await supabaseAdmin.from('user_settings').delete().eq('user_id', userId);
    await supabaseAdmin.from('user_privacy_consent').delete().eq('user_id', userId);
    await supabaseAdmin.from('user_devices').delete().eq('user_id', userId);
    
    // Feedback and Support
    await supabaseAdmin.from('feedback').delete().eq('user_id', userId);
    await supabaseAdmin.from('feedback_responses').delete().eq('responder_id', userId);
    await supabaseAdmin.from('help_articles').delete().eq('author_id', userId);
    await supabaseAdmin.from('app_ratings').delete().eq('user_id', userId);
    
    // Admin and Compliance
    await supabaseAdmin.from('admin_user_roles').delete().eq('user_id', userId);
    await supabaseAdmin.from('consent_records').delete().eq('user_id', userId);
    
    // Student Profiles
    await supabaseAdmin.from('student_profiles').delete().eq('user_id', userId);
    
    // Anonymize audit logs (keep for compliance but remove personal data)
    await supabaseAdmin
      .from('admin_audit_logs')
      .update({
        actor_id: null,
        actor_role: 'deleted_user',
        details: { anonymized: true, original_actor_id: userId }
      })
      .eq('actor_id', userId);

    // Delete user profile last (due to foreign key constraints)
    await supabaseAdmin.from('users').delete().eq('id', userId);

    // Delete auth user from Supabase Auth
    await supabaseAdmin.auth.admin.deleteUser(userId);

    return { success: true, message: 'All user data permanently deleted' };
  }

  /**
   * Restore soft-deleted user
   */
  async restoreUser(userId, restoredBy) {
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({
        deleted_at: null,
        deleted_by: null,
        deletion_reason: null,
        is_active: true,
        restored_at: new Date().toISOString(),
        restored_by: restoredBy
      })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Bulk actions on users
   */
  async bulkAction(userIds, action, adminId, options = {}) {
    const results = [];

    for (const userId of userIds) {
      try {
        let result;
        switch (action) {
          case 'suspend':
            result = await this.suspendUser(userId, options.reason, adminId, options.expiresAt);
            break;
          case 'reactivate':
            result = await this.reactivateUser(userId, adminId, options.reason);
            break;
          case 'delete':
            result = await this.softDeleteUser(userId, adminId, options.reason);
            break;
          case 'hard_delete':
            result = await this.hardDeleteUser(userId);
            break;
          case 'change_role':
            result = await this.changeUserRole(userId, options.newRole);
            break;
          default:
            throw new Error(`Unknown action: ${action}`);
        }
        results.push({ userId, success: true, data: result });
      } catch (error) {
        results.push({ userId, success: false, error: error.message });
      }
    }

    return results;
  }

  /**
   * Change user role
   */
  async changeUserRole(userId, newRole) {
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({ role: newRole })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Get locked accounts (failed login attempts)
   */
  async getLockedAccounts() {
    const { data, error } = await supabaseAdmin
      .from('users')
      .select('*')
      .gt('failed_login_attempts', 4)
      .eq('is_suspended', false)
      .order('failed_login_attempts', { ascending: false });

    if (error) throw error;
    return data;
  }

  /**
   * Unlock user account
   */
  async unlockAccount(userId, unlockedBy, reason) {
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({
        failed_login_attempts: 0,
        locked_at: null,
        unlocked_at: new Date().toISOString(),
        unlocked_by: unlockedBy,
        unlock_reason: reason
      })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Export users to CSV
   */
  async exportUsers(filters) {
    const { users } = await this.getUsers({ ...filters, limit: 10000 });

    // Transform for CSV
    return users.map(u => ({
      id: u.id,
      email: u.email,
      name: u.name,
      username: u.username,
      role: u.role,
      phone: u.phone,
      school: u.school,
      grade: u.grade,
      is_verified: u.is_verified,
      is_suspended: u.is_suspended,
      created_at: u.created_at,
      last_active_at: u.last_active_at
    }));
  }

  /**
   * Bulk import users from CSV
   */
  async bulkImport(users, importedBy) {
    const results = [];

    for (const userData of users) {
      try {
        const result = await this.createUser(userData, importedBy);
        results.push({ success: true, email: userData.email, userId: result.user.id });
      } catch (error) {
        results.push({ success: false, email: userData.email, error: error.message });
      }
    }

    return results;
  }
}

module.exports = new AdminUserService();
