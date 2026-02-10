#!/usr/bin/env node

/**
 * Test Script: Broadcast Notifications
 *
 * Tests the broadcast notification endpoint with various scenarios
 * Usage: node scripts/test-broadcast-notifications.js [authToken] [baseUrl]
 */

const http = require('http');
const https = require('https');

const args = process.argv.slice(2);
const authToken = args[0] || 'your-admin-token-here';
const baseUrl = args[1] || 'http://localhost:3000';

console.log('🚀 Notification Broadcast Test Suite');
console.log('=====================================\n');

// Helper function to make HTTP requests
function makeRequest(method, path, data = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(baseUrl + path);
    const isHttps = url.protocol === 'https:';
    const client = isHttps ? https : http;

    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
      },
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

// Test cases
const tests = [
  {
    name: '✓ Test 1: Basic Broadcast',
    request: {
      method: 'POST',
      path: '/api/v1/notifications/broadcast',
      data: {
        type: 'system_announcement',
        title: 'System Maintenance',
        message: 'System will undergo maintenance tonight from 10 PM to 2 AM.',
        priority: 'high',
      },
    },
    validate: (response) => response.status === 201 && response.data.success === true,
  },
  {
    name: '✓ Test 2: Broadcast with Action',
    request: {
      method: 'POST',
      path: '/api/v1/notifications/broadcast',
      data: {
        type: 'new_material',
        title: 'New Course Available',
        message: 'Check out our new Advanced Mathematics course!',
        priority: 'normal',
        action_url: 'app://courses/advanced-math',
        action_data: { courseId: 'adv-math-101' },
      },
    },
    validate: (response) => response.status === 201 && response.data.success === true,
  },
  {
    name: '✓ Test 3: Broadcast with Metadata',
    request: {
      method: 'POST',
      path: '/api/v1/notifications/broadcast',
      data: {
        type: 'achievement_unlocked',
        title: 'New Achievement Released',
        message: 'Unlock the "Perfect Score" achievement by passing all quizzes!',
        priority: 'normal',
        metadata: {
          campaign_id: 'achievement-campaign-jan-2024',
          segment: 'active_students',
        },
      },
    },
    validate: (response) => response.status === 201 && response.data.success === true,
  },
  {
    name: '✗ Test 4: Missing Required Field (title)',
    request: {
      method: 'POST',
      path: '/api/v1/notifications/broadcast',
      data: {
        type: 'system_announcement',
        message: 'Missing title field',
        priority: 'normal',
      },
    },
    validate: (response) => response.status === 400 && response.data.success === false,
  },
  {
    name: '✗ Test 5: Invalid Notification Type',
    request: {
      method: 'POST',
      path: '/api/v1/notifications/broadcast',
      data: {
        type: 'invalid_type',
        title: 'Invalid Type',
        message: 'This notification type does not exist',
        priority: 'normal',
      },
    },
    validate: (response) => response.status === 400 && response.data.success === false,
  },
];

// Run tests
async function runTests() {
  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    try {
      console.log(`\nRunning: ${test.name}`);
      console.log('─'.repeat(50));

      const response = await makeRequest(
        test.request.method,
        test.request.path,
        test.request.data
      );

      const isValid = test.validate(response);

      if (isValid) {
        console.log(`Status: ${response.status} ✓ PASSED`);
        passed++;
      } else {
        console.log(`Status: ${response.status} ✗ FAILED`);
        failed++;
      }

      // Show response details
      if (response.data.data) {
        console.log(`Users Affected: ${response.data.data.totalUsers || 'N/A'}`);
        if (response.data.data.created) {
          console.log(`Created: ${response.data.data.created}`);
        }
        if (response.data.data.failed) {
          console.log(`Failed: ${response.data.data.failed}`);
        }
      }

      if (response.data.error) {
        console.log(`Error: ${response.data.error.message || response.data.error.code}`);
      }

      if (response.data.message) {
        console.log(`Message: ${response.data.message}`);
      }
    } catch (error) {
      console.log(`✗ FAILED: ${error.message}`);
      failed++;
    }
  }

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('📊 Test Summary');
  console.log('='.repeat(50));
  console.log(`Total Tests: ${tests.length}`);
  console.log(`Passed: ${passed} ✓`);
  console.log(`Failed: ${failed} ✗`);
  console.log(`Success Rate: ${((passed / tests.length) * 100).toFixed(1)}%\n`);

  process.exit(failed > 0 ? 1 : 0);
}

// Usage instructions
console.log('📝 Usage:');
console.log(`node scripts/test-broadcast-notifications.js [authToken] [baseUrl]\n`);
console.log('Examples:');
console.log('  node scripts/test-broadcast-notifications.js');
console.log('  node scripts/test-broadcast-notifications.js "your-token" "http://localhost:3000"');
console.log('  node scripts/test-broadcast-notifications.js "your-token" "https://api.example.com"\n');

console.log('⚠️  Requirements:');
console.log('  - Auth token must be for an admin user');
console.log('  - Server must be running at the specified baseUrl');
console.log('  - Tests use system_announcement type (change as needed)\n');

// Run if auth token is provided
if (authToken === 'your-admin-token-here') {
  console.log('⚠️  Please provide an admin auth token as the first argument.');
  console.log('Example: node scripts/test-broadcast-notifications.js "your-token"\n');
  process.exit(1);
}

runTests().catch(console.error);
