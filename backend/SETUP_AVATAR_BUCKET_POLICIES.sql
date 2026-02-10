-- ================================================================
-- SETUP AVATAR BUCKET POLICIES FOR PUBLIC ACCESS
-- Run this in your Supabase SQL Editor
-- ================================================================

-- 1. Create policy for public read access to avatars bucket
-- This allows anyone to view avatar images
CREATE POLICY "Allow public read access to avatars" ON storage.objects
FOR SELECT USING (
  bucket_id = 'avatars'
);

-- 2. Create policy for authenticated users to upload their own avatars
-- This allows users to upload files to their own user folder only
CREATE POLICY "Allow users to upload their own avatars" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'avatars' AND 
  auth.uid()::text = (storage.foldername(name))[1]
);

-- 3. Create policy for authenticated users to update their own avatars
-- This allows users to update files in their own user folder only
CREATE POLICY "Allow users to update their own avatars" ON storage.objects
FOR UPDATE USING (
  bucket_id = 'avatars' AND 
  auth.uid()::text = (storage.foldername(name))[1]
);

-- 4. Create policy for authenticated users to delete their own avatars
-- This allows users to delete files in their own user folder only
CREATE POLICY "Allow users to delete their own avatars" ON storage.objects
FOR DELETE USING (
  bucket_id = 'avatars' AND 
  auth.uid()::text = (storage.foldername(name))[1]
);

-- ================================================================
-- ALTERNATIVE: If the above doesn't work, try these simpler policies
-- ================================================================

-- Drop existing policies if they exist (uncomment if needed)
-- DROP POLICY IF EXISTS "Allow public read access to avatars" ON storage.objects;
-- DROP POLICY IF EXISTS "Allow users to upload their own avatars" ON storage.objects;
-- DROP POLICY IF EXISTS "Allow users to update their own avatars" ON storage.objects;
-- DROP POLICY IF EXISTS "Allow users to delete their own avatars" ON storage.objects;

-- Simple public read policy
CREATE POLICY "Public Avatar Access" ON storage.objects
FOR SELECT USING (bucket_id = 'avatars');

-- Simple upload policy for authenticated users
CREATE POLICY "Authenticated Avatar Upload" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'avatars' AND 
  auth.role() != 'anon'
);

-- Simple update policy for authenticated users
CREATE POLICY "Authenticated Avatar Update" ON storage.objects
FOR UPDATE USING (
  bucket_id = 'avatars' AND 
  auth.role() != 'anon'
);

-- Simple delete policy for authenticated users
CREATE POLICY "Authenticated Avatar Delete" ON storage.objects
FOR DELETE USING (
  bucket_id = 'avatars' AND 
  auth.role() != 'anon'
);

-- ================================================================
-- VERIFICATION QUERIES
-- ================================================================

-- Check if policies were created successfully
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies 
WHERE tablename = 'objects' AND policyname LIKE '%avatar%';

-- Check bucket exists
SELECT * FROM storage.buckets WHERE name = 'avatars';

-- Check existing files in avatars bucket
SELECT * FROM storage.objects WHERE bucket_id = 'avatars';
