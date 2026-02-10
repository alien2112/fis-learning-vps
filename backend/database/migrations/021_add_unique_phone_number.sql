-- Migration: Add unique constraint to phone_number in users table
-- This ensures each phone number can only be registered once
-- Created: 2026-01-17

-- Step 0: Ensure phone_number column exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'phone_number'
  ) THEN
    ALTER TABLE users ADD COLUMN phone_number VARCHAR(20);
  END IF;
END$$;

-- Step 1: Clean up any duplicate phone numbers (if any exist)
-- Keep the oldest account for each phone number, set others to NULL
WITH duplicates AS (
  SELECT
    id,
    phone_number,
    ROW_NUMBER() OVER (PARTITION BY phone_number ORDER BY created_at ASC) as rn
  FROM users
  WHERE phone_number IS NOT NULL
)
UPDATE users
SET phone_number = NULL
WHERE id IN (
  SELECT id FROM duplicates WHERE rn > 1
);

-- Step 2: Add unique constraint to phone_number column
-- This prevents future duplicate phone numbers
-- Step 2: Add unique constraint to phone_number column (if not exists)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'users_phone_number_unique'
    AND table_name = 'users'
  ) THEN
    ALTER TABLE users
    ADD CONSTRAINT users_phone_number_unique UNIQUE (phone_number);
  END IF;
END$$;

-- Step 3: Create index for faster phone number lookups (if not exists)
CREATE INDEX IF NOT EXISTS idx_users_phone_number ON users(phone_number) WHERE phone_number IS NOT NULL;

-- Note: The unique constraint allows multiple NULL values (PostgreSQL behavior)
-- So users without phone numbers won't be affected

-- Rollback instructions:
-- To remove the unique constraint:
-- ALTER TABLE users DROP CONSTRAINT users_phone_number_unique;
-- DROP INDEX IF EXISTS idx_users_phone_number;
