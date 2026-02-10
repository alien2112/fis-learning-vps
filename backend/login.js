// Get fresh auth token by logging in
const { supabaseAdmin } = require('./src/config/supabase');

async function loginAndGetToken() {
  try {
    console.log('Logging in to get fresh token...');
    
    // Login with user credentials
    const { data, error } = await supabaseAdmin.auth.signInWithPassword({
      email: 'salmaabdelmohsen126@gmail.com',
      password: 'your_password_here' // You need to provide the actual password
    });
    
    if (error) {
      console.error('❌ Login failed:', error.message);
      console.log('Please run this with your actual password:');
      console.log('node login.js');
      return;
    }
    
    console.log('✅ Login successful!');
    console.log('Fresh token:');
    console.log(data.session.access_token);
    console.log('');
    console.log('Use this token in your curl-avatar-test.ps1 script');
    
  } catch (err) {
    console.error('❌ Error:', err.message);
  }
}

loginAndGetToken();
