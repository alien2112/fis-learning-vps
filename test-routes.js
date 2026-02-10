// Test if banner upload routes are registered
const express = require('express');
const app = express();

// Test route registration
console.log('Testing banner upload routes...');

// Check if the route file exists
try {
  const bannerUploadRoutes = require('./backend/src/routes/banner-upload.routes');
  console.log('✅ banner-upload.routes.js loaded successfully');
  
  // Check if router has the expected routes
  console.log('Router stack:', bannerUploadRoutes.stack.map(layer => ({
    path: layer.route?.path,
    method: Object.keys(layer.route?.methods || {})[0]
  })));
  
} catch (error) {
  console.error('❌ Error loading banner-upload.routes:', error.message);
}

// Test the main app routes
try {
  const bannerUploadRoutes = require('./backend/src/routes/banner-upload.routes');
  const testApp = express();
  testApp.use('/api/v1/banners', bannerUploadRoutes);
  
  console.log('✅ Routes mounted successfully');
  console.log('Available routes:', testApp._router.stack
    .filter(layer => layer.route)
    .map(layer => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods)
    })));
    
} catch (error) {
  console.error('❌ Error mounting routes:', error.message);
}
