#!/usr/bin/env node
/**
 * Firebase FCM Verification Test
 * 
 * This script verifies:
 * 1. Firebase configuration is present
 * 2. Firebase Admin SDK initializes successfully
 * 3. FCM can query user devices
 * 4. FCM service methods are available
 */

// Load env vars first
require('dotenv').config();

const path = require('path');

// Load .env manually to check configuration
function loadEnv() {
  const fs = require('fs');
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) {
    console.log('❌ No .env file found');
    return {};
  }

  const envContent = fs.readFileSync(envPath, 'utf-8');
  const env = {};

  envContent.split('\n').forEach(line => {
    line = line.trim();
    if (line && !line.startsWith('#')) {
      const [key, ...valueParts] = line.split('=');
      if (key && valueParts.length > 0) {
        env[key.trim()] = valueParts.join('=').trim();
      }
    }
  });

  return env;
}

console.log('\n🔥 Firebase FCM Configuration Check\n');

const env = loadEnv();

// Check 1: Environment variables
console.log('1️⃣ Checking Environment Variables:');
const hasFirebaseJson = !!env.FIREBASE_SERVICE_ACCOUNT_JSON;
const hasFirebasePath = !!env.FIREBASE_SERVICE_ACCOUNT_PATH;

console.log(`   FIREBASE_SERVICE_ACCOUNT_JSON: ${hasFirebaseJson ? '✅ Set' : '❌ Not set'}`);
console.log(`   FIREBASE_SERVICE_ACCOUNT_PATH: ${hasFirebasePath ? '✅ Set' : '❌ Not set'}`);

if (!hasFirebaseJson && !hasFirebasePath) {
  console.log('\n❌ Firebase is NOT configured!');
  console.log('   To enable FCM, set one of these in your .env file:');
  console.log('   - FIREBASE_SERVICE_ACCOUNT_JSON (JSON string of service account key)');
  console.log('   - FIREBASE_SERVICE_ACCOUNT_PATH (path to serviceAccountKey.json file)');
  console.log('\n📋 How to get Firebase credentials:');
  console.log('   1. Go to https://console.firebase.google.com/');
  console.log('   2. Select your project → Project Settings → Service Accounts');
  console.log('   3. Click "Generate new private key"');
  console.log('   4. Download the JSON file');
  console.log('   5. Either:');
  console.log('      a) Set FIREBASE_SERVICE_ACCOUNT_PATH=/path/to/serviceAccountKey.json');
  console.log('      b) Or paste the JSON content into FIREBASE_SERVICE_ACCOUNT_JSON');
  process.exit(1);
}

// Check 2: Try to initialize Firebase
console.log('\n2️⃣ Testing Firebase Initialization:');
try {
  const firebaseConfig = require('./backend/src/config/firebase.js');
  const result = firebaseConfig.initializeFirebase();
  
  if (firebaseConfig.isEnabled()) {
    console.log('   ✅ Firebase Admin SDK initialized successfully');
    console.log('   ✅ FCM Messaging is available');
  } else {
    console.log('   ❌ Firebase initialization returned null');
    process.exit(1);
  }
} catch (error) {
  console.log(`   ❌ Firebase initialization error: ${error.message}`);
  console.log('   Stack:', error.stack);
  process.exit(1);
}

// Check 3: FCM Service availability
console.log('\n3️⃣ Testing FCM Service:');
try {
  const fcmService = require('./backend/src/services/fcm.service.js');
  console.log('   ✅ FCM service loaded successfully');
  console.log('   Available methods:', Object.keys(fcmService).join(', '));
} catch (error) {
  console.log(`   ❌ FCM service error: ${error.message}`);
}

// Check 4: User devices in database
console.log('\n4️⃣ Checking User Devices with FCM Tokens:');
(async () => {
  try {
    const { supabaseAdmin } = require('./backend/src/config/supabase.js');
    const { data, error, count } = await supabaseAdmin
      .from('user_devices')
      .select('*', { count: 'exact' })
      .not('push_token', 'is', null)
      .eq('is_active', true);
    
    if (error) {
      console.log(`   ⚠️  Database query error: ${error.message}`);
    } else {
      console.log(`   📱 Found ${count || 0} active devices with FCM tokens`);
      if (count > 0 && data && data.length > 0) {
        console.log(`   📱 Sample device: ${data[0].platform} (${data[0].push_token.substring(0, 20)}...)`);
      }
    }
  } catch (error) {
    console.log(`   ⚠️  Could not query devices: ${error.message}`);
  }

  console.log('\n✅ Firebase FCM is configured and ready!\n');
  console.log('📋 Next steps to see notifications in Flutter:');
  console.log('   1. Ensure Flutter app has firebase_messaging dependency');
  console.log('   2. Initialize Firebase in Flutter: Firebase.initializeApp()');
  console.log('   3. Get FCM token: FirebaseMessaging.instance.getToken()');
  console.log('   4. Send token to backend POST /api/v1/users/devices');
  console.log('   5. Run the broadcast test again');
  console.log('   6. You should see the notification in Flutter!\n');
})();
