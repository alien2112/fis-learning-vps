-- Make admin.test@fislearning.com an Admin User
-- Run this in Supabase SQL Editor

-- Step 1: Update the existing user to admin role
UPDATE users 
SET 
    role = 'admin', 
    is_active = true,
    updated_at = now()
WHERE email = 'admin.test@fislearning.com';

-- Step 2: Assign admin role in RBAC system (if admin tables exist)
DO $$
DECLARE
    admin_user_id UUID;
    super_admin_role_id UUID;
BEGIN
    -- Get the user ID
    SELECT id INTO admin_user_id 
    FROM users 
    WHERE email = 'admin.test@fislearning.com' 
    LIMIT 1;
    
    IF admin_user_id IS NOT NULL THEN
        -- Get the super_admin role
        SELECT id INTO super_admin_role_id 
        FROM admin_roles 
        WHERE name = 'super_admin' 
        LIMIT 1;
        
        IF super_admin_role_id IS NOT NULL THEN
            -- Assign the role to the user
            INSERT INTO admin_user_roles (user_id, role_id, assigned_by, is_active)
            VALUES (admin_user_id, super_admin_role_id, admin_user_id, true)
            ON CONFLICT (user_id, role_id) DO NOTHING;
            
            RAISE NOTICE '✅ Admin role assigned to admin.test@fislearning.com';
        ELSE
            RAISE NOTICE '⚠️ Admin tables not found - using role field only';
        END IF;
        
        RAISE NOTICE '🎉 admin.test@fislearning.com is now an admin!';
        RAISE NOTICE '👤 User ID: %', admin_user_id;
    ELSE
        RAISE NOTICE '❌ User admin.test@fislearning.com not found';
    END IF;
END $$;

-- Step 3: Verify the user was updated
SELECT 
    u.id,
    u.email,
    u.full_name,
    u.role,
    u.is_active,
    u.created_at,
    u.updated_at,
    CASE 
        WHEN aur.user_id IS NOT NULL THEN '✅ Has RBAC role'
        ELSE '⚠️ Using role field only'
    END as permission_status
FROM users u
LEFT JOIN admin_user_roles aur ON u.id = aur.user_id
WHERE u.email = 'admin.test@fislearning.com';
