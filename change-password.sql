-- SQL script to change password for salmasafi126@gmail.com
-- Password: 1-8

-- First, let's find the user ID and check if user exists
SELECT id, email, created_at 
FROM auth.users 
WHERE email = 'salmasafi126@gmail.com';

-- Use Supabase Auth Admin API to update the password
-- This is the correct way to update passwords in Supabase Auth
SELECT auth.admin.update_user(
  (SELECT id FROM auth.users WHERE email = 'salmasafi126@gmail.com'),
  jsonb_build_object('password', '1-8')
);

-- Alternative: Use RPC call if admin function doesn't work
SELECT * FROM rpc_update_user_password(
  'salmasafi126@gmail.com',
  '1-8'
);

-- If the above methods don't work, you'll need to:
-- 1. Go to Supabase Dashboard
-- 2. Authentication > Users
-- 3. Find salmasafi126@gmail.com
-- 4. Click on the user and reset password manually

-- Check if user exists and show info
SELECT 
  id,
  email,
  created_at,
  last_sign_in_at,
  email_confirmed_at
FROM auth.users 
WHERE email = 'salmasafi126@gmail.com';
