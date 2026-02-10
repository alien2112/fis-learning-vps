const express = require('express');
const multer = require('multer');
const storageService = require('../services/storage.service');
const { supabaseAdmin } = require('../config/supabase');

const router = express.Router();

// Configure multer for memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'avatar' && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed for avatar field'), false);
    }
  }
});

/**
 * @route   POST /api/v1/profile/test-upload
 * @desc    Test avatar upload without authentication
 * @access  Public (for debugging only)
 */
router.post('/test-upload', upload.single('avatar'), async (req, res) => {
  try {
    console.log('🐛 === TEST UPLOAD DEBUG START ===');
    console.log('📤 File received:', req.file ? 'YES' : 'NO');
    console.log('📝 Body fields:', Object.keys(req.body));
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No avatar file provided',
        code: 'NO_FILE'
      });
    }

    console.log('📁 File details:', {
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size
    });

    // Use a test user ID
    const testUserId = 'e3fa22bc-f022-4626-9bde-cda0bdeeff72';
    
    console.log('🚀 Attempting upload to bucket:', process.env.AVATAR_BUCKET_NAME);
    
    const uploadResult = await storageService.uploadAvatar(
      testUserId,
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );

    console.log('✅ Upload successful:', uploadResult);

    // Update user avatar URL in database
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({ avatar_url: uploadResult.url })
      .eq('id', testUserId)
      .select()
      .single();

    if (error) {
      console.error('❌ Database update error:', error);
      throw new Error(`Failed to update avatar URL: ${error.message}`);
    }

    console.log('✅ Database updated successfully');

    res.json({
      success: true,
      message: 'Avatar uploaded successfully',
      avatar: uploadResult.url,
      user: data
    });

  } catch (error) {
    console.error('❌ Upload error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      code: 'UPLOAD_FAILED'
    });
  }
});

module.exports = router;
