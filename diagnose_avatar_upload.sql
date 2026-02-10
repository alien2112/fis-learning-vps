-- =====================================================
-- DIAGNOSE AVATAR UPLOAD ISSUES
-- Run this to find what broke the avatar uploads
-- =====================================================

-- 1. Check if avatars bucket exists and its settings
SELECT 
    name,
    public,
    file_size_limit,
    allowed_mime_types,
    created_at
FROM storage.buckets 
WHERE name = 'avatars';

-- 2. Check current avatar policies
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

-- 3. Check recent objects in avatars bucket (to see if uploads are actually failing)
SELECT 
    name,
    created_at,
    updated_at,
    metadata
FROM storage.objects 
WHERE bucket_id = 'avatars'
ORDER BY created_at DESC
LIMIT 10;

-- 4. Check if RLS is enabled on storage.objects
SELECT 
    schemaname,
    tablename,
    rowsecurity
FROM pg_tables 
WHERE schemaname = 'storage' 
    AND tablename = 'objects';

-- 5. Check your current permissions on storage
SELECT 
    table_schema,
    table_name,
    privilege_type,
    grantee
FROM information_schema.role_table_grants 
WHERE table_name = 'objects' 
    AND table_schema = 'storage'
    AND grantee = current_user;

-- 6. Check if there are any recent storage-related errors in logs
-- (This will show if policies were recently changed)
SELECT 
    schemaname,
    tablename,
    policyname,
    cmd,
    roles
FROM pg_policies 
WHERE tablename = 'objects'
ORDER BY policyname;

-- 7. Test basic storage access
DO $$
BEGIN
    -- Test if we can read from storage.buckets
    PERFORM 1 FROM storage.buckets WHERE name = 'avatars' LIMIT 1;
    RAISE NOTICE '✅ Can read storage.buckets';
    
    -- Test if we can read from storage.objects
    PERFORM 1 FROM storage.objects WHERE bucket_id = 'avatars' LIMIT 1;
    RAISE NOTICE '✅ Can read storage.objects';
    
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE '❌ Storage access error: %', SQLERRM;
END $$;

-- 8. Check if the bucket is actually public
DO $$
DECLARE
    bucket_public BOOLEAN;
BEGIN
    SELECT public INTO bucket_public 
    FROM storage.buckets 
    WHERE name = 'avatars';
    
    IF bucket_public THEN
        RAISE NOTICE '✅ Avatars bucket is public';
    ELSE
        RAISE NOTICE '❌ Avatars bucket is not public - this could break uploads';
    END IF;
    
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not check bucket public status: %', SQLERRM;
END $$;

-- 9. Show current user and role
SELECT 
    current_user as current_user,
    session_user as session_user,
    current_database() as database;

SELECT 'Avatar upload diagnostic completed. Review the output above.' as status;
