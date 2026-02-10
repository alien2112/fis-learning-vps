-- =====================================================
-- Complete Avatar Upload System Check
-- Description: Check all components needed for avatar upload
-- Created: 2026-02-08
-- =====================================================

-- 1. Check if avatars bucket exists
SELECT '=== AVATAR BUCKET CHECK ===' as check_step;
SELECT 
  name,
  public,
  file_size_limit,
  allowed_mime_types,
  created_at
FROM storage.buckets 
WHERE name = 'avatars';

-- 2. Check RLS policies on storage.objects
SELECT '=== RLS POLICIES CHECK ===' as check_step;
SELECT 
  policyname,
  permissive,
  roles,
  cmd,
  qual
FROM pg_policies 
WHERE tablename = 'objects' 
ORDER BY policyname;

-- 3. Check for any existing avatar files
SELECT '=== AVATAR FILES CHECK ===' as check_step;
SELECT 
  name,
  bucket_id,
  created_at,
  updated_at,
  metadata
FROM storage.objects 
WHERE bucket_id = 'avatars'
ORDER BY created_at DESC;

-- 4. Check users table for avatar URLs
SELECT '=== USERS AVATAR URL CHECK ===' as check_step;
SELECT 
  COUNT(*) as total_users,
  COUNT(*) FILTER (WHERE avatar_url IS NOT NULL) as users_with_avatar,
  COUNT(*) FILTER (WHERE avatar_url LIKE '%/avatars/%') as users_with_correct_format
FROM users;

-- 5. Show detailed user avatar info
SELECT '=== USER AVATAR DETAILS ===' as check_step;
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

-- 6. Check if bucket is public
SELECT '=== BUCKET ACCESS CHECK ===' as check_step;
SELECT 
  name,
  public,
  CASE 
    WHEN public = true THEN '✅ Public - URLs should work'
    ELSE '❌ Private - URLs need signed URLs'
  END as access_type
FROM storage.buckets 
WHERE name = 'avatars';

-- 7. Check storage configuration
SELECT '=== STORAGE CONFIGURATION CHECK ===' as check_step;
SELECT 
  'Expected bucket name: avatars' as expected,
  'Expected public: true' as expected_public,
  'Expected file_size_limit: 5242880 (5MB)' as expected_limit,
  'Expected MIME types: image/*' as expected_mime;

-- 8. Check for any storage-related errors in recent logs (this would need to be checked in server logs)
SELECT '=== RECENT ACTIVITY CHECK ===' as check_step;
SELECT 
  'Check server console for upload errors' as action_required,
  'Look for 🐛 debug messages' as what_to_look_for;
