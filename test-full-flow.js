const axios = require('axios');

async function testFullFlow() {
  const baseUrl = 'http://localhost:3000/api/v1';
  const parentPhone = '01221918757';
  const studentPhone = '01206518496';

  try {
    console.log('Step 1: Get student auth token...');
    // First get student token
    const studentLogin = await axios.post(`${baseUrl}/auth/login`, {
      phone: studentPhone,
      password: 'password123' // You may need to adjust this
    });
    
    const studentToken = studentLogin.data.data.token.access_token;
    console.log('Student login successful');

    console.log('Step 2: Generate QR token for student...');
    // Generate QR token for student
    const qrResponse = await axios.post(`${baseUrl}/parents/qr/generate`, {}, {
      headers: {
        'Authorization': `Bearer ${studentToken}`,
        'Content-Type': 'application/json'
      }
    });
    
    const qrData = qrResponse.data.data.link_code; // 6-character code
    console.log('QR token generated:', qrData);

    console.log('Step 3: Parent login with QR...');
    // Parent login with QR
    const parentResponse = await axios.post(`${baseUrl}/parents/confirm-qr`, {
      qr_data: qrData,
      parent_phone: parentPhone
    }, {
      headers: {
        'Content-Type': 'application/json'
      }
    });

    console.log('Parent login successful:', parentResponse.data);

  } catch (error) {
    console.log('Error:', error.response?.data || error.message);
    if (error.response?.status) {
      console.log('Status:', error.response.status);
    }
  }
}

testFullFlow();
