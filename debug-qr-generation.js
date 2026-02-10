// Debug QR code generation issue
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

// Set environment variables
const env = loadEnv();
process.env.SUPABASE_URL = env.SUPABASE_URL;
process.env.SUPABASE_ANON_KEY = env.SUPABASE_ANON_KEY;
process.env.SUPABASE_SERVICE_KEY = env.SUPABASE_SERVICE_KEY;

const { supabaseAdmin } = require('./backend/src/config/supabase');
const parentLinkService = require('./backend/src/services/parentLink.service');

async function debugQrGeneration() {
  console.log('=== Debugging QR Code Generation ===\n');

  try {
    // 1. Check if table exists and has the right structure
    console.log('1. Checking table structure...');
    const { data: tableInfo, error: tableError } = await supabaseAdmin
      .from('student_link_qr_tokens')
      .select('*')
      .limit(0);

    if (tableError) {
      console.error('❌ Table access error:', tableError);
    } else {
      console.log('✅ Table is accessible');
    }

    // 2. Check if link_code_hash column exists
    console.log('\n2. Checking link_code_hash column...');
    const { data: columnInfo, error: columnError } = await supabaseAdmin
      .rpc('get_table_columns', { table_name: 'student_link_qr_tokens' })
      .eq('column_name', 'link_code_hash');

    if (columnError) {
      console.log('⚠️  Could not check column (RPC may not exist)');
    } else {
      if (columnInfo && columnInfo.length > 0) {
        console.log('✅ link_code_hash column exists');
      } else {
        console.log('❌ link_code_hash column missing');
      }
    }

    // 3. Test with a known student user
    console.log('\n3. Testing QR generation with student user...');
    const studentUserId = 'e1fe9070-3b51-4e35-8045-5682d488d627'; // Test student

    try {
      const result = await parentLinkService.generateStudentQrLink({
        studentUserId,
        ipAddress: '127.0.0.1',
        userAgent: 'debug-script'
      });

      console.log('✅ QR generation successful:');
      console.log('  - QR data:', result.qr_data);
      console.log('  - Link code:', result.link_code);
      console.log('  - Expires in:', result.expires_in_minutes, 'minutes');

    } catch (qrError) {
      console.error('❌ QR generation failed:', qrError.message);
      console.error('Stack:', qrError.stack);
    }

    // 4. Test direct insert to isolate the issue
    console.log('\n4. Testing direct database insert...');
    const testToken = 'test-token-' + Date.now();
    const testCode = 'ABC123';
    const crypto = require('crypto');
    
    try {
      const { data: insertData, error: insertError } = await supabaseAdmin
        .from('student_link_qr_tokens')
        .insert({
          student_user_id: studentUserId,
          token_hash: crypto.createHash('sha256').update(testToken).digest('hex'),
          link_code_hash: crypto.createHash('sha256').update(testCode).digest('hex'),
          expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          created_ip_address: '127.0.0.1',
          created_user_agent: 'debug-script'
        })
        .select()
        .single();

      if (insertError) {
        console.error('❌ Direct insert failed:', insertError);
        console.error('Details:', JSON.stringify(insertError, null, 2));
      } else {
        console.log('✅ Direct insert successful');
        console.log('  - Token ID:', insertData.token_id);
        
        // Clean up test data
        await supabaseAdmin
          .from('student_link_qr_tokens')
          .delete()
          .eq('token_id', insertData.token_id);
        console.log('✅ Test data cleaned up');
      }
    } catch (directError) {
      console.error('❌ Direct insert exception:', directError.message);
    }

  } catch (error) {
    console.error('❌ Debug script error:', error.message);
    console.error('Stack:', error.stack);
  }
}

debugQrGeneration();
