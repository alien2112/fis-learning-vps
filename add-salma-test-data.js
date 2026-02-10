/**
 * Add Test Data for Existing Salma Abdelmohsen Account (salmaabdelmohsen126@gmail.com)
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
const SALMA_EMAIL = 'salmaabdelmohsen126@gmail.com';

async function getUserIdByEmail(email) {
  const url = `${SUPABASE_URL}/rest/v1/users?email=eq.${email}&select=id`;
  
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
      }
    });

    if (response.ok) {
      const data = await response.json();
      if (data && data.length > 0) {
        return data[0].id;
      }
    }
    return null;
  } catch (error) {
    console.error('Error getting user ID:', error.message);
    return null;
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
      const error = await coursesResponse.text();
      log.error(`Failed to create courses: ${error}`);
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
      const error = await studyPlanResponse.text();
      log.error(`Failed to create study plan: ${error}`);
    }

    // 3. Create Study Tasks
    log.info('Creating study tasks...');
    const tasks = [
      {
        user_id: userId,
        title: 'Review Biology Chapter 1',
        task_type: 'revision',
        status: 'pending',
        task_date: startDate,
        duration: 60,
        priority: 1
      },
      {
        user_id: userId,
        title: 'Complete Chemistry Lab Report',
        task_type: 'homework',
        status: 'pending',
        task_date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
        duration: 90,
        priority: 2
      },
      {
        user_id: userId,
        title: 'Read English Literature Essay',
        task_type: 'reading',
        status: 'completed',
        task_date: new Date(Date.now() - 86400000).toISOString().split('T')[0],
        duration: 45,
        priority: 1
      }
    ];

    const tasksResponse = await fetch(`${adminUrl}study_tasks`, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(tasks)
    });

    if (tasksResponse.ok) {
      log.success('Created 3 study tasks');
    } else {
      const error = await tasksResponse.text();
      log.error(`Failed to create study tasks: ${error}`);
    }

    // 4. Create Notifications
    log.info('Creating notifications...');
    const notifications = [
      {
        user_id: userId,
        title: 'Welcome to FIS Learning!',
        message: 'Your account has been successfully set up with test data. Start exploring courses!',
        type: 'system',
        is_read: false,
        created_at: new Date().toISOString()
      },
      {
        user_id: userId,
        title: 'Study Reminder',
        message: 'Don\'t forget to review your Biology notes today',
        type: 'study',
        is_read: false,
        created_at: new Date().toISOString()
      },
      {
        user_id: userId,
        title: 'Task Completed',
        message: 'Great job! You completed your English Literature reading task.',
        type: 'achievement',
        is_read: true,
        created_at: new Date(Date.now() - 3600000).toISOString()
      }
    ];

    const notifResponse = await fetch(`${adminUrl}notifications`, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(notifications)
    });

    if (notifResponse.ok) {
      log.success('Created 3 notifications');
    } else {
      const error = await notifResponse.text();
      log.error(`Failed to create notifications: ${error}`);
    }

    // 5. Create User Streak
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
      const error = await streakResponse.text();
      log.error(`Failed to create user streak: ${error}`);
    }

    // 6. Create Quiz
    log.info('Creating quiz...');
    const quizResponse = await fetch(`${adminUrl}quizzes`, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        user_id: userId,
        title: 'Biology Chapter 1 Quiz',
        description: 'Test your knowledge of cell biology basics',
        difficulty: 'easy',
        duration_minutes: 30,
        status: 'published',
        published_at: new Date().toISOString()
      })
    });

    if (quizResponse.ok) {
      log.success('Created biology quiz');
    } else {
      const error = await quizResponse.text();
      log.error(`Failed to create quiz: ${error}`);
    }

  } catch (error) {
    log.error(`Error creating test data: ${error.message}`);
  }
}

async function main() {
  console.log('==========================================');
  console.log('Adding Test Data for Salma Abdelmohsen');
  console.log('==========================================\n');

  log.info(`Supabase URL: ${SUPABASE_URL}\n`);

  // Get Salma's User ID
  console.log('Looking up user account...');
  const userId = await getUserIdByEmail(SALMA_EMAIL);

  if (userId) {
    log.success('Found existing user account');
    log.info(`  Email: ${SALMA_EMAIL}`);
    log.info(`  User ID: ${userId}\n`);
    
    // Create test data for the user
    await createTestData(userId);
  } else {
    log.error('User account not found in the system');
    log.info(`  Email: ${SALMA_EMAIL}\n`);
    log.info('Please make sure the user account exists before running this script.');
    return;
  }

  // Summary
  console.log('\n==========================================');
  console.log('Test Data Addition Complete!');
  console.log('==========================================\n');

  console.log('Test Data Added:');
  console.log('- 3 Courses (Biology, Chemistry, English Literature)');
  console.log('- 1 Study Plan (Spring Semester)');
  console.log('- 3 Study Tasks');
  console.log('- 3 Notifications');
  console.log('- User Streak (Level 2, 450 points)');
  console.log('- 1 Biology Quiz\n');
}

// Check if fetch is available
if (typeof fetch === 'undefined') {
  console.error('This script requires Node.js 18 or higher');
  process.exit(1);
}

main().catch(console.error);
