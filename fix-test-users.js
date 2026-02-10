/**
 * Fix test user profiles
 * Ensures user records exist in users table for test accounts
 */

require('dotenv').config({ path: './backend/.env' });
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing Supabase credentials in .env file');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

const TEST_USERS = [
  {
    email: 'student.test@fislearning.com',
    full_name: 'Test Student',
    role: 'student'
  },
  {
    email: 'parent.test@fislearning.com',
    full_name: 'Test Parent',
    role: 'parent'
  }
];

async function fixTestUsers() {
  console.log('==========================================');
  console.log('Fixing Test User Profiles');
  console.log('==========================================\n');

  for (const user of TEST_USERS) {
    console.log(`Processing ${user.email}...`);

    // Get the auth user
    const { data: authUsers, error: authError } = await supabase.auth.admin.listUsers();

    if (authError) {
      console.error(`Error listing users: ${authError.message}`);
      continue;
    }

    const authUser = authUsers.users.find(u => u.email === user.email);

    if (!authUser) {
      console.log(`  ✗ Auth user not found`);
      continue;
    }

    console.log(`  ✓ Auth user found (ID: ${authUser.id})`);

    // Check if user record exists
    const { data: existingUser, error: checkError } = await supabase
      .from('users')
      .select('*')
      .eq('id', authUser.id)
      .single();

    if (existingUser) {
      console.log(`  ✓ User record already exists`);
      continue;
    }

    // Create user record
    const { data: newUser, error: insertError } = await supabase
      .from('users')
      .insert({
        id: authUser.id,
        email: user.email,
        role: user.role,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (insertError) {
      console.log(`  ✗ Failed to create user record: ${insertError.message}`);
    } else {
      console.log(`  ✓ User record created successfully`);
    }

    console.log('');
  }

  console.log('==========================================');
  console.log('Done!');
  console.log('==========================================');
}

fixTestUsers().catch(console.error);
