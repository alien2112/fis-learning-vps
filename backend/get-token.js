// Get fresh auth token by logging in
const { supabaseAdmin } = require('./src/config/supabase');

async function loginAndGetToken() {
  try {
    console.log('🔑 Attempting to login to get fresh token...');
    console.log('📧 Email: salmaabdelmohsen126@gmail.com');
    console.log('');
    
    // Get password from command line argument
    const password = process.argv[2];
    
    if (!password) {
      console.log('❌ Please provide your password as an argument:');
      console.log('   node get-token.js your_password');
      console.log('');
      console.log('💡 Example: node get-token.js mypassword123');
      return;
    }
    
    console.log('🔐 Logging in...');
    
    // Login with user credentials
    const { data, error } = await supabaseAdmin.auth.signInWithPassword({
      email: 'salmaabdelmohsen126@gmail.com',
      password: password
    });
    
    if (error) {
      console.error('❌ Login failed:', error.message);
      if (error.message.includes('Invalid login credentials')) {
        console.log('💡 Please check your email and password');
      }
      return;
    }
    
    console.log('✅ Login successful!');
    console.log('');
    console.log('🎫 Fresh Authentication Token:');
    console.log('================================');
    console.log(data.session.access_token);
    console.log('================================');
    console.log('');
    console.log('📋 Copy this token and use it in your curl-avatar-test.ps1 script');
    console.log('');
    console.log('🔄 To test avatar upload:');
    console.log('1. Update the token in curl-avatar-test.ps1');
    console.log('2. Run: .\\curl-avatar-test.ps1');
    
  } catch (err) {
    console.error('❌ Error:', err.message);
  }
}

loginAndGetToken();
