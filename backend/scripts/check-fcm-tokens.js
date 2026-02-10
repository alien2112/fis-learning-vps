/**
 * Script to check FCM tokens for a specific user
 * Usage: node scripts/check-fcm-tokens.js
 */

require('dotenv').config();
const { supabaseAdmin } = require('../src/config/supabase');

async function checkFCMTokens() {
  try {
    const userId = '19ffd2d8-e4e6-40b3-862c-a76ae2fe53b6';
    
    console.log(`🔍 Checking FCM tokens for user: ${userId}`);
    
    const { data, error } = await supabaseAdmin
      .from('user_devices')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('❌ Error fetching devices:', error);
      return;
    }

    if (!data || data.length === 0) {
      console.log('📱 No active devices found for this user');
      return;
    }

    console.log(`📱 Found ${data.length} active device(s):`);
    
    data.forEach((device, index) => {
      console.log(`\n--- Device ${index + 1} ---`);
      console.log(`ID: ${device.id}`);
      console.log(`Device ID: ${device.device_id}`);
      console.log(`Device Name: ${device.device_name}`);
      console.log(`Platform: ${device.platform}`);
      console.log(`Push Token: ${device.push_token ? '✅ Present' : '❌ Missing'}`);
      console.log(`Push Token Type: ${device.push_token_type || 'N/A'}`);
      console.log(`Last Active: ${device.last_active_at}`);
      console.log(`Created: ${device.created_at}`);
      
      if (device.push_token) {
        console.log(`Token (first 20 chars): ${device.push_token.substring(0, 20)}...`);
      }
    });
    
  } catch (error) {
    console.error('❌ Error checking FCM tokens:', error.message);
  }
}

// Run the script
checkFCMTokens();
