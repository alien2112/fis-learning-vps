/**
 * Create Test Users for Parent-Student Linking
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
  warning: (msg) => console.log(`${colors.yellow}⚠ ${msg}${colors.reset}`)
};

// Test user credentials
const STUDENT_USER = {
  email: 'student.test@fislearning.com',
  password: 'TestStudent123!',
  full_name: 'Test Student',
  role: 'student'
};

const PARENT_USER = {
  email: 'parent.test@fislearning.com',
  password: 'TestParent123!',
  full_name: 'Test Parent',
  role: 'parent'
};

async function createUser(userInfo) {
  const url = `${SUPABASE_URL}/auth/v1/signup`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: userInfo.email,
        password: userInfo.password,
        data: {
          full_name: userInfo.full_name,
          role: userInfo.role
        }
      })
    });

    const data = await response.json();

    if (response.ok && data.user) {
      return { success: true, user: data.user, data };
    } else {
      return { success: false, error: data };
    }
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function main() {
  console.log('==========================================');
  console.log('Creating Test Users');
  console.log('==========================================\n');

  log.info(`Supabase URL: ${SUPABASE_URL}\n`);

  // Create Student User
  console.log('Creating student test user...');
  const studentResult = await createUser(STUDENT_USER);

  if (studentResult.success) {
    log.success('Student user created successfully');
    log.info(`  Email: ${STUDENT_USER.email}`);
    log.info(`  Password: ${STUDENT_USER.password}`);
    log.info(`  User ID: ${studentResult.user.id}\n`);
  } else {
    if (studentResult.error?.message?.includes('already registered')) {
      log.warning('Student user already exists');
      log.info(`  Email: ${STUDENT_USER.email}`);
      log.info(`  Password: ${STUDENT_USER.password}\n`);
    } else {
      log.error('Failed to create student user');
      console.error(studentResult.error);
      console.log('');
    }
  }

  // Create Parent User
  console.log('Creating parent test user...');
  const parentResult = await createUser(PARENT_USER);

  if (parentResult.success) {
    log.success('Parent user created successfully');
    log.info(`  Email: ${PARENT_USER.email}`);
    log.info(`  Password: ${PARENT_USER.password}`);
    log.info(`  User ID: ${parentResult.user.id}\n`);
  } else {
    if (parentResult.error?.message?.includes('already registered')) {
      log.warning('Parent user already exists');
      log.info(`  Email: ${PARENT_USER.email}`);
      log.info(`  Password: ${PARENT_USER.password}\n`);
    } else {
      log.error('Failed to create parent user');
      console.error(parentResult.error);
      console.log('');
    }
  }

  // Summary
  console.log('==========================================');
  console.log('Test Users Ready!');
  console.log('==========================================\n');

  console.log('Student Credentials:');
  console.log(`  Email: ${STUDENT_USER.email}`);
  console.log(`  Password: ${STUDENT_USER.password}\n`);

  console.log('Parent Credentials:');
  console.log(`  Email: ${PARENT_USER.email}`);
  console.log(`  Password: ${PARENT_USER.password}\n`);

  console.log('Next Steps:');
  console.log('1. Run: node test-parent-linking-auto.js');
  console.log('2. Or manually test with Postman using the credentials above\n');
}

// Check if fetch is available
if (typeof fetch === 'undefined') {
  console.error('This script requires Node.js 18 or higher');
  process.exit(1);
}

main().catch(console.error);
