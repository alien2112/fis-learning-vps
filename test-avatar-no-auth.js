// Test avatar upload without authentication for debugging
const fetch = require('node-fetch');
const FormData = require('form-data');
const fs = require('fs');

async function testAvatarUpload() {
  try {
    console.log('🧪 Testing avatar upload without auth...');
    
    // Create a simple test image buffer
    const testImageBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
      'base64'
    );
    
    // Create form data
    const form = new FormData();
    form.append('avatar', testImageBuffer, {
      filename: 'test-avatar.png',
      contentType: 'image/png'
    });
    form.append('name', 'Test User');

    console.log('📤 Sending upload request...');
    
    const response = await fetch('http://localhost:3000/api/v1/profile/debug-upload', {
      method: 'POST',
      body: form,
      headers: form.getHeaders()
    });

    const result = await response.text();
    console.log('📋 Response:', result);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

testAvatarUpload();
