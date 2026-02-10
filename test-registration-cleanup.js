const { supabaseAdmin } = require('./backend/config/supabase');

async function testRegistration() {
  console.log('Testing registration after cleanup...');
  
  const testUser = {
    email: 'testuser+' + Date.now() + '@example.com',
    password: 'TestPassword123!',
    name: 'Test User',
    username: 'testuser' + Date.now(),
    role: 'student'
  };
  
  try {
    // 1. Check if username exists
    console.log('Checking if username exists:', testUser.username);
    const { data: existingUser } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('username', testUser.username)
      .single();
    
    if (existingUser) {
      console.log('❌ Username already exists:', existingUser.id);
      return;
    } else {
      console.log('✅ Username is available');
    }
    
    // 2. Attempt registration
    console.log('Attempting registration...');
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: testUser.email,
      password: testUser.password,
      options: {
        data: {
          name: testUser.name,
          username: testUser.username,
          role: testUser.role
        }
      }
    });
    
    if (authError) {
      console.log('❌ Registration failed:', authError.message);
      return;
    }
    
    console.log('✅ Registration successful:', authData.user?.id);
    
    // 3. Verify user profile was created
    if (authData.user) {
      const { data: profile, error: profileError } = await supabaseAdmin
        .from('users')
        .select('*')
        .eq('id', authData.user.id)
        .single();
      
      if (profileError) {
        console.log('❌ Profile creation failed:', profileError.message);
      } else {
        console.log('✅ Profile created successfully:', profile.username);
      }
    }
    
    // 4. Clean up test user
    if (authData.user) {
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
      console.log('🧹 Test user cleaned up');
    }
    
    console.log('✅ Registration test completed successfully');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

testRegistration();
