#!/usr/bin/env node

require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function checkSchema() {
  try {
    // Try to insert a simple notification
    const { data, error } = await supabase
      .from('notifications')
      .insert({
        user_id: '009fc1f8-c506-41fe-8c1e-086d2e8d8a91',
        type: 'system_announcement',
        title: 'Test',
        message: 'Test message',
        priority: 'normal',
        channels: ['in_app'],
        delivered_channels: ['in_app']
      })
      .select();

    if (error) {
      console.error('Error inserting notification:', error);
    } else {
      console.log('✓ Successfully inserted notification:', data[0].id);
    }
  } catch (error) {
    console.error('Unexpected error:', error.message);
  }
}

checkSchema();
