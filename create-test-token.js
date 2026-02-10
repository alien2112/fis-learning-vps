require('dotenv').config({ path: './backend/.env' });
const { supabaseAdmin } = require('./backend/src/config/supabase');
const crypto = require('crypto');

async function createTestQrToken() {
  try {
    console.log('Creating test QR token...');
    
    // First find the student user ID
    const { data: student, error: studentError } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('phone_number', '01206518496')
      .eq('role', 'student')
      .single();

    if (studentError || !student) {
      console.log('Student not found:', studentError);
      return;
    }

    console.log('Found student:', student.id);

    // Generate a 6-character code and token
    const linkCode = 'ABC123'; // Fixed code for testing
    const qrToken = crypto.randomBytes(32).toString('base64url'); // Generate random token
    
    const codeHash = crypto
      .createHash('sha256')
      .update(linkCode.toUpperCase())
      .digest('hex');
      
    const tokenHash = crypto
      .createHash('sha256')
      .update(qrToken)
      .digest('hex');

    // Check if token already exists
    const { data: existingToken } = await supabaseAdmin
      .from('student_link_qr_tokens')
      .select('*')
      .eq('link_code_hash', codeHash)
      .single();

    if (existingToken) {
      console.log('Token already exists, deleting old one...');
      await supabaseAdmin
        .from('student_link_qr_tokens')
        .delete()
        .eq('link_code_hash', codeHash);
    }

    // Insert the QR token
    const { data, error } = await supabaseAdmin
      .from('student_link_qr_tokens')
      .insert({
        student_user_id: student.id,
        token_hash: tokenHash,
        link_code_hash: codeHash,
        expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // 1 hour
        created_ip_address: '127.0.0.1',
        created_user_agent: 'test-script'
      })
      .select();

    if (error) {
      console.log('Error inserting token:', error);
      return;
    }

    console.log('✅ QR token created successfully!');
    console.log('📱 Use this link code for testing:', linkCode);
    console.log('🆔 Token ID:', data[0].token_id);
    console.log('👤 Student ID:', student.id);
    console.log('⏰ Expires at:', data[0].expires_at);

  } catch (error) {
    console.log('❌ Error:', error);
  }
}

createTestQrToken().then(() => {
  console.log('🎯 Test token creation completed');
  process.exit(0);
});
