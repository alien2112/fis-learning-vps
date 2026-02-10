// Simple SQL script to check and fix QR code table
const fs = require('fs');
const path = require('path');

// Load environment variables
function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  const envContent = fs.readFileSync(envPath, 'utf-8');
  const env = {};

  envContent.split('\n').forEach(line => {
    line = line.trim();
    if (line && !line.startsWith('#')) {
      const [key, ...valueParts] = line.split('=');
      if (key && valueParts.length > 0) {
        env[key.trim()] = valueParts.join('=').trim();
      }
    }
  });

  return env;
}

const env = loadEnv();

console.log('=== QR Code Database Fix Script ===\n');
console.log('SUPABASE_URL:', env.SUPABASE_URL);
console.log('SUPABASE_SERVICE_KEY exists:', !!env.SUPABASE_SERVICE_KEY);

// Generate SQL to run in Supabase SQL Editor
const sqlCommands = `
-- =====================================================
-- QR Code Generation Debug & Fix Script
-- Run this in Supabase SQL Editor
-- =====================================================

-- 1. Check if table exists
SELECT EXISTS (
   SELECT FROM information_schema.tables 
   WHERE table_schema = 'public' 
   AND table_name = 'student_link_qr_tokens'
) as table_exists;

-- 2. Check table structure
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'student_link_qr_tokens' 
ORDER BY ordinal_position;

-- 3. Check if link_code_hash column exists
SELECT EXISTS (
   SELECT FROM information_schema.columns 
   WHERE table_schema = 'public' 
   AND table_name = 'student_link_qr_tokens'
   AND column_name = 'link_code_hash'
) as link_code_hash_exists;

-- 4. Add link_code_hash column if it doesn't exist
ALTER TABLE student_link_qr_tokens
ADD COLUMN IF NOT EXISTS link_code_hash VARCHAR(64);

-- 5. Add index for link_code_hash
CREATE INDEX IF NOT EXISTS idx_qr_tokens_link_code_hash 
ON student_link_qr_tokens(link_code_hash) 
WHERE link_code_hash IS NOT NULL;

-- 6. Test insert with a sample record
INSERT INTO student_link_qr_tokens (
  student_user_id,
  token_hash,
  link_code_hash,
  expires_at,
  created_ip_address,
  created_user_agent
) VALUES (
  'e1fe9070-3b51-4e35-8045-5682d488d627', -- Test student ID
  'test_token_hash_12345',
  'test_code_hash_67890',
  NOW() + INTERVAL '15 minutes',
  '127.0.0.1',
  'test_script'
) ON CONFLICT (token_hash) DO NOTHING;

-- 7. Verify the test record was inserted
SELECT * FROM student_link_qr_tokens 
WHERE token_hash = 'test_token_hash_12345';

-- 8. Clean up test record
DELETE FROM student_link_qr_tokens 
WHERE token_hash = 'test_token_hash_12345';

-- 9. Check RLS policies
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual 
FROM pg_policies 
WHERE tablename = 'student_link_qr_tokens';

-- 10. Check if service role can bypass RLS
SELECT usesuper, rolname 
FROM pg_roles 
WHERE rolname = 'service_role' OR rolname = 'authenticated' OR rolname = 'anon';

-- =====================================================
-- Expected Results:
-- 1. table_exists should be true
-- 2. Should see all columns including link_code_hash
-- 3. link_code_hash_exists should be true
-- 7. Should show the test record
-- 9. Should show RLS policies for students
-- 10. service_role should be a superuser or have bypass RLS
-- =====================================================
`;

console.log('\n=== SQL Commands to Run in Supabase SQL Editor ===');
console.log('Copy and paste this into your Supabase SQL Editor:\n');
console.log(sqlCommands);

// Also save to file
fs.writeFileSync('qr-debug-fix.sql', sqlCommands);
console.log('\n✅ SQL commands saved to: qr-debug-fix.sql');
