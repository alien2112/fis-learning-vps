const fs = require('fs');
const path = require('path');
const FormData = require('form-data');
const fetch = require('node-fetch');

// Configuration
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api/v1';
const TEST_IMAGE_PATH = path.join(__dirname, 'test-avatar.png');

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
  
  fs.writeFileSync(TEST_IMAGE_PATH, pngData);
  console.log('✅ Test image created:', TEST_IMAGE_PATH);
  return TEST_IMAGE_PATH;
}

async function testAvatarUpload(authToken) {
  try {
    console.log('🚀 Testing avatar upload...');
    
    // Create test image
    const imagePath = createTestImage();
    
    // Create form data
    const form = new FormData();
    form.append('avatar', fs.createReadStream(imagePath), {
      filename: 'test-avatar.png',
      contentType: 'image/png'
    });
    
    // Make request
    const response = await fetch(`${API_BASE_URL}/profile/avatar`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        ...form.getHeaders()
      },
      body: form
    });
    
    const result = await response.json();
    
    if (response.ok) {
      console.log('✅ Avatar upload successful!');
      console.log('📸 Avatar URL:', result.avatar.url);
      console.log('👤 User updated:', result.user);
      
      // Test avatar deletion
      console.log('\n🗑️  Testing avatar deletion...');
      const deleteResponse = await fetch(`${API_BASE_URL}/profile/avatar`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        }
      });
      
      const deleteResult = await deleteResponse.json();
      
      if (deleteResponse.ok) {
        console.log('✅ Avatar deletion successful!');
        console.log('👤 User after deletion:', deleteResult.user);
      } else {
        console.error('❌ Avatar deletion failed:', deleteResult);
      }
    } else {
      console.error('❌ Avatar upload failed:', result);
    }
    
  } catch (error) {
    console.error('❌ Test error:', error.message);
  } finally {
    // Cleanup
    if (fs.existsSync(TEST_IMAGE_PATH)) {
      fs.unlinkSync(TEST_IMAGE_PATH);
      console.log('🧹 Test image cleaned up');
    }
  }
}

// Check if form-data and node-fetch are available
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
  console.log('📖 Usage: node test-avatar-upload.js <auth-token>');
  console.log('📖 Example: node test-avatar-upload.js eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...');
  process.exit(1);
}

testAvatarUpload(authToken);
