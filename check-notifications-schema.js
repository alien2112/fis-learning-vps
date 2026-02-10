#!/usr/bin/env node

require('dotenv').config({ path: './backend/.env' });
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

console.log('Supabase URL:', supabaseUrl);
console.log('Has Service Key:', !!supabaseServiceKey);

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

async function checkSchema() {
  try {
    console.log('\n1. Checking if notifications table exists...');
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .limit(1);

    if (error) {
      console.log('   Error:', error.message);
      console.log('   Code:', error.code);
    } else {
      console.log('   ✓ Table exists. Data found:', data.length, 'rows');
    }

    console.log('\n2. Trying to insert a notification...');
    const { data: inserted, error: insertError } = await supabase
      .from('notifications')
      .insert({
        user_id: '009fc1f8-c506-41fe-8c1e-086d2e8d8a91',
        type: 'system_announcement',
        title: 'Test',
        message: 'Test message',
        priority: 'normal',
        channels: ['in_app'],
        delivered_channels: ['in_app']
      })
      .select();

    if (insertError) {
      console.log('   ✗ Insert failed:');
      console.log('   Error:', insertError.message);
      console.log('   Code:', insertError.code);
      console.log('   Details:', insertError.details);
    } else {
      console.log('   ✓ Insert successful! ID:', inserted[0]?.id);
    }

    console.log('\n3. Trying with minimal columns...');
    const { data: minimal, error: minError } = await supabase
      .from('notifications')
      .insert({
        user_id: '009fc1f8-c506-41fe-8c1e-086d2e8d8a91',
        type: 'system_announcement',
        title: 'Test2'
      })
      .select();

    if (minError) {
      console.log('   ✗ Insert (minimal) failed:');
      console.log('   Error:', minError.message);
      console.log('   Code:', minError.code);
    } else {
      console.log('   ✓ Insert (minimal) successful!');
    }

  } catch (error) {
    console.error('Unexpected error:', error.message);
  }
}

checkSchema();
