#!/usr/bin/env node

/**
 * Create Admin Test User
 * Creates an admin user for testing notification broadcasting
 */

require('dotenv').config({ path: './.env' });
const { createClient } = require('@supabase/supabase-js');
const path = require('path');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase credentials in .env file');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

const ADMIN_USER = {
  email: 'admin.test@fislearning.com',
  password: 'AdminTest123!',
  full_name: 'Test Admin',
  role: 'admin'
};

async function createAdminUser() {
  console.log('=========================================');
  console.log('Creating Admin Test User');
  console.log('=========================================\n');

  try {
    // Create auth user
    console.log('📝 Creating Supabase Auth user...');
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: ADMIN_USER.email,
      password: ADMIN_USER.password,
      email_confirm: true,
      user_metadata: {
        full_name: ADMIN_USER.full_name,
        role: ADMIN_USER.role
      }
    });

    if (authError) {
      if (authError.message.includes('already exist')) {
        console.log(`⚠️  Auth user already exists: ${ADMIN_USER.email}`);

        // Get the existing user
        const { data: users, error: listError } = await supabase.auth.admin.listUsers();
        if (listError) throw listError;

        const existingUser = users.users.find(u => u.email === ADMIN_USER.email);
        if (!existingUser) throw new Error('Could not find admin user');

        authData.user = existingUser;
      } else {
        throw authError;
      }
    } else {
      console.log(`✅ Supabase Auth user created: ${authData.user.id}`);
    }

    const userId = authData.user.id;

    // Check if user record exists in users table
    console.log('\n📝 Checking users table...');
    const { data: existingUser, error: checkError } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();

    if (existingUser) {
      console.log('⚠️  User record already exists');

      // Update to ensure admin role
      if (existingUser.role !== 'admin') {
        console.log('🔄 Updating user role to admin...');
        const { data: updated, error: updateError } = await supabase
          .from('users')
          .update({ role: 'admin' })
          .eq('id', userId)
          .select()
          .single();

        if (updateError) throw updateError;
        console.log(`✅ User role updated to admin`);
      }
    } else {
      console.log('📝 Creating user record...');
      const { data: newUser, error: insertError } = await supabase
        .from('users')
        .insert({
          id: userId,
          email: ADMIN_USER.email,
          full_name: ADMIN_USER.full_name,
          role: 'admin',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (insertError) throw insertError;
      console.log(`✅ User record created`);
    }

    console.log('\n=========================================');
    console.log('✅ Admin User Ready!');
    console.log('=========================================\n');

    console.log('📧 Admin Credentials:');
    console.log(`   Email:    ${ADMIN_USER.email}`);
    console.log(`   Password: ${ADMIN_USER.password}`);
    console.log(`   User ID:  ${userId}`);
    console.log(`   Role:     admin\n`);

    console.log('🚀 Next Steps:');
    console.log('   1. Run: node test-notification-broadcast.js');
    console.log('   2. Or use these credentials to authenticate in Postman\n');

  } catch (error) {
    console.error(`\n❌ Error: ${error.message}\n`);
    process.exit(1);
  }
}

createAdminUser();
