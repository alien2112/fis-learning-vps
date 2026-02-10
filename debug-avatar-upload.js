const fs = require('fs');
const path = require('path');
const FormData = require('form-data');
const fetch = require('node-fetch');

// Configuration
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api/v1';

// Create a simple test image (1x1 PNG)
function createTestImage() {
  const pngData = Buffer.from([
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, // PNG signature
    0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, // IHDR chunk start
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, // 1x1 dimensions
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, // Bit depth, color type, compression, filter, interlace
    0xDE, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44, 0x41, // CRC and IDAT chunk start
    0x54, 0x08, 0x99, 0x01, 0x01, 0x01, 0x00, 0x00, // Image data
    0xFE, 0xFF, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01, // More data
    0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, // IEND chunk
    0xAE, 0x42, 0x60, 0x82 // CRC
  ]);
  
  const testImagePath = path.join(__dirname, 'test-avatar-debug.png');
  fs.writeFileSync(testImagePath, pngData);
  console.log('✅ Test image created:', testImagePath);
  return testImagePath;
}

async function debugAvatarUpload(authToken) {
  try {
    console.log('🐛 Starting avatar upload debug...');
    
    // First check avatar status
    console.log('\n📋 Checking current avatar status...');
    const statusResponse = await fetch(`${API_BASE_URL}/profile/avatar-debug`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (statusResponse.ok) {
      const statusResult = await statusResponse.json();
      console.log('📋 Current status:', JSON.stringify(statusResult, null, 2));
    } else {
      console.error('❌ Failed to get status:', await statusResponse.text());
    }
    
    // Create test image
    const imagePath = createTestImage();
    
    // Test upload with debug endpoint
    console.log('\n🚀 Testing avatar upload with debug...');
    const form = new FormData();
    form.append('avatar', fs.createReadStream(imagePath), {
      filename: 'test-avatar-debug.png',
      contentType: 'image/png'
    });
    
    const uploadResponse = await fetch(`${API_BASE_URL}/profile/avatar-debug`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        ...form.getHeaders()
      },
      body: form
    });
    
    const uploadResult = await uploadResponse.json();
    
    if (uploadResponse.ok) {
      console.log('✅ Debug upload successful!');
      console.log('📸 Full debug info:', JSON.stringify(uploadResult, null, 2));
      
      // Check status again after upload
      console.log('\n📋 Checking status after upload...');
      const afterStatusResponse = await fetch(`${API_BASE_URL}/profile/avatar-debug`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (afterStatusResponse.ok) {
        const afterStatusResult = await afterStatusResponse.json();
        console.log('📋 Status after upload:', JSON.stringify(afterStatusResult, null, 2));
      }
      
    } else {
      console.error('❌ Debug upload failed:', uploadResult);
    }
    
  } catch (error) {
    console.error('❌ Debug test error:', error.message);
  } finally {
    // Cleanup
    const testImagePath = path.join(__dirname, 'test-avatar-debug.png');
    if (fs.existsSync(testImagePath)) {
      fs.unlinkSync(testImagePath);
      console.log('🧹 Test image cleaned up');
    }
  }
}

// Check if dependencies are available
try {
  require('form-data');
  require('node-fetch');
} catch (error) {
  console.error('❌ Missing dependencies. Please install:');
  console.error('npm install form-data node-fetch');
  process.exit(1);
}

// Run test if auth token is provided
const authToken = process.argv[2];
if (!authToken) {
  console.log('📖 Usage: node debug-avatar-upload.js <auth-token>');
  console.log('📖 Example: node debug-avatar-upload.js eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...');
  process.exit(1);
}

debugAvatarUpload(authToken);
