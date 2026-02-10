-- ================================================================
-- SIMPLE AVATAR BUCKET VERIFICATION
-- Run this in your Supabase SQL Editor
-- ================================================================

-- 1. Check if avatars bucket exists
SELECT * FROM storage.buckets WHERE name = 'avatars';

-- 2. Check existing policies (simplified)
SELECT policyname, cmd FROM pg_policies 
WHERE tablename = 'objects' AND schemaname = 'storage'
ORDER BY policyname;

-- 3. List all files in avatars bucket (using Supabase API)
SELECT 
    name,
    bucket_id,
    created_at,
    metadata
FROM storage.objects 
WHERE bucket_id = 'avatars'
ORDER BY created_at DESC
LIMIT 10;

-- 4. Check for user-specific files
SELECT 
    name,
    bucket_id,
    created_at
FROM storage.objects 
WHERE bucket_id = 'avatars' 
AND name LIKE '394699a6-8230-4cb5-b86c-8f8f0fd7c761/%'
ORDER BY created_at DESC;

-- 5. Check RLS status
SELECT 
    tablename,
    rowsecurity 
FROM pg_tables 
WHERE tablename = 'objects' AND schemaname = 'storage';

-- ================================================================
-- EXPECTED RESULTS:
-- 1. One row showing 'avatars' bucket with public = true
-- 2. Multiple policies for storage.objects (including avatar-related ones)
-- 3. Any uploaded avatar files
-- 4. rowsecurity = true for storage.objects
-- ================================================================
