const crypto = require('crypto');
const { supabase, supabaseAdmin } = require('../config/supabase');
const loginAttemptService = require('./loginAttempt.service');
const deviceService = require('./device.service');
const sessionService = require('./session.service');
const logger = require('../config/logger');

class AuthService {
  /**
   * Register a new user
   */
  async register({ email, password, name, username, role = 'student', phone, grade, school, req = null, deviceInfo = null }) {
    // Check if username already exists
    if (username) {
      const { data: existingUser } = await supabaseAdmin
        .from('users')
        .select('id')
        .eq('username', username)
        .single();

      if (existingUser) {
        throw new Error('Username already taken');
      }
    }

    // Create user with Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name: name, // Use name instead of full_name
          username,
          role,
          phone_number: phone, // Map phone to phone_number
          grade,
          school
        }
      }
    });

    if (authError) {
      logger.error('Supabase auth signup error:', authError);
      throw new Error(authError.message);
    }

    // Check if user row exists in public.users (trigger should have created it)
    // If not, create it (fallback for when trigger doesn't exist)
    if (authData.user) {
      const { data: existingPublicUser, error: selectError } = await supabaseAdmin
        .from('users')
        .select('id')
        .eq('id', authData.user.id)
        .single();

      if (selectError) {
        logger.warn('Error checking if user exists:', selectError);
      }

      if (!existingPublicUser) {
        // Trigger didn't create it, so we create it now
        logger.info('Creating user profile in public.users table', { userId: authData.user.id });
        
        const { error: insertError } = await supabaseAdmin
          .from('users')
          .insert({
            id: authData.user.id,
            email: authData.user.email,
            role: role || 'student',
            name: name, // Use name instead of full_name
            phone_number: phone, // Use phone_number instead of phone
          });

        if (insertError) {
          logger.error('Error inserting user profile:', insertError);
          
          // If it's a schema cache issue, try to refresh the connection
          if (insertError.message.includes('schema cache') || insertError.message.includes('column')) {
            logger.warn('Schema cache issue detected, attempting to refresh connection');
            // Force refresh by creating a new client instance using existing config
            const { supabaseAdmin: freshClient } = require('../config/supabase');
            
            const { error: retryError } = await freshClient
              .from('users')
              .insert({
                id: authData.user.id,
                email: authData.user.email,
                role: role || 'student',
                name: name, // Use name instead of full_name
                phone_number: phone, // Use phone_number instead of phone
              });
              
            if (retryError) {
              throw new Error(`Failed to create user profile: ${retryError.message}`);
            }
          } else {
            throw new Error(`Failed to create user profile: ${insertError.message}`);
          }
        }
      } else {
        // User exists, update with additional fields
        const updateData = {};
        if (name) updateData.name = name;
        if (phone) updateData.phone_number = phone;

        if (Object.keys(updateData).length > 0) {
          const { error: updateError } = await supabaseAdmin
            .from('users')
            .update(updateData)
            .eq('id', authData.user.id);

          if (updateError) {
            logger.error('Error updating user profile:', updateError);
            throw new Error(`Failed to update user profile: ${updateError.message}`);
          }
        }
      }

      // Create student profile if role is student
      if (role === 'student') {
        const { error: studentProfileError } = await supabaseAdmin
          .from('student_profiles')
          .insert({
            user_id: authData.user.id,
            grade: grade || null,
            school_name: school || null
          });

        if (studentProfileError) {
          logger.error('Error creating student profile:', studentProfileError);
          throw new Error(`Failed to create student profile: ${studentProfileError.message}`);
        }
      }
    }

      // Register device with FCM token if provided
      if (deviceInfo?.pushToken && authData.user) {
        logger.info('Attempting device registration during registration', {
          userId: authData.user.id,
          userEmail: authData.user.email,
          hasDeviceId: !!deviceInfo.deviceId
        });

        try {
          const device = await deviceService.registerDevice({
            userId: authData.user.id,
            deviceId: deviceInfo.deviceId || `device-${Date.now()}`,
            deviceName: deviceInfo.deviceName || 'Flutter App',
            platform: deviceInfo.platform || 'android',
            pushToken: deviceInfo.pushToken,
            pushTokenType: 'fcm',
            userAgent: req?.get('user-agent'),
            ipAddress: req?.ip,
          });
          logger.info('Device registered with FCM token during registration', { userId: authData.user.id, deviceId: device.id });
        } catch (deviceError) {
          logger.warn('FCM device registration failed during user registration, continuing without device', {
            userId: authData.user.id,
            error: deviceError.message
          });
          // Continue without device registration - registration should still work
        }

        // Also save push_token directly on users table for efficient notification queries
        try {
          await supabaseAdmin
            .from('users')
            .update({
              push_token: deviceInfo.pushToken,
              push_token_updated_at: new Date().toISOString()
            })
            .eq('id', authData.user.id);
          logger.info('Push token saved to users table during registration', { userId: authData.user.id });
        } catch (pushTokenError) {
          logger.warn('Failed to save push token to users table during registration', {
            userId: authData.user.id,
            error: pushTokenError.message
          });
        }
      }

      return {
        user: authData.user,
        session: authData.session
      };
  }

  /**
   * Login user
   */
  async login({ email, password, req = null, deviceInfo = null }) {
    const ipAddress = req?.ip;
    const userAgent = req?.get('user-agent');

    try {
      // Authenticate with Supabase
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) {
        // Record failed attempt
        await loginAttemptService.recordAttempt({
          email,
          userId: null,
          success: false,
          ipAddress,
          userAgent,
          failureReason: error.message,
        });

        throw new Error(error.message);
      }

      // Check if account is locked after authentication
      await loginAttemptService.checkAndEnforceLock(data.user.id);

      // Record successful attempt
      await loginAttemptService.recordAttempt({
        email,
        userId: data.user.id,
        success: true,
        ipAddress,
        userAgent,
      });

      // Register device with FCM token if provided
      let deviceId = null;
      if (deviceInfo?.pushToken) {
        logger.info('Attempting device registration', {
          userId: data.user.id,
          userEmail: data.user.email,
          hasDeviceId: !!deviceInfo.deviceId
        });

        // Register with FCM token from Flutter
        try {
          const device = await deviceService.registerDevice({
            userId: data.user.id,
            deviceId: deviceInfo.deviceId || `device-${Date.now()}`,
            deviceName: deviceInfo.deviceName || 'Flutter App',
            platform: deviceInfo.platform || 'android',
            pushToken: deviceInfo.pushToken,
            pushTokenType: 'fcm',
            userAgent,
            ipAddress,
          });
          deviceId = device.id;
          logger.info('Device registered with FCM token', { userId: data.user.id, deviceId });
        } catch (deviceError) {
          logger.warn('FCM device registration failed, continuing without device', {
            userId: data.user.id,
            error: deviceError.message
          });
          // Continue without device registration - login should still work
        }

        // Also save push_token directly on users table for efficient notification queries
        try {
          await supabaseAdmin
            .from('users')
            .update({
              push_token: deviceInfo.pushToken,
              push_token_updated_at: new Date().toISOString()
            })
            .eq('id', data.user.id);
          logger.info('Push token saved to users table during login', { userId: data.user.id });
        } catch (pushTokenError) {
          logger.warn('Failed to save push token to users table during login', {
            userId: data.user.id,
            error: pushTokenError.message
          });
        }
      } else if (userAgent) {
        // Fallback: register without FCM token
        try {
          const device = await deviceService.registerDevice({
            userId: data.user.id,
            userAgent,
            ipAddress,
          });
          deviceId = device.id;
          logger.info('Device registered without FCM token', { userId: data.user.id, deviceId });
        } catch (deviceError) {
          logger.warn('Device registration failed, continuing without device', { 
            userId: data.user.id, 
            error: deviceError.message 
          });
          // Continue without device registration - login should still work
        }
      }

      // Create session
      if (deviceId) {
        await sessionService.createSession({
          userId: data.user.id,
          deviceId,
          accessToken: data.session.access_token,
          refreshTokenId: null,
          ipAddress,
          expiresAt: new Date(data.session.expires_at * 1000).toISOString(),
        });
      }

      // Get user profile data
      const { data: profile } = await supabaseAdmin
        .from('users')
        .select(`
          *,
          student_profiles(*),
          streaks(*)
        `)
        .eq('id', data.user.id)
        .single();

      logger.info('User logged in successfully', {
        userId: data.user.id,
        email: data.user.email,
        ipAddress,
        deviceRegistered: !!deviceInfo?.pushToken,
      });

      return {
        user: {
          ...data.user,
          profile
        },
        session: data.session
      };
    } catch (error) {
      logger.error('Login failed', { email, error: error.message });
      throw error;
    }
  }

  /**
   * Logout user
   */
  async logout(token) {
    try {
      // Get the user from the token first
      const { data: { user }, error: userError } = await supabase.auth.getUser(token);

      if (userError || !user) {
        throw new Error('Invalid token');
      }

      // Revoke all sessions for this user
      await sessionService.revokeAllSessions(user.id);

      // Sign out from Supabase
      const { error } = await supabase.auth.signOut();

      if (error) {
        throw new Error(error.message);
      }

      logger.info('User logged out successfully', { userId: user.id });
      return { message: 'Logged out successfully' };
    } catch (error) {
      logger.error('Logout failed', { error: error.message });
      throw error;
    }
  }

  /**
   * Get current user
   */
  async getCurrentUser(userId) {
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
          *,
          badges(*)
        )
      `)
      .eq('id', userId)
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return user;
  }

  /**
   * Refresh token
   */
  async refreshToken(refreshToken) {
    const { data, error } = await supabase.auth.refreshSession({
      refresh_token: refreshToken
    });

    if (error) {
      throw new Error(error.message);
    }

    return {
      session: data.session,
      user: data.user
    };
  }

  /**
   * Request password reset
   */
  async forgotPassword(email) {
    // Always return a generic response to avoid email enumeration timing leaks
    const genericResponse = { message: 'If an account exists with this email, a password reset link has been sent.' };

    // Look up the user; if not found, return generic message
    const { data: user, error: userError } = await supabaseAdmin
      .from('users')
      .select('id, email, name')
      .eq('email', email)
      .single();

    if (userError || !user) {
      return genericResponse;
    }

    // Clean up any existing tokens for this user
    await supabaseAdmin
      .from('password_reset_tokens')
      .delete()
      .eq('user_id', user.id);

    // Generate secure token (64 hex chars)
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString(); // 30 minutes

    const { error: insertError } = await supabaseAdmin
      .from('password_reset_tokens')
      .insert({
        user_id: user.id,
        token_hash: tokenHash,
        expires_at: expiresAt
      });

    if (insertError) {
      throw new Error(insertError.message);
    }

    // Build reset link to email; replace with real mail provider integration
    const resetLink = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
    logger.info('[password-reset] Reset token generated', { userId: user.id, expiresAt });

    // TODO: Integrate email provider to deliver resetLink to user.email

    return genericResponse;
  }

  /**
   * Reset password with token
   */
  async resetPassword(token, newPassword) {
    logger.info('[reset-password] Attempting password reset');

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const { data: records, error: lookupError } = await supabaseAdmin
      .from('password_reset_tokens')
      .select('id, user_id, expires_at, token_hash')
      .eq('token_hash', tokenHash)
      .limit(1);

    if (lookupError) {
      logger.error('[reset-password] Database lookup error');
      throw new Error(lookupError.message);
    }

    const record = records?.[0];

    if (!record) {
      logger.warn('[reset-password] No matching token found');
      throw new Error('Invalid or expired reset token');
    }

    if (new Date(record.expires_at).getTime() < Date.now()) {
      await supabaseAdmin.from('password_reset_tokens').delete().eq('id', record.id);
      logger.warn('[reset-password] Token has expired', { userId: record.user_id });
      throw new Error('Invalid or expired reset token');
    }

    // Update user password
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(record.user_id, {
      password: newPassword
    });

    if (updateError) {
      logger.error('[reset-password] Failed to update password', { userId: record.user_id });
      throw new Error(updateError.message);
    }

    logger.info('[reset-password] Password updated successfully', { userId: record.user_id });

    // Delete all tokens for this user
    await supabaseAdmin.from('password_reset_tokens').delete().eq('user_id', record.user_id);

    return { message: 'Password updated successfully' };
  }

  /**
   * Update password (authenticated)
   */
  async updatePassword(userId, currentPassword, newPassword) {
    // First verify current password by attempting to sign in
    const { data: userData } = await supabaseAdmin
      .from('users')
      .select('email')
      .eq('id', userId)
      .single();

    if (!userData) {
      throw new Error('User not found');
    }

    // Verify current password
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: userData.email,
      password: currentPassword
    });

    if (verifyError) {
      throw new Error('Current password is incorrect');
    }

    // Update password
    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: newPassword
    });

    if (error) {
      throw new Error(error.message);
    }

    return { message: 'Password updated successfully' };
  }

  /**
   * Google OAuth login (web redirect)
   */
  async googleLogin() {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${process.env.FRONTEND_URL}/auth/callback`
      }
    });

    if (error) {
      throw new Error(error.message);
    }

    return data;
  }

  /**
   * Google Sign-In with ID token (Flutter / mobile)
   * Flutter does native Google Sign-In and sends the id_token here
   * @param {string} idToken - Google ID token from Flutter
   * @param {string} accessToken - Google access token (optional)
   * @returns {object} user and session
   */
  async googleSignInWithIdToken(idToken, accessToken) {
    logger.info('[google-callback] Attempting Google sign-in with ID token');

    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
      access_token: accessToken || undefined,
    });

    if (error) {
      logger.error('[google-callback] Supabase signInWithIdToken error:', error);
      throw new Error(error.message);
    }

    if (!data.user || !data.session) {
      throw new Error('Google sign-in failed: no user or session returned');
    }

    // Ensure user profile exists in public.users table
    const { data: existingUser, error: selectError } = await supabaseAdmin
      .from('users')
      .select('id, name, username, role, avatar_url')
      .eq('id', data.user.id)
      .single();

    if (selectError && selectError.code !== 'PGRST116') {
      logger.warn('[google-callback] Error checking user profile:', selectError);
    }

    let userProfile = existingUser;

    if (!existingUser) {
      // Create user profile from Google metadata
      const meta = data.user.user_metadata || {};
      const insertData = {
        id: data.user.id,
        email: data.user.email,
        name: meta.full_name || meta.name || null,
        username: null,
        role: 'student',
        avatar_url: meta.avatar_url || meta.picture || null,
        is_verified: true,
      };

      const { data: newUser, error: insertError } = await supabaseAdmin
        .from('users')
        .insert(insertData)
        .select('id, name, username, role, avatar_url')
        .single();

      if (insertError) {
        logger.error('[google-callback] Error creating user profile:', insertError);
        // Don't throw - user can still use the session
      } else {
        userProfile = newUser;
      }

      // Create student profile
      const { error: studentError } = await supabaseAdmin
        .from('student_profiles')
        .insert({ user_id: data.user.id })
        .select()
        .single();

      if (studentError && !studentError.message?.includes('duplicate')) {
        logger.warn('[google-callback] Error creating student profile:', studentError);
      }
    }

    logger.info('[google-callback] Google sign-in successful', { userId: data.user.id });

    return {
      user: data.user,
      session: data.session,
      profile: userProfile,
    };
  }

  /**
   * Generate JWT token for a user (internal/admin use)
   * Used for autologin flows like parent linking
   * @param {string} userId - User ID
   * @param {object} userData - User data to include in token
   * @returns {object} Token and expiry information
   */
  generateTokenForUser(userId, userData = {}) {
    const jwt = require('jsonwebtoken');
    const jwtSecret = process.env.JWT_SECRET || process.env.SUPABASE_JWT_SECRET;

    if (!jwtSecret) {
      logger.error('JWT_SECRET not configured');
      throw new Error('Server configuration error: JWT secret not set');
    }

    const role = userData.role || 'parent';
    const expiresIn = '10y'; // 10 years (effectively non-expiring)
    const payload = {
      sub: userId,
      user_id: userId,
      role,
      phone_number: userData.phone_number,
      iat: Math.floor(Date.now() / 1000),
      iss: 'fis-learning-api',
      // Include user_metadata so auth middleware can read role directly
      user_metadata: { role, phone_number: userData.phone_number },
    };

    const token = jwt.sign(payload, jwtSecret, { expiresIn });

    // Self-test: verify the token we just created to ensure it works
    try {
      const decoded = jwt.verify(token, jwtSecret);
      logger.info('generateTokenForUser: Token self-test PASSED', {
        userId: decoded.sub,
        role: decoded.role,
        iss: decoded.iss,
        secretSource: process.env.JWT_SECRET ? 'JWT_SECRET' : 'SUPABASE_JWT_SECRET',
      });
    } catch (selfTestErr) {
      logger.error('generateTokenForUser: Token self-test FAILED!', {
        error: selfTestErr.message,
        userId,
        secretSource: process.env.JWT_SECRET ? 'JWT_SECRET' : 'SUPABASE_JWT_SECRET',
      });
    }

    return {
      access_token: token,
      token_type: 'Bearer',
      expires_in: 10 * 365 * 24 * 60 * 60, // 10 years in seconds
      user: {
        id: userId,
        role,
        phone_number: userData.phone_number
      }
    };
  }

  /**
   * Find or create a user by phone number
   * Used for parent linking flow
   * Handles race conditions with retry logic
   * @param {string} phone - Phone number (E.164 format preferred)
   * @param {string} role - User role (default: 'parent')
   * @returns {object} User object
   */
  async findOrCreateUserByPhone(phone, role = 'parent') {
    // Normalize phone number - keep only digits and optional leading +
    const normalizedPhone = phone.replace(/[^\d+]/g, '');

    if (normalizedPhone.length < 7 || normalizedPhone.length > 15) {
      throw new Error('Invalid phone number format');
    }

    // 1. Check if user exists by phone with the requested role first
    const { data: userByPhoneAndRole } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('phone_number', normalizedPhone)
      .eq('role', role)
      .single();

    if (userByPhoneAndRole) {
      logger.info('findOrCreateUserByPhone: Found existing user with matching role', {
        userId: userByPhoneAndRole.id,
        role: userByPhoneAndRole.role,
        phone: normalizedPhone,
      });
      return userByPhoneAndRole;
    }

    // 2. Check if user exists by phone with a DIFFERENT role (e.g., student phone used for parent)
    const { data: userByPhone } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('phone_number', normalizedPhone)
      .single();

    if (userByPhone) {
      // Phone belongs to a different role (e.g., student) — still return it
      // The token will have the correct role in JWT claims regardless of DB role
      logger.warn('findOrCreateUserByPhone: Phone belongs to user with different role', {
        userId: userByPhone.id,
        existingRole: userByPhone.role,
        requestedRole: role,
        phone: normalizedPhone,
      });
      return userByPhone;
    }

    // 2. If not found, create new user with race condition handling
    const emailDomain = process.env.PARENT_EMAIL_DOMAIN || 'fis-parent.local';
    const dummyEmail = `parent_${normalizedPhone.replace(/\D/g, '')}@${emailDomain}`;
    const dummyPassword = crypto.randomBytes(32).toString('hex');

    try {
      const { data: authData, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email: dummyEmail,
        password: dummyPassword,
        email_confirm: true,
        user_metadata: {
          role,
          phone_number: normalizedPhone
        }
      });

      if (createError) {
        // Check if it's a duplicate email error (race condition)
        if (createError.message.includes('already been registered') ||
            createError.message.includes('duplicate') ||
            createError.message.includes('already exists')) {
          // Another request created the user, fetch and return it
          const { data: existingUser } = await supabaseAdmin
            .from('users')
            .select('*')
            .eq('phone_number', normalizedPhone)
            .single();

          if (existingUser) {
            return existingUser;
          }
        }
        throw new Error(`Failed to create parent account: ${createError.message}`);
      }

      // Upsert to public.users table to ensure phone number is set
      // (Database trigger may create the record, but we need to ensure phone is set)
      const { error: updateError } = await supabaseAdmin
        .from('users')
        .upsert({
          id: authData.user.id,
          email: dummyEmail,
          role: role,
          phone_number: normalizedPhone,
          name: `Parent ${normalizedPhone.slice(-4)}`
        }, {
          onConflict: 'id'
        });

      if (updateError) {
        logger.warn('Failed to upsert public user record', { error: updateError, userId: authData.user.id });
      }

      return {
        id: authData.user.id,
        email: dummyEmail,
        role: role,
        phone_number: normalizedPhone
      };
    } catch (error) {
      // Final fallback: check if user was created by another concurrent request
      const { data: existingUser } = await supabaseAdmin
        .from('users')
        .select('*')
        .eq('phone_number', normalizedPhone)
        .single();

      if (existingUser) {
        return existingUser;
      }

      throw error;
    }
  }
}

module.exports = new AuthService();





