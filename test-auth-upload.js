// Test authentication and avatar upload
const fetch = require('node-fetch');
const FormData = require('form-data');

async function testAuthAndUpload() {
  try {
    console.log('🔐 Testing authentication...');
    
    // Step 1: Login to get token
    const loginResponse = await fetch('http://localhost:3000/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: 'salmaabdelmohsen126@gmail.com',
        password: 'Ss123456789'
      })
    });

    const loginData = await loginResponse.json();
    console.log('🔑 Login response:', loginData);

    if (!loginData.success) {
      console.error('❌ Login failed:', loginData.error);
      return;
    }

    const token = loginData.data.session.access_token;
    console.log('✅ Got token:', token.substring(0, 50) + '...');

    // Step 2: Test profile access
    console.log('👤 Testing profile access...');
    const profileResponse = await fetch('http://localhost:3000/api/v1/profile', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    const profileData = await profileResponse.json();
    console.log('📋 Profile response:', profileData);

    if (profileData.success) {
      console.log('✅ Authentication works!');
      
      // Step 3: Test avatar upload
      console.log('📤 Testing avatar upload...');
      
      // Create test image buffer
      const testImageBuffer = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
        'base64'
      );
      
      const form = new FormData();
      form.append('avatar', testImageBuffer, {
        filename: 'test-avatar.png',
        contentType: 'image/png'
      });
      form.append('name', 'Test User Updated');

      const uploadResponse = await fetch('http://localhost:3000/api/v1/profile', {
        method: 'PUT',
        body: form,
        headers: {
          'Authorization': `Bearer ${token}`,
          ...form.getHeaders()
        }
      });

      const uploadData = await uploadResponse.json();
      console.log('📤 Upload response:', uploadData);
      
    } else {
      console.error('❌ Profile access failed:', profileData.error);
    }
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

testAuthAndUpload();
