// Decode JWT token to check expiration
const jwt = require('jsonwebtoken');

const token = "eyJhbGciOiJIUzI1NiIsImtpZCI6Im5JTnM1eDVlL054WkFjQkYiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJodHRwczovL3lqaGp0YXhldHhud2prdGJvYXB6LnN1cGFiYXNlLmNvL2F1dGgvdjEiLCJzdWIiOiJlM2ZhMjJiYy1mMDIyLTQ2MjYtOWJkZS1jZGEwYmRlZWZmNzIiLCJhdWQiOiJhdXRoZW50aWNhdGVkIiwiZXhwIjoxNzcxMTUzMzUxLCJpYXQiOjE3NzA1NDg1NTEsImVtYWlsIjoic2FsbWFhYmRlbW9oc2VuMTI2QGdtYWlsLmNvbSIsInBhcG5lIjoiIiwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiZW1haWwiLCJwcm92aWRlcnMiOlsiZW1haWwiXX0sInVzZXJfbWV0YWRhdGEiOnsiZW1haWwiOiJzYWxtYWFiZGVsbW9oc2VuMTI2QGdtYWlsLmNvbSIsImVtYWlsX3ZlcmlmaWVkIjp0cnVlLCJncmFkZSI6NCwibmFtZSI6IlNhbG1hIFNhZmkiLCJwaG9uZSI6IjAxMjA2NTE4NDk2IiwicGhvbmVfdmVyaWZpZWQiOmZhbHNlLCJyb2xlIjoic3R1ZGVudCIsInNjaG9vbCI6IklVIiwic3ViIjoiZTNmYTIyYmMtZjAyMi00NjI2LTliZGUtY2RhMGJkZWVmZjcyIiwidXNlcm5hbWUiOiJzYWxtYWFiZGVsbW9oc2VuMTI2In0sInJvbGUiOiJhdXRoZW50aWNhdGVkIiwiYWFsIjoiYWFsMSIsImFtciI6W3sibWV0aG9kIjoicGFzc3dvcmQiLCJ0aW1lc3RhbXAiOjE3NzA1NDg1NTF9XSwic2Vzc2lvbl9pZCI6IjUwMjU4ZDhjLWI2YjYtNGMwNi1iYjQ1LThmNmFlNGJkMTdiYyIsImlzX2Fub255bW91cyI6ZmFsc2V9.cyOeZTzCzB59PBQVTwA2HifyXkRS0m88B9fRT-18t7E";

try {
  const decoded = jwt.decode(token);
  console.log('Token decoded successfully:');
  console.log('User ID:', decoded.sub);
  console.log('Email:', decoded.email);
  console.log('Name:', decoded.user_metadata.name);
  console.log('Issued At (iat):', new Date(decoded.iat * 1000));
  console.log('Expires At (exp):', new Date(decoded.exp * 1000));
  console.log('Current Time:', new Date());
  console.log('Is Expired:', Date.now() > decoded.exp * 1000);
} catch (error) {
  console.error('Failed to decode token:', error.message);
}
