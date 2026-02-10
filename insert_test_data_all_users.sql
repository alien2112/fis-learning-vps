-- Test Data Insertion Script for ALL Users
-- Run this in Supabase SQL Editor to populate test data for all users

-- ============================================
-- INSERT TEST DATA FOR ALL USERS
-- ============================================
DO $$
DECLARE
  v_user RECORD;
  v_plan_id_1 UUID;
  v_plan_id_2 UUID;
  v_course_id UUID;
  v_user_count INTEGER := 0;
BEGIN

-- Loop through all users in auth.users
FOR v_user IN 
  SELECT id, email 
  FROM auth.users 
  WHERE id NOT IN (
    -- Skip users that already have study plans (optional - remove this check to force insert for all)
    SELECT DISTINCT user_id FROM study_plans WHERE created_at > NOW() - INTERVAL '1 day'
  )
LOOP
  v_user_count := v_user_count + 1;
  
  RAISE NOTICE 'Processing user %: %', v_user_count, v_user.id;

  -- ============================================
  -- 1. INSERT STUDY PLANS
  -- ============================================

  -- Active plan (current date falls within range)
  INSERT INTO study_plans (user_id, title, description, start_date, end_date, is_active, created_at)
  VALUES (
    v_user.id,
    'Final Exam Preparation',
    'Comprehensive study plan for final exams covering all subjects',
    CURRENT_DATE - INTERVAL '5 days',
    CURRENT_DATE + INTERVAL '14 days',
    true,
    NOW() - INTERVAL '5 days'
  )
  RETURNING id INTO v_plan_id_1;

  -- Another active plan
  INSERT INTO study_plans (user_id, title, description, start_date, end_date, is_active, created_at)
  VALUES (
    v_user.id,
    'Mathematics Mastery',
    'Advanced algebra and calculus study plan',
    CURRENT_DATE - INTERVAL '10 days',
    CURRENT_DATE + INTERVAL '20 days',
    true,
    NOW() - INTERVAL '10 days'
  )
  RETURNING id INTO v_plan_id_2;

  -- Inactive/Completed plan
  INSERT INTO study_plans (user_id, title, description, start_date, end_date, is_active, created_at)
  VALUES (
    v_user.id,
    'Midterm Review',
    'Preparation for midterm examinations',
    CURRENT_DATE - INTERVAL '45 days',
    CURRENT_DATE - INTERVAL '30 days',
    false,
    NOW() - INTERVAL '45 days'
  );

  -- Future plan
  INSERT INTO study_plans (user_id, title, description, start_date, end_date, is_active, created_at)
  VALUES (
    v_user.id,
    'Summer Intensive',
    'Intensive summer learning program',
    CURRENT_DATE + INTERVAL '30 days',
    CURRENT_DATE + INTERVAL '60 days',
    false,
    NOW()
  );

  -- ============================================
  -- 2. GET OR CREATE A COURSE
  -- ============================================

  -- Try to get existing course for user, or create one
  SELECT id INTO v_course_id FROM courses WHERE user_id = v_user.id LIMIT 1;

  IF v_course_id IS NULL THEN
    INSERT INTO courses (user_id, title, description, category, color, icon, created_at)
    VALUES (
      v_user.id,
      'Mathematics 101',
      'Introduction to algebra and calculus',
      'high_school',
      '#6366f1',
      'calculator',
      NOW()
    )
    RETURNING id INTO v_course_id;
  END IF;

  -- ============================================
  -- 3. INSERT STUDY TASKS
  -- ============================================

  -- TODAY'S TASKS (for current date)
  -- Completed task for today
  INSERT INTO study_tasks (user_id, plan_id, course_id, title, subject, task_type, status, task_date, start_time, end_time, priority, duration, notes, created_at)
  VALUES 
    (v_user.id, v_plan_id_1, v_course_id, 'Review Algebra Chapter 1', 'Mathematics', 'revision', 'completed', CURRENT_DATE, '08:00:00', '09:30:00', 1, 90, 'Review quadratic equations and factoring', NOW());

  -- Pending high priority task for today
  INSERT INTO study_tasks (user_id, plan_id, course_id, title, subject, task_type, status, task_date, start_time, end_time, priority, duration, notes, created_at)
  VALUES 
    (v_user.id, v_plan_id_1, v_course_id, 'Complete Calculus Homework', 'Mathematics', 'homework', 'pending', CURRENT_DATE, '10:00:00', '12:00:00', 2, 120, 'Problems 1-20 from section 3.2', NOW());

  -- Pending normal priority task for today
  INSERT INTO study_tasks (user_id, plan_id, course_id, title, subject, task_type, status, task_date, start_time, end_time, priority, duration, notes, created_at)
  VALUES 
    (v_user.id, v_plan_id_1, v_course_id, 'Read Physics Chapter 4', 'Physics', 'reading', 'pending', CURRENT_DATE, '14:00:00', '15:30:00', 0, 90, 'Focus on electromagnetism concepts', NOW());

  -- Another completed task for today
  INSERT INTO study_tasks (user_id, plan_id, course_id, title, subject, task_type, status, task_date, start_time, end_time, priority, duration, notes, created_at)
  VALUES 
    (v_user.id, v_plan_id_2, v_course_id, 'Morning Flashcards', 'Mathematics', 'revision', 'completed', CURRENT_DATE, '07:00:00', '07:30:00', 0, 30, 'Review formulas', NOW());

  -- Pending task without time for today
  INSERT INTO study_tasks (user_id, plan_id, course_id, title, subject, task_type, status, task_date, priority, duration, notes, created_at)
  VALUES 
    (v_user.id, v_plan_id_1, v_course_id, 'Practice Quiz Online', 'Mathematics', 'quiz', 'pending', CURRENT_DATE, 1, 45, 'Complete online practice quiz', NOW());

  -- PENDING TASKS (future dates)
  INSERT INTO study_tasks (user_id, plan_id, course_id, title, subject, task_type, status, task_date, start_time, end_time, priority, duration, notes, created_at)
  VALUES 
    -- Tomorrow
    (v_user.id, v_plan_id_1, v_course_id, 'Study Group Session', 'Mathematics', 'revision', 'pending', CURRENT_DATE + 1, '16:00:00', '18:00:00', 1, 120, 'Meet with study group at library', NOW()),
    
    -- Day after tomorrow
    (v_user.id, v_plan_id_1, v_course_id, 'Chemistry Lab Report', 'Chemistry', 'homework', 'pending', CURRENT_DATE + 2, '09:00:00', '11:00:00', 2, 120, 'Write up lab experiment results', NOW()),
    
    -- 3 days from now
    (v_user.id, v_plan_id_2, v_course_id, 'Geometry Problem Set', 'Mathematics', 'homework', 'pending', CURRENT_DATE + 3, '13:00:00', '15:00:00', 1, 120, 'Chapter 5 exercises', NOW()),
    
    -- Next week
    (v_user.id, v_plan_id_1, v_course_id, 'Final Exam Prep - Day 1', 'Mathematics', 'revision', 'pending', CURRENT_DATE + 7, '08:00:00', '12:00:00', 2, 240, 'Comprehensive review part 1', NOW()),
    
    -- Next week (high priority)
    (v_user.id, v_plan_id_1, v_course_id, 'Final Exam Prep - Day 2', 'Mathematics', 'revision', 'pending', CURRENT_DATE + 8, '08:00:00', '12:00:00', 2, 240, 'Comprehensive review part 2', NOW()),
    
    -- 10 days from now
    (v_user.id, v_plan_id_2, v_course_id, 'Advanced Problems', 'Mathematics', 'homework', 'pending', CURRENT_DATE + 10, '15:00:00', '17:00:00', 0, 120, 'Challenge problems for extra credit', NOW());

  -- MISSED TASKS (overdue)
  INSERT INTO study_tasks (user_id, plan_id, course_id, title, subject, task_type, status, task_date, priority, duration, notes, created_at)
  VALUES 
    (v_user.id, v_plan_id_2, v_course_id, 'Past Due Assignment', 'Mathematics', 'homework', 'missed', CURRENT_DATE - 2, 1, 60, 'Was due 2 days ago', NOW()),
    
    (v_user.id, v_plan_id_1, v_course_id, 'Missed Quiz Review', 'Physics', 'quiz', 'missed', CURRENT_DATE - 5, 0, 30, 'Forgot to take practice quiz', NOW());

  -- ============================================
  -- 4. INSERT CALENDAR EVENTS (UPCOMING EXAMS)
  -- ============================================

  -- Final Exam - 5 days from now
  INSERT INTO calendar_events (
    user_id, title, description, event_type, color, start_time, end_time, all_day, status, 
    course_id, location, reminders, created_at
  )
  VALUES (
    v_user.id,
    'Mathematics Final Exam',
    'Comprehensive final examination covering all semester material',
    'exam',
    '#ef4444',
    (CURRENT_DATE + INTERVAL '5 days' + INTERVAL '9 hours')::TIMESTAMPTZ,
    (CURRENT_DATE + INTERVAL '5 days' + INTERVAL '12 hours')::TIMESTAMPTZ,
    false,
    'scheduled',
    v_course_id,
    'Main Hall Room 302',
    '[{"minutes_before": 1440, "type": "notification"}, {"minutes_before": 60, "type": "notification"}]'::jsonb,
    NOW()
  );

  -- Quiz - 2 days from now
  INSERT INTO calendar_events (
    user_id, title, description, event_type, color, start_time, end_time, all_day, status,
    course_id, location, reminders, created_at
  )
  VALUES (
    v_user.id,
    'Calculus Pop Quiz',
    'Short quiz on recent material',
    'quiz_scheduled',
    '#f59e0b',
    (CURRENT_DATE + INTERVAL '2 days' + INTERVAL '10 hours')::TIMESTAMPTZ,
    (CURRENT_DATE + INTERVAL '2 days' + INTERVAL '11 hours')::TIMESTAMPTZ,
    false,
    'scheduled',
    v_course_id,
    'Classroom B',
    '[{"minutes_before": 60, "type": "notification"}]'::jsonb,
    NOW()
  );

  -- Study Session - Tomorrow
  INSERT INTO calendar_events (
    user_id, title, description, event_type, color, start_time, end_time, all_day, status,
    course_id, location, reminders, created_at
  )
  VALUES (
    v_user.id,
    'Group Study Session',
    'Review session with study group',
    'study_session',
    '#10b981',
    (CURRENT_DATE + INTERVAL '1 day' + INTERVAL '14 hours')::TIMESTAMPTZ,
    (CURRENT_DATE + INTERVAL '1 day' + INTERVAL '16 hours')::TIMESTAMPTZ,
    false,
    'scheduled',
    v_course_id,
    'Library Study Room 2A',
    '[{"minutes_before": 30, "type": "notification"}]'::jsonb,
    NOW()
  );

  -- Final Exam - 12 days from now
  INSERT INTO calendar_events (
    user_id, title, description, event_type, color, start_time, end_time, all_day, status,
    course_id, location, reminders, created_at
  )
  VALUES (
    v_user.id,
    'Physics Final Exam',
    'Final examination covering mechanics and thermodynamics',
    'exam',
    '#ef4444',
    (CURRENT_DATE + INTERVAL '12 days' + INTERVAL '9 hours')::TIMESTAMPTZ,
    (CURRENT_DATE + INTERVAL '12 days' + INTERVAL '12 hours')::TIMESTAMPTZ,
    false,
    'scheduled',
    v_course_id,
    'Science Building Room 105',
    '[{"minutes_before": 1440, "type": "notification"}, {"minutes_before": 60, "type": "notification"}]'::jsonb,
    NOW()
  );

END LOOP;

RAISE NOTICE 'Test data inserted for % users', v_user_count;

END $$;

-- ============================================
-- VERIFICATION QUERIES
-- ============================================

-- Count users with study plans
SELECT 'USERS WITH STUDY PLANS' as section, COUNT(DISTINCT user_id) as user_count
FROM study_plans 
WHERE created_at > NOW() - INTERVAL '1 day';

-- Total study plans created today
SELECT 'TOTAL STUDY PLANS' as section, COUNT(*) as total
FROM study_plans 
WHERE created_at > NOW() - INTERVAL '1 day';

-- Total study tasks created today
SELECT 'TOTAL STUDY TASKS' as section, COUNT(*) as total
FROM study_tasks 
WHERE created_at > NOW() - INTERVAL '1 day';

-- Total calendar events created today
SELECT 'TOTAL CALENDAR EVENTS' as section, COUNT(*) as total
FROM calendar_events 
WHERE created_at > NOW() - INTERVAL '1 day';

-- Sample data for first user
SELECT 'SAMPLE USER DATA' as section, 
       (SELECT COUNT(*) FROM study_plans WHERE user_id = (SELECT id FROM auth.users LIMIT 1)) as plans,
       (SELECT COUNT(*) FROM study_tasks WHERE user_id = (SELECT id FROM auth.users LIMIT 1)) as tasks,
       (SELECT COUNT(*) FROM calendar_events WHERE user_id = (SELECT id FROM auth.users LIMIT 1)) as events;
