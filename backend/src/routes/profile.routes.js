const express = require('express');
const { body, query } = require('express-validator');
const { authenticate } = require('../middleware/auth.middleware');
const { supabaseAdmin } = require('../config/supabase');
const storageService = require('../services/storage.service');
const multer = require('multer');
const { localizationMiddleware } = require('../middleware/localization.middleware');

const router = express.Router();

// Configure multer for memory storage (for avatar uploads)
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
      cb(new Error('Only image files are allowed for profile upload'), false);
    }
  }
});

/**
 * Check if avatar file exists in storage
 * @param {string} userId - User ID
 * @returns {Promise<boolean>} - True if avatar exists
 */
async function checkAvatarExists(userId) {
  try {
    const filePath = `${userId}/avatar`;
    const { data, error } = await supabaseAdmin.storage
      .from('avatars')
      .list(userId);
    
    if (error) return false;
    
    // Check if avatar file exists in the user's folder
    const avatarFile = data?.find(file => file.name.startsWith('avatar'));
    return !!avatarFile;
  } catch (error) {
    return false;
  }
}

/**
 * Generate avatar URL for a user
 * @param {string} userId - User ID
 * @param {string} fileName - File name (optional, will detect if not provided)
 * @returns {string} - Avatar URL
 */
async function generateAvatarUrl(userId, fileName = null) {
  try {
    // If no filename provided, detect the actual avatar file
    if (!fileName) {
      const { data, error } = await supabaseAdmin.storage
        .from('avatars')
        .list(userId);
      
      if (!error && data) {
        // Find the avatar file (starts with 'avatar')
        const avatarFile = data.find(file => file.name.startsWith('avatar'));
        if (avatarFile) {
          fileName = avatarFile.name;
        }
      }
    }
    
    // Fallback to default avatar if no file found
    if (!fileName) {
      return `https://ui-avatars.com/api/?name=User&background=random&color=fff&size=128`;
    }
    
    const filePath = `${userId}/${fileName}`;
    return storageService.getAvatarPublicUrl(filePath);
  } catch (error) {
    // Fallback to default avatar
    return `https://ui-avatars.com/api/?name=User&background=random&color=fff&size=128`;
  }
}

/**
 * Generate default avatar URL with user's name
 * @param {string} userName - User's name
 * @returns {string} - Default avatar URL
 */
function generateDefaultAvatarUrl(userName) {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(userName || 'User')}&background=random&color=fff&size=128`;
}

/**
 * @route   GET /api/v1/profile
 * @desc    Get current user's profile
 * @access  Private
 * @query   language=en|ar - Language preference
 */
router.get('/', localizationMiddleware, authenticate, async (req, res, next) => {
  try {
    const locale = req.locale || 'en';
    const { data: user, error } = await supabaseAdmin
      .from('users')
      .select(`
        *,
        student_profiles (
          *,
          student_metadata(*)
        ),
        streaks(*),
        user_badges(
          earned_at,
          badges(*)
        )
      `)
      .eq('id', req.user.id)
      .single();

    if (error) throw error;

    // Ensure avatar_url is properly formatted
    let avatarUrl = user.avatar_url;
    
    // Check if avatar actually exists in storage
    const avatarExists = await checkAvatarExists(req.user.id);
    
    if (avatarExists) {
      // Avatar exists in storage, generate correct URL
      avatarUrl = await generateAvatarUrl(req.user.id);
      
      // Update database if the stored URL is different
      if (user.avatar_url !== avatarUrl) {
        await supabaseAdmin
          .from('users')
          .update({ avatar_url: avatarUrl })
          .eq('id', req.user.id);
      }
    } else {
      // No avatar in storage, provide default avatar
      avatarUrl = generateDefaultAvatarUrl(user.name);
      
      // Clear avatar_url in database if it was set but file doesn't exist
      if (user.avatar_url) {
        await supabaseAdmin
          .from('users')
          .update({ avatar_url: null })
          .eq('id', req.user.id);
      }
    }

    res.json({
      profile: {
        ...user,
        name: user.full_name, // Map full_name to name for frontend compatibility
        phone: user.phone_number, // Map phone_number to phone for frontend compatibility
        avatar_url: avatarUrl,
        badges: user.user_badges?.map(ub => ({
          ...ub.badges,
          earned_at: ub.earned_at
        })) || []
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PUT /api/v1/profile
 * @desc    Update current user's profile (supports both text fields and file upload)
 * @access  Private
 */
router.put('/', authenticate, upload.any(), [
  body('name').optional().trim().isLength({ min: 2, max: 255 }),
  body('username').optional().trim().isLength({ min: 3, max: 50 }),
  body('phone').optional().trim(),
  body('level').optional().trim(),
  body('year').optional().trim(),
  body('language').optional().isIn(['en', 'ar']),
  body('avatar_url').optional().custom((value) => {
    // Allow empty string or null
    if (!value || value === '') return true;
    
    // Check if it's a valid URL (allows both HTTP/HTTPS and Supabase storage URLs)
    try {
      new URL(value);
      return true;
    } catch (error) {
      throw new Error('avatar_url must be a valid URL');
    }
  }),
  body('education_type').optional().isIn(['high', 'college']),
  body('grade').optional().isInt({ min: 1, max: 8 }),
  body('school').optional().trim().isLength({ max: 255 }),
  body('bio').optional().trim().isLength({ max: 500 }),
], async (req, res, next) => {
  try {
    const { name, username, phone, level, year, language, avatar_url, education_type, grade, school, bio } = req.body;

    // Handle avatar file upload if provided
    let uploadedAvatarUrl = null;
    const avatarFile = req.files?.find(file => 
      ['avatar', 'profile_image', 'profileImage', 'image', 'photo'].includes(file.fieldname)
    );
    
    if (avatarFile) {
      try {
        console.log('📤 Uploading avatar via profile endpoint...', avatarFile.fieldname);
        const uploadResult = await storageService.uploadAvatar(
          req.user.id, 
          avatarFile.buffer, 
          avatarFile.originalname, 
          avatarFile.mimetype
        );
        uploadedAvatarUrl = uploadResult.url;
        console.log('✅ Avatar uploaded successfully:', uploadResult.url);
      } catch (uploadError) {
        console.error('❌ Avatar upload failed:', uploadError);
        return res.status(400).json({ error: `Avatar upload failed: ${uploadError.message}` });
      }
    }

    // Check if username is taken
    if (username) {
      const { data: existing } = await supabaseAdmin
        .from('users')
        .select('id')
        .eq('username', username)
        .neq('id', req.user.id)
        .single();

      if (existing) {
        return res.status(400).json({ error: 'Username already taken' });
      }
    }

    // Build update object, prioritizing uploaded avatar over avatar_url
    const updateFields = {};
    if (name !== undefined) updateFields.full_name = name; // Map name to full_name for database
    if (username !== undefined) updateFields.username = username;
    if (phone !== undefined) updateFields.phone_number = phone; // Map phone to phone_number
    if (level !== undefined) updateFields.level = level;
    if (year !== undefined) updateFields.year = year;
    if (language !== undefined) updateFields.language = language;
    
    // Avatar logic: uploaded file takes priority over avatar_url field
    if (uploadedAvatarUrl) {
      updateFields.avatar_url = uploadedAvatarUrl;
    } else if (avatar_url !== undefined) {
      updateFields.avatar_url = avatar_url;
    }
    
    if (education_type !== undefined) updateFields.education_type = education_type;
    if (grade !== undefined) updateFields.grade = grade;
    if (school !== undefined) updateFields.school_name = school; // Map school to school_name
    if (bio !== undefined) updateFields.bio = bio;

    const { data, error } = await supabaseAdmin
      .from('users')
      .update(updateFields)
      .eq('id', req.user.id)
      .select()
      .single();

    if (error) throw error;

    // Return success with avatar upload info if applicable
    const response = { 
      profile: {
        ...data,
        name: data.full_name, // Map full_name back to name for frontend
        phone: data.phone_number, // Map phone_number back to phone for frontend
        school: data.school_name, // Map school_name back to school for frontend
      }
    };
    if (uploadedAvatarUrl) {
      response.avatar_uploaded = {
        url: uploadedAvatarUrl,
        message: 'Avatar uploaded and profile updated successfully'
      };
    }

    res.json(response);
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PUT /api/v1/profile/student
 * @desc    Update student profile
 * @access  Private (Students only)
 */
router.put('/student', authenticate, [
  body('school_name').optional().trim(),
  body('grade').optional().trim(),
  body('track').optional().trim(),
  body('study_hours_goal').optional().isInt({ min: 1, max: 24 })
], async (req, res, next) => {
  try {
    const { school_name, grade, track, study_hours_goal } = req.body;

    const { data, error } = await supabaseAdmin
      .from('student_profiles')
      .update({
        school_name,
        grade,
        track,
        study_hours_goal
      })
      .eq('user_id', req.user.id)
      .select()
      .single();

    if (error) throw error;

    res.json({ student_profile: data });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/v1/profile/daily-status
 * @desc    Log daily status (mood, energy, readiness)
 * @access  Private
 */
router.post('/daily-status', authenticate, [
  body('mood').optional().isIn(['great', 'good', 'okay', 'tired', 'stressed']),
  body('energy_level').optional().isInt({ min: 1, max: 5 }),
  body('readiness').optional().isInt({ min: 1, max: 5 }),
  body('notes').optional().trim()
], async (req, res, next) => {
  try {
    const { mood, energy_level, readiness, notes } = req.body;
    const today = new Date().toISOString().split('T')[0];

    // Upsert daily log
    const { data, error } = await supabaseAdmin
      .from('daily_logs')
      .upsert({
        user_id: req.user.id,
        log_date: today,
        mood,
        energy_level,
        readiness,
        notes
      }, {
        onConflict: 'user_id,log_date'
      })
      .select()
      .single();

    if (error) throw error;

    // Update streak
    await supabaseAdmin.rpc('update_user_streak', { p_user_id: req.user.id });

    res.json({ daily_log: data });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/v1/profile/statistics
 * @desc    Get user statistics
 * @access  Private
 * @query   language=en|ar - Language preference
 */
router.get('/statistics', localizationMiddleware, authenticate, async (req, res, next) => {
  try {
    // Get streak data
    const { data: streak } = await supabaseAdmin
      .from('streaks')
      .select('*')
      .eq('user_id', req.user.id)
      .single();

    // Get quiz stats
    const { data: quizStats } = await supabaseAdmin
      .from('quiz_attempts')
      .select('id, score, completed_at')
      .eq('user_id', req.user.id)
      .not('completed_at', 'is', null);

    // Get total study time from daily logs
    const { data: studyTime } = await supabaseAdmin
      .from('daily_logs')
      .select('study_minutes')
      .eq('user_id', req.user.id);

    // Get badges count
    const { count: badgesCount } = await supabaseAdmin
      .from('user_badges')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', req.user.id);

    const totalStudyMinutes = studyTime?.reduce((sum, log) => sum + (log.study_minutes || 0), 0) || 0;
    const quizzesCompleted = quizStats?.length || 0;
    const averageScore = quizStats?.length 
      ? quizStats.reduce((sum, q) => sum + (q.score || 0), 0) / quizStats.length 
      : 0;

    res.json({
      statistics: {
        current_streak: streak?.current_streak || 0,
        longest_streak: streak?.longest_streak || 0,
        total_points: streak?.total_points || 0,
        level: streak?.level || 1,
        quizzes_completed: quizzesCompleted,
        average_score: Math.round(averageScore * 100) / 100,
        total_study_hours: Math.round(totalStudyMinutes / 60 * 10) / 10,
        badges_earned: badgesCount || 0
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;



























