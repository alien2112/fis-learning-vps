// Simple script to change password using Supabase Admin SDK
const { createClient } = require('@supabase/supabase-js');

// Load environment variables
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing environment variables:');
  console.error('SUPABASE_URL:', supabaseUrl ? '✅ Set' : '❌ Not set');
  console.error('SUPABASE_SERVICE_KEY:', supabaseServiceKey ? '✅ Set' : '❌ Not set');
  console.error('\nPlease set these in your .env file and try again.');
  process.exit(1);
}

// Create admin client
const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

async function changePassword() {
  try {
    const email = 'salmasafi126@gmail.com';
    const newPassword = '1-8';

    console.log(`🔑 Changing password for ${email}...`);

    // Get user by email
    const { data: { users }, error: listError } = await supabase.auth.admin.listUsers();
    
    if (listError) {
      console.error('❌ Error listing users:', listError.message);
      return;
    }

    // Find the user
    const user = users.find(u => u.email === email);
    
    if (!user) {
      console.error(`❌ User ${email} not found`);
      console.log('📋 Available users:');
      users.forEach(u => console.log(`   - ${u.email}`));
      return;
    }

    console.log(`✅ Found user: ${user.id}`);

    // Update password
    const { data, error } = await supabase.auth.admin.updateUserById(
      user.id,
      { password: newPassword }
    );

    if (error) {
      console.error('❌ Error updating password:', error.message);
      return;
    }

    console.log(`🎉 Password successfully changed!`);
    console.log(`📧 Email: ${email}`);
    console.log(`🔑 New password: ${newPassword}`);
    console.log(`👤 User ID: ${data.user.id}`);

  } catch (error) {
    console.error('❌ Unexpected error:', error.message);
  }
}

// Run the function
changePassword();
