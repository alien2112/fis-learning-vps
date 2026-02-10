// Simple example of sending the AI chat message
// Replace the placeholders with actual values

const requestPayload = {
  "message": "Explain photosynthesis",
  "material_id": "{{materialId}}",  // Replace with actual UUID
  "conversation_id": "{{conversationId}}" // Replace with actual UUID or omit for new conversation
};

// Example using curl:
console.log('=== CURL COMMAND ===');
console.log(`curl -X POST http://localhost:3000/api/v1/ai/chat/message \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \\
  -d '${JSON.stringify(requestPayload, null, 2)}'`);

console.log('\n=== JAVASCRIPT FETCH EXAMPLE ===');
console.log(`
const response = await fetch('http://localhost:3000/api/v1/ai/chat/message', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer YOUR_ACCESS_TOKEN'
  },
  body: JSON.stringify(${JSON.stringify(requestPayload, null, 2)})
});

const data = await response.json();
console.log(data);
`);

console.log('\n=== POSTMAN EXAMPLE ===');
console.log('1. Method: POST');
console.log('2. URL: http://localhost:3000/api/v1/ai/chat/message');
console.log('3. Headers:');
console.log('   - Content-Type: application/json');
console.log('   - Authorization: Bearer YOUR_ACCESS_TOKEN');
console.log('4. Body (raw JSON):');
console.log(JSON.stringify(requestPayload, null, 2));

console.log('\n=== NOTES ===');
console.log('1. Get access_token from /api/v1/auth/login');
console.log('2. Get material_id from /api/v1/materials endpoint');
console.log('3. conversation_id is optional - omit to start new conversation');
console.log('4. Material must exist and be accessible to the user');
