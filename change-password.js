require('dotenv').config();
const { supabaseAdmin } = require('./backend/src/config/supabase');

async function changeUserPassword() {
  try {
    const email = 'salmasafi126@gmail.com';
    const newPassword = '1-8';

    console.log(`Changing password for ${email}...`);
    console.log('Supabase URL:', process.env.SUPABASE_URL ? 'Set' : 'Not set');
    console.log('Supabase Service Key:', process.env.SUPABASE_SERVICE_ROLE_KEY ? 'Set' : 'Not set');

    // First get the user by email
    const { data: { users }, error: listError } = await supabaseAdmin.auth.admin.listUsers();
    
    if (listError) {
      console.error('Error listing users:', listError);
      return;
    }

    console.log(`Found ${users.length} users`);

    // Find the user by email
    const user = users.find(u => u.email === email);
    
    if (!user) {
      console.error(`User ${email} not found`);
      console.log('Available users:');
      users.forEach(u => console.log(`- ${u.email} (${u.id})`));
      return;
    }

    console.log(`Found user: ${user.id}`);

    // Update the user's password
    const { data, error } = await supabaseAdmin.auth.admin.updateUserById(
      user.id,
      { password: newPassword }
    );

    if (error) {
      console.error('Error updating password:', error);
      return;
    }

    console.log(`✅ Password successfully changed for ${email}`);
    console.log(`New password: ${newPassword}`);
    console.log(`User ID: ${data.user.id}`);

  } catch (error) {
    console.error('Unexpected error:', error);
    console.error('Stack:', error.stack);
  }
}

// Run the function
changeUserPassword();
