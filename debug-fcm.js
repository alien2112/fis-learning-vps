#!/usr/bin/env node
/**
 * Debug Firebase initialization in detail
 */

require('dotenv').config();

const admin = require('firebase-admin');

console.log('=== Firebase Debug ===\n');

const envJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
console.log('1. Env var exists:', !!envJson);
console.log('2. Env var length:', envJson?.length);
console.log('3. First 100 chars:', envJson?.substring(0, 100));
console.log('4. Starts with quote:', envJson?.startsWith('"'));
console.log('5. Ends with quote:', envJson?.endsWith('"'));

if (!envJson) {
  console.log('\n❌ No env var found');
  process.exit(1);
}

try {
  let jsonStr = envJson.trim();
  console.log('\n6. Trimmed length:', jsonStr.length);
  
  // Remove surrounding quotes if present
  if (jsonStr.startsWith('"') && jsonStr.endsWith('"')) {
    jsonStr = jsonStr.slice(1, -1);
    console.log('7. Removed surrounding quotes, new length:', jsonStr.length);
  }
  
  console.log('8. JSON string first 100 chars:', jsonStr.substring(0, 100));
  
  const serviceAccount = JSON.parse(jsonStr);
  console.log('\n9. ✅ JSON parsed successfully');
  console.log('10. Project ID:', serviceAccount.project_id);
  console.log('11. Client email:', serviceAccount.client_email);
  console.log('12. Has private_key:', !!serviceAccount.private_key);
  
  if (serviceAccount.private_key) {
    console.log('13. Private key starts with:', serviceAccount.private_key.substring(0, 30));
    console.log('14. Contains \\n:', serviceAccount.private_key.includes('\\n'));
    
    // Fix newlines
    if (serviceAccount.private_key.includes('\\n')) {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
      console.log('15. ✅ Fixed newlines in private key');
    }
    
    console.log('16. Key now starts with:', serviceAccount.private_key.substring(0, 30));
    console.log('17. Has actual newlines:', serviceAccount.private_key.includes('\n'));
  }
  
  // Try to create credential
  console.log('\n18. Creating credential...');
  const credential = admin.credential.cert(serviceAccount);
  console.log('19. ✅ Credential created');
  
  // Try to initialize
  console.log('20. Initializing Firebase...');
  const app = admin.initializeApp({ credential });
  console.log('21. ✅ Firebase initialized, app name:', app.name);
  
  const messaging = admin.messaging();
  console.log('22. ✅ Messaging available:', !!messaging);
  
} catch (error) {
  console.log('\n❌ Error:', error.message);
  console.log('Stack:', error.stack);
}
