// Simple test to check admin users endpoint
// Run this with: node test-admin-endpoint.js

const axios = require('axios');

async function testAdminEndpoint() {
  try {
    console.log('🧪 Testing admin users endpoint...\n');

    // Test without authentication first
    console.log('1. Testing without auth...');
    try {
      const response = await axios.get('http://localhost:3001/api/v1/admin/users?page=1&limit=5');
      console.log('❌ Should not work without auth, but got:', response.status);
    } catch (error) {
      if (error.response?.status === 401) {
        console.log('✅ Correctly requires authentication (401)');
      } else {
        console.log('❌ Unexpected error:', error.message);
      }
    }

    // Test with admin token (you'll need to replace this)
    console.log('\n2. Testing with admin token...');
    const adminToken = 'YOUR_ADMIN_TOKEN_HERE'; // Replace with actual token
    
    if (adminToken === 'YOUR_ADMIN_TOKEN_HERE') {
      console.log('⚠️  Please replace adminToken in the script with a real admin token');
      console.log('💡 Get token by logging in as admin and copying the Bearer token');
      return;
    }

    try {
      const response = await axios.get('http://localhost:3001/api/v1/admin/users?page=1&limit=5', {
        headers: {
          'Authorization': `Bearer ${adminToken}`
        }
      });
      
      console.log('✅ Admin endpoint working!');
      console.log(`📊 Status: ${response.status}`);
      console.log(`👥 Users found: ${response.data.data?.users?.length || 0}`);
      console.log(`📄 Total users: ${response.data.data?.pagination?.total || 0}`);
      
      if (response.data.data?.users?.length > 0) {
        console.log('👤 Sample users:');
        response.data.data.users.slice(0, 3).forEach(user => {
          console.log(`   - ${user.email} (${user.role})`);
        });
      }
      
    } catch (error) {
      if (error.response) {
        console.log(`❌ Error ${error.response.status}: ${error.response.data?.error || error.response.data?.message}`);
        console.log('🔍 Full response:', error.response.data);
      } else {
        console.log('❌ Network error:', error.message);
      }
    }

    // Test the mock endpoint (if it exists)
    console.log('\n3. Testing if mock endpoint still exists...');
    try {
      const response = await axios.get('http://localhost:3001/api/v1/admin/analytics/kpi');
      console.log('✅ KPI endpoint works:', response.status);
      console.log('📊 Sample data:', Object.keys(response.data.data || {}));
    } catch (error) {
      console.log('❌ KPI endpoint error:', error.response?.status || error.message);
    }

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

testAdminEndpoint();
