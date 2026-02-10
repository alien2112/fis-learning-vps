    -- Seed data for user mahmoud (1a744116-9c2c-4eb7-a2d9-140d8b713afe)
    -- Run this script to populate the home screen with data
    -- Includes Schema Setup for Gamification Tables if missing

    DO $$
    DECLARE
    v_user_id UUID := '1a744116-9c2c-4eb7-a2d9-140d8b713afe';
    v_course_physics_id UUID;
    v_course_math_id UUID;
    v_course_chemistry_id UUID;
    v_quiz_physics_id UUID;
    v_quiz_algebra_id UUID;
    BEGIN

    -- =====================================================
    -- SCHEMA SETUP (from 007_create_gamification_tables.sql)
    -- =====================================================

    -- Create enum for point transaction types (if not exists)
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'point_transaction_type') THEN
        CREATE TYPE point_transaction_type AS ENUM (
        'quiz_completed', 'daily_login', 'streak_bonus', 'task_completed', 
        'course_completed', 'achievement_unlocked', 'referral_bonus', 'manual_adjustment'
        );
    END IF;

    -- Create user_points table
    CREATE TABLE IF NOT EXISTS user_points (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        transaction_type point_transaction_type NOT NULL,
        points INTEGER NOT NULL,
        balance_after INTEGER NOT NULL,
        reference_type VARCHAR(50),
        reference_id UUID,
        description TEXT,
        metadata JSONB,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        CONSTRAINT valid_points CHECK (points != 0)
    );

    -- Create user_streaks table
    CREATE TABLE IF NOT EXISTS user_streaks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
        current_streak INTEGER DEFAULT 0,
        longest_streak INTEGER DEFAULT 0,
        last_activity_date DATE,
        streak_started_at DATE,
        streak_freeze_count INTEGER DEFAULT 0,
        total_points_earned INTEGER DEFAULT 0,
        level INTEGER DEFAULT 1,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        CONSTRAINT valid_streaks CHECK (current_streak >= 0 AND level >= 1)
    );

    -- Create achievements table
    CREATE TABLE IF NOT EXISTS achievements (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL UNIQUE,
        description TEXT NOT NULL,
        icon_url TEXT,
        category VARCHAR(50),
        points_reward INTEGER DEFAULT 0,
        requirement_type VARCHAR(50) NOT NULL,
        requirement_value INTEGER NOT NULL,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );

    -- Create user_achievements table
    CREATE TABLE IF NOT EXISTS user_achievements (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        achievement_id UUID NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
        unlocked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        notified BOOLEAN DEFAULT false,
        CONSTRAINT unique_user_achievement UNIQUE (user_id, achievement_id)
    );

    -- Ensure courses table has required columns
    -- is_active
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'courses') THEN
        IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'courses' AND column_name = 'is_active'
        ) THEN
        ALTER TABLE courses ADD COLUMN is_active BOOLEAN DEFAULT true;
        END IF;

        -- color (checked in 022 but good to ensure here too)
        IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'courses' AND column_name = 'color'
        ) THEN
        ALTER TABLE courses ADD COLUMN color VARCHAR(7);
        END IF;

        -- icon (checked in 022 but good to ensure here too)
        IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'courses' AND column_name = 'icon'
        ) THEN
        ALTER TABLE courses ADD COLUMN icon VARCHAR(50);
        END IF;
    END IF;

    -- =====================================================
    -- SEED DATA
    -- =====================================================

    -- 1. Insert User Streaks
    INSERT INTO user_streaks (user_id, current_streak, longest_streak, total_points_earned, level, last_activity_date)
    VALUES (v_user_id, 5, 12, 1250, 3, NOW())
    ON CONFLICT (user_id) DO UPDATE 
    SET current_streak = 5, total_points_earned = 1250, level = 3, last_activity_date = NOW();

    -- 2. Ensure Courses exist (linked to user)
    -- Physics
    INSERT INTO courses (id, user_id, title, description, icon, color, is_active)
    VALUES (gen_random_uuid(), v_user_id, 'Physics 101', 'Introduction to Physics', 'atom', '#3B82F6', true)
    ON CONFLICT DO NOTHING;
    SELECT id INTO v_course_physics_id FROM courses WHERE title = 'Physics 101' LIMIT 1;

    -- Math
    INSERT INTO courses (id, user_id, title, description, icon, color, is_active)
    VALUES (gen_random_uuid(), v_user_id, 'Advanced Mathematics', 'Calculus and Algebra', 'calculator', '#10B981', true)
    ON CONFLICT DO NOTHING;
    SELECT id INTO v_course_math_id FROM courses WHERE title = 'Advanced Mathematics' LIMIT 1;

    -- Chemistry
    INSERT INTO courses (id, user_id, title, description, icon, color, is_active)
    VALUES (gen_random_uuid(), v_user_id, 'Chemistry Basics', 'Organic and Inorganic Chemistry', 'flask', '#F59E0B', true)
    ON CONFLICT DO NOTHING;
    SELECT id INTO v_course_chemistry_id FROM courses WHERE title = 'Chemistry Basics' LIMIT 1;

    -- Ensure study_tasks table has required columns
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'study_tasks') THEN
        -- duration (from 005 schema)
        IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'study_tasks' AND column_name = 'duration'
        ) THEN
        ALTER TABLE study_tasks ADD COLUMN duration INTEGER DEFAULT 30;
        END IF;

        -- priority (usually exists, but good to check)
        IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'study_tasks' AND column_name = 'priority'
        ) THEN
        ALTER TABLE study_tasks ADD COLUMN priority VARCHAR(20) DEFAULT 'medium';
        END IF;

        -- task_type (replaces type)
        IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'study_tasks' AND column_name = 'task_type'
        ) THEN
        -- If missing, we might need to add it, but strictly it references an ENUM. 
        -- For safety in a seed script, maybe add as varchar if enum not available? 
        -- Or assume 005 ran. If 005 didn't run, we can't easily replicate the whole ENUM setup here cleanly.
        -- Let's assume it exists or fail cleanly, but we can stick to the check.
        -- If we created 'type' previously, we might want to ignore it.
        NULL; 
        END IF;
    END IF;

    -- 3. Add Study Tasks
    -- Use task_type instead of type
    -- Use integer for priority (1=high, 0=normal)
    -- Use valid status ENUM ('pending', 'completed', 'missed') -> 'in_progress' maps to 'pending'
    INSERT INTO study_tasks (user_id, title, description, task_date, start_time, duration, priority, status, course_id, task_type)
    VALUES 
        (v_user_id, 'Review Newton''s Laws', 'Chapter 4 review questions', CURRENT_DATE, '14:00:00', 45, 1, 'pending', v_course_physics_id, 'revision'),
        (v_user_id, 'Calculus Practice', 'Solve derivatives problems', CURRENT_DATE, '16:00:00', 60, 0, 'pending', v_course_math_id, 'homework'),
        (v_user_id, 'Morning Warmup', 'Quick 15 min quiz', CURRENT_DATE, '09:00:00', 15, 0, 'completed', v_course_math_id, 'quiz');

    -- Ensure quizzes table has required columns
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'quizzes') THEN
        IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'quizzes' AND column_name = 'user_id'
        ) THEN
        ALTER TABLE quizzes ADD COLUMN user_id UUID REFERENCES auth.users(id);
        END IF;

        -- duration_minutes
        IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'quizzes' AND column_name = 'duration_minutes'
        ) THEN
        ALTER TABLE quizzes ADD COLUMN duration_minutes INTEGER DEFAULT 60;
        END IF;

        -- passing_score
        IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'quizzes' AND column_name = 'passing_score'
        ) THEN
        ALTER TABLE quizzes ADD COLUMN passing_score DECIMAL(5,2) DEFAULT 70.0;
        END IF;

        -- status
        IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'quizzes' AND column_name = 'status'
        ) THEN
        -- Try to add as quiz_status enum, fallback to text if issue?
        -- If enum type exists, use it.
        ALTER TABLE quizzes ADD COLUMN status VARCHAR(20) DEFAULT 'published'; 
        -- Note: If existing schema uses ENUM, this ALTER might fail if types differ or status refers to enum. 
        -- But generally ADD COLUMN defaults to type specified.
        END IF;

        -- is_public
        IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'quizzes' AND column_name = 'is_public'
        ) THEN
        ALTER TABLE quizzes ADD COLUMN is_public BOOLEAN DEFAULT true;
        END IF;

        -- description
        IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'quizzes' AND column_name = 'description'
        ) THEN
        ALTER TABLE quizzes ADD COLUMN description TEXT;
        END IF;
    END IF;

    -- 4. Ensure Quizzes exist (to link attempts)
    -- Physics Quiz
    SELECT id INTO v_quiz_physics_id FROM quizzes WHERE title = 'Physics Mid-Term' LIMIT 1;
    IF v_quiz_physics_id IS NULL THEN
        INSERT INTO quizzes (user_id, course_id, title, description, duration_minutes, passing_score, status, is_public)
        VALUES (v_user_id, v_course_physics_id, 'Physics Mid-Term', 'Mid-term assessment for Physics 101', 60, 70.0, 'published', true)
        RETURNING id INTO v_quiz_physics_id;
    END IF;

    -- Algebra Quiz
    SELECT id INTO v_quiz_algebra_id FROM quizzes WHERE title = 'Algebra Basics' LIMIT 1;
    IF v_quiz_algebra_id IS NULL THEN
        INSERT INTO quizzes (user_id, course_id, title, description, duration_minutes, passing_score, status, is_public)
        VALUES (v_user_id, v_course_math_id, 'Algebra Basics', 'Fundamental algebra concepts', 45, 70.0, 'published', true)
        RETURNING id INTO v_quiz_algebra_id;
    END IF;

    -- Ensure quiz_attempts table has required columns (just in case)
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'quiz_attempts') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'attempt_number') THEN
        ALTER TABLE quiz_attempts ADD COLUMN attempt_number INTEGER DEFAULT 1;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'score') THEN
        ALTER TABLE quiz_attempts ADD COLUMN score DECIMAL(5,2);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'status') THEN
        ALTER TABLE quiz_attempts ADD COLUMN status VARCHAR(20) DEFAULT 'in_progress';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'submitted_at') THEN
        ALTER TABLE quiz_attempts ADD COLUMN submitted_at TIMESTAMP WITH TIME ZONE;
        END IF;

        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'graded_at') THEN
        ALTER TABLE quiz_attempts ADD COLUMN graded_at TIMESTAMP WITH TIME ZONE;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'completed_at') THEN
        -- completed_at might be derived or separate, migration 022 used it.
        ALTER TABLE quiz_attempts ADD COLUMN completed_at TIMESTAMP WITH TIME ZONE;
        END IF;

        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'created_at') THEN
        ALTER TABLE quiz_attempts ADD COLUMN created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'updated_at') THEN
        ALTER TABLE quiz_attempts ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
        END IF;

        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'total_questions') THEN
        ALTER TABLE quiz_attempts ADD COLUMN total_questions INTEGER DEFAULT 10;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'total_points') THEN
        ALTER TABLE quiz_attempts ADD COLUMN total_points INTEGER DEFAULT 100;
        END IF;
    END IF;

    -- 4. Add Quiz Attempts
    -- Use quiz_id instead of quiz_title
    -- Add attempt_number (required)
    -- Add total_questions, total_points (required by some schemas)
    INSERT INTO quiz_attempts (user_id, quiz_id, attempt_number, score, status, submitted_at, graded_at, completed_at, created_at, total_questions, total_points)
    VALUES
        (v_user_id, v_quiz_physics_id, 1, 85, 'graded', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', 10, 100),
        (v_user_id, v_quiz_algebra_id, 1, 92, 'graded', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', 15, 100)
    ON CONFLICT DO NOTHING;

    -- Ensure materials table has required columns
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'materials') THEN
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'materials' AND column_name = 'type') THEN
          ALTER TABLE materials ADD COLUMN type VARCHAR(50) DEFAULT 'document';
       END IF;
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'materials' AND column_name = 'url') THEN
          ALTER TABLE materials ADD COLUMN url TEXT;
       END IF;
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'materials' AND column_name = 'course_id') THEN
          ALTER TABLE materials ADD COLUMN course_id UUID REFERENCES courses(id);
       END IF;
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'materials' AND column_name = 'created_at') THEN
          ALTER TABLE materials ADD COLUMN created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
       END IF;
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'materials' AND column_name = 'file_path') THEN
          ALTER TABLE materials ADD COLUMN file_path TEXT; -- It might be not null in some schemas, but we add it nullable if missing.
       END IF;
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'materials' AND column_name = 'file_url') THEN
          ALTER TABLE materials ADD COLUMN file_url TEXT; 
       END IF;
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'materials' AND column_name = 'file_type') THEN
          ALTER TABLE materials ADD COLUMN file_type VARCHAR(50) DEFAULT 'document'; 
       END IF;
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'materials' AND column_name = 'file_size') THEN
          ALTER TABLE materials ADD COLUMN file_size INTEGER DEFAULT 1024; 
       END IF;
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'materials' AND column_name = 'original_filename') THEN
          ALTER TABLE materials ADD COLUMN original_filename VARCHAR(255) DEFAULT 'file.pdf'; 
       END IF;
    END IF;

    -- 5. Add Recent Materials
    -- Use file_path (required) = url
    -- Use file_url (required) = url
    -- Use file_type (required) = type
    -- Use file_size (required) = dummy value
    -- and original_filename (required) = dummy value
    INSERT INTO materials (user_id, title, type, url, file_path, file_url, file_type, file_size, original_filename, course_id, created_at)
    VALUES
        (v_user_id, 'Lecture 4: Gravity', 'video', 'https://example.com/gravity', 'https://example.com/gravity', 'https://example.com/gravity', 'video', 1048576, 'gravity_lecture.mp4', v_course_physics_id, NOW() - INTERVAL '1 hour'),
        (v_user_id, 'Derivatives Cheat Sheet', 'pdf', 'https://example.com/derivatives', 'https://example.com/derivatives', 'https://example.com/derivatives', 'pdf', 2048, 'derivatives_cheat_sheet.pdf', v_course_math_id, NOW() - INTERVAL '3 hours');

    END$$;
