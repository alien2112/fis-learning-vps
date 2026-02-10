-- Create New Admin User - WORKING VERSION
-- Run this step by step in Supabase SQL Editor

-- Step 1: Create the admin user in auth.users and get the ID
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
) RETURNING id;

-- COPY THE ID FROM THE RESULT ABOVE and use it in the next steps

-- Step 2: Create the corresponding user profile in users table
-- REPLACE THE UUID BELOW with the ID returned from Step 1
INSERT INTO users (
  id,
  email,
  full_name,
  role,
  is_active,
  created_at,
  updated_at
) VALUES (
  'PASTE_USER_ID_HERE', -- <-- REPLACE THIS WITH THE ID FROM STEP 1
  'admin@fislearning.com',
  'System Administrator',
  'admin',
  true,
  now(),
  now()
);

-- Step 3: Assign admin role in RBAC system (if admin tables exist)
-- REPLACE THE UUID BELOW with the same ID from Step 1
DO $$
DECLARE
    admin_user_id UUID := 'PASTE_USER_ID_HERE'; -- <-- REPLACE THIS WITH THE ID FROM STEP 1
    super_admin_role_id UUID;
BEGIN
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
        
        RAISE NOTICE '✅ Admin user created and super_admin role assigned';
    ELSE
        RAISE NOTICE '⚠️ Admin user created but admin tables not found - user will have admin permissions via role field';
    END IF;
END $$;

-- Step 4: Verify the user was created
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
