const fs = require('fs');
const path = require('path');
const FormData = require('form-data');

// Use built-in fetch for Node.js 18+ or require node-fetch v2
let fetch;
try {
  fetch = require('node-fetch');
} catch (error) {
  // Use built-in fetch for Node.js 18+
  if (typeof globalThis.fetch === 'undefined') {
    console.error('❌ Please install node-fetch v2: npm install node-fetch@2');
    process.exit(1);
  }
  fetch = globalThis.fetch;
}

// Configuration
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api/v1';

// Create a simple test image
function createTestImage() {
  const pngData = Buffer.from([
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
    0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xDE, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44, 0x41,
    0x54, 0x08, 0x99, 0x01, 0x01, 0x01, 0x00, 0x00,
    0xFE, 0xFF, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01,
    0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44,
    0xAE, 0x42, 0x60, 0x82
  ]);
  
  const testImagePath = path.join(__dirname, 'debug-avatar-test.png');
  fs.writeFileSync(testImagePath, pngData);
  console.log('✅ Test image created:', testImagePath);
  return testImagePath;
}

async function comprehensiveDebugTest(authToken) {
  try {
    console.log('🔍 === COMPREHENSIVE AVATAR UPLOAD DEBUG ===\n');
    
    // Step 1: Check database state
    console.log('📊 Step 1: Checking current database state...');
    const profileResponse = await fetch(`${API_BASE_URL}/profile`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (profileResponse.ok) {
      const profile = await profileResponse.json();
      console.log('✅ Current profile state:');
      console.log('   Name:', profile.profile.name);
      console.log('   Avatar URL:', profile.profile.avatar_url || 'Not set');
      console.log('   Avatar Status:', profile.profile.avatar_url ? 'Set' : 'Not set');
    } else {
      console.error('❌ Failed to get profile');
      return;
    }
    
    // Step 2: Test with debug endpoint
    console.log('\n🐛 Step 2: Testing with debug upload endpoint...');
    const imagePath = createTestImage();
    
    const form = new FormData();
    form.append('avatar', fs.createReadStream(imagePath), {
      filename: 'debug-avatar-test.png',
      contentType: 'image/png'
    });
    form.append('name', 'Debug Test User');
    
    console.log('📤 Sending request to debug endpoint...');
    const debugResponse = await fetch(`${API_BASE_URL}/profile/debug-upload`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        ...form.getHeaders()
      },
      body: form
    });
    
    const debugResult = await debugResponse.json();
    
    if (debugResponse.ok) {
      console.log('✅ Debug upload successful!');
      console.log('📸 Debug response:', JSON.stringify(debugResult, null, 2));
    } else {
      console.error('❌ Debug upload failed:');
      console.error('Status:', debugResponse.status);
      console.error('Response:', JSON.stringify(debugResult, null, 2));
    }
    
    // Step 3: Check if file appears in database
    console.log('\n📋 Step 3: Checking if avatar appears in database...');
    const afterUploadResponse = await fetch(`${API_BASE_URL}/profile`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (afterUploadResponse.ok) {
      const afterUploadProfile = await afterUploadResponse.json();
      console.log('✅ Profile after upload:');
      console.log('   Name:', afterUploadProfile.profile.name);
      console.log('   Avatar URL:', afterUploadProfile.profile.avatar_url || 'Not set');
      console.log('   Avatar Status:', afterUploadProfile.profile.avatar_url ? 'Set ✅' : 'Not set ❌');
      
      if (afterUploadProfile.profile.avatar_url) {
        console.log('   🔗 Full URL:', afterUploadProfile.profile.avatar_url);
        
        // Test if URL is accessible
        console.log('\n🌐 Step 4: Testing avatar URL accessibility...');
        try {
          const avatarTestResponse = await fetch(afterUploadProfile.profile.avatar_url, {
            method: 'HEAD'
          });
          
          if (avatarTestResponse.ok) {
            console.log('✅ Avatar URL is accessible!');
            console.log('   Content-Type:', avatarTestResponse.headers.get('content-type'));
            console.log('   Content-Length:', avatarTestResponse.headers.get('content-length'));
          } else {
            console.log('❌ Avatar URL not accessible:', avatarTestResponse.status);
          }
        } catch (urlError) {
          console.log('❌ Error testing avatar URL:', urlError.message);
        }
      }
    }
    
    // Step 5: Test regular profile endpoint with file
    console.log('\n📝 Step 5: Testing regular profile endpoint with file...');
    const form2 = new FormData();
    form2.append('avatar', fs.createReadStream(imagePath), {
      filename: 'regular-test.png',
      contentType: 'image/png'
    });
    form2.append('bio', 'Testing regular endpoint');
    
    const regularResponse = await fetch(`${API_BASE_URL}/profile`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        ...form2.getHeaders()
      },
      body: form2
    });
    
    if (regularResponse.ok) {
      const regularResult = await regularResponse.json();
      console.log('✅ Regular endpoint works!');
      console.log('   Avatar uploaded:', regularResult.avatar_uploaded ? 'Yes ✅' : 'No ❌');
      if (regularResult.avatar_uploaded) {
        console.log('   Avatar URL:', regularResult.avatar_uploaded.url);
      }
    } else {
      console.error('❌ Regular endpoint failed:');
      console.error('Response:', await regularResponse.text());
    }
    
    // Cleanup
    fs.unlinkSync(imagePath);
    console.log('\n🧹 Test completed and cleaned up');
    
    console.log('\n📖 === DEBUG SUMMARY ===');
    console.log('1. Check server console for 🐛 debug messages');
    console.log('2. Run complete_avatar_debug.sql in Supabase SQL Editor');
    console.log('3. Verify bucket exists and RLS policies are correct');
    console.log('4. Check .env file has AVATAR_BUCKET_NAME=avatars');
    
  } catch (error) {
    console.error('❌ Comprehensive test error:', error.message);
  }
}

// Check dependencies
try {
  require('form-data');
  require('node-fetch');
} catch (error) {
  console.error('❌ Missing dependencies: npm install form-data node-fetch');
  process.exit(1);
}

// Run test
const authToken = process.argv[2];
if (!authToken) {
  console.log('📖 Usage: node comprehensive-avatar-debug.js <auth-token>');
  console.log('📖 Example: node comprehensive-avatar-debug.js eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...');
  process.exit(1);
}

comprehensiveDebugTest(authToken);
