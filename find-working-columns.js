#!/usr/bin/env node

require('dotenv').config({ path: './backend/.env' });
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const testUser = '009fc1f8-c506-41fe-8c1e-086d2e8d8a91';

async function testField(fieldName, value) {
  const obj = {
    user_id: testUser,
    type: 'system_announcement',
    title: 'Test'
  };

  if (value !== undefined) {
    obj[fieldName] = value;
  }

  const { data, error } = await supabase
    .from('notifications')
    .insert(obj)
    .select();

  const status = error ? '✗' : '✓';
  console.log(`${status} ${fieldName}: ${error ? error.message : 'works'}`);

  return !error;
}

async function findWorkingColumns() {
  console.log('Testing which columns exist in notifications table:\n');

  const fields = [
    ['message', 'Test message'],
    ['priority', 'normal'],
    ['action_url', 'https://example.com'],
    ['action_data', { key: 'value' }],
    ['reference_type', 'course'],
    ['reference_id', '123e4567-e89b-12d3-a456-426614174000'],
    ['is_read', false],
    ['is_archived', false],
    ['channels', ['in_app']],
    ['delivered_channels', ['in_app']],
    ['group_key', 'test-group'],
    ['group_count', 1],
    ['expires_at', '2026-12-31T23:59:59Z'],
    ['metadata', { key: 'value' }]
  ];

  for (const [fieldName, value] of fields) {
    await testField(fieldName, value);
  }
}

findWorkingColumns().catch(console.error);
