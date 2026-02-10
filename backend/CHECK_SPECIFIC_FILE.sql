-- ================================================================
-- CHECK SPECIFIC AVATAR FILE EXISTENCE
-- ================================================================

-- 1. Check if the exact file exists
SELECT 
    name,
    bucket_id,
    created_at,
    metadata
FROM storage.objects 
WHERE bucket_id = 'avatars' 
AND name = '394699a6-8230-4cb5-b86c-8f8f0fd7c761/avatar';

-- 2. Check all files for this user (any filename)
SELECT 
    name,
    bucket_id,
    created_at,
    metadata
FROM storage.objects 
WHERE bucket_id = 'avatars' 
AND name LIKE '394699a6-8230-4cb5-b86c-8f8f0fd7c761/%'
ORDER BY created_at DESC;

-- 3. Check if any files exist in avatars bucket at all
SELECT 
    name,
    bucket_id,
    created_at
FROM storage.objects 
WHERE bucket_id = 'avatars'
ORDER BY created_at DESC
LIMIT 5;

-- 4. Check current policies (after cleanup)
SELECT 
    policyname,
    permissive,
    roles,
    cmd
FROM pg_policies 
WHERE tablename = 'objects' 
AND schemaname = 'storage'
AND (policyname LIKE '%avatar%' OR policyname LIKE '%Avatar%')
ORDER BY policyname;

-- ================================================================
-- EXPECTED RESULTS:
-- 1. Should show the specific file if it exists
-- 2. Should show any files for this user
-- 3. Should show any files in the bucket
-- 4. Should show clean policies (no duplicates)
-- ================================================================
