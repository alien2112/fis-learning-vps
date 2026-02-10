// Direct password change using Supabase Admin API
require('dotenv').config();

// Use the exact same config as your backend
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

async function changePassword() {
  try {
    const email = 'salmasafi126@gmail.com';
    const newPassword = '1-8';

    console.log(`🔑 Changing password for ${email}...`);
    console.log(`🔑 New password: ${newPassword}`);

    // Get all users
    const { data: { users }, error: listError } = await supabase.auth.admin.listUsers();
    
    if (listError) {
      console.error('❌ Error listing users:', listError.message);
      console.log('\n💡 Use Option 1 (Manual Dashboard) instead');
      return;
    }

    // Find the user
    const user = users.find(u => u.email === email);
    
    if (!user) {
      console.error(`❌ User ${email} not found`);
      console.log('Available users:');
      users.forEach(u => console.log(`  - ${u.email}`));
      return;
    }

    console.log(`✅ Found user: ${user.id}`);

    // Update password using admin API
    const { data, error } = await supabase.auth.admin.updateUserById(
      user.id,
      { password: newPassword }
    );

    if (error) {
      console.error('❌ Error updating password:', error.message);
      console.log('\n💡 Use Option 1 (Manual Dashboard) instead');
      return;
    }

    console.log(`🎉 SUCCESS! Password changed for ${email}`);
    console.log(`🔑 New password: ${newPassword}`);
    console.log(`👤 User ID: ${data.user.id}`);

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.log('\n💡 Use Option 1 (Manual Dashboard) instead');
  }
}

changePassword();
