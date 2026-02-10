-- =====================================================
-- STEP 3: FIX TRIGGER AND USER PROFILE
-- Run this after STEP2 completes successfully
-- =====================================================

-- 1. Update trigger function to use correct field names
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

-- 2. Update existing users who might have null fields
UPDATE public.users 
SET 
    name = COALESCE(name, split_part(email, '@', 1)),
    username = COALESCE(username, split_part(email, '@', 1))
WHERE name IS NULL OR username IS NULL;

-- 3. Handle trigger for user_devices
DROP TRIGGER IF EXISTS update_user_devices_updated_at ON public.user_devices;
CREATE TRIGGER update_user_devices_updated_at BEFORE UPDATE ON public.user_devices
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 4. Final verification
SELECT 'Step 3 completed: Trigger and user profile fixed' as status;

-- 5. Show current user_devices table structure
SELECT 
    column_name, 
    data_type, 
    is_nullable
FROM information_schema.columns 
WHERE table_name = 'user_devices' 
    AND table_schema = 'public'
ORDER BY ordinal_position;
