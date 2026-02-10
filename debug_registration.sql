-- =====================================================
-- DEBUG REGISTRATION ISSUES
-- Run this in Supabase SQL Editor to diagnose the problem
-- =====================================================

-- 1. Check if trigger function exists and is working
SELECT 
    proname as function_name,
    pronargs as num_args,
    prosrc as source_code_preview
FROM pg_proc 
WHERE proname = 'handle_new_user';

-- 2. Check if trigger exists
SELECT 
    tgname as trigger_name,
    tgrelid::regclass as table_name,
    tgfoid::regproc as function_name,
    tgenabled as enabled
FROM pg_trigger 
WHERE tgname = 'on_auth_user_created';

-- 3. Check user_role enum
SELECT 
    typname as enum_name,
    enumlabel as enum_values
FROM pg_type t
JOIN pg_enum e ON t.oid = e.enumtypid
WHERE t.typname = 'user_role';

-- 4. Check users table structure
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_name = 'users' 
    AND table_schema = 'public'
ORDER BY ordinal_position;

-- 5. Check student_profiles table
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_name = 'student_profiles' 
    AND table_schema = 'public'
ORDER BY ordinal_position;

-- 6. Check streaks table
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_name = 'streaks' 
    AND table_schema = 'public'
ORDER BY ordinal_position;

-- 7. Test trigger function manually
DO $$
DECLARE
    test_user RECORD;
BEGIN
    -- Create a test user record similar to what auth.users would provide
    test_user := ROW(
        gen_random_uuid()::text, -- id
        'test@example.com', -- email
        NOW(), -- created_at
        'confirmed', -- email_confirmed_at  
        'phone', -- phone
        NOW(), -- last_sign_in_at
        NULL, -- recovery_sent_at
        NULL, -- email_change
        NULL, -- email_change_at
        'invited', -- invited_at
        NOW(), -- confirmation_token
        NOW(), -- confirmation_sent_at
        'recovery_token', -- recovery_token
        NOW(), -- recovery_sent_at
        NULL, -- email_change_token_new
        NOW(), -- email_change_sent_at
        NULL, -- last_sign_in_at
        NULL, -- raw_app_meta_data
        '{"name": "Test User", "username": "testuser", "role": "student"}'::jsonb -- raw_user_meta_data
    );
    
    -- Test the trigger function
    RAISE NOTICE 'Testing trigger function with user: %', test_user.email;
    
    -- This should create the user in public.users
    PERFORM public.handle_new_user() FROM (SELECT test_user.*) AS new_user;
    
    RAISE NOTICE 'Trigger function test completed successfully';
    
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Trigger function test failed: %', SQLERRM;
    RAISE NOTICE 'SQLSTATE: %', SQLSTATE;
END $$;

-- 8. Check for any existing users
SELECT 
    id,
    email,
    name,
    username,
    role,
    created_at
FROM public.users 
ORDER BY created_at DESC 
LIMIT 5;

-- 9. Check RLS policies on users table
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual
FROM pg_policies 
WHERE tablename = 'users';

-- 10. Check permissions for supabase_auth_admin
SELECT 
    grantee,
    table_schema,
    table_name,
    privilege_type
FROM information_schema.role_table_grants 
WHERE grantee = 'supabase_auth_admin'
    AND table_name = 'users';

SELECT 'Debug completed. Review the output above to identify the issue.' as status;
