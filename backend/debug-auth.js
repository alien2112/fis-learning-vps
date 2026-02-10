/**
 * Test script to debug authentication issues
 * Run with: node debug-auth.js
 */

// Load environment variables first
require('dotenv').config();

const { supabaseAdmin } = require('./src/config/supabase');
const jwt = require('jsonwebtoken');

async function testAuth() {
  console.log('=== Authentication Debug Test ===');
  
  // Check environment
  console.log('\n1. Environment Check:');
  console.log('SUPABASE_URL:', !!process.env.SUPABASE_URL);
  console.log('SUPABASE_SERVICE_KEY:', !!process.env.SUPABASE_SERVICE_KEY);
  console.log('SUPABASE_JWT_SECRET:', !!process.env.SUPABASE_JWT_SECRET);
  console.log('JWT_SECRET length:', process.env.SUPABASE_JWT_SECRET?.length);
  
  // Test Supabase connection
  console.log('\n2. Supabase Connection Test:');
  try {
    const { data, error } = await supabaseAdmin
      .from('users')
      .select('id, role')
      .limit(1);
    
    if (error) {
      console.error('Supabase connection error:', error.message);
    } else {
      console.log('Supabase connection OK, found users:', data.length);
    }
  } catch (err) {
    console.error('Supabase connection failed:', err.message);
  }
  
  // Test JWT token creation and verification
  console.log('\n3. JWT Test:');
  const jwtSecret = process.env.SUPABASE_JWT_SECRET;
  if (jwtSecret) {
    try {
      // Create a test token
      const testPayload = {
        sub: 'test-user-id',
        iss: 'fis-learning-api',
        role: 'parent',
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600
      };
      
      const token = jwt.sign(testPayload, jwtSecret);
      console.log('Test token created:', token.substring(0, 50) + '...');
      
      // Verify the token
      const decoded = jwt.verify(token, jwtSecret);
      console.log('Token verification OK:', decoded.sub, decoded.role);
      
      // Test with base64 decoded secret
      const decodedSecret = Buffer.from(jwtSecret, 'base64');
      const decoded2 = jwt.verify(token, decodedSecret);
      console.log('Token verification with decoded secret OK:', decoded2.sub);
      
    } catch (err) {
      console.error('JWT test failed:', err.message);
    }
  } else {
    console.log('No JWT secret found');
  }
  
  console.log('\n=== Test Complete ===');
}

// Check if parent_links table exists and has data
async function testParentLinks() {
  console.log('\n4. Parent Links Test:');
  try {
    const { data, error } = await supabaseAdmin
      .from('parent_links')
      .select('*')
      .limit(1);
    
    if (error) {
      console.error('Parent links query error:', error.message);
    } else {
      console.log('Parent links table OK, records:', data.length);
      if (data.length > 0) {
        console.log('Sample record:', {
          parent_user_id: data[0].parent_user_id,
          student_user_id: data[0].student_user_id,
          can_view_study_plans: data[0].can_view_study_plans,
          is_active: data[0].is_active
        });
      }
    }
  } catch (err) {
    console.error('Parent links test failed:', err.message);
  }
}

// Run tests
testAuth().then(() => testParentLinks()).catch(console.error);
