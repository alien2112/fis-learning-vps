-- =====================================================
-- Check Avatar Upload Flow
-- Description: Verify the complete avatar upload and profile flow
-- Created: 2026-02-08
-- =====================================================

-- 1. Check if avatars bucket exists and is properly configured
SELECT 'Avatar Bucket Check' as test_step,
       CASE 
         WHEN EXISTS (SELECT 1 FROM storage.buckets WHERE name = 'avatars') THEN '✅ Bucket exists'
         ELSE '❌ Bucket missing - run initialize_avatar_bucket.sql'
       END as status;

-- Show bucket details
SELECT 
  name,
  public,
  file_size_limit,
  allowed_mime_types
FROM storage.buckets 
WHERE name = 'avatars';

-- 2. Check RLS policies for avatars
SELECT 'RLS Policies Check' as test_step,
       COUNT(*) as policy_count,
       STRING_AGG(policyname, ', ' ORDER BY policyname) as policies
FROM pg_policies 
WHERE tablename = 'objects' AND (policyname LIKE '%avatar%' OR policyname LIKE '%Avatar%');

-- 3. Check for any existing avatar files
SELECT 'Existing Avatar Files' as test_step,
       COUNT(*) as file_count,
       STRING_AGG(name, ', ' ORDER BY name) as files
FROM storage.objects 
WHERE bucket_id = 'avatars';

-- 4. Check users with avatar URLs
SELECT 'Users with Avatar URLs' as test_step,
       COUNT(*) as user_count,
       STRING_AGG(name, ', ' ORDER BY name) as users_with_avatars
FROM users 
WHERE avatar_url IS NOT NULL;

-- Show detailed user avatar info
SELECT 
  id,
  name,
  email,
  avatar_url,
  CASE 
    WHEN avatar_url IS NOT NULL AND avatar_url LIKE '%/avatars/%' THEN '✅ Correct format'
    WHEN avatar_url IS NOT NULL THEN '⚠️ Wrong format'
    ELSE '❌ No avatar'
  END as avatar_status,
  updated_at
FROM users 
WHERE avatar_url IS NOT NULL
ORDER BY updated_at DESC
LIMIT 5;

-- 5. Test expected avatar URL format for a sample user (replace with actual user ID)
/*
SELECT 'Expected URL Format' as test_step,
       'https://yjhjtaxetxnwjktboapz.supabase.co/storage/v1/object/public/avatars/USER_ID/avatar.png' as example_format;
*/

-- 6. Check if storage service can access the bucket (this would be tested in the application)
SELECT 'Storage Service Access' as test_step,
       'Test via POST /api/v1/profile/avatar endpoint' as how_to_test;
