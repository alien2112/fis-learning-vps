const authService = require('../services/auth.service');
const { validationResult } = require('express-validator');

class AuthController {
  /**
   * POST /auth/register
   * Register a new user
   */
  async register(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { email, password, name, username, role, phone, grade, school, device_info } = req.body;
      const locale = req.locale || 'en';

      // Handle device_info object from Flutter for FCM token registration
      let deviceInfoPayload;
      if (device_info) {
        deviceInfoPayload = {
          deviceId: device_info.device_id,
          platform: device_info.platform,
          pushToken: device_info.push_token,
          deviceName: device_info.device_name || 'Flutter App',
        };
      }

      const result = await authService.register({
        email,
        password,
        name,
        username,
        role,
        phone,
        grade,
        school,
        locale,
        req,
        deviceInfo: deviceInfoPayload
      });

      res.status(201).json({
        message: 'Registration successful. Please check your email to verify your account.',
        user: {
          id: result.user.id,
          email: result.user.email,
          name,
          username,
          role
        },
        session: result.session ? {
          access_token: result.session.access_token,
          refresh_token: result.session.refresh_token,
          expires_at: result.session.expires_at
        } : null
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/admin-login
   * Admin login (bypass database for testing)
   */
  async adminLogin(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { email, password } = req.body;

      // Accept multiple test credentials
      const validCredentials = [
        { email: 'admin@example.com', password: 'AdminPassword123' },
        { email: 'admin@gmail.com', password: '12345678' }
      ];
      
      const isValid = validCredentials.some(cred => 
        cred.email === email && cred.password === password
      );

      if (!isValid) {
        return res.status(401).json({ 
          success: false, 
          message: 'بيانات الاعتماد غير صحيحة' 
        });
      }

      // Return mock admin response
      res.json({
        success: true,
        message: 'Login successful',
        data: {
          token: 'mock_admin_token_' + Date.now(),
          refresh_token: 'mock_refresh_token_' + Date.now(),
          expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 hours
          user: {
            id: 'admin_1',
            email: email,
            name: 'أحمد المدير',
            username: 'admin',
            role: 'admin',
            avatar_url: null,
            streak: null,
            level: 1,
            total_points: 0
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/login
   * Login user (with optional device registration)
   */
  async login(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { email, password, device_id, platform, push_token, device_name, device_info } = req.body;
      const locale = req.locale || 'en';

      // Handle device_info object from Flutter (new format) or individual fields (legacy format)
      let deviceInfoPayload;
      if (device_info) {
        // Flutter sends device_info object
        deviceInfoPayload = {
          deviceId: device_info.device_id,
          platform: device_info.platform,
          pushToken: device_info.push_token,
          deviceName: device_info.device_name || 'Flutter App',
        };
      } else {
        // Legacy format with individual fields
        deviceInfoPayload = {
          deviceId: device_id,
          platform,
          pushToken: push_token,
          deviceName: device_name,
        };
      }

      const result = await authService.login({ 
        email, 
        password, 
        locale,
        req,
        deviceInfo: deviceInfoPayload
      });

      res.json({
        message: 'Login successful',
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.profile?.name,
          username: result.user.profile?.username,
          role: result.user.profile?.role,
          avatar_url: result.user.profile?.avatar_url,
          streak: result.user.profile?.streaks,
          level: result.user.profile?.streaks?.level || 1,
          total_points: result.user.profile?.streaks?.total_points || 0
        },
        session: {
          access_token: result.session.access_token,
          refresh_token: result.session.refresh_token,
          expires_at: result.session.expires_at
        }
      });
    } catch (error) {
      if (error.message.includes('Invalid login credentials')) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }
      next(error);
    }
  }

  /**
   * POST /auth/logout
   * Logout user
   */
  async logout(req, res, next) {
    try {
      await authService.logout(req.token);
      res.json({ message: 'Logged out successfully' });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /auth/me
   * Get current user
   */
  async me(req, res, next) {
    try {
      const user = await authService.getCurrentUser(req.user.id);

      res.json({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          username: user.username,
          phone: user.phone,
          role: user.role,
          level: user.level,
          year: user.year,
          avatar_url: user.avatar_url,
          language: user.language,
          is_verified: user.is_verified,
          created_at: user.created_at,
          student_profile: user.student_profiles,
          streak: user.streaks,
          badges: user.user_badges?.map(ub => ({
            ...ub.badges,
            earned_at: ub.earned_at
          })) || []
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/refresh
   * Refresh access token
   */
  async refresh(req, res, next) {
    try {
      const { refresh_token } = req.body;

      if (!refresh_token) {
        return res.status(400).json({ error: 'Refresh token required' });
      }

      const result = await authService.refreshToken(refresh_token);

      res.json({
        session: {
          access_token: result.session.access_token,
          refresh_token: result.session.refresh_token,
          expires_at: result.session.expires_at
        }
      });
    } catch (error) {
      if (error.message.includes('Invalid Refresh Token')) {
        return res.status(401).json({ error: 'Invalid refresh token' });
      }
      next(error);
    }
  }

  /**
   * POST /auth/forgot-password
   * Request password reset
   */
  async forgotPassword(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { email } = req.body;
      const locale = req.locale || 'en';
      
      await authService.forgotPassword(email, locale);

      // Always return success to prevent email enumeration
      res.json({ message: 'If an account exists with this email, a password reset link has been sent.' });
    } catch (error) {
      // Don't expose whether email exists
      res.json({ message: 'If an account exists with this email, a password reset link has been sent.' });
    }
  }

  /**
   * POST /auth/reset-password
   * Reset password with token
   */
  async resetPassword(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { token, password } = req.body;
      const locale = req.locale || 'en';

      await authService.resetPassword(token, password, locale);

      res.json({ message: 'Password has been reset successfully' });
    } catch (error) {
      if (error.message.includes('Invalid or expired reset token')) {
        return res.status(400).json({ error: 'Invalid or expired reset token' });
      }
      next(error);
    }
  }

  /**
   * PUT /auth/password
   * Update password (authenticated)
   */
  async updatePassword(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { current_password, new_password } = req.body;
      await authService.updatePassword(req.user.id, current_password, new_password);

      res.json({ message: 'Password updated successfully' });
    } catch (error) {
      if (error.message.includes('incorrect')) {
        return res.status(400).json({ error: error.message });
      }
      next(error);
    }
  }

  /**
   * GET /auth/google
   * Initiate Google OAuth
   */
  async googleAuth(req, res, next) {
    try {
      const result = await authService.googleLogin();
      res.json({ url: result.url });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /auth/google/callback
   * Exchange Google ID token for session (Flutter / mobile)
   */
  async googleCallback(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { id_token, access_token } = req.body;

      const result = await authService.googleSignInWithIdToken(id_token, access_token);

      res.json({
        message: 'Google login successful',
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.profile?.name || result.user.user_metadata?.full_name || null,
          username: result.profile?.username || null,
          role: result.profile?.role || 'student',
          avatar_url: result.profile?.avatar_url || result.user.user_metadata?.picture || null,
        },
        session: {
          access_token: result.session.access_token,
          refresh_token: result.session.refresh_token,
          expires_at: result.session.expires_at,
        },
      });
    } catch (error) {
      if (error.message.includes('Invalid')) {
        return res.status(401).json({ error: error.message });
      }
      next(error);
    }
  }
}

module.exports = new AuthController();





