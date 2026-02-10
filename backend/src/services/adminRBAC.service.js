const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');

class AdminRBACService {
  /**
   * Get all admin roles with their permissions
   */
  async getRoles() {
    const { data, error } = await supabaseAdmin
      .from('admin_roles')
      .select(`
        *,
        admin_role_permissions (
          admin_permissions (*)
        )
      `)
      .order('level', { ascending: false });

    if (error) throw error;
    return data;
  }

  /**
   * Get role by ID with permissions
   */
  async getRoleById(roleId) {
    const { data, error } = await supabaseAdmin
      .from('admin_roles')
      .select(`
        *,
        admin_role_permissions (
          admin_permissions (*)
        )
      `)
      .eq('id', roleId)
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Create a new custom role
   */
  async createRole(roleData) {
    const { name, displayName, description, level, permissionIds } = roleData;

    // Create role
    const { data: role, error: roleError } = await supabaseAdmin
      .from('admin_roles')
      .insert({
        name,
        display_name: displayName,
        description,
        level,
        is_system_role: false
      })
      .select()
      .single();

    if (roleError) throw roleError;

    // Assign permissions
    if (permissionIds && permissionIds.length > 0) {
      const rolePermissions = permissionIds.map(pid => ({
        role_id: role.id,
        permission_id: pid
      }));

      const { error: permError } = await supabaseAdmin
        .from('admin_role_permissions')
        .insert(rolePermissions);

      if (permError) throw permError;
    }

    return role;
  }

  /**
   * Update role permissions
   */
  async updateRolePermissions(roleId, permissionIds) {
    // Remove existing permissions
    await supabaseAdmin
      .from('admin_role_permissions')
      .delete()
      .eq('role_id', roleId);

    // Add new permissions
    if (permissionIds && permissionIds.length > 0) {
      const rolePermissions = permissionIds.map(pid => ({
        role_id: roleId,
        permission_id: pid
      }));

      const { error } = await supabaseAdmin
        .from('admin_role_permissions')
        .insert(rolePermissions);

      if (error) throw error;
    }

    return { success: true };
  }

  /**
   * Get all permissions grouped by category
   */
  async getPermissions() {
    const { data, error } = await supabaseAdmin
      .from('admin_permissions')
      .select('*')
      .order('category')
      .order('name');

    if (error) throw error;

    // Group by category
    return data.reduce((acc, perm) => {
      if (!acc[perm.category]) acc[perm.category] = [];
      acc[perm.category].push(perm);
      return acc;
    }, {});
  }

  /**
   * Assign role to user
   */
  async assignRoleToUser(userId, roleId, assignedBy, expiresAt = null) {
    const { data, error } = await supabaseAdmin
      .from('admin_user_roles')
      .upsert({
        user_id: userId,
        role_id: roleId,
        assigned_by: assignedBy,
        expires_at: expiresAt,
        is_active: true
      }, {
        onConflict: 'user_id,role_id',
        ignoreDuplicates: false
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Remove role from user
   */
  async removeRoleFromUser(userId, roleId) {
    const { error } = await supabaseAdmin
      .from('admin_user_roles')
      .delete()
      .eq('user_id', userId)
      .eq('role_id', roleId);

    if (error) throw error;
    return { success: true };
  }

  /**
   * Get user's admin roles
   */
  async getUserRoles(userId) {
    const { data, error } = await supabaseAdmin
      .from('admin_user_roles')
      .select(`
        *,
        admin_roles (*)
      `)
      .eq('user_id', userId)
      .eq('is_active', true)
      .or(`expires_at.is.null,expires_at.gte.${new Date().toISOString()}`);

    if (error) throw error;
    return data;
  }

  /**
   * Check if user has permission
   */
  async hasPermission(userId, permissionKey) {
    const { data, error } = await supabaseAdmin.rpc('check_admin_permission', {
      p_user_id: userId,
      p_permission_key: permissionKey
    });

    if (error) {
      // Fallback query if RPC doesn't exist
      const { data: roles, error: rolesError } = await supabaseAdmin
        .from('admin_user_roles')
        .select(`
          admin_roles (
            level,
            admin_role_permissions (
              admin_permissions (key)
            )
          )
        `)
        .eq('user_id', userId)
        .eq('is_active', true);

      if (rolesError) throw rolesError;

      // Super admin (level >= 90) has all permissions
      const isSuperAdmin = roles.some(r => r.admin_roles.level >= 90);
      if (isSuperAdmin) return true;

      // Check specific permission
      return roles.some(r =>
        r.admin_roles.admin_role_permissions.some(rp =>
          rp.admin_permissions.key === permissionKey
        )
      );
    }

    return data;
  }

  /**
   * Check if user has admin role level
   */
  async getUserLevel(userId) {
    const { data, error } = await supabaseAdmin
      .from('admin_user_roles')
      .select(`
        admin_roles (level)
      `)
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('admin_roles.level', { ascending: false })
      .limit(1);

    if (error) throw error;
    return data[0]?.admin_roles?.level || 0;
  }
}

module.exports = new AdminRBACService();
