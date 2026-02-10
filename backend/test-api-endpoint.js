/**
 * Test the actual API endpoint with authentication
 */

require('dotenv').config();
const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('./src/index');

async function testActualEndpoint() {
  console.log('=== API Endpoint Test ===');
  
  const jwtSecret = process.env.SUPABASE_JWT_SECRET;
  
  // Create a valid parent token (using one of the real parent IDs from the test)
  const parentToken = jwt.sign({
    iss: 'fis-learning-api',
    sub: 'cb117d08-c27b-4894-b016-1fe91091c0dc', // Real parent ID
    role: 'parent',
    email: 'parent_1206518496@fis-parent.local',
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
    user_metadata: {
      role: 'parent',
      name: 'Test Parent'
    }
  }, jwtSecret);
  
  console.log('Testing with parent token:', parentToken.substring(0, 50) + '...');
  
  try {
    // Test the reports endpoint
    const response = await request(app)
      .get('/api/v1/parents/children/25e0f093-d2ff-4573-97ac-95a4081d8515/reports?period=weekly')
      .set('Authorization', `Bearer ${parentToken}`)
      .expect(401);
    
    console.log('Response status:', response.status);
    console.log('Response body:', response.body);
    
  } catch (error) {
    console.error('Request failed:', error.message);
    if (error.response) {
      console.log('Response status:', error.response.status);
      console.log('Response body:', error.response.body);
    }
  }
  
  // Also test with a Supabase-style token
  console.log('\nTesting with Supabase-style token:');
  
  const supabaseToken = jwt.sign({
    iss: 'https://yjhjtaxetxnwjktboapz.supabase.co/auth/v1',
    sub: 'cb117d08-c27b-4894-b016-1fe91091c0dc',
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
  }, jwtSecret);
  
  try {
    const response = await request(app)
      .get('/api/v1/parents/children/25e0f093-d2ff-4573-97ac-95a4081d8515/reports?period=weekly')
      .set('Authorization', `Bearer ${supabaseToken}`)
      .expect(401);
    
    console.log('Response status:', response.status);
    console.log('Response body:', response.body);
    
  } catch (error) {
    console.error('Request failed:', error.message);
    if (error.response) {
      console.log('Response status:', error.response.status);
      console.log('Response body:', error.response.body);
    }
  }
  
  console.log('\n=== Test Complete ===');
}

// Test without authentication to see the exact error
async function testWithoutAuth() {
  console.log('\n=== No Auth Test ===');
  
  try {
    const response = await request(app)
      .get('/api/v1/parents/children/25e0f093-d2ff-4573-97ac-95a4081d8515/reports?period=weekly')
      .expect(401);
    
    console.log('No auth response:', response.body);
    
  } catch (error) {
    console.error('No auth request failed:', error.message);
  }
}

// Run tests
testWithoutAuth().then(() => testActualEndpoint()).catch(console.error);
