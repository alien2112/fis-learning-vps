/**
 * Script to send a notification to a specific user
 * Usage: node scripts/send-notification.js
 */

require('dotenv').config();
const notificationService = require('../src/services/notification.service');

async function sendNotificationToUser() {
  try {
    const userId = '19ffd2d8-e4e6-40b3-862c-a76ae2fe53b6';
    
    console.log(`📱 Sending notification to user: ${userId}`);
    
    const result = await notificationService.createNotification({
      userId: userId,
      type: 'system_announcement',
      title: 'Test Notification',
      message: 'This is a test notification sent via Firebase Cloud Messaging',
      priority: 'normal',
      actionUrl: null,
      actionData: {},
      metadata: {
        source: 'manual_script',
        timestamp: new Date().toISOString()
      }
    });

    if (result.success) {
      console.log('✅ Notification created successfully!');
      console.log('📋 Notification details:', JSON.stringify(result.notification, null, 2));
    } else {
      console.log('❌ Failed to create notification:', result.reason);
    }
    
  } catch (error) {
    console.error('❌ Error sending notification:', error.message);
    console.error('Stack:', error.stack);
  }
}

// Run the script
sendNotificationToUser();
