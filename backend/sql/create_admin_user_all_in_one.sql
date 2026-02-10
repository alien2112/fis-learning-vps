-- Create Admin User - ALL IN ONE SCRIPT
-- Run this entire script at once in Supabase SQL Editor

DO $$
DECLARE
    new_user_id UUID;
    admin_role_id UUID;
BEGIN
    -- Step 1: Create the admin user in auth.users
    INSERT INTO auth.users (
        email,
        encrypted_password,
        email_confirmed_at,
        phone,
        phone_confirmed_at,
        raw_user_meta_data,
        created_at,
        updated_at,
        last_sign_in_at,
        raw_app_meta_data
    ) VALUES (
        'admin@fislearning.com',
        '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6QJw/2Ej7W', -- password: admin123
        now(),
        NULL,
        NULL,
        '{"role": "admin", "name": "System Administrator"}',
        now(),
        now(),
        now(),
        '{"provider": "email", "providers": ["email"]}'
    ) RETURNING id INTO new_user_id;
    
    -- Step 2: Create the corresponding user profile in users table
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
    SELECT id INTO admin_role_id 
    FROM admin_roles 
    WHERE name = 'super_admin' 
    LIMIT 1;
    
    IF admin_role_id IS NOT NULL THEN
        -- Assign the role to the user
        INSERT INTO admin_user_roles (user_id, role_id, assigned_by, is_active)
        VALUES (new_user_id, admin_role_id, new_user_id, true)
        ON CONFLICT (user_id, role_id) DO NOTHING;
        
        RAISE NOTICE '✅ Admin user created with RBAC permissions';
    ELSE
        RAISE NOTICE '⚠️ Admin user created (using role field permissions)';
    END IF;
    
    -- Step 4: Show success message
    RAISE NOTICE '🎉 Admin user created successfully!';
    RAISE NOTICE '📧 Email: admin@fislearning.com';
    RAISE NOTICE '🔑 Password: admin123';
    RAISE NOTICE '👤 User ID: %', new_user_id;
    RAISE NOTICE '';
    RAISE NOTICE '📝 You can now login and access the admin dashboard';
    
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
