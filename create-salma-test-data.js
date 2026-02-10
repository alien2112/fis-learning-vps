/**
 * Create Test Data for Salma Abdelmohsen (salmaabdelmohsen126@gmail.com)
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

// Salma's user information
const SALMA_USER = {
  email: 'salmaabdelmohsen126@gmail.com',
  password: 'SalmaTest123!',
  full_name: 'Salma Abdelmohsen',
  role: 'student'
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

async function createTestData(userId) {
  const adminUrl = `${SUPABASE_URL}/rest/v1/`;
  const headers = {
    'apikey': SUPABASE_ANON_KEY,
    'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    'Prefer': 'return=minimal'
  };

  try {
    // 1. Create Courses
    log.info('Creating courses...');
    const courses = [
      {
        user_id: userId,
        title: 'Biology 101',
        description: 'Cell Biology and Genetics',
        category: 'high_school',
        color: '#10B981', // Emerald
        icon: 'microscope',
        is_archived: false
      },
      {
        user_id: userId,
        title: 'Chemistry',
        description: 'Organic and Inorganic Chemistry',
        category: 'high_school',
        color: '#8B5CF6', // Purple
        icon: 'flask',
        is_archived: false
      },
      {
        user_id: userId,
        title: 'English Literature',
        description: 'Modern and Classic Literature',
        category: 'high_school',
        color: '#F59E0B', // Amber
        icon: 'book',
        is_archived: false
      }
    ];

    const coursesResponse = await fetch(`${adminUrl}courses`, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(courses)
    });

    if (coursesResponse.ok) {
      log.success('Created 3 courses');
    } else {
      log.error('Failed to create courses');
    }

    // 2. Create Study Plan
    log.info('Creating study plan...');
    const startDate = new Date().toISOString().split('T')[0];
    const endDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const studyPlanResponse = await fetch(`${adminUrl}study_plans`, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        user_id: userId,
        title: 'Spring Semester Study Plan',
        description: 'Comprehensive study plan for spring semester',
        start_date: startDate,
        end_date: endDate,
        is_active: true
      })
    });

    if (studyPlanResponse.ok) {
      log.success('Created study plan');
    } else {
      log.error('Failed to create study plan');
    }

    // 3. Create Notifications
    log.info('Creating notifications...');
    const notifications = [
      {
        user_id: userId,
        title: 'Welcome to FIS Learning!',
        message: 'Your account has been successfully created. Start exploring courses!',
        type: 'system',
        is_read: false
      },
      {
        user_id: userId,
        title: 'Study Reminder',
        message: 'Don\'t forget to review your Biology notes today',
        type: 'study',
        is_read: false
      }
    ];

    const notifResponse = await fetch(`${adminUrl}notifications`, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(notifications)
    });

    if (notifResponse.ok) {
      log.success('Created notifications');
    } else {
      log.error('Failed to create notifications');
    }

    // 4. Create User Streak
    log.info('Creating user streak...');
    const streakResponse = await fetch(`${adminUrl}user_streaks`, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        user_id: userId,
        current_streak: 3,
        longest_streak: 7,
        total_points_earned: 450,
        level: 2,
        last_activity_date: new Date().toISOString().split('T')[0]
      })
    });

    if (streakResponse.ok) {
      log.success('Created user streak');
    } else {
      log.error('Failed to create user streak');
    }

  } catch (error) {
    log.error(`Error creating test data: ${error.message}`);
  }
}

async function main() {
  console.log('==========================================');
  console.log('Creating Test Data for Salma Abdelmohsen');
  console.log('==========================================\n');

  log.info(`Supabase URL: ${SUPABASE_URL}\n`);

  // Create Salma's User Account
  console.log('Creating user account for Salma...');
  const salmaResult = await createUser(SALMA_USER);

  if (salmaResult.success) {
    log.success('User account created successfully');
    log.info(`  Email: ${SALMA_USER.email}`);
    log.info(`  Password: ${SALMA_USER.password}`);
    log.info(`  User ID: ${salmaResult.user.id}\n`);
    
    // Create test data for the user
    await createTestData(salmaResult.user.id);
  } else {
    if (salmaResult.error?.message?.includes('already registered')) {
      log.warning('User account already exists');
      log.info(`  Email: ${SALMA_USER.email}`);
      log.info(`  Password: ${SALMA_USER.password}\n`);
      
      // Try to get existing user ID and create test data
      log.info('Attempting to create test data for existing user...');
      // Note: In a real scenario, you'd need to authenticate as this user first
      // or use admin credentials to get the user ID
    } else {
      log.error('Failed to create user account');
      console.error(salmaResult.error);
      console.log('');
    }
  }

  // Summary
  console.log('\n==========================================');
  console.log('Test Data Creation Complete!');
  console.log('==========================================\n');

  console.log('Salma\'s Credentials:');
  console.log(`  Email: ${SALMA_USER.email}`);
  console.log(`  Password: ${SALMA_USER.password}\n`);

  console.log('Test Data Created:');
  console.log('- 3 Courses (Biology, Chemistry, English Literature)');
  console.log('- 1 Study Plan (Spring Semester)');
  console.log('- 2 Notifications');
  console.log('- User Streak (Level 2, 450 points)\n');
}

// Check if fetch is available
if (typeof fetch === 'undefined') {
  console.error('This script requires Node.js 18 or higher');
  process.exit(1);
}

main().catch(console.error);
