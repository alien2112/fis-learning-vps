#!/usr/bin/env node

/**
 * Setup Banners Database
 * Run this script to create the banners table and insert sample data
 */

require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_KEY in environment variables');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function runMigration() {
  try {
    console.log('🚀 Setting up banners database...\n');

    // Read the migration files
    const fs = require('fs');
    const path = require('path');
    
    const createTableSQL = fs.readFileSync(
      path.join(__dirname, 'database/migrations/020_create_banners_table.sql'),
      'utf8'
    );
    
    const insertDataSQL = fs.readFileSync(
      path.join(__dirname, 'database/migrations/021_insert_sample_banners.sql'),
      'utf8'
    );

    // Execute table creation
    console.log('📋 Creating banners table...');
    const { error: tableError } = await supabase.rpc('exec_sql', { sql: createTableSQL });
    
    if (tableError) {
      console.error('❌ Error creating table:', tableError);
      return;
    }
    
    console.log('✅ Banners table created successfully');

    // Execute sample data insertion
    console.log('\n📝 Inserting sample banner data...');
    const { error: dataError } = await supabase.rpc('exec_sql', { sql: insertDataSQL });
    
    if (dataError) {
      console.error('❌ Error inserting data:', dataError);
      return;
    }
    
    console.log('✅ Sample banner data inserted successfully');

    // Verify the data
    console.log('\n🔍 Verifying banner data...');
    const { data: banners, error: verifyError } = await supabase
      .from('banners')
      .select('title, target_role, is_active, display_order')
      .order('display_order');
    
    if (verifyError) {
      console.error('❌ Error verifying data:', verifyError);
      return;
    }
    
    console.log(`✅ Found ${banners.length} banners in database:`);
    banners.forEach((banner, index) => {
      console.log(`   ${index + 1}. ${banner.title} (${banner.target_role}) - ${banner.is_active ? 'Active' : 'Inactive'}`);
    });

    console.log('\n🎉 Banner setup completed successfully!');
    console.log('\n📱 You can now test the banners endpoint:');
    console.log('   GET /api/v1/banners');
    console.log('   GET /api/v1/parents/home (includes banners)');

  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    process.exit(1);
  }
}

// Alternative approach using direct SQL execution
async function runMigrationDirect() {
  try {
    console.log('🚀 Setting up banners database (direct SQL)...\n');

    const fs = require('fs');
    const path = require('path');
    
    // Read SQL files
    const createTableSQL = fs.readFileSync(
      path.join(__dirname, 'database/migrations/020_create_banners_table.sql'),
      'utf8'
    );
    
    const insertDataSQL = fs.readFileSync(
      path.join(__dirname, 'database/migrations/021_insert_sample_banners.sql'),
      'utf8'
    );

    // Split SQL into individual statements
    const statements = (createTableSQL + insertDataSQL)
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0 && !stmt.startsWith('--'));

    console.log(`📋 Executing ${statements.length} SQL statements...`);

    // Execute each statement
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      console.log(`   ${i + 1}/${statements.length}: ${statement.substring(0, 50)}...`);
      
      try {
        const { error } = await supabase.rpc('exec_sql', { sql: statement });
        if (error) {
          console.warn(`⚠️  Statement ${i + 1} failed:`, error.message);
        }
      } catch (err) {
        console.warn(`⚠️  Statement ${i + 1} error:`, err.message);
      }
    }

    // Verify the data
    console.log('\n🔍 Verifying banner data...');
    const { data: banners, error: verifyError } = await supabase
      .from('banners')
      .select('title, target_role, is_active, display_order')
      .order('display_order');
    
    if (verifyError) {
      console.error('❌ Error verifying data:', verifyError);
      return;
    }
    
    console.log(`✅ Found ${banners.length} banners in database:`);
    banners.forEach((banner, index) => {
      console.log(`   ${index + 1}. ${banner.title} (${banner.target_role}) - ${banner.is_active ? 'Active' : 'Inactive'}`);
    });

    console.log('\n🎉 Banner setup completed successfully!');

  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    process.exit(1);
  }
}

// Run the migration
runMigrationDirect();
