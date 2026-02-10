-- =====================================================
-- FIX USER PROFILE FIELD MISMATCHES
-- =====================================================

-- Update the trigger function to use correct field names
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.users (id, email, name, username, phone_number, role)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data->>'phone_number', NEW.raw_user_meta_data->>'phone'),
        COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'student')
    );
    
    -- Create student profile for students
    IF COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'student') = 'student' THEN
        INSERT INTO public.student_profiles (user_id, school_name, grade)
        VALUES (
            NEW.id,
            COALESCE(NEW.raw_user_meta_data->>'school', NULL),
            COALESCE(NEW.raw_user_meta_data->>'grade', NULL)::VARCHAR
        );
        
        -- Initialize streak
        INSERT INTO public.streaks (user_id)
        VALUES (NEW.id);
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Update existing users who might have null fields
UPDATE public.users 
SET 
    name = COALESCE(name, split_part(email, '@', 1)),
    username = COALESCE(username, split_part(email, '@', 1))
WHERE name IS NULL OR username IS NULL;

-- Add name validation to make it required
ALTER TABLE public.users 
ALTER COLUMN name SET NOT NULL;

-- Add comment to clarify field usage
COMMENT ON COLUMN public.users.name IS 'User display name (required)';
COMMENT ON COLUMN public.users.username IS 'Unique username for login (optional)';
COMMENT ON COLUMN public.users.phone_number IS 'Phone number in E.164 format (optional)';
