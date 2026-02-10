/**
 * Add Test Data for Salma Abdelmohsen using Admin Client
 * This bypasses RLS policies to create test data
 */

require('dotenv').config();
const { supabaseAdmin } = require('./backend/src/config/supabase');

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

const SALMA_EMAIL = 'salmaabdelmohsen126@gmail.com';

async function getUserIdByEmail(email) {
  try {
    const { data, error } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('email', email)
      .single();

    if (error) {
      log.error(`Error finding user: ${error.message}`);
      return null;
    }

    return data?.id;
  } catch (error) {
    log.error(`Error getting user ID: ${error.message}`);
    return null;
  }
}

async function createTestData(userId) {
  try {
    // 1. Create Courses
    log.info('Creating courses...');
    const courses = [
      {
        user_id: userId,
        title: 'Biology 101',
        description: 'Cell Biology and Genetics',
        category: 'high_school',
        color: '#10B981',
        icon: 'microscope',
        is_archived: false
      },
      {
        user_id: userId,
        title: 'Chemistry',
        description: 'Organic and Inorganic Chemistry',
        category: 'high_school',
        color: '#8B5CF6',
        icon: 'flask',
        is_archived: false
      },
      {
        user_id: userId,
        title: 'English Literature',
        description: 'Modern and Classic Literature',
        category: 'high_school',
        color: '#F59E0B',
        icon: 'book',
        is_archived: false
      }
    ];

    const { data: createdCourses, error: courseError } = await supabaseAdmin
      .from('courses')
      .insert(courses)
      .select();

    if (courseError) {
      log.error(`Failed to create courses: ${courseError.message}`);
    } else {
      log.success(`Created ${createdCourses.length} courses`);
    }

    // 2. Create Study Plan
    log.info('Creating study plan...');
    const startDate = new Date().toISOString().split('T')[0];
    const endDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const { data: studyPlan, error: planError } = await supabaseAdmin
      .from('study_plans')
      .insert({
        user_id: userId,
        title: 'Spring Semester Study Plan',
        description: 'Comprehensive study plan for spring semester',
        start_date: startDate,
        end_date: endDate,
        is_active: true
      })
      .select()
      .single();

    if (planError) {
      log.error(`Failed to create study plan: ${planError.message}`);
    } else {
      log.success('Created study plan');
    }

    // 3. Create Study Tasks
    if (studyPlan) {
      log.info('Creating study tasks...');
      const tasks = [
        {
          user_id: userId,
          plan_id: studyPlan.id,
          course_id: createdCourses?.[0]?.id,
          title: 'Review Biology Chapter 1',
          task_type: 'revision',
          status: 'pending',
          task_date: startDate,
          duration: 60,
          priority: 1
        },
        {
          user_id: userId,
          plan_id: studyPlan.id,
          course_id: createdCourses?.[1]?.id,
          title: 'Complete Chemistry Lab Report',
          task_type: 'homework',
          status: 'pending',
          task_date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
          duration: 90,
          priority: 2
        },
        {
          user_id: userId,
          plan_id: studyPlan.id,
          course_id: createdCourses?.[2]?.id,
          title: 'Read English Literature Essay',
          task_type: 'reading',
          status: 'completed',
          task_date: new Date(Date.now() - 86400000).toISOString().split('T')[0],
          duration: 45,
          priority: 1
        }
      ];

      const { error: taskError } = await supabaseAdmin.from('study_tasks').insert(tasks);
      if (taskError) {
        log.error(`Failed to create study tasks: ${taskError.message}`);
      } else {
        log.success('Created 3 study tasks');
      }
    }

    // 4. Create Notifications
    log.info('Creating notifications...');
    const notifications = [
      {
        user_id: userId,
        title: 'Welcome to FIS Learning!',
        message: 'Your account has been successfully set up with test data. Start exploring courses!',
        type: 'welcome',
        is_read: false,
        created_at: new Date().toISOString()
      },
      {
        user_id: userId,
        title: 'Study Reminder',
        message: 'Don\'t forget to review your Biology notes today',
        type: 'reminder',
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

    const { error: notifError } = await supabaseAdmin.from('notifications').insert(notifications);
    if (notifError) {
      log.error(`Failed to create notifications: ${notifError.message}`);
    } else {
      log.success('Created 3 notifications');
    }

    // 5. Create User Streak
    log.info('Creating user streak...');
    const { error: streakError } = await supabaseAdmin
      .from('user_streaks')
      .upsert({
        user_id: userId,
        current_streak: 3,
        longest_streak: 7,
        total_points_earned: 450,
        level: 2,
        last_activity_date: new Date().toISOString().split('T')[0]
      });

    if (streakError) {
      log.error(`Failed to create user streak: ${streakError.message}`);
    } else {
      log.success('Created user streak');
    }

    // 6. Create Quiz
    if (createdCourses && createdCourses[0]) {
      log.info('Creating quiz...');
      const { error: quizError } = await supabaseAdmin
        .from('quizzes')
        .insert({
          user_id: userId,
          course_id: createdCourses[0].id,
          title: 'Biology Chapter 1 Quiz',
          description: 'Test your knowledge of cell biology basics',
          difficulty: 'easy',
          duration_minutes: 30,
          status: 'published'
        });

      if (quizError) {
        log.error(`Failed to create quiz: ${quizError.message}`);
      } else {
        log.success('Created biology quiz');
      }
    }

  } catch (error) {
    log.error(`Error creating test data: ${error.message}`);
  }
}

async function main() {
  console.log('==========================================');
  console.log('Adding Test Data for Salma Abdelmohsen (Admin)');
  console.log('==========================================\n');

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

main().catch(console.error);
