-- =====================================================
-- CHECK TRIGGER DATA EXTRACTION
-- Run this to see what the trigger is receiving
-- =====================================================

-- Check the actual user that was created
SELECT 
    id,
    email,
    name,
    username,
    phone,
    fcm_token,
    role,
    created_at
FROM public.users 
WHERE email = 'mahmoud@gmail.com';

-- Check what's in auth.users for this user
SELECT 
    id,
    email,
    raw_user_meta_data,
    raw_app_meta_data
FROM auth.users 
WHERE email = 'mahmoud@gmail.com';

-- Test the trigger function with actual data
DO $$
DECLARE
    test_user RECORD;
BEGIN
    -- Get the actual user data from auth.users
    SELECT * INTO test_user 
    FROM auth.users 
    WHERE email = 'mahmoud@gmail.com';
    
    IF test_user IS NULL THEN
        RAISE NOTICE 'User not found in auth.users';
        RETURN;
    END IF;
    
    -- Show what the trigger sees
    RAISE NOTICE 'Trigger sees:';
    RAISE NOTICE 'Email: %', test_user.email;
    RAISE NOTICE 'Raw user meta data: %', test_user.raw_user_meta_data;
    RAISE NOTICE 'Name from meta: %', test_user.raw_user_meta_data->>'full_name';
    RAISE NOTICE 'Username from meta: %', test_user.raw_user_meta_data->>'username';
    RAISE NOTICE 'Phone from meta: %', test_user.raw_user_meta_data->>'phone';
    
    -- Test extraction
    RAISE NOTICE 'Extracted values:';
    RAISE NOTICE 'Name: %', COALESCE(test_user.raw_user_meta_data->>'full_name', split_part(test_user.email, '@', 1));
    RAISE NOTICE 'Username: %', COALESCE(test_user.raw_user_meta_data->>'username', split_part(test_user.email, '@', 1));
    RAISE NOTICE 'Phone: %', COALESCE(test_user.raw_user_meta_data->>'phone', test_user.raw_user_meta_data->>'phone_number');
    
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Error: %', SQLERRM;
END $$;
