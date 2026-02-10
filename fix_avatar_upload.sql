-- =====================================================
-- FIX AVATAR UPLOAD ISSUES
-- Run this in Supabase SQL Editor to fix avatar uploads
-- =====================================================

-- 1. Check if avatars bucket exists, create if not
DO $$
DECLARE
    bucket_exists BOOLEAN := FALSE;
BEGIN
    -- Check if bucket already exists
    SELECT EXISTS (
        SELECT 1 FROM storage.buckets 
        WHERE name = 'avatars'
    ) INTO bucket_exists;
    
    IF bucket_exists THEN
        RAISE NOTICE 'Avatars bucket already exists';
    ELSE
        -- Create the avatars bucket
        INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
        VALUES (
            gen_random_uuid(),
            'avatars',
            true, -- Public access
            5242880, -- 5MB limit
            ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
        );
        
        RAISE NOTICE 'Avatars bucket created successfully';
    END IF;
END $$;

-- 2. Enable RLS on storage.objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- 3. Drop all existing avatar policies to start fresh
DROP POLICY IF EXISTS "Allow public read access to avatars" ON storage.objects;
DROP POLICY IF EXISTS "Allow users to upload their own avatars" ON storage.objects;
DROP POLICY IF EXISTS "Allow users to update their own avatars" ON storage.objects;
DROP POLICY IF EXISTS "Allow users to delete their own avatars" ON storage.objects;
DROP POLICY IF EXISTS "Public Avatar Access" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload their own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Users can view their own avatar" ON storage.objects;

-- 4. Create simple, reliable policies

-- Public read access - anyone can view avatars
CREATE POLICY "Public Avatar Read" ON storage.objects
FOR SELECT USING (bucket_id = 'avatars');

-- Authenticated users can upload avatars (to any folder)
CREATE POLICY "Authenticated Avatar Upload" ON storage.objects
FOR INSERT WITH CHECK (
    bucket_id = 'avatars' AND 
    auth.role() = 'authenticated'
);

-- Authenticated users can update avatars (any file in bucket)
CREATE POLICY "Authenticated Avatar Update" ON storage.objects
FOR UPDATE USING (
    bucket_id = 'avatars' AND 
    auth.role() = 'authenticated'
);

-- Authenticated users can delete avatars (any file in bucket)
CREATE POLICY "Authenticated Avatar Delete" ON storage.objects
FOR DELETE USING (
    bucket_id = 'avatars' AND 
    auth.role() = 'authenticated'
);

-- 5. Grant necessary permissions
GRANT USAGE ON SCHEMA storage TO authenticated;
GRANT ALL ON storage.buckets TO authenticated;
GRANT ALL ON storage.objects TO authenticated;

-- 6. Grant service role permissions for admin operations
GRANT USAGE ON SCHEMA storage TO service_role;
GRANT ALL ON storage.buckets TO service_role;
GRANT ALL ON storage.objects TO service_role;

-- 7. Test the setup
DO $$
BEGIN
    -- Check if bucket exists
    IF EXISTS (SELECT 1 FROM storage.buckets WHERE name = 'avatars') THEN
        RAISE NOTICE '✅ Avatars bucket exists';
    ELSE
        RAISE NOTICE '❌ Avatars bucket missing';
    END IF;
    
    -- Check policies
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Public Avatar Read') THEN
        RAISE NOTICE '✅ Public read policy exists';
    ELSE
        RAISE NOTICE '❌ Public read policy missing';
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Authenticated Avatar Upload') THEN
        RAISE NOTICE '✅ Upload policy exists';
    ELSE
        RAISE NOTICE '❌ Upload policy missing';
    END IF;
    
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Error checking setup: %', SQLERRM;
END $$;

-- 8. Show current policies for debugging
SELECT 
    policyname,
    permissive,
    roles,
    cmd,
    CASE 
        WHEN qual IS NOT NULL THEN 'WITH CHECK: ' || qual
        ELSE 'USING: ' || qual
    END as condition
FROM pg_policies 
WHERE tablename = 'objects' 
    AND (policyname LIKE '%avatar%' OR policyname LIKE '%Avatar%')
ORDER BY policyname;

SELECT 'Avatar upload fix completed! Test the upload again.' as status;
