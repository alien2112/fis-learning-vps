// Use existing backend auth service to change password
require('dotenv').config();
const { supabaseAdmin } = require('./backend/src/config/supabase');

async function changePassword() {
  try {
    const email = 'salmasafi126@gmail.com';
    const newPassword = '1-8';

    console.log(`🔑 Changing password for ${email}...`);

    // Method 1: Try to get user and update using admin functions
    try {
      const { data: { users }, error: listError } = await supabaseAdmin.auth.admin.listUsers();
      
      if (!listError) {
        const user = users.find(u => u.email === email);
        
        if (user) {
          console.log(`✅ Found user: ${user.id}`);
          
          const { data, error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
            user.id,
            { password: newPassword }
          );

          if (!updateError) {
            console.log(`🎉 Password successfully changed!`);
            console.log(`📧 Email: ${email}`);
            console.log(`🔑 New password: ${newPassword}`);
            console.log(`👤 User ID: ${data.user.id}`);
            return;
          } else {
            console.log(`❌ Admin update failed: ${updateError.message}`);
          }
        }
      }
    } catch (adminError) {
      console.log(`❌ Admin method failed: ${adminError.message}`);
    }

    // Method 2: Try direct auth reset
    console.log(`🔄 Trying password reset method...`);
    
    const { data, error } = await supabaseAdmin.auth.resetPasswordForEmail(email, {
      redirectTo: 'http://localhost:3000/reset-password'
    });

    if (error) {
      console.log(`❌ Password reset failed: ${error.message}`);
      
      console.log(`\n⚠️  Automatic password change failed.`);
      console.log(`📝 Please manually change the password:`);
      console.log(`1. Go to Supabase Dashboard`);
      console.log(`2. Authentication → Users`);
      console.log(`3. Find: ${email}`);
      console.log(`4. Click "Reset Password"`);
      console.log(`5. Set new password to: ${newPassword}`);
      
    } else {
      console.log(`✅ Password reset email sent!`);
      console.log(`📧 Check email for ${email}`);
    }

  } catch (error) {
    console.error('❌ Unexpected error:', error.message);
  }
}

changePassword();
