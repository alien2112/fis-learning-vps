/**
 * Automated Parent-Student Linking API Test
 * Uses predefined test credentials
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

// Configuration
const SUPABASE_URL = env.SUPABASE_URL;
const SUPABASE_ANON_KEY = env.SUPABASE_ANON_KEY;

// Test user credentials (created by create-test-users.js)
const STUDENT_CREDENTIALS = {
  email: 'student.test@fislearning.com',
  password: 'TestStudent123!'
};

const PARENT_CREDENTIALS = {
  email: 'parent.test@fislearning.com',
  password: 'TestParent123!'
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
  const url = `${SUPABASE_URL}${endpoint}`;
  const options = {
    method,
    headers: {
      'Authorization': `Bearer ${token}`,
      'apikey': SUPABASE_ANON_KEY,
      'Content-Type': 'application/json'
    }
  };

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

// Delay helper
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Main test function
async function runTests() {
  console.clear();
  console.log('==========================================');
  console.log('  Parent-Student Linking API Test');
  console.log('==========================================\n');

  log.info(`Supabase URL: ${SUPABASE_URL}`);
  log.info(`Testing with predefined credentials\n`);

  const results = {
    passed: 0,
    failed: 0,
    warnings: 0
  };

  try {
    // Step 1: Authenticate Student
    log.section('Step 1: Authenticating Student');
    log.info(`Email: ${STUDENT_CREDENTIALS.email}`);

    const studentToken = await authenticateUser(STUDENT_CREDENTIALS.email, STUDENT_CREDENTIALS.password);

    if (!studentToken) {
      log.error('Failed to authenticate student');
      log.warning('Make sure to run: node create-test-users.js first!');
      return;
    }

    log.success('Student authenticated successfully');
    results.passed++;

    await delay(500);

    // Step 2: Authenticate Parent
    log.section('Step 2: Authenticating Parent');
    log.info(`Email: ${PARENT_CREDENTIALS.email}`);

    const parentToken = await authenticateUser(PARENT_CREDENTIALS.email, PARENT_CREDENTIALS.password);

    if (!parentToken) {
      log.error('Failed to authenticate parent');
      log.warning('Make sure to run: node create-test-users.js first!');
      return;
    }

    log.success('Parent authenticated successfully');
    results.passed++;

    await delay(500);

    // Step 3: Generate Student Link
    log.section('Step 3: Generate Student Link (QR + Code)');

    const generateResult = await apiCall('POST', '/functions/v1/generatestudentlink', studentToken, {});

    console.log('\nResponse:');
    console.log(JSON.stringify(generateResult.data, null, 2));

    if (generateResult.ok && generateResult.data.qr_data) {
      const { qr_data, link_code, expires_in_minutes } = generateResult.data;

      log.success('Link generated successfully');
      log.info(`  QR Data: ${qr_data}`);
      log.info(`  Link Code: ${link_code}`);
      log.info(`  Expires in: ${expires_in_minutes} minutes`);
      results.passed++;

      await delay(1000);

      // Step 4: Verify Link with QR Code
      log.section('Step 4: Verify Link with QR Code (as Parent)');

      const verifyQrResult = await apiCall('POST', '/functions/v1/verfiystudentlink', parentToken, { qr_data });

      console.log('\nResponse:');
      console.log(JSON.stringify(verifyQrResult.data, null, 2));

      if (verifyQrResult.ok || verifyQrResult.data.error?.includes('already exists')) {
        if (verifyQrResult.data.message?.includes('Successfully linked')) {
          log.success('Link verified successfully with QR code');
          results.passed++;
        } else if (verifyQrResult.data.error?.includes('already exists')) {
          log.warning('Link already exists (expected on subsequent runs)');
          results.warnings++;
        }
      } else {
        log.error('QR verification failed');
        console.error(verifyQrResult.data);
        results.failed++;
      }

      await delay(1000);

      // Step 5: Generate new link for code verification
      log.section('Step 5: Generate New Link for Code Test');

      const generateResult2 = await apiCall('POST', '/functions/v1/generatestudentlink', studentToken, {});

      if (generateResult2.ok && generateResult2.data.link_code) {
        const link_code2 = generateResult2.data.link_code;

        log.success('New link generated');
        log.info(`  Link Code: ${link_code2}`);
        results.passed++;

        await delay(1000);

        // Step 6: Verify Link with 6-Character Code
        log.section('Step 6: Verify Link with 6-Character Code');

        const verifyCodeResult = await apiCall('POST', '/functions/v1/verfiystudentlink', parentToken, { link_code: link_code2 });

        console.log('\nResponse:');
        console.log(JSON.stringify(verifyCodeResult.data, null, 2));

        if (verifyCodeResult.ok || verifyCodeResult.data.error?.includes('already exists')) {
          if (verifyCodeResult.data.message?.includes('Successfully linked')) {
            log.success('Link verified successfully with code');
            results.passed++;
          } else if (verifyCodeResult.data.error?.includes('already exists')) {
            log.warning('Link already exists (expected since we already linked in step 4)');
            results.warnings++;
          }
        } else {
          log.error('Code verification failed');
          console.error(verifyCodeResult.data);
          results.failed++;
        }
      } else {
        log.error('Failed to generate second link');
        results.failed++;
      }

      await delay(1000);

    } else {
      log.error('Failed to generate link');
      console.error(generateResult.data);
      results.failed++;
    }

    // Step 7: Get Linked Accounts (as Student)
    log.section('Step 7: Get Linked Accounts (Student View)');

    const studentLinksResult = await apiCall('GET', '/functions/v1/get-linked-accounts', studentToken);

    console.log('\nResponse:');
    console.log(JSON.stringify(studentLinksResult.data, null, 2));

    if (studentLinksResult.ok) {
      const { students, parents, total } = studentLinksResult.data.linked_accounts || {};
      log.success('Retrieved linked accounts');
      log.info(`  Total: ${total || 0} (Parents: ${parents?.length || 0}, Students: ${students?.length || 0})`);
      results.passed++;
    } else {
      log.error('Failed to get student linked accounts');
      results.failed++;
    }

    await delay(1000);

    // Step 8: Get Linked Accounts (as Parent)
    log.section('Step 8: Get Linked Accounts (Parent View)');

    const parentLinksResult = await apiCall('GET', '/functions/v1/get-linked-accounts', parentToken);

    console.log('\nResponse:');
    console.log(JSON.stringify(parentLinksResult.data, null, 2));

    if (parentLinksResult.ok) {
      const { students, parents, total } = parentLinksResult.data.linked_accounts || {};
      log.success('Retrieved linked accounts');
      log.info(`  Total: ${total || 0} (Parents: ${parents?.length || 0}, Students: ${students?.length || 0})`);
      results.passed++;
    } else {
      log.error('Failed to get parent linked accounts');
      results.failed++;
    }

    // Final Summary
    console.log('\n\n==========================================');
    console.log('          TEST SUMMARY');
    console.log('==========================================\n');

    console.log(`${colors.green}✓ Passed:   ${results.passed}${colors.reset}`);
    console.log(`${colors.yellow}⚠ Warnings: ${results.warnings}${colors.reset}`);
    console.log(`${colors.red}✗ Failed:   ${results.failed}${colors.reset}`);
    console.log('');

    if (results.failed === 0) {
      log.success('All tests completed successfully! 🎉');
    } else {
      log.warning('Some tests failed. Review the output above.');
    }

    console.log('\n==========================================\n');

  } catch (error) {
    log.error(`Test execution failed: ${error.message}`);
    console.error(error);
  }
}

// Check if fetch is available
if (typeof fetch === 'undefined') {
  console.error('This script requires Node.js 18 or higher');
  process.exit(1);
}

// Run tests
runTests();
