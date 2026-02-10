// Load environment variables
const fs = require('fs');
const path = require('path');

function loadEnv() {
  const envPath = path.join(__dirname, '.env');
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

async function testLogin() {
  const env = loadEnv();
  const SUPABASE_URL = env.SUPABASE_URL;
  const SUPABASE_ANON_KEY = env.SUPABASE_ANON_KEY;

  console.log('Testing login with student credentials...');
  console.log(`URL: ${SUPABASE_URL}`);
  console.log(`Key: ${SUPABASE_ANON_KEY?.substring(0, 20)}...`);
  
  try {
    // Test 1: Direct Supabase auth
    console.log('\n=== Test 1: Direct Supabase Auth ===');
    const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: 'student.test@fislearning.com',
        password: 'TestStudent123!'
      })
    });

    const data = await response.json();
    
    console.log('Response status:', response.status);
    console.log('Response data:', JSON.stringify(data, null, 2));

    if (response.ok && data.access_token) {
      console.log('✓ Login successful via Supabase auth');
    } else {
      console.log('✗ Login failed via Supabase auth');
    }

    // Test 2: API endpoint login
    console.log('\n=== Test 2: API Endpoint Login ===');
    const apiResponse = await fetch(`http://localhost:3000/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: 'student.test@fislearning.com',
        password: 'TestStudent123!'
      })
    });

    const apiData = await apiResponse.json();
    
    console.log('API Response status:', apiResponse.status);
    console.log('API Response data:', JSON.stringify(apiData, null, 2));

    if (apiResponse.ok) {
      console.log('✓ Login successful via API');
    } else {
      console.log('✗ Login failed via API');
    }

  } catch (error) {
    console.error('Error:', error.message);
  }
}

testLogin();
