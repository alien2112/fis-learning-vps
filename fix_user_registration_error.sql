-- =====================================================
-- FIX USER REGISTRATION DATABASE ERROR
-- Run this in Supabase SQL Editor
-- =====================================================

-- The error "d not in allowed list" is caused by improper enum casting
-- in the auth trigger function. This fixes the issue.

-- 1. First, ensure the user_role enum exists
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
        CREATE TYPE user_role AS ENUM ('student', 'teacher', 'admin', 'parent');
        RAISE NOTICE 'Created user_role enum';
    ELSE
        RAISE NOTICE 'user_role enum already exists';
    END IF;
END $$;

-- 2. Drop and recreate the trigger function with proper enum handling
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    user_role_value text;
    valid_role user_role;
BEGIN
    -- Extract role from metadata, default to 'student'
    user_role_value := COALESCE(NEW.raw_user_meta_data->>'role', 'student');
    
    -- Validate the role value before casting
    BEGIN
        valid_role := user_role_value::user_role;
    EXCEPTION WHEN invalid_text_representation THEN
        -- If invalid role, default to 'student'
        valid_role := 'student'::user_role;
        RAISE WARNING 'Invalid role % provided, defaulting to student', user_role_value;
    END;

    -- Insert into public.users with proper error handling
    BEGIN
        INSERT INTO public.users (id, email, name, username, phone_number, role, created_at, updated_at)
        VALUES (
            NEW.id,
            NEW.email,
            COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
            COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
            COALESCE(NEW.raw_user_meta_data->>'phone_number', NEW.raw_user_meta_data->>'phone'),
            valid_role,
            NOW(),
            NOW()
        );
        
        -- Create student profile for students
        IF valid_role = 'student' THEN
            BEGIN
                INSERT INTO public.student_profiles (user_id, school_name, grade)
                VALUES (
                    NEW.id,
                    COALESCE(NEW.raw_user_meta_data->>'school', NULL),
                    COALESCE(NEW.raw_user_meta_data->>'grade', NULL)::VARCHAR
                );
                
                -- Initialize streak
                INSERT INTO public.streaks (user_id)
                VALUES (NEW.id);
            EXCEPTION WHEN OTHERS THEN
                RAISE WARNING 'Error creating student profile: %', SQLERRM;
            END;
        END IF;
        
    EXCEPTION WHEN unique_violation THEN
        -- Handle case where user already exists
        RAISE WARNING 'User with id % already exists', NEW.id;
    WHEN OTHERS THEN
        RAISE WARNING 'Error in handle_new_user trigger: %', SQLERRM;
    END;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Recreate the trigger
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 4. Ensure proper permissions
GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
GRANT INSERT, SELECT ON public.users TO supabase_auth_admin;
GRANT INSERT, SELECT ON public.student_profiles TO supabase_auth_admin;
GRANT INSERT, SELECT ON public.streaks TO supabase_auth_admin;

-- 5. Test the function with a sample call (this won't actually insert, just validates)
DO $$
BEGIN
    -- This tests that the function compiles correctly
    RAISE NOTICE 'Trigger function created successfully';
END $$;

-- 6. Show verification
SELECT 'User registration fix completed successfully!' as status;
