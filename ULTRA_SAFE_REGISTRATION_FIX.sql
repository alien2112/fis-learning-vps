-- =====================================================
-- ULTRA SAFE REGISTRATION FIX - Handles all existing objects
-- Run this in Supabase SQL Editor
-- =====================================================

-- 1. First, let's see what already exists
DO $$
BEGIN
    RAISE NOTICE 'Checking existing objects...';
    
    -- Check if user_devices table exists
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_devices' AND table_schema = 'public') THEN
        RAISE NOTICE 'user_devices table already exists';
    ELSE
        RAISE NOTICE 'user_devices table does not exist';
    END IF;
    
    -- Check existing policies
    SELECT COUNT(*) INTO policy_count 
    FROM pg_policies 
    WHERE tablename = 'user_devices' 
    AND schemaname = 'public';
    
    RAISE NOTICE 'Found % policies on user_devices table', policy_count;
END $$;

-- 2. Create user_devices table only if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_devices' AND table_schema = 'public') THEN
        CREATE TABLE public.user_devices (
            id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            device_id VARCHAR(255) UNIQUE,
            device_name VARCHAR(255),
            device_type VARCHAR(50),
            platform VARCHAR(50),
            browser VARCHAR(100),
            os_version VARCHAR(100),
            push_token VARCHAR(500),
            push_token_type VARCHAR(50) DEFAULT 'fcm',
            is_active BOOLEAN DEFAULT TRUE,
            is_current BOOLEAN DEFAULT FALSE,
            trusted BOOLEAN DEFAULT FALSE,
            last_active_at TIMESTAMPTZ DEFAULT NOW(),
            created_at TIMESTAMPTZ DEFAULT NOW(),
            ip_address INET,
            user_agent TEXT
        );
        RAISE NOTICE 'user_devices table created';
    ELSE
        RAISE NOTICE 'user_devices table already exists, skipping creation';
    END IF;
END $$;

-- 3. Create indexes only if they don't exist
CREATE INDEX IF NOT EXISTS idx_user_devices_user_id ON public.user_devices(user_id);
CREATE INDEX IF NOT EXISTS idx_user_devices_device_id ON public.user_devices(device_id);
CREATE INDEX IF NOT EXISTS idx_user_devices_push_token ON public.user_devices(push_token);

-- 4. Enable RLS only if not already enabled
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_tables 
        WHERE tablename = 'user_devices' 
        AND rowsecurity = true
    ) THEN
        ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;
        RAISE NOTICE 'RLS enabled on user_devices';
    ELSE
        RAISE NOTICE 'RLS already enabled on user_devices';
    END IF;
END $$;

-- 5. Handle policies more carefully - remove all existing policies first
DO $$
DECLARE
    policy_record RECORD;
BEGIN
    -- Drop all existing policies on user_devices
    FOR policy_record IN 
        SELECT policyname 
        FROM pg_policies 
        WHERE tablename = 'user_devices' 
        AND schemaname = 'public'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.user_devices', policy_record.policyname);
        RAISE NOTICE 'Dropped policy: %', policy_record.policyname;
    END LOOP;
    
    -- Create new policies
    CREATE POLICY "Users can view own devices" ON public.user_devices
        FOR SELECT USING (auth.uid() = user_id);
    
    CREATE POLICY "Users can manage own devices" ON public.user_devices
        FOR ALL USING (auth.uid() = user_id);
    
    RAISE NOTICE 'Created new policies';
END $$;

-- 6. Update trigger function to use correct field names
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

-- 7. Update existing users who might have null fields
UPDATE public.users 
SET 
    name = COALESCE(name, split_part(email, '@', 1)),
    username = COALESCE(username, split_part(email, '@', 1))
WHERE name IS NULL OR username IS NULL;

-- 8. Handle trigger safely
DROP TRIGGER IF EXISTS update_user_devices_updated_at ON public.user_devices;
CREATE TRIGGER update_user_devices_updated_at BEFORE UPDATE ON public.user_devices
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 9. Final verification
SELECT 'Migration completed successfully!' as status;

-- 10. Show final state
SELECT 
    column_name, 
    data_type, 
    is_nullable
FROM information_schema.columns 
WHERE table_name = 'user_devices' 
    AND table_schema = 'public'
ORDER BY ordinal_position;
