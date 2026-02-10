/**
 * Test FCM - Send to a specific token
 * Usage: node test-fcm-send.js <fcm-token>
 */

const admin = require('firebase-admin');

// Initialize Firebase
const serviceAccount = require('./backend/firebase-service-account.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

async function sendTest(token) {
  if (!token) {
    console.log('Usage: node test-fcm-send.js <fcm-token>');
    console.log('');
    console.log('To get an FCM token from Flutter:');
    console.log('  String? token = await FirebaseMessaging.instance.getToken();');
    console.log('');
    console.log('Then run:');
    console.log('  node test-fcm-send.js <token>');
    return;
  }

  console.log('Sending test notification to:', token.substring(0, 20) + '...\n');

  try {
    const result = await admin.messaging().send({
      token: token,
      notification: {
        title: '🧪 FCM Test',
        body: 'This is a test from the backend!',
      },
      data: {
        type: 'test',
        timestamp: Date.now().toString(),
      },
      android: {
        priority: 'high',
        notification: {
          channelId: 'fis_learning_notifications',
        },
      },
    });

    console.log('✅ Message sent successfully!');
    console.log('Message ID:', result);
    console.log('');
    console.log('Check Firebase Console → Cloud Messaging → Reports');
    console.log('You should see the message in the dashboard.');

  } catch (error) {
    console.error('❌ Send failed:', error.message);
    console.error('Error code:', error.code);

    if (error.code === 'messaging/registration-token-not-registered') {
      console.log('');
      console.log('Token is invalid or expired. Get a new token from the Flutter app.');
    }
  }
}

// Get token from command line argument
const token = process.argv[2];
sendTest(token);
