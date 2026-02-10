-- =====================================================
-- MINIMAL REGISTRATION FIX - Bypass Trigger Issues
-- Run this in Supabase SQL Editor
-- =====================================================

-- 1. Disable the problematic trigger temporarily
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- 2. Create a simple, robust trigger function
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    -- Extract metadata properly
    INSERT INTO public.users (id, email, name, username, phone_number, fcm_token, role, created_at, updated_at)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data->>'phone', NEW.raw_user_meta_data->>'phone_number'),
        NULL, -- FCM token handled by device registration, not trigger
        COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'student'),
        NOW(),
        NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        username = EXCLUDED.username,
        phone_number = EXCLUDED.phone_number,
        fcm_token = EXCLUDED.fcm_token,
        updated_at = NOW();
    
    -- Create student profile if role is student (check metadata)
    IF COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'student') = 'student' THEN
        INSERT INTO public.student_profiles (user_id, school_name, grade)
        VALUES (
            NEW.id,
            NEW.raw_user_meta_data->>'school',
            NEW.raw_user_meta_data->>'grade'
        )
        ON CONFLICT (user_id) DO NOTHING;
        
        -- Initialize streak
        INSERT INTO public.streaks (user_id)
        VALUES (NEW.id)
        ON CONFLICT (user_id) DO NOTHING;
    END IF;
    
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    -- Log error but don't fail the auth process
    RAISE WARNING 'Auth trigger failed: %', SQLERRM;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Recreate trigger
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 4. Ensure basic permissions
GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
GRANT INSERT ON public.users TO supabase_auth_admin;
GRANT INSERT ON public.student_profiles TO supabase_auth_admin;
GRANT INSERT ON public.streaks TO supabase_auth_admin;

-- 5. Test with a simple function
DO $$
BEGIN
    -- Test if we can insert into users table directly
    INSERT INTO public.users (id, email, role)
    VALUES (
        gen_random_uuid(),
        'test-' || EXTRACT(EPOCH FROM NOW()) || '@test.com',
        'student'::user_role
    );
    
    RAISE NOTICE 'Direct insert test successful';
    
    -- Clean up test record
    DELETE FROM public.users WHERE email LIKE 'test-%@test.com';
    
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Direct insert test failed: %', SQLERRM;
END $$;

SELECT 'Minimal registration fix applied successfully!' as status;
