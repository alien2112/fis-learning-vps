const { supabaseAdmin } = require('./src/config/supabase');

async function checkAdminSetup() {
  try {
    console.log('🔍 Checking admin setup...\n');

    // 1. Check if admin user exists
    const { data: adminUser, error: userError } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('role', 'admin')
      .limit(1);

    if (userError) {
      console.error('❌ Error checking admin user:', userError.message);
      return;
    }

    if (!adminUser || adminUser.length === 0) {
      console.log('❌ No admin user found in users table');
      return;
    }

    console.log('✅ Found admin user:', adminUser[0].email);

    // 2. Check if admin roles exist
    const { data: roles, error: rolesError } = await supabaseAdmin
      .from('admin_roles')
      .select('*');

    if (rolesError) {
      console.error('❌ Error checking admin roles:', rolesError.message);
      return;
    }

    console.log(`✅ Found ${roles.length} admin roles:`, roles.map(r => r.name));

    // 3. Check if user has admin role assigned
    const { data: userRoles, error: userRolesError } = await supabaseAdmin
      .from('admin_user_roles')
      .select(`
        *,
        admin_roles (*)
      `)
      .eq('user_id', adminUser[0].id);

    if (userRolesError) {
      console.error('❌ Error checking user roles:', userRolesError.message);
      return;
    }

    if (!userRoles || userRoles.length === 0) {
      console.log('❌ Admin user has no admin roles assigned');
      console.log('🔧 Assigning super_admin role...');
      
      // Get super_admin role
      const { data: superAdminRole } = await supabaseAdmin
        .from('admin_roles')
        .select('*')
        .eq('name', 'super_admin')
        .single();

      if (superAdminRole) {
        // Assign the role
        const { error: assignError } = await supabaseAdmin
          .from('admin_user_roles')
          .insert({
            user_id: adminUser[0].id,
            role_id: superAdminRole.id,
            assigned_by: adminUser[0].id,
            is_active: true
          });

        if (assignError) {
          console.error('❌ Error assigning role:', assignError.message);
        } else {
          console.log('✅ Assigned super_admin role to admin user');
        }
      }
    } else {
      console.log('✅ Admin user has roles:', userRoles.map(ur => ur.admin_roles.name));
    }

    // 4. Check permissions
    const { data: permissions, error: permError } = await supabaseAdmin
      .from('admin_role_permissions')
      .select(`
        admin_permissions (*)
      `)
      .in('role_id', userRoles?.map(ur => ur.role_id) || []);

    if (permError) {
      console.error('❌ Error checking permissions:', permError.message);
      return;
    }

    console.log(`✅ Admin user has ${permissions.length} permissions:`, permissions.map(p => p.admin_permissions.key));

    // 5. Test users endpoint
    console.log('\n🧪 Testing /api/v1/admin/users endpoint...');
    
    // Create a mock request object
    const mockReq = {
      query: { page: 1, limit: 10 },
      locale: 'en'
    };

    try {
      const adminUserService = require('./src/services/adminUser.service');
      const result = await adminUserService.getUsers(mockReq.query, mockReq.locale);
      
      console.log('✅ Users endpoint working!');
      console.log(`📊 Found ${result.users?.length || 0} users`);
      console.log(`📄 Total users: ${result.pagination?.total || 0}`);
      
      if (result.users && result.users.length > 0) {
        console.log('👤 Sample users:', result.users.slice(0, 3).map(u => ({
          email: u.email,
          role: u.role,
          created_at: u.created_at
        })));
      }
    } catch (endpointError) {
      console.error('❌ Error testing users endpoint:', endpointError.message);
    }

  } catch (error) {
    console.error('❌ Setup check failed:', error.message);
  }
}

checkAdminSetup();
