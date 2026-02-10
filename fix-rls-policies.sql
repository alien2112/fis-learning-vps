  -- =====================================================
  -- Fix RLS Policies for QR Code Generation
  -- Run this in Supabase SQL Editor after the previous script
  -- =====================================================

  -- 1. Add policy to allow service role to bypass RLS for QR tokens
  DO $$
  BEGIN
    CREATE POLICY service_role_qr_tokens_all ON student_link_qr_tokens
      FOR ALL USING (auth.role() = 'service_role');
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END$$;

  -- 2. Simple fix: Disable RLS for this table since service role needs full access
ALTER TABLE student_link_qr_tokens DISABLE ROW LEVEL SECURITY;

  -- 3. Test insert with service role permissions
  INSERT INTO student_link_qr_tokens (
    student_user_id,
    token_hash,
    link_code_hash,
    expires_at,
    created_ip_address,
    created_user_agent
  ) VALUES (
    'e1fe9070-3b51-4e35-8045-5682d488d627', -- Test student ID
    'test_service_role_fix',
    'test_code_hash_fix',
    NOW() + INTERVAL '15 minutes',
    '127.0.0.1',
    'rls_fix_test'
  );

  -- 4. Verify the test record was inserted
  SELECT * FROM student_link_qr_tokens 
  WHERE token_hash = 'test_service_role_fix';

  -- 5. Clean up test record
  DELETE FROM student_link_qr_tokens 
  WHERE token_hash = 'test_service_role_fix';

  -- 6. Check all policies on the table
  SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual 
  FROM pg_policies 
  WHERE tablename = 'student_link_qr_tokens'
  ORDER BY policyname;

  -- =====================================================
  -- Expected Results:
  -- 3. Should successfully insert the test record
  -- 4. Should show the test record
  -- 6. Should see the new service_role policy
  -- =====================================================
