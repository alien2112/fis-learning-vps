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
    console.log('🐛 Multer file filter:', {
      fieldname: file.fieldname,
      mimetype: file.mimetype,
      originalname: file.originalname
    });
    
    // Only allow avatar field and image files
    if (file.fieldname === 'avatar' && file.mimetype.startsWith('image/')) {
      console.log('✅ File accepted by multer');
      cb(null, true);
    } else {
      console.log('❌ File rejected by multer');
      cb(new Error('Only image files are allowed for avatar field'), false);
    }
  }
});

/**
 * @route   POST /api/v1/profile/debug-upload
 * @desc    Debug version of profile upload with extensive logging
 * @access  Private
 */
router.post('/debug-upload', authenticate, upload.single('avatar'), async (req, res, next) => {
  try {
    console.log('🐛 === PROFILE UPLOAD DEBUG START ===');
    console.log('🐛 User ID:', req.user?.id);
    console.log('🐛 Request headers:', Object.keys(req.headers));
    console.log('🐛 Content-Type:', req.headers['content-type']);
    console.log('🐛 File object:', req.file ? {
      fieldname: req.file.fieldname,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
      bufferLength: req.file.buffer?.length
    } : 'No file received');
    console.log('🐛 Body fields:', Object.keys(req.body));

    // Check if file was received
    if (!req.file) {
      console.log('❌ No file received in request');
      return res.status(400).json({ 
        error: 'No avatar file provided',
        debug: {
          headers: req.headers,
          bodyKeys: Object.keys(req.body),
          contentType: req.headers['content-type']
        }
      });
    }

    console.log('✅ File received successfully');

    // Check storage service configuration
    console.log('🐛 Storage service config:');
    console.log('🐛 Avatar bucket name:', storageService.avatarBucketName);
    console.log('🐛 Main bucket name:', storageService.bucketName);

    // Test bucket existence
    console.log('🐛 Checking if avatar bucket exists...');
    try {
      const { data: buckets, error: bucketError } = await supabaseAdmin.storage.listBuckets();
      if (bucketError) {
        console.log('❌ Error listing buckets:', bucketError);
      } else {
        const avatarBucket = buckets?.find(b => b.name === storageService.avatarBucketName);
        console.log('🐛 Avatar bucket found:', !!avatarBucket);
        if (avatarBucket) {
          console.log('🐛 Bucket details:', {
            name: avatarBucket.name,
            public: avatarBucket.public,
            file_size_limit: avatarBucket.file_size_limit
          });
        }
      }
    } catch (bucketCheckError) {
      console.log('❌ Bucket check error:', bucketCheckError);
    }

    // Ensure bucket exists
    console.log('🐛 Ensuring avatar bucket exists...');
    try {
      await storageService.ensureAvatarBucketExists();
      console.log('✅ Avatar bucket ensured to exist');
    } catch (bucketEnsureError) {
      console.log('❌ Bucket ensure error:', bucketEnsureError);
      return res.status(500).json({ 
        error: 'Failed to ensure avatar bucket exists',
        debug: { error: bucketEnsureError.message }
      });
    }

    // Attempt upload
    console.log('🐛 Starting avatar upload...');
    let uploadResult;
    try {
      uploadResult = await storageService.uploadAvatar(
        req.user.id, 
        req.file.buffer, 
        req.file.originalname, 
        req.file.mimetype
      );
      console.log('✅ Upload successful:', uploadResult);
    } catch (uploadError) {
      console.log('❌ Upload failed:', uploadError);
      return res.status(500).json({ 
        error: 'Avatar upload failed',
        debug: { 
          error: uploadError.message,
          stack: uploadError.stack,
          userId: req.user.id,
          fileName: req.file.originalname,
          mimeType: req.file.mimetype,
          fileSize: req.file.size
        }
      });
    }

    // Update database
    console.log('🐛 Updating database with avatar URL...');
    try {
      const { data, error } = await supabaseAdmin
        .from('users')
        .update({ avatar_url: uploadResult.url })
        .eq('id', req.user.id)
        .select()
        .single();

      if (error) {
        console.log('❌ Database update failed:', error);
        // Rollback upload
        await storageService.deleteFile(uploadResult.path, 'avatars').catch(rollbackError => {
          console.log('❌ Rollback failed:', rollbackError);
        });
        throw new Error(`Failed to update avatar URL: ${error.message}`);
      }

      console.log('✅ Database updated successfully:', data);
    } catch (dbError) {
      console.log('❌ Database error:', dbError);
      return res.status(500).json({ 
        error: 'Database update failed',
        debug: { error: dbError.message }
      });
    }

    // Verify file exists in storage
    console.log('🐛 Verifying file exists in storage...');
    try {
      const { data: files, error: listError } = await supabaseAdmin.storage
        .from('avatars')
        .list(req.user.id);

      if (listError) {
        console.log('❌ Error listing files:', listError);
      } else {
        console.log('🐛 Files in user folder:', files);
        const avatarFile = files?.find(f => f.name.startsWith('avatar'));
        console.log('🐛 Avatar file found:', !!avatarFile);
      }
    } catch (verifyError) {
      console.log('❌ Verification error:', verifyError);
    }

    console.log('🐛 === PROFILE UPLOAD DEBUG COMPLETE ===');

    res.json({
      message: 'Avatar uploaded successfully (DEBUG)',
      debug: {
        userId: req.user.id,
        uploadResult,
        bucketName: storageService.avatarBucketName,
        fileReceived: !!req.file,
        fileInfo: req.file ? {
          originalname: req.file.originalname,
          mimetype: req.file.mimetype,
          size: req.file.size
        } : null
      },
      profile: {
        avatar_url: uploadResult.url
      }
    });

  } catch (error) {
    console.log('❌ Debug upload error:', error);
    next(error);
  }
});

module.exports = router;
