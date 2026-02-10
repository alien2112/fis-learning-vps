-- =====================================================
-- QUICK FIX FOR MISSING FUNCTION
-- Run this in Supabase SQL Editor to create the missing function
-- =====================================================

-- Create the username conflict checker function
CREATE OR REPLACE FUNCTION public.check_username_conflicts(p_username VARCHAR)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.users 
        WHERE username = p_username
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Verify the function was created
SELECT 'check_username_conflicts function created successfully!' as status;

-- Test the function
SELECT check_username_conflicts('test_username') as test_result;
