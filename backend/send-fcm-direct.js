/**
 * Send direct FCM notification to a token
 * Usage: node send-fcm-direct.js <fcm-token>
 */

require('dotenv').config();

const admin = require('firebase-admin');

// Initialize Firebase Admin
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
if (!serviceAccountPath) {
  console.error('FIREBASE_SERVICE_ACCOUNT_PATH not set');
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert(require(serviceAccountPath))
});

async function sendNotification(token) {
  const message = {
    token: token,
    notification: {
      title: '🔔 FCM Test from FIS Learning',
      body: 'This is a direct FCM push notification test!',
    },
    data: {
      type: 'test',
      timestamp: new Date().toISOString(),
    },
    android: {
      priority: 'high',
      notification: {
        channelId: 'default',
        sound: 'default',
      },
    },
  };

  try {
    const response = await admin.messaging().send(message);
    console.log('✅ FCM Notification sent successfully!');
    console.log('   Message ID:', response);
    console.log('');
    console.log('📱 Check your phone for the notification!');
  } catch (error) {
    console.error('❌ Failed to send FCM:', error.message);
    if (error.code === 'messaging/registration-token-not-registered') {
      console.log('   Token is not registered with Firebase.');
    }
  }
}

const token = process.argv[2];
if (!token) {
  console.log('Usage: node send-fcm-direct.js <fcm-token>');
  process.exit(1);
}

sendNotification(token);
