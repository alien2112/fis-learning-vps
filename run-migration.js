#!/usr/bin/env node

require('dotenv').config({ path: './backend/.env' });
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

console.log('🚀 Running Migration 024: Recreate Notifications Table\n');
console.log('Supabase URL:', supabaseUrl);

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

async function runMigration() {
  const migrationPath = path.join(__dirname, 'backend/database/migrations/024_recreate_notifications_table.sql');
  const sql = fs.readFileSync(migrationPath, 'utf8');

  console.log('\n📄 Migration file loaded successfully');
  console.log('   Size:', sql.length, 'characters\n');

  // Execute the migration using Supabase's rpc or direct SQL
  const { data, error } = await supabase.rpc('exec_sql', { sql_query: sql });

  if (error) {
    // If rpc doesn't work, try using the REST API directly
    console.log('⚠️  RPC method not available, trying direct execution...\n');

    // Split into individual statements and run them
    const statements = sql
      .split(/;[\r\n]+/)
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));

    let success = 0;
    let failed = 0;

    for (let i = 0; i < statements.length; i++) {
      const stmt = statements[i];
      if (!stmt || stmt.startsWith('--')) continue;

      try {
        const { error: stmtError } = await supabase.rpc('exec_sql', { sql_query: stmt + ';' });
        if (stmtError) {
          console.log(`❌ Statement ${i + 1} failed:`, stmtError.message);
          failed++;
        } else {
          success++;
        }
      } catch (e) {
        failed++;
      }
    }

    console.log(`\nResults: ${success} succeeded, ${failed} failed`);
  } else {
    console.log('✅ Migration executed successfully!');
  }
}

// Alternative: Use fetch to call Supabase SQL endpoint directly
async function runMigrationDirect() {
  const migrationPath = path.join(__dirname, 'backend/database/migrations/024_recreate_notifications_table.sql');
  const sql = fs.readFileSync(migrationPath, 'utf8');

  console.log('📄 Running migration via REST API...\n');

  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/exec_sql`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': supabaseServiceKey,
      'Authorization': `Bearer ${supabaseServiceKey}`
    },
    body: JSON.stringify({ sql_query: sql })
  });

  if (!response.ok) {
    const text = await response.text();
    console.log('❌ REST API failed:', response.status, text);
    return false;
  }

  console.log('✅ Migration completed!');
  return true;
}

async function main() {
  try {
    // Try direct SQL execution first
    await runMigrationDirect();
  } catch (error) {
    console.log('❌ Error:', error.message);
    console.log('\n⚠️  You need to run this migration manually in Supabase SQL Editor');
    console.log('   Copy the contents of: backend/database/migrations/024_recreate_notifications_table.sql');
    console.log('   Paste into Supabase Dashboard → SQL Editor → Run');
  }
}

main();
