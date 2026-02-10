/**
 * Error Handling Test Script
 * Task 9: Test all error scenarios
 */

const fs = require('fs');
const path = require('path');

// Read .env file manually
function loadEnv() {
  const envPath = path.join(__dirname, '.env');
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

const env = loadEnv();

const SUPABASE_URL = env.SUPABASE_URL;
const SUPABASE_ANON_KEY = env.SUPABASE_ANON_KEY;
const API_URL = `http://localhost:${env.PORT || 3000}/api/v1`;

// Test user credentials (from previous tests)
const STUDENT_CREDENTIALS = {
  email: 'student.test@fislearning.com',
  password: 'TestStudent123!'
};

// Colors for console output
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
  section: (msg) => console.log(`\n${colors.blue}━━━ ${msg} ━━━${colors.reset}`)
};

// Helper function to make API calls
async function apiCall(method, endpoint, token, data = null) {
  const url = `${API_URL}${endpoint}`;
  const options = {
    method,
    headers: {
      'apikey': SUPABASE_ANON_KEY,
      'Content-Type': 'application/json'
    }
  };

  if (token) {
    options.headers['Authorization'] = `Bearer ${token}`;
  }

  if (data) {
    options.body = JSON.stringify(data);
  }

  try {
    const response = await fetch(url, options);
    const responseData = await response.json();
    return { status: response.status, data: responseData, ok: response.ok };
  } catch (error) {
    return { status: 0, data: { error: error.message }, ok: false };
  }
}

// Helper function to authenticate user
async function authenticateUser(email, password) {
  const url = `${SUPABASE_URL}/auth/v1/token?grant_type=password`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();
    return data.access_token || null;
  } catch (error) {
    console.error('Authentication error:', error.message);
    return null;
  }
}

// Test results tracker
const results = {
  passed: 0,
  failed: 0,
  tests: []
};

function recordTest(name, passed, expected, actual) {
  results.tests.push({ name, passed, expected, actual });
  if (passed) {
    results.passed++;
    log.success(`${name}`);
  } else {
    results.failed++;
    log.error(`${name}`);
    console.log(`  Expected: ${JSON.stringify(expected)}`);
    console.log(`  Actual:   ${JSON.stringify(actual)}`);
  }
}

// Main test function
async function runTests() {
  console.clear();
  console.log('==========================================');
  console.log('  Error Handling Test Suite');
  console.log('  Task 9: Comprehensive Error Handling');
  console.log('==========================================\n');

  log.info(`API URL: ${API_URL}`);
  log.info(`Testing with student credentials\n`);

  try {
    // Authenticate
    log.section('Authentication');
    const token = await authenticateUser(STUDENT_CREDENTIALS.email, STUDENT_CREDENTIALS.password);

    if (!token) {
      log.error('Failed to authenticate. Make sure the server is running and test users exist.');
      log.warning('Run: node create-test-users.js');
      return;
    }

    log.success('Authenticated successfully\n');

    // Test 1: Material Not Found (404)
    log.section('Test 1: Material Not Found Error');
    const fakeUuid = '00000000-0000-0000-0000-000000000000';
    const materialNotFoundResult = await apiCall('POST', '/ai/summarize', token, {
      material_id: fakeUuid
    });

    recordTest(
      'Returns 404 status',
      materialNotFoundResult.status === 404,
      404,
      materialNotFoundResult.status
    );

    recordTest(
      'Returns MATERIAL_NOT_FOUND error code',
      materialNotFoundResult.data.code === 'MATERIAL_NOT_FOUND',
      'MATERIAL_NOT_FOUND',
      materialNotFoundResult.data.code
    );

    recordTest(
      'Returns success: false',
      materialNotFoundResult.data.success === false,
      false,
      materialNotFoundResult.data.success
    );

    recordTest(
      'Includes material_id in details',
      materialNotFoundResult.data.details?.material_id === fakeUuid,
      fakeUuid,
      materialNotFoundResult.data.details?.material_id
    );

    console.log('\nResponse:', JSON.stringify(materialNotFoundResult.data, null, 2));

    // Test 2: Message Too Long (400)
    log.section('Test 2: Message Too Long Error');
    const longMessage = 'a'.repeat(2500);
    const messageTooLongResult = await apiCall('POST', '/ai/chat/message', token, {
      message: longMessage
    });

    recordTest(
      'Returns 400 status',
      messageTooLongResult.status === 400,
      400,
      messageTooLongResult.status
    );

    recordTest(
      'Returns MESSAGE_TOO_LONG or VALIDATION_ERROR code',
      messageTooLongResult.data.code === 'MESSAGE_TOO_LONG' ||
      messageTooLongResult.data.code === 'VALIDATION_ERROR',
      'MESSAGE_TOO_LONG or VALIDATION_ERROR',
      messageTooLongResult.data.code
    );

    console.log('\nResponse:', JSON.stringify(messageTooLongResult.data, null, 2));

    // Test 3: Invalid UUID Format (400)
    log.section('Test 3: Invalid UUID Format');
    const invalidUuidResult = await apiCall('GET', '/ai/chat/invalid-uuid-format', token);

    recordTest(
      'Returns 400 status for invalid UUID',
      invalidUuidResult.status === 400 || invalidUuidResult.status === 404,
      '400 or 404',
      invalidUuidResult.status
    );

    recordTest(
      'Returns error response',
      invalidUuidResult.data.success === false,
      false,
      invalidUuidResult.data.success
    );

    console.log('\nResponse:', JSON.stringify(invalidUuidResult.data, null, 2));

    // Test 4: Missing Authentication (401)
    log.section('Test 4: Missing Authentication');
    const noAuthResult = await apiCall('POST', '/ai/summarize', null, {
      material_id: fakeUuid
    });

    recordTest(
      'Returns 401 status without auth',
      noAuthResult.status === 401,
      401,
      noAuthResult.status
    );

    recordTest(
      'Returns error response',
      noAuthResult.data.success === false || noAuthResult.data.error,
      true,
      !!noAuthResult.data.error || noAuthResult.data.success === false
    );

    console.log('\nResponse:', JSON.stringify(noAuthResult.data, null, 2));

    // Test 5: Invalid Conversation ID (404)
    log.section('Test 5: Invalid Conversation ID');
    const invalidConversationResult = await apiCall(
      'GET',
      `/ai/chat/${fakeUuid}`,
      token
    );

    recordTest(
      'Returns 404 for non-existent conversation',
      invalidConversationResult.status === 404,
      404,
      invalidConversationResult.status
    );

    recordTest(
      'Returns CONVERSATION_NOT_FOUND code',
      invalidConversationResult.data.code === 'CONVERSATION_NOT_FOUND',
      'CONVERSATION_NOT_FOUND',
      invalidConversationResult.data.code
    );

    console.log('\nResponse:', JSON.stringify(invalidConversationResult.data, null, 2));

    // Test 6: Invalid Summary Options (400)
    log.section('Test 6: Invalid Summary Options');
    // First create a test material to use
    log.info('Note: This test requires a valid material_id. Skipping for now.');
    log.warning('To test properly, create a material first and use its ID');

    // Test 7: Error Response Format Consistency
    log.section('Test 7: Error Response Format Consistency');

    const allErrors = [
      materialNotFoundResult.data,
      messageTooLongResult.data,
      invalidUuidResult.data,
      noAuthResult.data,
      invalidConversationResult.data
    ];

    let formatConsistent = true;
    for (const error of allErrors) {
      if (!error.hasOwnProperty('success')) {
        formatConsistent = false;
        log.error(`Missing 'success' field in: ${JSON.stringify(error)}`);
      }
      if (!error.error && !error.message) {
        formatConsistent = false;
        log.error(`Missing 'error' or 'message' field in: ${JSON.stringify(error)}`);
      }
    }

    recordTest(
      'All errors have consistent format',
      formatConsistent,
      'All errors have success/error fields',
      formatConsistent ? 'Consistent' : 'Inconsistent'
    );

    // Test 8: 404 Not Found for Invalid Endpoint
    log.section('Test 8: 404 for Invalid Endpoint');
    const notFoundResult = await apiCall('GET', '/ai/nonexistent-endpoint', token);

    recordTest(
      'Returns 404 for invalid endpoint',
      notFoundResult.status === 404,
      404,
      notFoundResult.status
    );

    recordTest(
      'Returns ENDPOINT_NOT_FOUND code',
      notFoundResult.data.code === 'ENDPOINT_NOT_FOUND',
      'ENDPOINT_NOT_FOUND',
      notFoundResult.data.code
    );

    console.log('\nResponse:', JSON.stringify(notFoundResult.data, null, 2));

    // Final Summary
    console.log('\n\n==========================================');
    console.log('          TEST SUMMARY');
    console.log('==========================================\n');

    console.log(`${colors.green}✓ Passed:   ${results.passed}${colors.reset}`);
    console.log(`${colors.red}✗ Failed:   ${results.failed}${colors.reset}`);
    console.log(`  Total:    ${results.tests.length}`);
    console.log('');

    if (results.failed === 0) {
      log.success('All error handling tests passed! 🎉');
    } else {
      log.warning('Some tests failed. Review the output above.');
      console.log('\nFailed tests:');
      results.tests.filter(t => !t.passed).forEach(test => {
        console.log(`  - ${test.name}`);
      });
    }

    console.log('\n==========================================\n');

    // Print detailed results
    console.log('Detailed Test Results:');
    console.log('─'.repeat(80));
    results.tests.forEach((test, index) => {
      const status = test.passed ? colors.green + '✓' : colors.red + '✗';
      console.log(`${status} ${index + 1}. ${test.name}${colors.reset}`);
    });
    console.log('─'.repeat(80));

  } catch (error) {
    log.error(`Test execution failed: ${error.message}`);
    console.error(error);
  }
}

// Check if server is running
async function checkServer() {
  try {
    const response = await fetch(API_URL.replace('/api/v1', '/health'), {
      method: 'GET'
    });
    return response.ok;
  } catch (error) {
    return false;
  }
}

// Main execution
(async () => {
  log.info('Checking if server is running...');
  const serverRunning = await checkServer();

  if (!serverRunning) {
    log.error('Server is not running!');
    log.warning('Please start the server first:');
    console.log('  cd backend && npm start\n');
    process.exit(1);
  }

  log.success('Server is running');
  await runTests();
})();
