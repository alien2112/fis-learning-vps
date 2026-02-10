const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');

// Use the same config as your backend
const supabaseUrl = 'https://your-supabase-url.supabase.co';
const supabaseKey = 'your-anon-key';

// You'll need to update these with your actual values
const supabase = createClient(supabaseUrl, supabaseKey);

async function createTestQrToken() {
  try {
    // First find the student user ID
    const { data: student, error: studentError } = await supabase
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

    // Generate a simple 6-character code
    const linkCode = 'TEST123'; // You can change this
    
    const codeHash = crypto
      .createHash('sha256')
      .update(linkCode.toUpperCase())
      .digest('hex');

    // Insert the QR token
    const { data, error } = await supabase
      .from('student_link_qr_tokens')
      .insert({
        student_user_id: student.id,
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

    console.log('QR token created successfully!');
    console.log('Use this link code for testing:', linkCode);
    console.log('Token ID:', data[0].token_id);

  } catch (error) {
    console.log('Error:', error);
  }
}

createTestQrToken();
