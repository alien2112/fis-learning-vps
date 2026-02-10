-- =====================================================
-- Fix avatar_url field length issue
-- Description: Increase avatar_url from VARCHAR(500) to TEXT to handle long image URLs
-- Created: 2026-02-08
-- =====================================================

-- Alter the avatar_url column to use TEXT instead of VARCHAR(500)
-- This will allow for much longer URLs that can occur with cloud storage services
ALTER TABLE public.users 
ALTER COLUMN avatar_url TYPE TEXT;

-- Add a constraint to ensure the field is still optional (can be NULL)
-- No additional constraint needed as TEXT allows NULL values by default

-- Update the updated_at timestamp for all records to reflect the schema change
UPDATE public.users 
SET updated_at = NOW() 
WHERE 1=1;

COMMENT ON COLUMN public.users.avatar_url IS 'URL to user avatar image (can be long URL from cloud storage)';
