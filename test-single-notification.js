#!/usr/bin/env node

const http = require('http');

function makeRequest(method, path, data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL('http://localhost:3000' + path);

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

    const req = http.request(options, (res) => {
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

async function main() {
  try {
    // Login
    console.log('Logging in admin...');
    const loginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: 'admin.test@fislearning.com',
      password: 'AdminTest123!'
    });

    const token = loginRes.data.session?.access_token;
    if (!token) {
      console.error('Login failed:', loginRes.data);
      process.exit(1);
    }

    console.log('✓ Logged in');

    // Create single notification
    console.log('\nCreating single notification...');
    const singleRes = await makeRequest(
      'POST',
      '/api/v1/notifications',
      {
        type: 'system_announcement',
        title: 'Single Test Announcement',
        message: 'This is a single test notification',
        priority: 'normal'
      },
      { 'Authorization': `Bearer ${token}` }
    );

    console.log('Status:', singleRes.status);
    console.log('Response:', JSON.stringify(singleRes.data, null, 2));

  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

main();
