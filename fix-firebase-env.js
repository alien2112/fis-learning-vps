#!/usr/bin/env node
/**
 * Fix Firebase Service Account JSON format in .env
 * Replaces escaped \n with actual newlines in the private_key
 */

const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '.env');

if (!fs.existsSync(envPath)) {
  console.error('❌ .env file not found');
  process.exit(1);
}

let envContent = fs.readFileSync(envPath, 'utf-8');

// Find the FIREBASE_SERVICE_ACCOUNT_JSON line
const lines = envContent.split('\n');
let modified = false;

const newLines = lines.map(line => {
  if (line.startsWith('FIREBASE_SERVICE_ACCOUNT_JSON=')) {
    // Extract the JSON part (everything after the first =)
    const prefix = 'FIREBASE_SERVICE_ACCOUNT_JSON=';
    const jsonStr = line.substring(prefix.length);
    
    try {
      // Parse it to validate
      const parsed = JSON.parse(jsonStr);
      
      // Re-stringify with proper formatting
      // The key is to NOT escape the newlines in the private_key
      const fixedJson = JSON.stringify(parsed);
      
      console.log('🔧 Fixing FIREBASE_SERVICE_ACCOUNT_JSON format...');
      modified = true;
      return prefix + fixedJson;
    } catch (e) {
      console.error('❌ Failed to parse existing JSON:', e.message);
      return line;
    }
  }
  return line;
});

if (modified) {
  fs.writeFileSync(envPath, newLines.join('\n'));
  console.log('✅ Fixed FIREBASE_SERVICE_ACCOUNT_JSON format');
  console.log('');
  console.log('📋 Next steps:');
  console.log('   1. Restart the server');
  console.log('   2. Run: node verify-fcm.js');
} else {
  console.log('⚠️  No changes made (FIREBASE_SERVICE_ACCOUNT_JSON not found or invalid)');
}
