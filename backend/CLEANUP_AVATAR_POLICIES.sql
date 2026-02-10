-- ================================================================
-- CLEANUP DUPLICATE AVATAR POLICIES
-- Run this to remove conflicting duplicate policies
-- ================================================================

-- First, let's see the current policies with details
SELECT 
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies 
WHERE tablename = 'objects' 
AND schemaname = 'storage'
AND (policyname LIKE '%avatar%' OR policyname LIKE '%Avatar%')
ORDER BY policyname;

-- ================================================================
-- CLEANUP: Remove duplicate policies
-- ================================================================

-- Remove duplicate public access policies
DROP POLICY IF EXISTS "Allow public read access to avatars" ON storage.objects;
DROP POLICY IF EXISTS "Avatars are publicly viewable" ON storage.objects;
DROP POLICY IF EXISTS "Public Avatar Access" ON storage.objects;

-- Remove duplicate upload policies  
DROP POLICY IF EXISTS "Allow users to upload their own avatars" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Avatar Upload" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload their own avatar" ON storage.objects;

-- Remove duplicate update policies
DROP POLICY IF EXISTS "Allow users to update their own avatars" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Avatar Update" ON storage.objects;

-- Remove duplicate delete policies
DROP POLICY IF EXISTS "Allow users to delete their own avatars" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Avatar Delete" ON storage.objects;

-- Remove other potentially conflicting avatar policies
DROP POLICY IF EXISTS "Users can view their own avatar" ON storage.objects;

-- ================================================================
-- CREATE CLEAN, SIMPLE POLICIES
-- ================================================================

-- Simple public read policy
CREATE POLICY "Avatar Public Read" ON storage.objects
FOR SELECT USING (bucket_id = 'avatars');

-- Simple authenticated upload policy
CREATE POLICY "Avatar Authenticated Upload" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'avatars' AND 
  auth.role() != 'anon'
);

-- Simple authenticated update policy
CREATE POLICY "Avatar Authenticated Update" ON storage.objects
FOR UPDATE USING (
  bucket_id = 'avatars' AND 
  auth.role() != 'anon'
);

-- Simple authenticated delete policy
CREATE POLICY "Avatar Authenticated Delete" ON storage.objects
FOR DELETE USING (
  bucket_id = 'avatars' AND 
  auth.role() != 'anon'
);

-- ================================================================
-- VERIFICATION
-- ================================================================

-- Check final policies
SELECT 
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies 
WHERE tablename = 'objects' 
AND schemaname = 'storage'
AND policyname LIKE 'Avatar %'
ORDER BY policyname;

-- ================================================================
-- EXPECTED RESULT:
-- Should show exactly 4 clean policies:
-- 1. Avatar Public Read (SELECT)
-- 2. Avatar Authenticated Upload (INSERT)
-- 3. Avatar Authenticated Update (UPDATE)  
-- 4. Avatar Authenticated Delete (DELETE)
-- ================================================================
