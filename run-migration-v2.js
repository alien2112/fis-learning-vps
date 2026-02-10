#!/usr/bin/env node

require('dotenv').config({ path: './backend/.env' });
const fs = require('fs');
const path = require('path');
const https = require('https');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

// Extract project ref from URL
const projectRef = supabaseUrl.match(/https:\/\/([^.]+)/)?.[1];

console.log('🚀 Running Migration 024: Recreate Notifications Table\n');
console.log('Project:', projectRef);

async function runSQL(sql) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({ query: sql });

    const options = {
      hostname: `${projectRef}.supabase.co`,
      port: 443,
      path: '/rest/v1/',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': supabaseServiceKey,
        'Authorization': `Bearer ${supabaseServiceKey}`,
        'Prefer': 'return=representation'
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, data }));
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function testInsert() {
  const { createClient } = require('@supabase/supabase-js');
  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  console.log('\n🧪 Testing notification insert with message column...\n');

  const { data, error } = await supabase
    .from('notifications')
    .insert({
      user_id: '009fc1f8-c506-41fe-8c1e-086d2e8d8a91',
      type: 'system_announcement',
      title: 'Migration Test',
      message: 'This notification was created after migration!',
      priority: 'normal'
    })
    .select();

  if (error) {
    console.log('❌ Insert failed:', error.message);
    console.log('   Code:', error.code);
    return false;
  } else {
    console.log('✅ Insert successful!');
    console.log('   ID:', data[0]?.id);
    console.log('   Message:', data[0]?.message);
    return true;
  }
}

async function main() {
  console.log('\n⚠️  Supabase does not allow direct SQL execution via API.');
  console.log('   You must run the migration manually.\n');

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📋 MANUAL STEPS:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('1. Go to: https://supabase.com/dashboard');
  console.log('2. Select project:', projectRef);
  console.log('3. Click "SQL Editor" in the left sidebar');
  console.log('4. Click "New Query"');
  console.log('5. Copy & paste the migration file:');
  console.log('   backend/database/migrations/024_recreate_notifications_table.sql');
  console.log('6. Click "RUN" (or Ctrl+Enter)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  // Test if migration already ran
  console.log('🔍 Testing current database state...');
  const success = await testInsert();

  if (success) {
    console.log('\n🎉 The message column exists! Migration may already be applied.');
    console.log('   Run: node test-notification-broadcast.js http://localhost:3000');
  } else {
    console.log('\n⚠️  Please run the migration in Supabase SQL Editor first.');
  }
}

main().catch(console.error);
