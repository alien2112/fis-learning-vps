#!/usr/bin/env node
/**
 * Debug Firebase JSON parsing
 */

require('dotenv').config();

const envJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

console.log('Raw env var exists:', !!envJson);
console.log('First 200 chars:', envJson?.substring(0, 200));
console.log('');

try {
  const parsed = JSON.parse(envJson);
  console.log('✅ JSON parsed successfully');
  console.log('Project ID:', parsed.project_id);
  console.log('Client email:', parsed.client_email);
  console.log('');
  console.log('Private key first 100 chars:', parsed.private_key?.substring(0, 100));
  console.log('');
  console.log('Contains \\n:', parsed.private_key?.includes('\\n'));
  console.log('Contains actual newlines:', parsed.private_key?.includes('\n'));
  console.log('Starts with -----BEGIN:', parsed.private_key?.startsWith('-----BEGIN PRIVATE KEY-----'));
  
  // Try fixing it
  let fixed = parsed.private_key;
  if (fixed && fixed.includes('\\n')) {
    fixed = fixed.replace(/\\n/g, '\n');
    console.log('');
    console.log('✅ Fixed private key');
    console.log('Fixed key starts with:', fixed.substring(0, 50));
  }
} catch (e) {
  console.error('❌ JSON parse error:', e.message);
}
