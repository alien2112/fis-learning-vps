-- =====================================================
-- Fix Schema Cache Issues
-- Run this in Supabase SQL Editor if you get schema cache errors
-- =====================================================

-- Check users table structure
SELECT 'users' as table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'users' AND table_schema = 'public'
ORDER BY ordinal_position;

-- Check user_devices table structure  
SELECT 'user_devices' as table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'user_devices' AND table_schema = 'public'
ORDER BY ordinal_position;

-- Fix users table if needed
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'users' 
        AND table_schema = 'public' 
        AND column_name = 'full_name'
    ) THEN
        ALTER TABLE users ADD COLUMN full_name VARCHAR(255);
        RAISE NOTICE 'Added full_name column to users table';
    END IF;
END $$;

-- Fix user_devices table if needed
DO $$
BEGIN
    -- Add missing columns if they don't exist
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'user_devices' 
        AND table_schema = 'public' 
        AND column_name = 'device_id'
    ) THEN
        ALTER TABLE user_devices ADD COLUMN device_id VARCHAR(255);
        RAISE NOTICE 'Added device_id column to user_devices table';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'user_devices' 
        AND table_schema = 'public' 
        AND column_name = 'device_name'
    ) THEN
        ALTER TABLE user_devices ADD COLUMN device_name VARCHAR(100);
        RAISE NOTICE 'Added device_name column to user_devices table';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'user_devices' 
        AND table_schema = 'public' 
        AND column_name = 'device_type'
    ) THEN
        ALTER TABLE user_devices ADD COLUMN device_type VARCHAR(50);
        RAISE NOTICE 'Added device_type column to user_devices table';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'user_devices' 
        AND table_schema = 'public' 
        AND column_name = 'platform'
    ) THEN
        ALTER TABLE user_devices ADD COLUMN platform VARCHAR(50);
        RAISE NOTICE 'Added platform column to user_devices table';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'user_devices' 
        AND table_schema = 'public' 
        AND column_name = 'browser'
    ) THEN
        ALTER TABLE user_devices ADD COLUMN browser VARCHAR(50);
        RAISE NOTICE 'Added browser column to user_devices table';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'user_devices' 
        AND table_schema = 'public' 
        AND column_name = 'os_version'
    ) THEN
        ALTER TABLE user_devices ADD COLUMN os_version VARCHAR(50);
        RAISE NOTICE 'Added os_version column to user_devices table';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'user_devices' 
        AND table_schema = 'public' 
        AND column_name = 'app_version'
    ) THEN
        ALTER TABLE user_devices ADD COLUMN app_version VARCHAR(20);
        RAISE NOTICE 'Added app_version column to user_devices table';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'user_devices' 
        AND table_schema = 'public' 
        AND column_name = 'push_token'
    ) THEN
        ALTER TABLE user_devices ADD COLUMN push_token TEXT;
        RAISE NOTICE 'Added push_token column to user_devices table';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'user_devices' 
        AND table_schema = 'public' 
        AND column_name = 'push_token_type'
    ) THEN
        ALTER TABLE user_devices ADD COLUMN push_token_type VARCHAR(20);
        RAISE NOTICE 'Added push_token_type column to user_devices table';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'user_devices' 
        AND table_schema = 'public' 
        AND column_name = 'ip_address'
    ) THEN
        ALTER TABLE user_devices ADD COLUMN ip_address INET;
        RAISE NOTICE 'Added ip_address column to user_devices table';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'user_devices' 
        AND table_schema = 'public' 
        AND column_name = 'user_agent'
    ) THEN
        ALTER TABLE user_devices ADD COLUMN user_agent TEXT;
        RAISE NOTICE 'Added user_agent column to user_devices table';
    END IF;
END $$;

-- Update existing records to have default device_id if they don't have one
UPDATE user_devices 
SET device_id = 'device-' || id::text 
WHERE device_id IS NULL;

-- Make device_id NOT NULL after updating existing records
ALTER TABLE user_devices 
ALTER COLUMN device_id SET NOT NULL;

-- Refresh schema cache
NOTIFY pgrst, 'reload schema';

-- Verify final table structures
SELECT 'users_final' as table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'users' AND table_schema = 'public'
ORDER BY ordinal_position;

SELECT 'user_devices_final' as table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'user_devices' AND table_schema = 'public'
ORDER BY ordinal_position;
