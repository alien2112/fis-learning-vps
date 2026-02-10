-- Fix for user_devices missing updated_at column causing trigger failure
-- This error occurs because the trigger 'update_settings_updated_at' attempts to set NEW.updated_at,
-- but the table user_devices might have been created (in an older migration) without this column.

DO $$
BEGIN
    -- Fix user_devices
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'user_devices'
        AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE user_devices ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
    END IF;

    -- Fix user_settings (just in case)
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'user_settings'
        AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE user_settings ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
    END IF;

    -- Fix user_privacy_consent (just in case)
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'user_privacy_consent'
        AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE user_privacy_consent ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
    END IF;
END $$;
