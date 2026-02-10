// Test different login scenarios
async function testDifferentLogins() {
  console.log('Testing different login scenarios...\n');

  const testCases = [
    {
      name: 'Student with correct password',
      email: 'student.test@fislearning.com',
      password: 'TestStudent123!'
    },
    {
      name: 'Student with wrong password',
      email: 'student.test@fislearning.com',
      password: 'WrongPassword123!'
    },
    {
      name: 'Parent with correct password',
      email: 'parent.test@fislearning.com',
      password: 'TestParent123!'
    },
    {
      name: 'Non-existent user',
      email: 'nonexistent@test.com',
      password: 'TestPassword123!'
    }
  ];

  for (const testCase of testCases) {
    console.log(`=== ${testCase.name} ===`);
    try {
      const response = await fetch(`http://localhost:3000/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: testCase.email,
          password: testCase.password
        })
      });

      const data = await response.json();
      
      console.log(`Status: ${response.status}`);
      console.log(`Success: ${response.ok}`);
      console.log(`Response: ${JSON.stringify(data, null, 2)}`);
      console.log('');
      
      // Wait a bit between requests to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 1000));
      
    } catch (error) {
      console.error(`Error: ${error.message}\n`);
    }
  }
}

testDifferentLogins();
