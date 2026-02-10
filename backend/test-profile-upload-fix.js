/**
 * Test Profile Image Upload Fix
 * This script tests the fix for the LIMIT_UNEXPECTED_FILE error
 */

const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

// Test configuration
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000';
const API_PREFIX = process.env.API_PREFIX || '/api/v1';

// Test token - you need to replace this with a valid token
const TEST_TOKEN = process.env.TEST_TOKEN || 'your-test-token-here';

async function testProfileUpload() {
  console.log('🧪 Testing Profile Image Upload Fix...\n');

  try {
    // Create a simple test image buffer (1x1 PNG)
    const testImageBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      'base64'
    );

    // Test different field names that should now work
    const fieldNames = ['avatar', 'profile_image', 'profileImage', 'image', 'photo'];

    for (const fieldName of fieldNames) {
      console.log(`Testing field name: ${fieldName}`);
      
      const form = new FormData();
      form.append(fieldName, testImageBuffer, {
        filename: 'test-avatar.png',
        contentType: 'image/png'
      });
      
      // Add some profile data
      form.append('name', 'Test User');
      form.append('bio', 'Testing profile upload');

      try {
        const response = await fetch(`${API_BASE_URL}${API_PREFIX}/profile`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${TEST_TOKEN}`,
            ...form.getHeaders()
          },
          body: form
        });

        const result = await response.json();
        
        if (response.ok) {
          console.log(`✅ ${fieldName}: Success - ${result.message || 'Profile updated'}`);
          if (result.avatar_uploaded) {
            console.log(`   Avatar URL: ${result.avatar_uploaded.url}`);
          }
        } else {
          console.log(`❌ ${fieldName}: Failed - ${result.error} (${result.code})`);
          if (result.details) {
            console.log(`   Details: ${JSON.stringify(result.details)}`);
          }
        }
      } catch (error) {
        console.log(`❌ ${fieldName}: Network error - ${error.message}`);
      }
      
      console.log(''); // Empty line for readability
    }

    // Test invalid field name (should fail gracefully)
    console.log('Testing invalid field name: invalid_field');
    const invalidForm = new FormData();
    invalidForm.append('invalid_field', testImageBuffer, {
      filename: 'test-avatar.png',
      contentType: 'image/png'
    });

    try {
      const response = await fetch(`${API_BASE_URL}${API_PREFIX}/profile`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${TEST_TOKEN}`,
          ...invalidForm.getHeaders()
        },
        body: invalidForm
      });

      const result = await response.json();
      
      if (response.ok) {
        console.log('✅ invalid_field: Unexpected success');
      } else {
        console.log(`✅ invalid_field: Correctly failed - ${result.error} (${result.code})`);
      }
    } catch (error) {
      console.log(`❌ invalid_field: Network error - ${error.message}`);
    }

  } catch (error) {
    console.error('❌ Test setup failed:', error.message);
  }
}

// Check if we have the required dependencies
if (typeof FormData === 'undefined') {
  console.log('❌ Form-data package not found. Please install it with: npm install form-data');
  process.exit(1);
}

if (typeof fetch === 'undefined') {
  console.log('❌ Fetch not available. Please install node-fetch or use Node 18+');
  process.exit(1);
}

// Run the test
console.log('📋 Profile Image Upload Fix Test');
console.log('=====================================\n');
console.log('This test will verify that the profile upload now accepts multiple field names:');
console.log('- avatar');
console.log('- profile_image');
console.log('- profileImage');
console.log('- image');
console.log('- photo');
console.log('\nMake sure the server is running and you have a valid test token.\n');

if (TEST_TOKEN === 'your-test-token-here') {
  console.log('⚠️  Please set a valid TEST_TOKEN environment variable:');
  console.log('   TEST_TOKEN=your-jwt-token node test-profile-upload-fix.js');
  console.log('\nOr run it like this:');
  console.log('   TEST_TOKEN=your-jwt-token node test-profile-upload-fix.js');
} else {
  testProfileUpload();
}
