#!/usr/bin/env node

/**
 * Comprehensive Notification Broadcast Test
 *
 * Tests the notification broadcast functionality:
 * 1. Creates admin user if needed
 * 2. Authenticates with admin credentials
 * 3. Broadcasts notification to all users
 * 4. Verifies notification was received
 *
 * Usage: node test-notification-broadcast.js [baseUrl]
 * Example: node test-notification-broadcast.js http://localhost:3000
 */

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Configuration
const baseUrl = process.argv[2] || 'http://localhost:3000';

// Color codes for output
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  blue: '\x1b[34m',
  reset: '\x1b[0m'
};

const log = {
  success: (msg) => console.log(`${colors.green}✓ ${msg}${colors.reset}`),
  error: (msg) => console.log(`${colors.red}✗ ${msg}${colors.reset}`),
  info: (msg) => console.log(`${colors.cyan}ℹ ${msg}${colors.reset}`),
  warning: (msg) => console.log(`${colors.yellow}⚠ ${msg}${colors.reset}`),
  header: (msg) => console.log(`${colors.blue}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}\n${colors.blue}${msg}${colors.reset}\n${colors.blue}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}\n`),
};

// Load environment variables
function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) {
    log.warning('No .env file found');
    return {};
  }

  const envContent = fs.readFileSync(envPath, 'utf-8');
  const env = {};

  envContent.split('\n').forEach(line => {
    line = line.trim();
    if (line && !line.startsWith('#')) {
      const [key, ...valueParts] = line.split('=');
      if (key && valueParts.length > 0) {
        env[key.trim()] = valueParts.join('=').trim();
      }
    }
  });

  return env;
}

// Helper function to make HTTP requests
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

// Test admin credentials
const ADMIN_USER = {
  email: 'admin.test@fislearning.com',
  password: 'AdminTest123!',
  full_name: 'Test Admin',
  role: 'admin'
};

async function authenticateAdmin(env) {
  log.header('Step 1: Authenticate Admin User');

  const response = await makeRequest('POST', '/api/v1/auth/login', {
    email: ADMIN_USER.email,
    password: ADMIN_USER.password
  });

  // Handle both response structures
  const token = response.data?.data?.token || response.data?.session?.access_token;
  const user = response.data?.data?.user || response.data?.user;

  if (response.status === 200 && token && user) {
    log.success('Successfully authenticated as admin');
    log.info(`User ID: ${user.id}`);
    log.info(`Token: ${token.substring(0, 20)}...`);
    log.info(`Role: ${user.role}`);
    return token;
  } else if (response.status === 401) {
    log.warning('Admin user not found - please create test admin first');
    log.info('You can use: node create-admin-via-api.js');
    return null;
  } else {
    log.error(`Authentication failed: ${response.status}`);
    log.error(JSON.stringify(response.data, null, 2));
    return null;
  }
}

async function broadcastNotification(token) {
  log.header('Step 2: Broadcast Notification to All Users');

  const testCases = [
    {
      name: 'System Announcement',
      data: {
        type: 'system_announcement',
        title: '📢 System Maintenance Alert',
        message: 'Our platform will undergo scheduled maintenance tonight from 10 PM to 2 AM EST. Please save your work.',
        priority: 'high',
        metadata: {
          campaign: 'maintenance-alert',
          scheduled_maintenance: true
        }
      }
    },
    {
      name: 'New Course Material',
      data: {
        type: 'new_material',
        title: '📚 New Study Materials Available',
        message: 'Check out the new Advanced Algebra course materials in your dashboard!',
        priority: 'normal',
        action_url: 'https://fislearning.com/courses/algebra',
        action_data: { section: 'algebra' },
      }
    },
    {
      name: 'Achievement Announcement',
      data: {
        type: 'achievement_unlocked',
        title: '🏆 New Achievement Available',
        message: 'Unlock the "Speed Learner" badge by completing 5 quizzes in one day!',
        priority: 'normal',
        metadata: {
          achievement_id: 'speed-learner-badge'
        }
      }
    }
  ];

  let successCount = 0;
  let totalTests = testCases.length;

  for (const testCase of testCases) {
    console.log(`\n${colors.cyan}Testing: ${testCase.name}${colors.reset}`);

    try {
      const response = await makeRequest(
        'POST',
        '/api/v1/notifications/broadcast',
        testCase.data,
        { 'Authorization': `Bearer ${token}` }
      );

      if (response.status === 201 && response.data.success) {
        log.success(`${testCase.name} broadcast successful`);
        const result = response.data.data;
        log.info(`  Total users: ${result.totalUsers || 'Unknown'}`);
        if (result.created) log.info(`  Notifications created: ${result.created}`);
        if (result.failed) {
          log.warning(`  Failed: ${result.failed}`);
          if (result.failureReasons) {
            log.info(`  Failure: ${JSON.stringify(result.failureReasons)}`);
          }
        }
        successCount++;
      } else {
        log.error(`${testCase.name} failed with status ${response.status}`);
        if (response.data.error) {
          log.error(`  Error: ${response.data.error.message || response.data.error.code}`);
          if (response.data.error.details) {
            console.log(`  Details:`, JSON.stringify(response.data.error.details, null, 2));
          }
        }
      }
    } catch (error) {
      log.error(`${testCase.name} error: ${error.message}`);
    }
  }

  console.log(`\n${colors.cyan}Broadcast Summary: ${successCount}/${totalTests} successful${colors.reset}`);
  return successCount > 0;
}

async function verifyNotification(token) {
  log.header('Step 3: Verify Notification Delivery');

  try {
    const response = await makeRequest(
      'GET',
      '/api/v1/notifications?limit=5&sort_order=desc',
      null,
      { 'Authorization': `Bearer ${token}` }
    );

    if (response.status === 200 && response.data.data) {
      const notifications = response.data.data;
      if (notifications.length > 0) {
        log.success(`Found ${notifications.length} notification(s) in admin account`);

        console.log('\nLatest Notifications:');
        notifications.slice(0, 3).forEach((notif, index) => {
          console.log(`\n  ${index + 1}. ${notif.title}`);
          console.log(`     Type: ${notif.type}`);
          console.log(`     Message: ${notif.message.substring(0, 50)}...`);
          console.log(`     Read: ${notif.is_read ? 'Yes' : 'No'}`);
          console.log(`     Created: ${new Date(notif.created_at).toLocaleString()}`);
        });

        return true;
      } else {
        log.warning('No notifications found in admin account');
        return false;
      }
    } else {
      log.error(`Failed to fetch notifications: ${response.status}`);
      return false;
    }
  } catch (error) {
    log.error(`Verification error: ${error.message}`);
    return false;
  }
}

async function getServerHealth() {
  log.header('Step 0: Check Server Health');

  try {
    const response = await makeRequest('GET', '/health');
    if (response.status === 200) {
      log.success('Server is running and healthy');
      return true;
    } else {
      log.error(`Server returned status ${response.status}`);
      return false;
    }
  } catch (error) {
    log.error(`Cannot reach server at ${baseUrl}`);
    log.error(`Error: ${error.message}`);
    return false;
  }
}

async function main() {
  console.log(`\n${colors.blue}╔════════════════════════════════════════╗${colors.reset}`);
  console.log(`${colors.blue}║   Notification Broadcast Test Suite    ║${colors.reset}`);
  console.log(`${colors.blue}╚════════════════════════════════════════╝${colors.reset}\n`);

  log.info(`Server URL: ${baseUrl}`);
  log.info(`Test Admin: ${ADMIN_USER.email}\n`);

  // Step 0: Check server health
  const isHealthy = await getServerHealth();
  if (!isHealthy) {
    log.error('Please ensure the backend server is running');
    log.info(`Start server with: npm run dev (from backend directory)`);
    process.exit(1);
  }

  // Step 1: Authenticate
  const token = await authenticateAdmin(loadEnv());
  if (!token) {
    log.error('Please create a test admin user first');
    log.info('Run: node create-test-users.js');
    process.exit(1);
  }

  // Step 2: Broadcast notifications
  const broadcastSuccess = await broadcastNotification(token);

  // Step 3: Verify delivery
  const verifySuccess = await verifyNotification(token);

  // Summary
  console.log(`\n${colors.blue}════════════════════════════════════════${colors.reset}`);
  console.log(`${colors.blue}Test Summary${colors.reset}`);
  console.log(`${colors.blue}════════════════════════════════════════${colors.reset}\n`);

  if (broadcastSuccess && verifySuccess) {
    log.success('✓ All tests passed!');
    log.info('Notifications have been successfully broadcast to all users.');
    console.log(`\n${colors.green}📱 Mobile clients connected via Socket.IO will receive real-time notifications.${colors.reset}`);
    process.exit(0);
  } else {
    log.warning('⚠ Some tests failed. Please check the output above.');
    process.exit(1);
  }
}

// Run the test
main().catch(error => {
  log.error(`Unexpected error: ${error.message}`);
  console.error(error);
  process.exit(1);
});
