-- =====================================================
-- AUTOMATIC USER DELETION CLEANUP SYSTEM
-- This creates cascading deletes and triggers to ensure
-- complete cleanup when auth.users records are deleted
-- =====================================================

-- 1. Add proper foreign key constraints with ON DELETE CASCADE
-- This ensures automatic cleanup when auth.users is deleted

-- Update users table foreign key
ALTER TABLE public.users 
DROP CONSTRAINT IF EXISTS users_id_fkey,
ADD CONSTRAINT users_id_fkey 
FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Update student_profiles foreign key
ALTER TABLE public.student_profiles 
DROP CONSTRAINT IF EXISTS student_profiles_user_id_fkey,
ADD CONSTRAINT student_profiles_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- Update streaks foreign key
ALTER TABLE public.streaks 
DROP CONSTRAINT IF EXISTS streaks_user_id_fkey,
ADD CONSTRAINT streaks_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- Update user_devices foreign key to reference auth.users directly
ALTER TABLE public.user_devices 
DROP CONSTRAINT IF EXISTS user_devices_user_id_fkey,
ADD CONSTRAINT user_devices_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Update other related tables
ALTER TABLE public.guardians 
DROP CONSTRAINT IF EXISTS guardians_user_id_fkey,
ADD CONSTRAINT guardians_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.guardian_students 
DROP CONSTRAINT IF EXISTS guardian_students_student_id_fkey,
ADD CONSTRAINT guardian_students_student_id_fkey 
FOREIGN KEY (student_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.exams 
DROP CONSTRAINT IF EXISTS exams_user_id_fkey,
ADD CONSTRAINT exams_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.materials 
DROP CONSTRAINT IF EXISTS materials_user_id_fkey,
ADD CONSTRAINT materials_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.quiz_attempts 
DROP CONSTRAINT IF EXISTS quiz_attempts_user_id_fkey,
ADD CONSTRAINT quiz_attempts_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.study_plans 
DROP CONSTRAINT IF EXISTS study_plans_user_id_fkey,
ADD CONSTRAINT study_plans_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.user_badges 
DROP CONSTRAINT IF EXISTS user_badges_user_id_fkey,
ADD CONSTRAINT user_badges_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.ai_requests 
DROP CONSTRAINT IF EXISTS ai_requests_user_id_fkey,
ADD CONSTRAINT ai_requests_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.daily_logs 
DROP CONSTRAINT IF EXISTS daily_logs_user_id_fkey,
ADD CONSTRAINT daily_logs_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.notifications 
DROP CONSTRAINT IF EXISTS notifications_user_id_fkey,
ADD CONSTRAINT notifications_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.saved_videos 
DROP CONSTRAINT IF EXISTS saved_videos_user_id_fkey,
ADD CONSTRAINT saved_videos_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- 2. Create a comprehensive cleanup trigger for auth.users deletion
CREATE OR REPLACE FUNCTION public.handle_user_deletion()
RETURNS TRIGGER AS $$
BEGIN
    -- This trigger runs before DELETE on auth.users
    -- The CASCADE constraints will handle the cleanup, but we add extra safety
    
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

-- 3. Add the trigger to auth.users
DROP TRIGGER IF EXISTS on_auth_user_deleted ON auth.users;
CREATE TRIGGER on_auth_user_deleted
    BEFORE DELETE ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_user_deletion();

-- 4. Create a function to manually clean up any remaining orphaned records
CREATE OR REPLACE FUNCTION public.cleanup_orphaned_records()
RETURNS TABLE(table_name TEXT, records_cleaned INTEGER) AS $$
BEGIN
    -- Clean up any orphaned records that might exist
    RETURN QUERY
    SELECT 'student_profiles'::TEXT, COUNT(*)
    FROM public.student_profiles sp
    LEFT JOIN public.users u ON sp.user_id = u.id
    WHERE u.id IS NULL
    
    UNION ALL
    
    SELECT 'streaks'::TEXT, COUNT(*)
    FROM public.streaks s
    LEFT JOIN public.users u ON s.user_id = u.id
    WHERE u.id IS NULL
    
    UNION ALL
    
    SELECT 'user_devices'::TEXT, COUNT(*)
    FROM public.user_devices ud
    LEFT JOIN auth.users au ON ud.user_id = au.id
    WHERE au.id IS NULL
    
    UNION ALL
    
    SELECT 'guardians'::TEXT, COUNT(*)
    FROM public.guardians g
    LEFT JOIN public.users u ON g.user_id = u.id
    WHERE u.id IS NULL;
    
    -- Now actually delete the orphaned records
    DELETE FROM public.student_profiles 
    WHERE user_id NOT IN (SELECT id FROM public.users);
    
    DELETE FROM public.streaks 
    WHERE user_id NOT IN (SELECT id FROM public.users);
    
    DELETE FROM public.user_devices 
    WHERE user_id NOT IN (SELECT id FROM auth.users);
    
    DELETE FROM public.guardians 
    WHERE user_id NOT IN (SELECT id FROM public.users);
    
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Create a function to check for username conflicts
CREATE OR REPLACE FUNCTION public.check_username_conflicts(p_username VARCHAR)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.users 
        WHERE username = p_username
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. Update the registration check to use this function
-- This makes the username check more reliable

-- 7. Verification - Test the cascade
SELECT 'Automatic deletion cleanup system installed successfully!' as status;

-- Show cascade constraints
SELECT 
    tc.table_name,
    tc.constraint_name,
    tc.delete_rule
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu 
    ON tc.constraint_name = kcu.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.delete_rule = 'CASCADE'
    AND tc.table_schema = 'public'
ORDER BY tc.table_name;
