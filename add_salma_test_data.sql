-- Add Test Data for Salma Abdelmohsen (salmaabdelmohsen126@gmail.com)
-- This script adds comprehensive test data for testing purposes

-- First, get the user ID for Salma
DO $$
DECLARE
    salma_id UUID;
    biology_course_id UUID;
    chemistry_course_id UUID;
    english_course_id UUID;
    study_plan_id UUID;
BEGIN
    -- Get Salma's user ID
    SELECT id INTO salma_id FROM users WHERE email = 'salmaabdelmohsen126@gmail.com' LIMIT 1;
    
    IF salma_id IS NULL THEN
        RAISE EXCEPTION 'User salmaabdelmohsen126@gmail.com not found in users table';
    END IF;
    
    RAISE NOTICE 'Found user ID: %', salma_id;
    
    -- 1. Create Courses
    RAISE NOTICE 'Creating courses...';
    
    INSERT INTO courses (user_id, title, description, category, color, icon, is_archived, created_at, updated_at)
    VALUES (salma_id, 'Biology 101', 'Cell Biology and Genetics', 'high_school', '#10B981', 'microscope', false, NOW(), NOW())
    RETURNING id INTO biology_course_id;
    
    INSERT INTO courses (user_id, title, description, category, color, icon, is_archived, created_at, updated_at)
    VALUES (salma_id, 'Chemistry', 'Organic and Inorganic Chemistry', 'high_school', '#8B5CF6', 'flask', false, NOW(), NOW())
    RETURNING id INTO chemistry_course_id;
    
    INSERT INTO courses (user_id, title, description, category, color, icon, is_archived, created_at, updated_at)
    VALUES (salma_id, 'English Literature', 'Modern and Classic Literature', 'high_school', '#F59E0B', 'book', false, NOW(), NOW())
    RETURNING id INTO english_course_id;
    
    RAISE NOTICE 'Created courses - Biology: %, Chemistry: %, English: %', biology_course_id, chemistry_course_id, english_course_id;
    
    -- 2. Create Study Plan
    RAISE NOTICE 'Creating study plan...';
    
    INSERT INTO study_plans (user_id, title, description, start_date, end_date, is_active, created_at, updated_at)
    VALUES (salma_id, 'Spring Semester Study Plan', 'Comprehensive study plan for spring semester', 
            CURRENT_DATE, CURRENT_DATE + INTERVAL '30 days', true, NOW(), NOW())
    RETURNING id INTO study_plan_id;
    
    RAISE NOTICE 'Created study plan: %', study_plan_id;
    
    -- 3. Create Study Tasks
    RAISE NOTICE 'Creating study tasks...';
    
    INSERT INTO study_tasks (user_id, plan_id, course_id, title, task_type, status, task_date, duration, priority, created_at, updated_at)
    VALUES 
        (salma_id, study_plan_id, biology_course_id, 'Review Biology Chapter 1', 'revision', 'pending', CURRENT_DATE, 60, 1, NOW(), NOW()),
        (salma_id, study_plan_id, chemistry_course_id, 'Complete Chemistry Lab Report', 'homework', 'pending', CURRENT_DATE + INTERVAL '1 day', 90, 2, NOW(), NOW()),
        (salma_id, study_plan_id, english_course_id, 'Read English Literature Essay', 'reading', 'completed', CURRENT_DATE - INTERVAL '1 day', 45, 1, NOW(), NOW());
    
    RAISE NOTICE 'Created 3 study tasks';
    
    -- 4. Create Notifications
    RAISE NOTICE 'Creating notifications...';
    
    INSERT INTO notifications (user_id, title, message, type, is_read, created_at)
    VALUES 
        (salma_id, 'Welcome to FIS Learning!', 'Your account has been successfully set up with test data. Start exploring courses!', 'system_announcement', false, NOW()),
        (salma_id, 'Study Reminder', 'Don''t forget to review your Biology notes today', 'study_reminder', false, NOW()),
        (salma_id, 'Task Completed', 'Great job! You completed your English Literature reading task.', 'achievement_unlocked', true, NOW() - INTERVAL '1 hour');
    
    RAISE NOTICE 'Created 3 notifications';
    
    -- 5. Create User Streak
    RAISE NOTICE 'Creating user streak...';
    
    INSERT INTO user_streaks (user_id, current_streak, longest_streak, total_points_earned, level, last_activity_date, created_at, updated_at)
    VALUES (salma_id, 3, 7, 450, 2, CURRENT_DATE, NOW(), NOW())
    ON CONFLICT (user_id) DO UPDATE SET
        current_streak = EXCLUDED.current_streak,
        longest_streak = EXCLUDED.longest_streak,
        total_points_earned = EXCLUDED.total_points_earned,
        level = EXCLUDED.level,
        last_activity_date = EXCLUDED.last_activity_date,
        updated_at = NOW();
    
    RAISE NOTICE 'Created user streak';
    
    -- 6. Create Quiz
    RAISE NOTICE 'Creating quiz...';
    
    INSERT INTO quizzes (user_id, course_id, title, description, difficulty, duration_minutes, status, created_at, updated_at)
    VALUES (salma_id, biology_course_id, 'Biology Chapter 1 Quiz', 'Test your knowledge of cell biology basics', 'easy', 30, 'published', NOW(), NOW());
    
    RAISE NOTICE 'Created biology quiz';
    
    -- 7. Create Quiz Attempt
    RAISE NOTICE 'Creating quiz attempt...';
    
    INSERT INTO quiz_attempts (quiz_id, user_id, attempt_number, status, started_at, submitted_at, graded_at, score, points_earned, total_questions, created_at)
    VALUES (
        (SELECT id FROM quizzes WHERE user_id = salma_id AND course_id = biology_course_id LIMIT 1),
        salma_id, 1, 'graded', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour', NOW() - INTERVAL '1 hour', 85.5, 85, 10, NOW()
    );
    
    RAISE NOTICE 'Created quiz attempt';
    
    -- 8. Create Daily Activity Logs (for home heatmap)
    RAISE NOTICE 'Creating daily activity logs...';
    
    INSERT INTO daily_logs (user_id, log_date, study_minutes, mood, energy_level, notes, created_at, updated_at)
    VALUES 
        (salma_id, CURRENT_DATE - INTERVAL '6 days', 45, 'great', 4, 'Good study session', NOW(), NOW()),
        (salma_id, CURRENT_DATE - INTERVAL '5 days', 120, 'good', 3, 'Long chemistry lab', NOW(), NOW()),
        (salma_id, CURRENT_DATE - INTERVAL '4 days', 30, 'stressed', 2, 'Difficult biology concepts', NOW(), NOW()),
        (salma_id, CURRENT_DATE - INTERVAL '3 days', 90, 'great', 4, 'Productive reading session', NOW(), NOW()),
        (salma_id, CURRENT_DATE - INTERVAL '2 days', 60, 'okay', 3, 'Review session', NOW(), NOW()),
        (salma_id, CURRENT_DATE - INTERVAL '1 day', 75, 'good', 5, 'Great progress!', NOW(), NOW()),
        (salma_id, CURRENT_DATE, 30, 'okay', 3, 'Quick review', NOW(), NOW())
    ON CONFLICT (user_id, log_date) DO UPDATE SET
        study_minutes = EXCLUDED.study_minutes,
        mood = EXCLUDED.mood,
        energy_level = EXCLUDED.energy_level,
        notes = EXCLUDED.notes,
        updated_at = NOW();
    
    RAISE NOTICE 'Created 7 daily activity logs';
    
    -- 9. Skip Recent Activities (table doesn't exist)
    RAISE NOTICE 'Skipping user_activities - table does not exist';
    
    -- 10. Skip Study Sessions (table doesn't exist)
    RAISE NOTICE 'Skipping sessions - table does not exist';
    
    -- 11. Skip Progress Tracking (table doesn't exist)
    RAISE NOTICE 'Skipping course_progress - table does not exist';
    
    -- 12. Create Goals (for home motivation)
    RAISE NOTICE 'Creating goals...';
    
    INSERT INTO user_goals (user_id, title, description, target_type, target_value, current_value, deadline, is_completed, created_at, updated_at)
    VALUES 
        (salma_id, 'Complete Biology Course', 'Finish all lessons in Biology 101', 'course_completion', 100, 25, CURRENT_DATE + INTERVAL '60 days', false, NOW(), NOW()),
        (salma_id, 'Study Streak', 'Maintain a 7-day study streak', 'streak_days', 7, 3, CURRENT_DATE + INTERVAL '7 days', false, NOW(), NOW()),
        (salma_id, 'Quiz Score', 'Achieve 90% or higher on next quiz', 'quiz_score', 90, 85.5, CURRENT_DATE + INTERVAL '14 days', false, NOW(), NOW());
    
    RAISE NOTICE 'Created 3 goals';
    
    -- 13. Create Learning Stats (for home analytics)
    RAISE NOTICE 'Creating learning statistics...';
    
    INSERT INTO learning_stats (user_id, stat_date, total_study_time, courses_active, tasks_completed, quizzes_taken, average_score, streak_days, created_at, updated_at)
    VALUES (salma_id, CURRENT_DATE, 225, 3, 1, 1, 85.5, 3, NOW(), NOW())
    ON CONFLICT (user_id, stat_date) DO UPDATE SET
        total_study_time = EXCLUDED.total_study_time,
        courses_active = EXCLUDED.courses_active,
        tasks_completed = EXCLUDED.tasks_completed,
        quizzes_taken = EXCLUDED.quizzes_taken,
        average_score = EXCLUDED.average_score,
        streak_days = EXCLUDED.streak_days,
        updated_at = NOW();
    
    RAISE NOTICE 'Created learning statistics';
    
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'Test data creation completed successfully!';
    RAISE NOTICE '==========================================';
    
END $$;

-- Summary of what was created:
WITH salma_user AS (
    SELECT id FROM users WHERE email = 'salmaabdelmohsen126@gmail.com' LIMIT 1
)
SELECT 
    'Salma Abdelmohsen Test Data Summary' as summary,
    (SELECT COUNT(*) FROM courses WHERE user_id = (SELECT id FROM salma_user)) as courses_created,
    (SELECT COUNT(*) FROM study_plans WHERE user_id = (SELECT id FROM salma_user)) as study_plans_created,
    (SELECT COUNT(*) FROM study_tasks WHERE user_id = (SELECT id FROM salma_user)) as tasks_created,
    (SELECT COUNT(*) FROM notifications WHERE user_id = (SELECT id FROM salma_user)) as notifications_created,
    (SELECT COUNT(*) FROM quizzes WHERE user_id = (SELECT id FROM salma_user)) as quizzes_created,
    (SELECT COUNT(*) FROM daily_logs WHERE user_id = (SELECT id FROM salma_user)) as daily_logs_created,
            (SELECT COUNT(*) FROM user_goals WHERE user_id = (SELECT id FROM salma_user)) as goals_created,
    (SELECT COUNT(*) FROM learning_stats WHERE user_id = (SELECT id FROM salma_user)) as stats_created;

-- Home Dashboard Data Preview:
WITH salma_user AS (
    SELECT id FROM users WHERE email = 'salmaabdelmohsen126@gmail.com' LIMIT 1
)
SELECT 
    'Home Dashboard Preview' as dashboard_info,
    (SELECT COUNT(*) FROM courses WHERE user_id = (SELECT id FROM salma_user) AND is_archived = false) as active_courses,
    (SELECT current_streak FROM user_streaks WHERE user_id = (SELECT id FROM salma_user) LIMIT 1) as current_streak,
    (SELECT COUNT(*) FROM study_tasks WHERE user_id = (SELECT id FROM salma_user) AND status = 'pending') as pending_tasks,
    (SELECT AVG(completion_percentage) FROM course_progress WHERE user_id = (SELECT id FROM salma_user)) as avg_progress,
    (SELECT SUM(study_minutes) FROM daily_logs WHERE user_id = (SELECT id FROM salma_user) AND log_date >= CURRENT_DATE - INTERVAL '7 days') as weekly_study_minutes;
