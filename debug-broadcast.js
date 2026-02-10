#!/usr/bin/env node

/**
 * Debug broadcast notifications
 * Simpler test to debug the issue
 */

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

    // Broadcast notification
    console.log('\nBroadcasting notification...');
    const broadcastRes = await makeRequest(
      'POST',
      '/api/v1/notifications/broadcast',
      {
        type: 'system_announcement',
        title: 'Test Announcement',
        message: 'This is a test notification',
        priority: 'normal'
      },
      { 'Authorization': `Bearer ${token}` }
    );

    console.log('Status:', broadcastRes.status);
    console.log('Response:', JSON.stringify(broadcastRes.data, null, 2));

    // Check if user has notifications
    console.log('\nFetching user notifications...');
    const notifRes = await makeRequest(
      'GET',
      '/api/v1/notifications',
      null,
      { 'Authorization': `Bearer ${token}` }
    );

    console.log('Status:', notifRes.status);
    if (notifRes.data.data && notifRes.data.data.length > 0) {
      console.log(`Found ${notifRes.data.data.length} notifications`);
      console.log('Latest:', JSON.stringify(notifRes.data.data[0], null, 2));
    } else {
      console.log('No notifications found');
    }

  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

main();
