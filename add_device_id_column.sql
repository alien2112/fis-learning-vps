-- Add missing device_id column to user_devices table
-- Migration to fix device registration issues

ALTER TABLE user_devices 
ADD COLUMN IF NOT EXISTS device_id VARCHAR(255);

-- Update existing records to have a default device_id if they don't have one
UPDATE user_devices 
SET device_id = 'device-' || id::text 
WHERE device_id IS NULL;

-- Make the column NOT NULL after updating existing records
ALTER TABLE user_devices 
ALTER COLUMN device_id SET NOT NULL;

-- Add unique constraint for user_id + device_id (check if it doesn't exist first)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'unique_user_device' 
        AND table_name = 'user_devices'
    ) THEN
        ALTER TABLE user_devices 
        ADD CONSTRAINT unique_user_device UNIQUE (user_id, device_id);
    END IF;
END $$;

-- Add index for better performance
CREATE INDEX IF NOT EXISTS idx_user_devices_device_id 
ON user_devices(device_id);
