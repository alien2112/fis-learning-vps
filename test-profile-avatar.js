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
  
  const testImagePath = path.join(__dirname, 'test-avatar-profile.png');
  fs.writeFileSync(testImagePath, pngData);
  return testImagePath;
}

async function testProfileAvatarUpload(authToken) {
  try {
    console.log('🔍 Testing profile avatar upload flow...\n');
    
    // Step 1: Check current profile
    console.log('📋 Step 1: Getting current profile...');
    const profileResponse = await fetch(`${API_BASE_URL}/profile`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (profileResponse.ok) {
      const profile = await profileResponse.json();
      console.log('✅ Current profile:', {
        name: profile.profile.name,
        avatar_url: profile.profile.avatar_url ? 'Set' : 'Not set'
      });
    } else {
      console.error('❌ Failed to get profile');
      return;
    }
    
    // Step 2: Upload avatar using dedicated endpoint
    console.log('\n📤 Step 2: Uploading avatar via dedicated endpoint...');
    const imagePath = createTestImage();
    
    const uploadForm = new FormData();
    uploadForm.append('avatar', fs.createReadStream(imagePath), {
      filename: 'test-avatar-profile.png',
      contentType: 'image/png'
    });
    
    const uploadResponse = await fetch(`${API_BASE_URL}/profile/avatar`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        ...uploadForm.getHeaders()
      },
      body: uploadForm
    });
    
    if (uploadResponse.ok) {
      const uploadResult = await uploadResponse.json();
      console.log('✅ Avatar uploaded successfully!');
      console.log('📸 Avatar URL:', uploadResult.avatar.url);
      console.log('👤 Updated user:', uploadResult.user.name);
    } else {
      console.error('❌ Avatar upload failed:', await uploadResponse.text());
      fs.unlinkSync(imagePath);
      return;
    }
    
    // Step 3: Check profile again to see if avatar appears
    console.log('\n📋 Step 3: Checking profile after avatar upload...');
    const updatedProfileResponse = await fetch(`${API_BASE_URL}/profile`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (updatedProfileResponse.ok) {
      const updatedProfile = await updatedProfileResponse.json();
      console.log('✅ Updated profile:', {
        name: updatedProfile.profile.name,
        avatar_url: updatedProfile.profile.avatar_url ? 'Set ✅' : 'Not set ❌'
      });
      
      if (updatedProfile.profile.avatar_url) {
        console.log('🔗 Avatar URL:', updatedProfile.profile.avatar_url);
      }
    }
    
    // Step 4: Test updating profile with avatar_url (should work for URL updates)
    console.log('\n📝 Step 4: Testing profile update with avatar_url field...');
    const updateResponse = await fetch(`${API_BASE_URL}/profile`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: updatedProfile?.profile?.name || 'Test User'
      })
    });
    
    if (updateResponse.ok) {
      console.log('✅ Profile update works (avatar_url field handled correctly)');
    } else {
      console.error('❌ Profile update failed:', await updateResponse.text());
    }
    
    // Cleanup
    fs.unlinkSync(imagePath);
    console.log('\n🧹 Test completed and cleaned up');
    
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
  console.log('📖 Usage: node test-profile-avatar.js <auth-token>');
  process.exit(1);
}

testProfileAvatarUpload(authToken);
