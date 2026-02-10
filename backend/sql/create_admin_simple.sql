-- Create Admin User - SIMPLER APPROACH
-- This creates the user in the users table directly (bypassing auth.users for now)

-- Step 1: Create a UUID for the user
DO $$
DECLARE
    new_user_id UUID := gen_random_uuid();
BEGIN
    -- Step 2: Create the user profile directly in users table
    INSERT INTO users (
        id,
        email,
        full_name,
        role,
        is_active,
        created_at,
        updated_at
    ) VALUES (
        new_user_id,
        'admin@fislearning.com',
        'System Administrator',
        'admin',
        true,
        now(),
        now()
    );
    
    -- Step 3: Assign admin role in RBAC system (if admin tables exist)
    INSERT INTO admin_user_roles (user_id, role_id, assigned_by, is_active)
    SELECT new_user_id, id, new_user_id, true
    FROM admin_roles 
    WHERE name = 'super_admin' 
    LIMIT 1
    ON CONFLICT (user_id, role_id) DO NOTHING;
    
    -- Step 4: Show success message
    RAISE NOTICE '✅ Admin user profile created!';
    RAISE NOTICE '📧 Email: admin@fislearning.com';
    RAISE NOTICE '👤 User ID: %', new_user_id;
    RAISE NOTICE '';
    RAISE NOTICE '🔧 Next: Create the auth user via Supabase Dashboard or API';
    
END $$;

-- Step 5: Verify the user was created
SELECT 
    u.id,
    u.email,
    u.full_name,
    u.role,
    u.is_active,
    u.created_at,
    CASE 
        WHEN aur.user_id IS NOT NULL THEN '✅ Has RBAC role'
        ELSE '⚠️ Using role field only'
    END as permission_status
FROM users u
LEFT JOIN admin_user_roles aur ON u.id = aur.user_id
WHERE u.email = 'admin@fislearning.com';

-- ========================================
-- ALTERNATIVE: Use existing admin user
-- ========================================

-- If you already have an admin user, just update their role
UPDATE users 
SET role = 'admin', is_active = true
WHERE email = 'your-existing-admin-email@example.com';

-- Or find existing admin users
SELECT id, email, full_name, role, is_active 
FROM users 
WHERE role = 'admin' OR email LIKE '%admin%';
