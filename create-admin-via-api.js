#!/usr/bin/env node

/**
 * Create Admin User Via API
 * Uses the backend API to create an admin user
 */

const http = require('http');
const https = require('https');

const baseUrl = 'http://localhost:3000';

const ADMIN_USER = {
  email: 'admin.test@fislearning.com',
  password: 'AdminTest123!',
  full_name: 'Test Admin',
  role: 'admin'
};

function makeRequest(method, path, data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(baseUrl + path);
    const isHttps = url.protocol === 'https:';
    const client = isHttps ? https : http;

    const defaultHeaders = {
      'Content-Type': 'application/json',
      ...headers
    };

    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: defaultHeaders,
    };

    const req = client.request(options, (res) => {
      let responseData = '';

      res.on('data', (chunk) => {
        responseData += chunk;
      });

      res.on('end', () => {
        try {
          const parsed = JSON.parse(responseData);
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, data: responseData });
        }
      });
    });

    req.on('error', reject);

    if (data) {
      req.write(JSON.stringify(data));
    }

    req.end();
  });
}

async function createAdminUser() {
  console.log('=========================================');
  console.log('Creating Admin User Via API');
  console.log('=========================================\n');

  try {
    // First try to register
    console.log('📝 Attempting to register admin user...');
    let response = await makeRequest('POST', '/api/v1/auth/register', {
      email: ADMIN_USER.email,
      password: ADMIN_USER.password,
      name: ADMIN_USER.full_name,
      role: ADMIN_USER.role
    });

    if (response.status !== 201) {
      if (response.status === 409) {
        console.log('⚠️  User already exists, attempting to authenticate...');
      } else {
        console.log(`Response: ${response.status}`);
        console.log(JSON.stringify(response.data, null, 2));
      }
    } else {
      console.log('✅ Admin user created via signup');
    }

    // Try to authenticate
    console.log('\n🔑 Authenticating admin user...');
    response = await makeRequest('POST', '/api/v1/auth/login', {
      email: ADMIN_USER.email,
      password: ADMIN_USER.password
    });

    if (response.status === 200 && response.data.data?.token) {
      const token = response.data.data.token;
      const user = response.data.data.user;

      console.log('✅ Successfully authenticated');
      console.log(`   User ID: ${user.id}`);
      console.log(`   Role: ${user.role}`);

      // If not admin, we can't make them admin via API
      // (would need database access or special endpoint)
      if (user.role !== 'admin') {
        console.log('\n⚠️  User is not admin role');
        console.log('   To make this user admin, you need to manually update in Supabase:');
        console.log('   1. Go to Supabase dashboard');
        console.log('   2. Open the "users" table');
        console.log(`   3. Find user with email: ${ADMIN_USER.email}`);
        console.log('   4. Change the "role" field to: admin');
      }

      console.log('\n=========================================');
      console.log('✅ Admin User Created!');
      console.log('=========================================\n');

      console.log('📧 Admin Credentials:');
      console.log(`   Email:    ${ADMIN_USER.email}`);
      console.log(`   Password: ${ADMIN_USER.password}`);
      console.log(`   User ID:  ${user.id}`);
      console.log(`   Role:     ${user.role}\n`);

      if (user.role === 'admin') {
        console.log('🚀 Next Steps:');
        console.log('   Run: node test-notification-broadcast.js\n');
      } else {
        console.log('⚠️  Note: Update user role to "admin" in Supabase before testing broadcasts\n');
      }

    } else {
      console.error(`\n❌ Authentication failed: ${response.status}`);
      console.error(JSON.stringify(response.data, null, 2));
      process.exit(1);
    }

  } catch (error) {
    console.error(`\n❌ Error: ${error.message}\n`);
    process.exit(1);
  }
}

createAdminUser();
