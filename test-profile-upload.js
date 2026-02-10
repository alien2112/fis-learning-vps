const fs = require('fs');
const path = require('path');
const FormData = require('form-data');
const fetch = require('node-fetch');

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
  
  const testImagePath = path.join(__dirname, 'test-profile-upload.png');
  fs.writeFileSync(testImagePath, pngData);
  return testImagePath;
}

async function testProfileUpload(authToken) {
  try {
    console.log('🔍 Testing profile endpoint with file upload...\n');
    
    // Step 1: Get current profile
    console.log('📋 Step 1: Getting current profile...');
    const currentProfileResponse = await fetch(`${API_BASE_URL}/profile`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (!currentProfileResponse.ok) {
      console.error('❌ Failed to get current profile');
      return;
    }
    
    const currentProfile = await currentProfileResponse.json();
    console.log('✅ Current profile:', {
      name: currentProfile.profile.name,
      avatar_url: currentProfile.profile.avatar_url ? 'Set' : 'Not set'
    });
    
    // Step 2: Test profile update with file upload + text fields
    console.log('\n📤 Step 2: Testing profile update with avatar file + text fields...');
    const imagePath = createTestImage();
    
    const form = new FormData();
    form.append('avatar', fs.createReadStream(imagePath), {
      filename: 'test-profile-upload.png',
      contentType: 'image/png'
    });
    form.append('name', 'Test User Updated');
    form.append('bio', 'This is a test bio with avatar upload');
    
    const uploadResponse = await fetch(`${API_BASE_URL}/profile`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        ...form.getHeaders()
      },
      body: form
    });
    
    if (uploadResponse.ok) {
      const uploadResult = await uploadResponse.json();
      console.log('✅ Profile updated with avatar!');
      console.log('📝 Updated name:', uploadResult.profile.name);
      console.log('📝 Updated bio:', uploadResult.profile.bio);
      console.log('📸 Avatar uploaded:', uploadResult.avatar_uploaded ? 'Yes ✅' : 'No ❌');
      
      if (uploadResult.avatar_uploaded) {
        console.log('🔗 Avatar URL:', uploadResult.avatar_uploaded.url);
      }
    } else {
      console.error('❌ Profile upload failed:', await uploadResponse.text());
      fs.unlinkSync(imagePath);
      return;
    }
    
    // Step 3: Verify profile shows new avatar and data
    console.log('\n📋 Step 3: Verifying updated profile...');
    const updatedProfileResponse = await fetch(`${API_BASE_URL}/profile`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (updatedProfileResponse.ok) {
      const updatedProfile = await updatedProfileResponse.json();
      console.log('✅ Updated profile verified:');
      console.log('📝 Name:', updatedProfile.profile.name);
      console.log('📝 Bio:', updatedProfile.profile.bio);
      console.log('📸 Avatar:', updatedProfile.profile.avatar_url ? 'Set ✅' : 'Not set ❌');
      
      if (updatedProfile.profile.avatar_url) {
        console.log('🔗 Avatar URL:', updatedProfile.profile.avatar_url);
      }
    }
    
    // Step 4: Test text-only update (no file)
    console.log('\n📝 Step 4: Testing text-only profile update...');
    const textOnlyResponse = await fetch(`${API_BASE_URL}/profile`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: 'Text Only Update',
        bio: 'Updated without file upload'
      })
    });
    
    if (textOnlyResponse.ok) {
      const textOnlyResult = await textOnlyResponse.json();
      console.log('✅ Text-only update works!');
      console.log('📝 Name:', textOnlyResult.profile.name);
      console.log('📝 Bio:', textOnlyResult.profile.bio);
      console.log('📸 Avatar preserved:', textOnlyResult.profile.avatar_url ? 'Yes ✅' : 'No ❌');
    } else {
      console.error('❌ Text-only update failed:', await textOnlyResponse.text());
    }
    
    // Cleanup
    fs.unlinkSync(imagePath);
    console.log('\n🧹 Test completed successfully!');
    
  } catch (error) {
    console.error('❌ Test error:', error.message);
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
  console.log('📖 Usage: node test-profile-upload.js <auth-token>');
  console.log('📖 Example: node test-profile-upload.js eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...');
  process.exit(1);
}

testProfileUpload(authToken);
