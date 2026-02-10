const express = require('express');
const multer = require('multer');
const { authenticate } = require('../middleware/auth.middleware');
const { supabaseAdmin } = require('../config/supabase');
const storageService = require('../services/storage.service');
const logger = require('../config/logger');

const router = express.Router();

// Configure multer for memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit for avatars
  },
  fileFilter: (req, file, cb) => {
    // Allow only image files
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed for avatars'), false);
    }
  }
});

/**
 * @route   POST /api/v1/profile/avatar-debug
 * @desc    Debug version of avatar upload with detailed logging
 * @access  Private
 */
router.post('/avatar-debug', authenticate, upload.single('avatar'), async (req, res, next) => {
  try {
    console.log('🐛 DEBUG: Avatar upload request received');
    console.log('🐛 DEBUG: User ID:', req.user?.id);
    console.log('🐛 DEBUG: File object:', req.file ? {
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
      bufferLength: req.file.buffer?.length
    } : 'No file');

    if (!req.file) {
      console.log('🐛 DEBUG: No file provided');
      return res.status(400).json({ error: 'No avatar file provided' });
    }

    const userId = req.user.id;
    const fileBuffer = req.file.buffer;
    const fileName = req.file.originalname;
    const mimeType = req.file.mimetype;

    console.log('🐛 DEBUG: Upload parameters', { userId, fileName, mimeType, size: fileBuffer.length });

    // Check storage service configuration
    console.log('🐛 DEBUG: Avatar bucket name:', storageService.avatarBucketName);

    // Ensure avatar bucket exists
    console.log('🐛 DEBUG: Ensuring avatar bucket exists...');
    await storageService.ensureAvatarBucketExists();
    console.log('🐛 DEBUG: Avatar bucket check completed');

    // Upload to avatars bucket
    console.log('🐛 DEBUG: Starting upload to storage...');
    const uploadResult = await storageService.uploadAvatar(userId, fileBuffer, fileName, mimeType);
    console.log('🐛 DEBUG: Upload result:', uploadResult);

    // Update user's avatar_url in database
    console.log('🐛 DEBUG: Updating database with avatar URL...');
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({ avatar_url: uploadResult.url })
      .eq('id', userId)
      .select('id, name, username, avatar_url')
      .single();

    if (error) {
      console.log('🐛 DEBUG: Database update error:', error);
      // Rollback: delete the uploaded file if database update fails
      logger.error('Database update failed, rolling back avatar upload', error);
      await storageService.deleteFile(uploadResult.path, 'avatars').catch(err => {
        logger.error('Failed to rollback avatar upload', err);
      });
      throw new Error(`Failed to update avatar URL: ${error.message}`);
    }

    console.log('🐛 DEBUG: Database update successful:', data);

    // Verify the file was actually uploaded
    console.log('🐛 DEBUG: Verifying file exists in storage...');
    try {
      const { data: fileList, error: listError } = await supabaseAdmin.storage
        .from('avatars')
        .list(userId);
      
      if (listError) {
        console.log('🐛 DEBUG: Error listing files:', listError);
      } else {
        console.log('🐛 DEBUG: Files in user folder:', fileList);
      }
    } catch (verifyError) {
      console.log('🐛 DEBUG: Verification error:', verifyError);
    }

    console.log('🐛 DEBUG: Avatar upload completed successfully');

    res.json({
      message: 'Avatar uploaded successfully (DEBUG)',
      debug: {
        userId,
        uploadResult,
        databaseUpdate: data,
        bucketName: storageService.avatarBucketName
      },
      avatar: {
        url: uploadResult.url,
        path: uploadResult.path,
        size: uploadResult.size
      },
      user: data
    });

  } catch (error) {
    console.log('🐛 DEBUG: Avatar upload error:', error);
    logger.error('Avatar upload error:', error);
    next(error);
  }
});

/**
 * @route   GET /api/v1/profile/avatar-debug
 * @desc    Debug endpoint to check avatar status
 * @access  Private
 */
router.get('/avatar-debug', authenticate, async (req, res, next) => {
  try {
    const userId = req.user.id;
    
    console.log('🐛 DEBUG: Checking avatar status for user:', userId);

    // Check user's current avatar_url
    const { data: user, error: userError } = await supabaseAdmin
      .from('users')
      .select('id, name, avatar_url')
      .eq('id', userId)
      .single();

    if (userError) {
      console.log('🐛 DEBUG: Error fetching user:', userError);
      return res.status(500).json({ error: 'Failed to fetch user data' });
    }

    console.log('🐛 DEBUG: User avatar_url:', user.avatar_url);

    // Check files in avatars bucket for this user
    const { data: files, error: filesError } = await supabaseAdmin.storage
      .from('avatars')
      .list(userId);

    if (filesError) {
      console.log('🐛 DEBUG: Error listing avatar files:', filesError);
    } else {
      console.log('🐛 DEBUG: Avatar files in bucket:', files);
    }

    // Check bucket info
    const { data: buckets, error: bucketError } = await supabaseAdmin.storage.listBuckets();
    const avatarBucket = buckets?.find(b => b.name === 'avatars');

    res.json({
      debug: {
        userId,
        currentAvatarUrl: user.avatar_url,
        filesInBucket: files || [],
        bucketInfo: avatarBucket ? {
          name: avatarBucket.name,
          public: avatarBucket.public,
          file_size_limit: avatarBucket.file_size_limit
        } : 'Avatar bucket not found'
      }
    });

  } catch (error) {
    console.log('🐛 DEBUG: Avatar status check error:', error);
    next(error);
  }
});

module.exports = router;
