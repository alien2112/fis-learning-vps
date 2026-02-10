// Test banner upload endpoint
const fetch = require('node-fetch');

async function testBannerUpload() {
  try {
    // First, try to access the upload endpoint without file
    const response = await fetch('http://localhost:3000/api/v1/banners/upload-only', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // You'll need to add a real admin token here
        // 'Authorization': 'Bearer YOUR_ADMIN_TOKEN'
      }
    });

    console.log('Status:', response.status);
    console.log('Response:', await response.text());
  } catch (error) {
    console.error('Error:', error.message);
  }
}

testBannerUpload();
