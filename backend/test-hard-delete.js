const { supabaseAdmin } = require('./src/config/supabase');
const adminUserService = require('./src/services/adminUser.service');

/**
 * Test script to verify hard delete functionality
 * This creates a test user, adds some data, then performs hard delete
 */

async function testHardDelete() {
  console.log('🧪 Testing hard delete functionality...\n');
  
  try {
    // Step 1: Create a test user
    console.log('1️⃣ Creating test user...');
    const testEmail = `test-user-${Date.now()}@example.com`;
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: testEmail,
      password: 'TestPassword123!',
      email_confirm: true,
      user_metadata: { name: 'Test User', role: 'student' }
    });

    if (authError) {
      console.error('❌ Failed to create auth user:', authError);
      return;
    }

    const userId = authUser.user.id;
    console.log(`✅ Created test user: ${testEmail} (ID: ${userId})`);

    // Step 2: Create user profile
    console.log('\n2️⃣ Creating user profile...');
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('users')
      .insert({
        id: userId,
        email: testEmail,
        full_name: 'Test User',
        phone_number: `+1234567890`,
        role: 'student',
        is_verified: true
      })
      .select()
      .single();

    if (profileError) {
      console.error('❌ Failed to create user profile:', profileError);
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return;
    }

    console.log('✅ Created user profile');

    // Step 3: Add some test data in various tables
    console.log('\n3️⃣ Adding test data...');
    
    // Add student profile
    await supabaseAdmin.from('student_profiles').insert({ user_id: userId });
    
    // Add user settings
    await supabaseAdmin.from('user_settings').insert({ user_id: userId });
    
    // Add device
    await supabaseAdmin.from('user_devices').insert({
      user_id: userId,
      device_id: 'test-device-123',
      device_name: 'Test Device'
    });
    
    // Add notification preferences
    await supabaseAdmin.from('notification_preferences').insert({ user_id: userId });
    
    // Add social profile
    await supabaseAdmin.from('user_social_profiles').insert({ user_id: userId });
    
    // Add points transaction
    await supabaseAdmin.from('points_transactions').insert({
      user_id: userId,
      type: 'earned',
      amount: 100,
      balance_after: 100,
      description: 'Test points'
    });
    
    console.log('✅ Added test data to multiple tables');

    // Step 4: Verify data exists
    console.log('\n4️⃣ Verifying test data exists...');
    const tables = [
      'users', 'student_profiles', 'user_settings', 'user_devices',
      'notification_preferences', 'user_social_profiles', 'points_transactions'
    ];
    
    for (const table of tables) {
      const { data, error } = await supabaseAdmin.from(table).select('*').eq('user_id', userId);
      console.log(`📊 ${table}: ${data?.length || 0} records`);
    }

    // Step 5: Perform hard delete
    console.log('\n5️⃣ Performing hard delete...');
    const deleteResult = await adminUserService.hardDeleteUser(userId);
    
    if (deleteResult.success) {
      console.log('✅ Hard delete completed successfully');
    } else {
      console.error('❌ Hard delete failed:', deleteResult);
      return;
    }

    // Step 6: Verify data is deleted
    console.log('\n6️⃣ Verifying data is completely deleted...');
    
    let foundData = false;
    for (const table of tables) {
      const { data, error } = await supabaseAdmin.from(table).select('*').eq('user_id', userId);
      if (data && data.length > 0) {
        console.log(`❌ ${table}: Still has ${data.length} records!`);
        foundData = true;
      } else {
        console.log(`✅ ${table}: No records found (good)`);
      }
    }

    // Check auth user is deleted
    try {
      await supabaseAdmin.auth.admin.getUserById(userId);
      console.log('❌ Auth user still exists!');
      foundData = true;
    } catch (err) {
      console.log('✅ Auth user deleted (good)');
    }

    // Final result
    if (foundData) {
      console.log('\n❌ TEST FAILED: Some data still exists after hard delete');
    } else {
      console.log('\n🎉 TEST PASSED: All user data completely deleted');
    }

  } catch (error) {
    console.error('❌ Test failed with error:', error);
  }
}

// Run the test
testHardDelete().then(() => {
  console.log('\n🏁 Test completed');
  process.exit(0);
}).catch(error => {
  console.error('💥 Test crashed:', error);
  process.exit(1);
});
