const express = require('express');
const multer = require('multer');
const { authenticate } = require('../middleware/auth.middleware');
const { supabaseAdmin } = require('../config/supabase');
const storageService = require('../services/storage.service');
const logger = require('../config/logger');
const { localizationMiddleware } = require('../middleware/localization.middleware');

const router = express.Router();

// Configure multer for memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit for avatars
  },
  fileFilter: (req, file, cb) => {
    // Allow common avatar field names and image files
    const allowedFieldNames = ['avatar', 'profile_image', 'profileImage', 'image', 'photo'];
    if (allowedFieldNames.includes(file.fieldname) && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed for avatars'), false);
    }
  }
});

/**
 * @route   POST /api/v1/profile/avatar
 * @desc    Upload user avatar image
 * @access  Private
 */
router.post('/avatar', authenticate, upload.any(), async (req, res, next) => {
  try {
    const avatarFile = req.files?.find(file => 
      ['avatar', 'profile_image', 'profileImage', 'image', 'photo'].includes(file.fieldname)
    );
    
    if (!avatarFile) {
      return res.status(400).json({ error: 'No avatar file provided' });
    }

    const userId = req.user.id;
    const fileBuffer = avatarFile.buffer;
    const fileName = avatarFile.originalname;
    const mimeType = avatarFile.mimetype;

    logger.info('Uploading avatar', { userId, fileName, mimeType, size: fileBuffer.length });

    // Upload to avatars bucket
    const uploadResult = await storageService.uploadAvatar(userId, fileBuffer, fileName, mimeType);

    // Update user's avatar_url in database
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({ avatar_url: uploadResult.url })
      .eq('id', userId)
      .select('id, name, username, avatar_url')
      .single();

    if (error) {
      // Rollback: delete the uploaded file if database update fails
      logger.error('Database update failed, rolling back avatar upload', error);
      await storageService.deleteFile(uploadResult.path, 'avatars').catch(err => {
        logger.error('Failed to rollback avatar upload', err);
      });
      throw new Error(`Failed to update avatar URL: ${error.message}`);
    }

    logger.info('Avatar uploaded successfully', { 
      userId, 
      filePath: uploadResult.path, 
      publicUrl: uploadResult.url 
    });

    res.json({
      message: 'Avatar uploaded successfully',
      avatar: {
        url: uploadResult.url,
        path: uploadResult.path,
        size: uploadResult.size
      },
      user: data
    });

  } catch (error) {
    logger.error('Avatar upload error:', error);
    next(error);
  }
});

/**
 * @route   DELETE /api/v1/profile/avatar
 * @desc    Delete user avatar
 * @access  Private
 */
router.delete('/avatar', authenticate, async (req, res, next) => {
  try {
    const userId = req.user.id;

    // Get current user data to find avatar path
    const { data: currentUser, error: fetchError } = await supabaseAdmin
      .from('users')
      .select('avatar_url')
      .eq('id', userId)
      .single();

    if (fetchError) {
      throw new Error(`Failed to fetch current user: ${fetchError.message}`);
    }

    // Extract file path from URL if avatar exists
    if (currentUser.avatar_url) {
      try {
        const url = new URL(currentUser.avatar_url);
        const pathParts = url.pathname.split('/');
        const filePath = pathParts.slice(-2).join('/'); // Get user_id/filename
        
        await storageService.deleteFile(filePath, 'avatars');
        logger.info('Avatar file deleted from storage', { userId, filePath });
      } catch (pathError) {
        logger.warn('Could not extract path from avatar URL, continuing with database update', { 
          userId, 
          avatarUrl: currentUser.avatar_url 
        });
      }
    }

    // Update database to remove avatar_url
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({ avatar_url: null })
      .eq('id', userId)
      .select('id, name, username, avatar_url')
      .single();

    if (error) {
      throw new Error(`Failed to remove avatar URL: ${error.message}`);
    }

    logger.info('Avatar removed successfully', { userId });

    res.json({
      message: 'Avatar removed successfully',
      user: data
    });

  } catch (error) {
    logger.error('Avatar deletion error:', error);
    next(error);
  }
});

module.exports = router;
