-- =====================================================
-- SIMPLE AVATAR FIX - Works with limited permissions
-- Run this in Supabase SQL Editor
-- =====================================================

-- 1. Check if avatars bucket exists
SELECT name, public, file_size_limit, allowed_mime_types 
FROM storage.buckets 
WHERE name = 'avatars';

-- 2. Check current storage policies (read-only)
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

-- 3. Check if you have the right permissions
SELECT 
    table_schema,
    table_name,
    privilege_type,
    grantee
FROM information_schema.role_table_grants 
WHERE table_name = 'objects' 
    AND table_schema = 'storage'
    AND grantee = current_user;

-- 4. Try to create bucket if it doesn't exist (may fail due to permissions)
DO $$
BEGIN
    -- This might fail if you don't have storage admin permissions
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
        gen_random_uuid(),
        'avatars',
        true, -- Public access
        5242880, -- 5MB limit
        ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
    );
    
    RAISE NOTICE 'Avatars bucket created successfully';
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not create bucket (need admin permissions): %', SQLERRM;
END $$;

-- 5. Test if bucket exists after attempt
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM storage.buckets WHERE name = 'avatars') THEN
        RAISE NOTICE '✅ Avatars bucket exists';
        
        -- Test basic access
        PERFORM 1 FROM storage.buckets WHERE name = 'avatars' LIMIT 1;
        RAISE NOTICE '✅ Can access avatars bucket';
    ELSE
        RAISE NOTICE '❌ Avatars bucket still missing';
        RAISE NOTICE '💡 You need to create the bucket manually in Supabase Dashboard:';
        RAISE NOTICE '   1. Go to Storage section in Supabase Dashboard';
        RAISE NOTICE '   2. Click "New bucket"';
        RAISE NOTICE '   3. Name it "avatars"';
        RAISE NOTICE '   4. Set as Public';
        RAISE NOTICE '   5. Set file size limit to 5MB';
        RAISE NOTICE '   6. Allowed MIME types: image/png, image/jpeg, image/jpg, image/webp, image/gif';
    END IF;
    
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Error checking bucket: %', SQLERRM;
END $$;

-- 6. Check if RLS is enabled
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_tables 
        WHERE schemaname = 'storage' 
        AND tablename = 'objects'
        AND rowsecurity = true
    ) THEN
        RAISE NOTICE '✅ RLS is enabled on storage.objects';
    ELSE
        RAISE NOTICE '❌ RLS is not enabled on storage.objects';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not check RLS status: %', SQLERRM;
END $$;

-- 7. Show your current role
SELECT 
    current_user as your_role,
    session_user as session_role,
    current_database() as database;

SELECT 'Avatar diagnostic completed. If bucket is missing, create it manually in Supabase Dashboard.' as status;
