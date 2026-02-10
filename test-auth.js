// Test Supabase Admin Authentication
const { supabaseAdmin } = require('./backend/src/config/supabase');

const token = "eyJhbGciOiJIUzI1NiIsImtpZCI6Im5JTnM1eDVlL054WkFjQkYiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJodHRwczovL3lqaGp0YXhldHhud2prdGJvYXB6LnN1cGFiYXNlLmNvL2F1dGgvdjEiLCJzdWIiOiJlM2ZhMjJiYy1mMDIyLTQ2MjYtOWJkZS1jZGEwYmRlZWZmNzIiLCJhdWQiOiJhdXRoZW50aWNhdGVkIiwiZXhwIjoxNzcxMTUzMzUxLCJpYXQiOjE3NzA1NDg1NTEsImVtYWlsIjoic2FsbWFhYmRlbW9oc2VuMTI2QGdtYWlsLmNvbSIsInBhcG5lIjoiIiwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiZW1haWwiLCJwcm92aWRlcnMiOlsiZW1haWwiXX0sInVzZXJfbWV0YWRhdGEiOnsiZW1haWwiOiJzYWxtYWFiZGVsbW9oc2VuMTI2QGdtYWlsLmNvbSIsImVtYWlsX3ZlcmlmaWVkIjp0cnVlLCJncmFkZSI6NCwibmFtZSI6IlNhbG1hIFNhZmkiLCJwaG9uZSI6IjAxMjA2NTE4NDk2IiwicGhvbmVfdmVyaWZpZWQiOmZhbHNlLCJyb2xlIjoic3R1ZGVudCIsInNjaG9vbCI6IklVIiwic3ViIjoiZTNmYTIyYmMtZjAyMi00NjI2LTliZGUtY2RhMGJkZWVmZjcyIiwidXNlcm5hbWUiOiJzYWxtYWFiZGVsbW9oc2VuMTI2In0sInJvbGUiOiJhdXRoZW50aWNhdGVkIiwiYWFsIjoiYWFsMSIsImFtciI6W3sibWV0aG9kIjoicGFzc3dvcmQiLCJ0aW1lc3RhbXAiOjE3NzA1NDg1NTF9XSwic2Vzc2lvbl9pZCI6IjUwMjU4ZDhjLWI2YjYtNGMwNi1iYjQ1LThmNmFlNGJkMTdiYyIsImlzX2Fub255bW91cyI6ZmFsc2V9.cyOeZTzCzB59PBQVTwA2HifyXkRS0m88B9fRT-18t7E";

async function testAuth() {
  console.log('Testing Supabase Admin Authentication...');
  
  try {
    console.log('Token:', token.substring(0, 50) + '...');
    
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    
    if (error) {
      console.error('❌ Authentication failed:', error);
      console.error('Error details:', JSON.stringify(error, null, 2));
    } else {
      console.log('✅ Authentication successful!');
      console.log('User ID:', data.user?.id);
      console.log('Email:', data.user?.email);
      console.log('Name:', data.user?.user_metadata?.name);
    }
  } catch (err) {
    console.error('❌ Unexpected error:', err);
  }
}

testAuth();
