// Send AI chat message with material context
async function sendAIMessage() {
  const accessToken = 'YOUR_ACCESS_TOKEN_HERE'; // Replace with valid token from login
  const materialId = 'YOUR_MATERIAL_ID_HERE';   // Replace with actual material UUID
  const conversationId = 'YOUR_CONVERSATION_ID_HERE'; // Replace or omit for new conversation

  console.log('Sending AI chat message...\n');

  try {
    const response = await fetch('http://localhost:3000/api/v1/ai/chat/message', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`
      },
      body: JSON.stringify({
        message: "Explain photosynthesis",
        material_id: materialId,
        conversation_id: conversationId
      })
    });

    const data = await response.json();
    
    console.log(`Status: ${response.status}`);
    console.log(`Success: ${response.ok}`);
    console.log('Response:', JSON.stringify(data, null, 2));

    if (response.ok) {
      console.log('\n✓ Message sent successfully!');
      if (data.conversation_id) {
        console.log(`New conversation ID: ${data.conversation_id}`);
      }
    } else {
      console.log('\n✗ Failed to send message');
    }

  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Helper function to get materials (for finding material_id)
async function getMaterials() {
  const accessToken = 'YOUR_ACCESS_TOKEN_HERE'; // Replace with valid token

  try {
    const response = await fetch('http://localhost:3000/api/v1/materials', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${accessToken}`
      }
    });

    if (response.ok) {
      const data = await response.json();
      console.log('Available materials:');
      data.materials?.forEach((material, index) => {
        console.log(`${index + 1}. ${material.title} (ID: ${material.id})`);
      });
    } else {
      console.log('Failed to get materials');
    }
  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Run the functions
console.log('=== Step 1: Get Available Materials ===');
getMaterials().then(() => {
  console.log('\n=== Step 2: Send AI Message ===');
  sendAIMessage();
});
