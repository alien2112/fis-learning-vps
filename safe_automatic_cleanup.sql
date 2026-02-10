-- =====================================================
-- SAFE AUTOMATIC DELETION CLEANUP SYSTEM
-- This handles existing orphaned records before adding constraints
-- =====================================================

-- 1. First, clean up all existing orphaned records
-- This must be done before adding strict constraints

-- Clean up orphaned notifications
DELETE FROM public.notifications 
WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned student_profiles
DELETE FROM public.student_profiles 
WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned streaks
DELETE FROM public.streaks 
WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned user_devices (check against auth.users directly)
DELETE FROM public.user_devices 
WHERE user_id NOT IN (SELECT id FROM auth.users);

-- Clean up orphaned guardians
DELETE FROM public.guardians 
WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned guardian_students
DELETE FROM public.guardian_students 
WHERE student_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned exams
DELETE FROM public.exams 
WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned materials
DELETE FROM public.materials 
WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned quiz_attempts
DELETE FROM public.quiz_attempts 
WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned study_plans
DELETE FROM public.study_plans 
WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned user_badges
DELETE FROM public.user_badges 
WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned ai_requests
DELETE FROM public.ai_requests 
WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned daily_logs
DELETE FROM public.daily_logs 
WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned saved_videos
DELETE FROM public.saved_videos 
WHERE user_id NOT IN (SELECT id FROM public.users);

-- Show cleanup results
SELECT 
    'Orphaned records cleaned up successfully!' as status,
    NOW() as cleanup_time;

-- 2. Now safely add the foreign key constraints with ON DELETE CASCADE
-- Only add constraints if they don't already exist

DO $$
BEGIN
    -- Update users table foreign key
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'users_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.users 
        ADD CONSTRAINT users_id_fkey 
        FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added users_id_fkey constraint';
    END IF;
    
    -- Update student_profiles foreign key
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'student_profiles_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.student_profiles 
        ADD CONSTRAINT student_profiles_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added student_profiles_user_id_fkey constraint';
    END IF;
    
    -- Update streaks foreign key
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'streaks_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.streaks 
        ADD CONSTRAINT streaks_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added streaks_user_id_fkey constraint';
    END IF;
    
    -- Update user_devices foreign key to reference auth.users directly
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'user_devices_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.user_devices 
        ADD CONSTRAINT user_devices_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added user_devices_user_id_fkey constraint';
    END IF;
    
    -- Update notifications foreign key
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'notifications_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.notifications 
        ADD CONSTRAINT notifications_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added notifications_user_id_fkey constraint';
    END IF;
    
    -- Update other related tables
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'guardians_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.guardians 
        ADD CONSTRAINT guardians_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added guardians_user_id_fkey constraint';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'guardian_students_student_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.guardian_students 
        ADD CONSTRAINT guardian_students_student_id_fkey 
        FOREIGN KEY (student_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added guardian_students_student_id_fkey constraint';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'exams_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.exams 
        ADD CONSTRAINT exams_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added exams_user_id_fkey constraint';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'materials_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.materials 
        ADD CONSTRAINT materials_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added materials_user_id_fkey constraint';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'quiz_attempts_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.quiz_attempts 
        ADD CONSTRAINT quiz_attempts_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added quiz_attempts_user_id_fkey constraint';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'study_plans_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.study_plans 
        ADD CONSTRAINT study_plans_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added study_plans_user_id_fkey constraint';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'user_badges_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.user_badges 
        ADD CONSTRAINT user_badges_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added user_badges_user_id_fkey constraint';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'ai_requests_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.ai_requests 
        ADD CONSTRAINT ai_requests_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added ai_requests_user_id_fkey constraint';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'daily_logs_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.daily_logs 
        ADD CONSTRAINT daily_logs_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added daily_logs_user_id_fkey constraint';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'saved_videos_user_id_fkey' 
        AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.saved_videos 
        ADD CONSTRAINT saved_videos_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added saved_videos_user_id_fkey constraint';
    END IF;
    
    RAISE NOTICE 'All foreign key constraints added successfully';
END $$;

-- 3. Create the cleanup trigger function
CREATE OR REPLACE FUNCTION public.handle_user_deletion()
RETURNS TRIGGER AS $$
BEGIN
    -- Log the deletion for audit purposes
    INSERT INTO public.ai_requests (user_id, request_type, prompt, status, created_at)
    VALUES (
        OLD.id,
        'account_deletion',
        json_build_object('email', OLD.email, 'deleted_at', NOW())::text,
        'completed',
        NOW()
    ) ON CONFLICT DO NOTHING;
    
    RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Add the trigger to auth.users
DROP TRIGGER IF EXISTS on_auth_user_deleted ON auth.users;
CREATE TRIGGER on_auth_user_deleted
    BEFORE DELETE ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_user_deletion();

-- 5. Create username conflict checker function
CREATE OR REPLACE FUNCTION public.check_username_conflicts(p_username VARCHAR)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.users 
        WHERE username = p_username
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. Verification
SELECT 'Safe automatic deletion cleanup system installed successfully!' as status;

-- Show all cascade constraints
SELECT 
    tc.table_name,
    tc.constraint_name,
    rc.delete_rule
FROM information_schema.table_constraints tc
JOIN information_schema.referential_constraints rc 
    ON tc.constraint_name = rc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
    AND rc.delete_rule = 'CASCADE'
    AND tc.table_schema = 'public'
ORDER BY tc.table_name;
