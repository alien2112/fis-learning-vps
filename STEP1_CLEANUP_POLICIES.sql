-- =====================================================
-- STEP 1: CLEANUP EXISTING POLICIES
-- Run this first to clean up existing policies
-- =====================================================

-- Check what policies currently exist
SELECT 
    policyname,
    permissive,
    roles,
    cmd,
    qual
FROM pg_policies 
WHERE tablename = 'user_devices' 
AND schemaname = 'public';

-- Drop all existing policies on user_devices
DO $$
DECLARE
    policy_record RECORD;
BEGIN
    FOR policy_record IN 
        SELECT policyname 
        FROM pg_policies 
        WHERE tablename = 'user_devices' 
        AND schemaname = 'public'
    LOOP
        EXECUTE format('DROP POLICY %I ON public.user_devices', policy_record.policyname);
        RAISE NOTICE 'Dropped policy: %', policy_record.policyname;
    END LOOP;
END $$;

-- Confirm all policies are dropped
SELECT 'All policies dropped from user_devices table' as status;
