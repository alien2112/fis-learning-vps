/**
 * Test script to debug authentication with real token scenarios
 */

require('dotenv').config();
const { supabaseAdmin } = require('./src/config/supabase');
const jwt = require('jsonwebtoken');

async function testRealTokenScenarios() {
  console.log('=== Real Token Authentication Test ===');
  
  const jwtSecret = process.env.SUPABASE_JWT_SECRET;
  console.log('JWT Secret available:', !!jwtSecret);
  console.log('JWT Secret length:', jwtSecret?.length);
  
  // Test 1: Create a mock Supabase-style token
  console.log('\n1. Testing Mock Supabase Token:');
  try {
    const supabasePayload = {
      iss: 'https://yjhjtaxetxnwjktboapz.supabase.co/auth/v1',
      sub: '48e7f650-1808-4f31-abac-c500f59383f8', // Use real parent ID from debug output
      aud: 'authenticated',
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
      role: 'authenticated',
      app_metadata: {
        provider: 'email',
        role: 'parent'
      },
      user_metadata: {
        role: 'parent',
        name: 'Test Parent'
      }
    };
    
    const mockSupabaseToken = jwt.sign(supabasePayload, jwtSecret, { algorithm: 'HS256' });
    console.log('Mock Supabase token created:', mockSupabaseToken.substring(0, 50) + '...');
    
    // Test local verification
    try {
      const decoded = jwt.verify(mockSupabaseToken, jwtSecret);
      console.log('✅ Local verification successful:', decoded.sub, decoded.app_metadata?.role);
    } catch (err) {
      console.log('❌ Local verification failed:', err.message);
    }
    
    // Test Supabase admin verification (this will fail since it's not a real token)
    try {
      const { data, error } = await supabaseAdmin.auth.getUser(mockSupabaseToken);
      if (error) {
        console.log('❌ Supabase admin verification failed (expected):', error.message);
      } else {
        console.log('✅ Supabase admin verification successful:', data.user?.id);
      }
    } catch (err) {
      console.log('❌ Supabase admin verification threw:', err.message);
    }
    
  } catch (err) {
    console.error('Failed to create mock Supabase token:', err.message);
  }
  
  // Test 2: Create a custom API token
  console.log('\n2. Testing Custom API Token:');
  try {
    const customPayload = {
      iss: 'fis-learning-api',
      sub: '48e7f650-1808-4f31-abac-c500f59383f8',
      role: 'parent',
      email: 'parent@example.com',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
      user_metadata: {
        role: 'parent',
        name: 'Test Parent'
      }
    };
    
    const customToken = jwt.sign(customPayload, jwtSecret, { algorithm: 'HS256' });
    console.log('Custom API token created:', customToken.substring(0, 50) + '...');
    
    // Test local verification
    try {
      const decoded = jwt.verify(customToken, jwtSecret);
      console.log('✅ Custom token verification successful:', decoded.sub, decoded.role);
      
      // Check if this would be handled as custom token
      if (decoded.iss === 'fis-learning-api') {
        console.log('✅ Would be processed as custom token');
        const user = {
          id: decoded.sub,
          email: decoded.email,
          role: decoded.user_metadata?.role || decoded.role || 'parent',
          user_metadata: decoded.user_metadata || { role: decoded.role },
          app_metadata: decoded.app_metadata || {},
          _isCustomToken: true
        };
        console.log('User object that would be created:', {
          id: user.id,
          role: user.role,
          email: user.email,
          isCustom: user._isCustomToken
        });
      }
    } catch (err) {
      console.log('❌ Custom token verification failed:', err.message);
    }
    
  } catch (err) {
    console.error('Failed to create custom token:', err.message);
  }
  
  // Test 3: Check if there are any real users we can test with
  console.log('\n3. Checking Real Users:');
  try {
    const { data: users, error } = await supabaseAdmin
      .from('users')
      .select('id, email, role')
      .eq('role', 'parent')
      .limit(3);
    
    if (error) {
      console.error('Failed to fetch parent users:', error.message);
    } else {
      console.log(`Found ${users.length} parent users:`);
      users.forEach(user => {
        console.log(`  - ${user.id} (${user.email}) - role: ${user.role}`);
      });
    }
  } catch (err) {
    console.error('Failed to check real users:', err.message);
  }
  
  console.log('\n=== Test Complete ===');
}

// Test authentication middleware logic simulation
async function testAuthMiddlewareLogic() {
  console.log('\n=== Auth Middleware Logic Test ===');
  
  const jwtSecret = process.env.SUPABASE_JWT_SECRET;
  
  // Simulate the middleware logic with different token types
  const testTokens = [
    {
      name: 'Supabase Token',
      payload: {
        iss: 'https://yjhjtaxetxnwjktboapz.supabase.co/auth/v1',
        sub: '48e7f650-1808-4f31-abac-c500f59383f8',
        aud: 'authenticated',
        role: 'authenticated',
        app_metadata: { role: 'parent' }
      }
    },
    {
      name: 'Custom API Token',
      payload: {
        iss: 'fis-learning-api',
        sub: '48e7f650-1808-4f31-abac-c500f59383f8',
        role: 'parent',
        user_metadata: { role: 'parent' }
      }
    }
  ];
  
  for (const test of testTokens) {
    console.log(`\nTesting ${test.name}:`);
    
    try {
      // Create token
      const token = jwt.sign({
        ...test.payload,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600
      }, jwtSecret);
      
      // Decode to check issuer (like middleware does)
      const tokenParts = token.split('.');
      const payload = JSON.parse(Buffer.from(tokenParts[1], 'base64url').toString());
      const isSupabaseToken = payload.iss && payload.iss.includes('supabase');
      
      console.log(`  Token issuer: ${payload.iss}`);
      console.log(`  Is Supabase token: ${isSupabaseToken}`);
      
      // Try verification (like middleware does)
      try {
        const decoded = jwt.verify(token, jwtSecret);
        console.log(`  ✅ Verification successful: ${decoded.sub}`);
        
        if (isSupabaseToken) {
          console.log(`  → Would proceed to Supabase getUser verification`);
        } else if (decoded.iss === 'fis-learning-api') {
          console.log(`  → Would create custom user object and return next()`);
        }
        
      } catch (verifyError) {
        console.log(`  ❌ Verification failed: ${verifyError.message}`);
      }
      
    } catch (err) {
      console.log(`  ❌ Token creation failed: ${err.message}`);
    }
  }
}

// Run tests
testRealTokenScenarios().then(() => testAuthMiddlewareLogic()).catch(console.error);
