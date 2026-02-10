-- =====================================================
-- Test Avatar Profile Response
-- Description: Test script to verify avatar URLs in profile response
-- Created: 2026-02-08
-- =====================================================

-- First, let's check if the avatars bucket exists and has any files
SELECT 
  name,
  public,
  file_size_limit,
  created_at
FROM storage.buckets 
WHERE name = 'avatars';

-- Check if any avatar files exist
SELECT 
  name,
  bucket_id,
  created_at,
  updated_at,
  metadata
FROM storage.objects 
WHERE bucket_id = 'avatars'
ORDER BY created_at DESC
LIMIT 10;

-- Test a specific user's avatar (replace with actual user ID)
-- Uncomment and replace USER_ID with an actual UUID from your users table
/*
SELECT 
  id,
  name,
  email,
  avatar_url,
  updated_at
FROM users 
WHERE id = 'YOUR_USER_ID_HERE';
*/

-- Check users with avatar URLs
SELECT 
  id,
  name,
  email,
  avatar_url,
  CASE 
    WHEN avatar_url IS NOT NULL AND avatar_url LIKE '%/avatars/%' THEN 'Correct format'
    WHEN avatar_url IS NOT NULL THEN 'Incorrect format'
    ELSE 'No avatar'
  END as avatar_status
FROM users 
WHERE avatar_url IS NOT NULL
ORDER BY updated_at DESC
LIMIT 5;

-- Sample avatar URL format should be:
-- https://[PROJECT_REF].supabase.co/storage/v1/object/public/avatars/[USER_ID]/avatar[EXTENSION]
