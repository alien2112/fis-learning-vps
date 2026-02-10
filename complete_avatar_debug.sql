-- =====================================================
-- Complete Avatar Upload Debug
-- Description: Check every step of the avatar upload process
-- Created: 2026-02-08
-- =====================================================

-- 1. Check if avatars bucket exists
SELECT '=== BUCKET CHECK ===' as debug_step;
SELECT 
  name,
  public,
  file_size_limit,
  allowed_mime_types,
  created_at
FROM storage.buckets 
WHERE name = 'avatars';

-- 2. Check RLS policies on storage.objects
SELECT '=== RLS POLICIES CHECK ===' as debug_step;
SELECT 
  policyname,
  permissive,
  roles,
  cmd,
  qual
FROM pg_policies 
WHERE tablename = 'objects' 
ORDER BY policyname;

-- 3. Check if any files exist in avatars bucket
SELECT '=== FILES IN BUCKET CHECK ===' as debug_step;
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
SELECT '=== USERS AVATAR URL CHECK ===' as debug_step;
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
ORDER BY updated_at DESC
LIMIT 10;

-- 5. Test storage access (simulate what the app does)
SELECT '=== STORAGE ACCESS TEST ===' as debug_step;
-- This would be tested in the application, but let's check bucket permissions

-- 6. Check for any recent errors in logs (this would require server logs)
SELECT '=== RECENT ACTIVITY CHECK ===' as debug_step;
SELECT 
  'Check server console for upload errors' as action_required,
  'Look for 📤 or ❌ messages' as what_to_look_for;

-- 7. Verify expected URL format
SELECT '=== URL FORMAT VERIFICATION ===' as debug_step;
SELECT 
  'Expected format:' as info,
  'https://yjhjtaxetxnwjktboapz.supabase.co/storage/v1/object/public/avatars/[USER_ID]/avatar[EXT]' as expected_url;

-- 8. Check if bucket is public
SELECT '=== BUCKET PUBLIC ACCESS CHECK ===' as debug_step;
SELECT 
  name,
  public,
  CASE 
    WHEN public = true THEN '✅ Public - URLs should work'
    ELSE '❌ Private - URLs need signed URLs'
  END as access_type
FROM storage.buckets 
WHERE name = 'avatars';
