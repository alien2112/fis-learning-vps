/**
 * Check FCM devices in database
 */

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

async function checkDevices() {
  console.log('Checking user_devices table for FCM tokens...\n');
  
  // Count total devices
  const { count: totalDevices, error: countError } = await supabase
    .from('user_devices')
    .select('*', { count: 'exact', head: true });
  
  if (countError) {
    console.error('Error counting devices:', countError.message);
    return;
  }
  
  console.log(`Total devices in database: ${totalDevices}`);
  
  // Count devices with FCM tokens
  const { count: fcmDevices, error: fcmError } = await supabase
    .from('user_devices')
    .select('*', { count: 'exact', head: true })
    .not('push_token', 'is', null)
    .eq('is_active', true);
  
  if (fcmError) {
    console.error('Error counting FCM devices:', fcmError.message);
    return;
  }
  
  console.log(`Devices with FCM tokens: ${fcmDevices}`);
  
  if (fcmDevices === 0) {
    console.log('\n⚠️  NO DEVICES HAVE FCM TOKENS!');
    console.log('\nThis is why Firebase messaging shows no data.');
    console.log('\nTo fix this, Flutter app needs to:');
    console.log('1. Get FCM token: FirebaseMessaging.instance.getToken()');
    console.log('2. Send to backend: POST /api/v1/settings/devices');
    console.log('   Body: {');
    console.log('     "device_id": "unique-device-id",');
    console.log('     "platform": "android",');
    console.log('     "push_token": "<fcm-token>",');
    console.log('     "push_token_type": "fcm"');
    console.log('   }');
  } else {
    // Show sample devices
    const { data: devices, error } = await supabase
      .from('user_devices')
      .select('user_id, device_id, platform, push_token, is_active')
      .not('push_token', 'is', null)
      .eq('is_active', true)
      .limit(3);
    
    if (!error && devices) {
      console.log('\nSample devices with FCM tokens:');
      devices.forEach(d => {
        console.log(`  - ${d.platform} (${d.device_id}): ${d.push_token.substring(0, 20)}...`);
      });
    }
  }
}

checkDevices();
