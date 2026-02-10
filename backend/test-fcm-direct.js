/**
 * Direct Firebase FCM Test
 * Run this from backend directory: node test-fcm-direct.js
 */

require('dotenv').config();

const admin = require('firebase-admin');
const { supabaseAdmin } = require('./src/config/supabase');

async function testFCM() {
  console.log('🔥 Testing Firebase FCM Directly\n');
  
  // 1. Check env var
  const envJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  console.log('1. Env var exists:', !!envJson);
  
  if (!envJson) {
    console.log('❌ No FIREBASE_SERVICE_ACCOUNT_JSON found');
    return;
  }
  
  // 2. Parse and initialize
  try {
    let jsonStr = envJson.trim();
    
    // Remove surrounding quotes if present
    if (jsonStr.startsWith('"') && jsonStr.endsWith('"')) {
      jsonStr = jsonStr.slice(1, -1);
    }
    
    const serviceAccount = JSON.parse(jsonStr);
    
    // Fix newlines
    if (serviceAccount.private_key && serviceAccount.private_key.includes('\\n')) {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }
    
    console.log('2. ✅ JSON parsed');
    console.log('   Project:', serviceAccount.project_id);
    console.log('   Email:', serviceAccount.client_email);
    
    // 3. Initialize Firebase
    const credential = admin.credential.cert(serviceAccount);
    admin.initializeApp({ credential });
    console.log('3. ✅ Firebase initialized');
    
    // 4. Test messaging
    const messaging = admin.messaging();
    console.log('4. ✅ Messaging available');
    
    // 5. Check for devices in database
    const { data: devices, error } = await supabaseAdmin
      .from('user_devices')
      .select('id, user_id, push_token, platform')
      .not('push_token', 'is', null)
      .eq('is_active', true)
      .limit(5);
    
    if (error) {
      console.log('5. ❌ Database error:', error.message);
      return;
    }
    
    console.log(`5. Found ${devices?.length || 0} devices with FCM tokens`);
    
    if (!devices || devices.length === 0) {
      console.log('\n⚠️  No devices have FCM tokens registered yet.');
      console.log('   Flutter apps need to:');
      console.log('   1. Call FirebaseMessaging.instance.getToken()');
      console.log('   2. Send token to backend POST /api/v1/users/devices');
      return;
    }
    
    // 6. Try to send to first device
    const device = devices[0];
    console.log(`\n6. Testing send to device: ${device.platform} (${device.push_token.substring(0, 20)}...)`);
    
    try {
      const result = await messaging.send({
        token: device.push_token,
        notification: {
          title: '🔥 FCM Test',
          body: 'This is a direct Firebase test message!',
        },
        data: {
          type: 'test',
          timestamp: Date.now().toString(),
        },
      });
      
      console.log('✅ Message sent successfully!');
      console.log('   Message ID:', result);
      
    } catch (sendError) {
      console.log('❌ Send failed:', sendError.message);
      console.log('   Code:', sendError.code);
      
      if (sendError.code === 'messaging/registration-token-not-registered') {
        console.log('\n⚠️  Token is invalid or expired');
        console.log('   The Flutter app needs to refresh its token');
      }
    }
    
  } catch (error) {
    console.log('❌ Error:', error.message);
    console.log('Stack:', error.stack);
  }
}

testFCM();
