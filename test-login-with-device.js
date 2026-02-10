/**
 * Test login with device registration
 * Usage: node test-login-with-device.js <fcm-token>
 */

async function testLoginWithDevice(fcmToken) {
  if (!fcmToken) {
    console.log('Usage: node test-login-with-device.js <fcm-token>');
    console.log('');
    console.log('To get FCM token from Flutter:');
    console.log('  String? token = await FirebaseMessaging.instance.getToken();');
    console.log('');
    console.log('Then run:');
    console.log('  node test-login-with-device.js <token>');
    return;
  }

  console.log('Testing login with device registration...\n');

  const response = await fetch('http://localhost:3000/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin.test@fislearning.com',
      password: 'password123',
      device_id: `test-device-${Date.now()}`,
      platform: 'android',
      push_token: fcmToken,
      device_name: 'Test Flutter Device'
    })
  });

  const data = await response.json();

  if (response.ok) {
    console.log('✅ Login successful');
    console.log('User:', data.user.email);
    console.log('Token:', data.session.access_token.substring(0, 50) + '...');
    console.log('');
    console.log('✅ Device should be registered with FCM token');
    console.log('Run broadcast test to send push notification:');
    console.log('  node test-notification-broadcast.js');
  } else {
    console.log('❌ Login failed:', data.error || data.errors);
  }
}

const token = process.argv[2];
testLoginWithDevice(token);
