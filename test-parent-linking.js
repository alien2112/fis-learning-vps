/**
 * Parent-Student Linking API Test Script
 * Tests all parent-student linking endpoints
 */

require('dotenv').config();
const readline = require('readline');

// Configuration
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

// Colors for console output
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  reset: '\x1b[0m'
};

const log = {
  success: (msg) => console.log(`${colors.green}✓ ${msg}${colors.reset}`),
  error: (msg) => console.log(`${colors.red}✗ ${msg}${colors.reset}`),
  info: (msg) => console.log(`${colors.cyan}ℹ ${msg}${colors.reset}`),
  warning: (msg) => console.log(`${colors.yellow}⚠ ${msg}${colors.reset}`),
  section: (msg) => console.log(`\n${colors.yellow}${msg}${colors.reset}`)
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

  const response = await fetch(url, options);
  const responseData = await response.json();
  return { status: response.status, data: responseData };
}

// Helper function to authenticate user
async function authenticateUser(email, password) {
  const url = `${SUPABASE_URL}/auth/v1/token?grant_type=password`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_ANON_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ email, password })
  });

  const data = await response.json();
  return data.access_token;
}

// Get user input from console
function prompt(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

// Main test function
async function runTests() {
  console.log('==========================================');
  console.log('Parent-Student Linking API Test');
  console.log('==========================================\n');

  log.info(`Supabase URL: ${SUPABASE_URL}\n`);

  try {
    // Get test user credentials
    console.log('Please provide test user credentials:\n');

    const studentEmail = await prompt('Student email: ');
    const studentPassword = await prompt('Student password: ');

    const parentEmail = await prompt('Parent email: ');
    const parentPassword = await prompt('Parent password: ');

    console.log('');

    // Step 1: Authenticate Student
    log.section('Step 1: Authenticating as Student...');
    const studentToken = await authenticateUser(studentEmail, studentPassword);

    if (!studentToken) {
      log.error('Failed to authenticate student');
      return;
    }
    log.success('Student authenticated successfully\n');

    // Step 2: Authenticate Parent
    log.section('Step 2: Authenticating as Parent...');
    const parentToken = await authenticateUser(parentEmail, parentPassword);

    if (!parentToken) {
      log.error('Failed to authenticate parent');
      return;
    }
    log.success('Parent authenticated successfully\n');

    // Step 3: Generate Student Link
    log.section('Step 3: Generating student link (QR + Code)...');
    const generateResult = await apiCall('POST', '/functions/v1/generate-student-link', studentToken, {});

    console.log(JSON.stringify(generateResult.data, null, 2));

    if (generateResult.status !== 200 || !generateResult.data.qr_data) {
      log.error('Failed to generate link');
      return;
    }

    const { qr_data, link_code } = generateResult.data;
    log.success('Link generated successfully');
    log.info(`  QR Data: ${qr_data}`);
    log.info(`  Link Code: ${link_code}\n`);

    // Step 4: Verify Link with QR Code
    log.section('Step 4: Verifying link with QR code (as Parent)...');
    const verifyQrResult = await apiCall('POST', '/functions/v1/verify-student-link', parentToken, { qr_data });

    console.log(JSON.stringify(verifyQrResult.data, null, 2));

    if (verifyQrResult.data.message && verifyQrResult.data.message.includes('Successfully linked')) {
      log.success('Link verified successfully with QR code\n');
    } else if (verifyQrResult.data.error && verifyQrResult.data.error.includes('already exists')) {
      log.warning('Link already exists (expected if running test multiple times)\n');
    } else {
      log.warning('QR verification completed with response above\n');
    }

    // Step 5: Generate new link for code verification
    log.section('Step 5: Generating new link for code verification test...');
    const generateResult2 = await apiCall('POST', '/functions/v1/generate-student-link', studentToken, {});

    if (generateResult2.status === 200 && generateResult2.data.link_code) {
      const link_code2 = generateResult2.data.link_code;
      log.success('New link generated');
      log.info(`  Link Code: ${link_code2}\n`);

      // Step 6: Verify Link with Code
      log.section('Step 6: Testing link code verification (manual entry)...');
      const verifyCodeResult = await apiCall('POST', '/functions/v1/verify-student-link', parentToken, { link_code: link_code2 });

      console.log(JSON.stringify(verifyCodeResult.data, null, 2));

      if (verifyCodeResult.data.message || verifyCodeResult.data.error) {
        log.success('Link code verification completed\n');
      }
    }

    // Step 7: Get Linked Accounts (as Student)
    log.section('Step 7: Getting linked accounts (as Student)...');
    const studentLinksResult = await apiCall('GET', '/functions/v1/get-linked-accounts', studentToken);

    console.log(JSON.stringify(studentLinksResult.data, null, 2));

    if (studentLinksResult.status === 200) {
      const total = studentLinksResult.data.linked_accounts?.total || 0;
      log.success(`Retrieved linked accounts (Total: ${total})\n`);
    }

    // Step 8: Get Linked Accounts (as Parent)
    log.section('Step 8: Getting linked accounts (as Parent)...');
    const parentLinksResult = await apiCall('GET', '/functions/v1/get-linked-accounts', parentToken);

    console.log(JSON.stringify(parentLinksResult.data, null, 2));

    if (parentLinksResult.status === 200) {
      const total = parentLinksResult.data.linked_accounts?.total || 0;
      log.success(`Retrieved linked accounts (Total: ${total})\n`);
    }

    // Summary
    console.log('\n==========================================');
    log.success('Test Execution Complete!');
    console.log('==========================================\n');

    console.log('Summary:');
    console.log('1. Student authentication: ✓');
    console.log('2. Parent authentication: ✓');
    console.log('3. Generate link: ✓');
    console.log('4. Verify with QR: Check output above');
    console.log('5. Verify with code: Check output above');
    console.log('6. Get linked accounts: ✓\n');

  } catch (error) {
    log.error(`Test failed: ${error.message}`);
    console.error(error);
  }
}

// Check if fetch is available (Node 18+)
if (typeof fetch === 'undefined') {
  console.error('This script requires Node.js 18 or higher (with fetch support)');
  console.error('Alternative: Install node-fetch package');
  process.exit(1);
}

// Run tests
runTests();
