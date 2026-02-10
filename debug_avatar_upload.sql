-- =====================================================
-- Debug Avatar Upload Issues
-- Description: Comprehensive check of avatar bucket setup and policies
-- Created: 2026-02-08
-- =====================================================

-- 1. Check if avatars bucket exists
SELECT 'Bucket Check' as test, 
       CASE 
         WHEN EXISTS (SELECT 1 FROM storage.buckets WHERE name = 'avatars') THEN '✅ Bucket exists'
         ELSE '❌ Bucket missing'
       END as status;

-- Show bucket details if it exists
SELECT 
  name,
  public,
  file_size_limit,
  allowed_mime_types,
  created_at
FROM storage.buckets 
WHERE name = 'avatars';

-- 2. Check RLS policies on storage.objects
SELECT 'RLS Policies Check' as test,
       COUNT(*) as policy_count,
       STRING_AGG(policyname, ', ') as policies
FROM pg_policies 
WHERE tablename = 'objects' AND policyname LIKE '%avatar%';

-- Show all storage policies
SELECT 
  policyname,
  permissive,
  roles,
  cmd,
  LEFT(qual::text, 100) as condition_preview
FROM pg_policies 
WHERE tablename = 'objects' 
ORDER BY policyname;

-- 3. Check if any files exist in avatars bucket
SELECT 'Files in Bucket Check' as test,
       COUNT(*) as file_count
FROM storage.objects 
WHERE bucket_id = 'avatars';

-- Show existing avatar files if any
SELECT 
  name,
  bucket_id,
  created_at,
  updated_at,
  metadata
FROM storage.objects 
WHERE bucket_id = 'avatars'
ORDER BY created_at DESC;

-- 4. Test user permissions (replace with actual user ID)
-- Uncomment and replace with a real user UUID to test
/*
SELECT 'User Permission Test' as test,
       auth.uid() as current_user_id,
       CASE 
         WHEN EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'avatars' LIMIT 1) THEN 'Can read bucket'
         ELSE 'Cannot read bucket'
       END as read_permission;
*/

-- 5. Check storage service configuration
SELECT 'Configuration Check' as test,
       'Ensure STORAGE_BUCKET_NAME and AVATAR_BUCKET_NAME are set in .env' as reminder;

-- 6. Verify avatar URL format for a test user
-- Replace with actual user ID to test URL generation
/*
SELECT 'URL Format Test' as test,
       'https://[PROJECT_REF].supabase.co/storage/v1/object/public/avatars/[USER_ID]/avatar.png' as expected_format;
*/
