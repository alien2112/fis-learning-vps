-- =====================================================
-- Fix Foreign Key Constraint Issues
-- Run this in Supabase SQL Editor if you get FK constraint violations
-- =====================================================

-- Check for users in public.users that don't exist in auth.users
SELECT 'orphaned_public_users' as issue_type, count(*) as count
FROM public.users u
LEFT JOIN auth.users a ON u.id = a.id
WHERE a.id IS NULL;

-- Check for devices with invalid user_id
SELECT 'orphaned_devices' as issue_type, count(*) as count
FROM user_devices d
LEFT JOIN auth.users a ON d.user_id = a.id
WHERE a.id IS NULL;

-- Show details of orphaned devices (if any)
SELECT 
    d.id as device_id,
    d.user_id,
    d.device_name,
    d.created_at
FROM user_devices d
LEFT JOIN auth.users a ON d.user_id = a.id
WHERE a.id IS NULL
LIMIT 10;

-- Clean up orphaned devices (uncomment if you want to delete them)
-- DELETE FROM user_devices 
-- WHERE user_id NOT IN (SELECT id FROM auth.users);

-- Clean up orphaned public users (uncomment if you want to delete them)
-- DELETE FROM public.users 
-- WHERE id NOT IN (SELECT id FROM auth.users);

-- Verify foreign key constraints are properly set
SELECT 
    tc.table_name,
    tc.constraint_name,
    tc.constraint_type,
    kcu.column_name,
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
JOIN information_schema.constraint_column_usage AS ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.table_schema = tc.table_schema
WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_name = 'user_devices';
