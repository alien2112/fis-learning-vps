-- ================================================================
-- VERIFY AVATAR BUCKET SETUP
-- Run this in your Supabase SQL Editor to check everything
-- ================================================================

-- 1. Check if avatars bucket exists
SELECT 
    name,
    public,
    file_size_limit,
    allowed_mime_types,
    created_at
FROM storage.buckets 
WHERE name = 'avatars';

-- 2. Check existing policies for storage.objects
SELECT 
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies 
WHERE tablename = 'objects' 
AND (policyname LIKE '%avatar%' OR policyname LIKE '%Avatar%')
ORDER BY policyname;

-- 3. Check if there are any files in the avatars bucket
SELECT 
    id,
    name,
    bucket_id,
    owner,
    created_at,
    updated_at,
    last_accessed_at,
    metadata,
    (metadata->>'size')::bigint as file_size
FROM storage.objects 
WHERE bucket_id = 'avatars'
ORDER BY created_at DESC;

-- 4. Test RLS is enabled on storage.objects
SELECT 
    tablename,
    rowsecurity,
    forcerlspolicy
FROM pg_tables 
WHERE tablename = 'objects' AND schemaname = 'storage';

-- 5. Check if RLS policies are working correctly
-- This should return the policies that would apply to a SELECT query
SELECT 
    policyname,
    permissive,
    roles,
    cmd,
    qual
FROM pg_policies 
WHERE tablename = 'objects' 
AND schemaname = 'storage'
AND cmd = 'SELECT'
AND (qual IS NULL OR qual LIKE '%avatars%');

-- 6. Verify bucket permissions
-- This checks if the bucket has the right configuration
SELECT 
    name as bucket_name,
    public as is_public,
    file_size_limit,
    created_at
FROM storage.buckets 
WHERE name = 'avatars';

-- ================================================================
-- TROUBLESHOOTING QUERIES
-- ================================================================

-- If you're still getting 400 errors, check these:

-- Check if the specific user folder exists
SELECT 
    name,
    bucket_id,
    created_at
FROM storage.objects 
WHERE bucket_id = 'avatars' 
AND name LIKE '394699a6-8230-4cb5-b86c-8f8f0fd7c761/%';

-- Check all objects for this user
SELECT 
    name,
    bucket_id,
    (metadata->>'size')::bigint as file_size,
    created_at,
    metadata
FROM storage.objects 
WHERE bucket_id = 'avatars' 
AND (name LIKE '394699a6-8230-4cb5-b86c-8f8f0fd7c761/%' 
     OR name LIKE '394699a6-8230-4cb5-b86c-8f8f0fd7c761%');

-- ================================================================
-- FIXES IF NEEDED
-- ================================================================

-- If bucket doesn't exist, uncomment and run:
-- INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types, owner)
-- VALUES (gen_random_uuid(), 'avatars', true, 5242880, ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'], 'authenticated');

-- If policies don't exist or are wrong, uncomment and run:
-- DROP POLICY IF EXISTS "Public Avatar Access" ON storage.objects;
-- DROP POLICY IF EXISTS "Allow public read access to avatars" ON storage.objects;
-- DROP POLICY IF EXISTS "Allow authenticated users to upload avatars" ON storage.objects;
-- DROP POLICY IF EXISTS "Allow authenticated users to update avatars" ON storage.objects;
-- DROP POLICY IF EXISTS "Allow authenticated users to delete avatars" ON storage.objects;

-- CREATE POLICY "Public Avatar Access" ON storage.objects
-- FOR SELECT USING (bucket_id = 'avatars');

-- CREATE POLICY "Authenticated Avatar Upload" ON storage.objects
-- FOR INSERT WITH CHECK (bucket_id = 'avatars' AND auth.role() != 'anon');

-- CREATE POLICY "Authenticated Avatar Update" ON storage.objects
-- FOR UPDATE USING (bucket_id = 'avatars' AND auth.role() != 'anon');

-- CREATE POLICY "Authenticated Avatar Delete" ON storage.objects
-- FOR DELETE USING (bucket_id = 'avatars' AND auth.role() != 'anon');

-- ================================================================
-- EXPECTED RESULTS
-- ================================================================

-- You should see:
-- 1. One row for the 'avatars' bucket with public = true
-- 2. Several policies for the 'objects' table related to avatars
-- 3. Any uploaded avatar files in the bucket
-- 4. RLS enabled on storage.objects table
