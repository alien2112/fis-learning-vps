-- =====================================================
-- CLEANUP ORPHANED RECORDS AFTER ACCOUNT DELETION
-- Run this to clean up any remaining records that could cause conflicts
-- =====================================================

-- 1. Check for any remaining records with the username that was causing issues
-- Replace 'testuser' with the actual username that was causing the conflict
SELECT 
    'users' as table_name,
    id,
    email,
    username,
    name,
    created_at
FROM public.users 
WHERE username = 'testuser' OR email LIKE '%testuser%';

-- 2. Check for any student profiles linked to deleted users
SELECT 
    'student_profiles' as table_name,
    sp.id,
    sp.user_id,
    sp.school_name,
    sp.grade,
    sp.created_at
FROM public.student_profiles sp
LEFT JOIN public.users u ON sp.user_id = u.id
WHERE u.id IS NULL;

-- 3. Check for any streaks linked to deleted users
SELECT 
    'streaks' as table_name,
    s.id,
    s.user_id,
    s.current_streak,
    s.total_points,
    s.created_at
FROM public.streaks s
LEFT JOIN public.users u ON s.user_id = u.id
WHERE u.id IS NULL;

-- 4. Check for any user_devices linked to deleted users
SELECT 
    'user_devices' as table_name,
    ud.id,
    ud.user_id,
    ud.device_id,
    ud.device_name,
    ud.created_at
FROM public.user_devices ud
LEFT JOIN auth.users au ON ud.user_id = au.id
WHERE au.id IS NULL;

-- 5. Clean up orphaned records (run this after confirming above results)
-- Uncomment these lines after you've verified the orphaned records

-- Clean up orphaned student profiles
-- DELETE FROM public.student_profiles 
-- WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned streaks
-- DELETE FROM public.streaks 
-- WHERE user_id NOT IN (SELECT id FROM public.users);

-- Clean up orphaned user_devices
-- DELETE FROM public.user_devices 
-- WHERE user_id NOT IN (SELECT id FROM auth.users);

-- 6. Reset any username conflicts by nullifying conflicting usernames
-- UPDATE public.users 
-- SET username = NULL 
-- WHERE username = 'testuser';

-- 7. Final verification - check for any remaining conflicts
SELECT 
    'Remaining users with potential conflicts' as status,
    COUNT(*) as count
FROM public.users 
WHERE username IS NOT NULL 
GROUP BY username 
HAVING COUNT(*) > 1;

SELECT 'Cleanup completed. Ready for new registration.' as status;
