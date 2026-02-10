const axios = require('axios');

async function testQrLogin() {
  try {
    const response = await axios.post('http://localhost:3000/api/v1/parents/confirm-qr', {
      qr_data: 'ABC123', // 6-character test code
      parent_phone: '01221918757'
    }, {
      headers: {
        'Content-Type': 'application/json'
      }
    });

    console.log('Success:', response.data);
  } catch (error) {
    console.log('Error:', error.response?.data || error.message);
    if (error.response?.status) {
      console.log('Status:', error.response.status);
    }
  }
}

testQrLogin();
