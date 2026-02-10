const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const UAParser = require('ua-parser-js');
const crypto = require('crypto');

class DeviceService {
  /**
   * Parse user agent string
   */
  parseUserAgent(userAgent) {
    const parser = new UAParser(userAgent);
    const result = parser.getResult();

    return {
      deviceType: result.device.type || 'desktop',
      os: `${result.os.name || 'Unknown'} ${result.os.version || ''}`.trim(),
      browser: result.browser.name || 'Unknown',
      browserVersion: result.browser.version || '',
    };
  }

  /**
   * Generate device fingerprint
   */
  generateFingerprint(userId, userAgent, ipAddress) {
    const data = `${userId}:${userAgent}:${ipAddress}`;
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Register or update device
   */
  async registerDevice({ userId, userAgent, ipAddress, location = null, deviceId = null, deviceName = null, platform = null, pushToken = null, pushTokenType = null }) {
    try {
      const parsed = this.parseUserAgent(userAgent);
      
      // Build device name from provided or parsed
      const finalDeviceName = deviceName || `${parsed.browser} on ${parsed.os}`;
      
      // Build device identifier - use provided device_id or fingerprint
      const deviceIdentifier = deviceId || this.generateFingerprint(userId, userAgent, ipAddress);

      // Try to find existing device by device_id, push_token, or user_agent
      let existingDevice = null;
      let findError = null;

      // Priority 1: Match by push_token (same physical device regardless of device_id)
      if (pushToken) {
        const { data, error } = await supabaseAdmin
          .from('user_devices')
          .select('*')
          .eq('user_id', userId)
          .eq('push_token', pushToken)
          .limit(1)
          .maybeSingle();
        if (error && error.code !== 'PGRST116') findError = error;
        existingDevice = data;
      }

      // Priority 2: Match by device_id
      if (!existingDevice && !findError && deviceId) {
        const { data, error } = await supabaseAdmin
          .from('user_devices')
          .select('*')
          .eq('user_id', userId)
          .eq('device_id', deviceId)
          .maybeSingle();
        if (error && error.code !== 'PGRST116') findError = error;
        existingDevice = data;
      }

      // Priority 3: Match by user_agent
      if (!existingDevice && !findError && !deviceId && userAgent) {
        const { data, error } = await supabaseAdmin
          .from('user_devices')
          .select('*')
          .eq('user_id', userId)
          .eq('user_agent', userAgent)
          .maybeSingle();
        if (error && error.code !== 'PGRST116') findError = error;
        existingDevice = data;
      }

      if (findError) {
        throw findError;
      }

      if (existingDevice) {
        // Update existing device
        const updateData = {
          last_active_at: new Date().toISOString(),
          ip_address: ipAddress,
        };
        
        // Update push token if provided
        if (pushToken) {
          updateData.push_token = pushToken;
          updateData.push_token_type = pushTokenType || 'fcm';
        }
        
        // Update device name if provided
        if (deviceName) {
          updateData.device_name = deviceName;
        }
        
        // Update platform if provided
        if (platform) {
          updateData.device_type = platform;
        }

        const { data, error } = await supabaseAdmin
          .from('user_devices')
          .update(updateData)
          .eq('id', existingDevice.id)
          .select()
          .single();

        if (error) throw error;

        logger.debug('Device updated', { userId, deviceId: existingDevice.id });
        return data;
      } else {
        // First verify user exists in auth.users
        const { data: authUser, error: authCheckError } = await supabaseAdmin.auth.admin.getUserById(userId);
        
        if (authCheckError || !authUser) {
          logger.error('User not found in auth.users during device registration', { userId, error: authCheckError?.message });
          throw new Error('User not found in authentication system');
        }
        
        logger.debug('User verified in auth.users, proceeding with device registration', { userId });
        
        // Create new device
        const insertData = {
          user_id: userId,
          device_id: deviceIdentifier,
          device_name: finalDeviceName,
          device_type: platform || parsed.deviceType,
          platform: platform || parsed.deviceType,
          browser: parsed.browser,
          os_version: parsed.os,
          push_token: pushToken,
          push_token_type: pushTokenType || 'fcm',
          is_active: true,
          is_current: false,
          last_active_at: new Date().toISOString(),
          ip_address: ipAddress,
          user_agent: userAgent,
          trusted: false,
        };

        const { data, error } = await supabaseAdmin
          .from('user_devices')
          .insert(insertData)
          .select()
          .single();

        if (error) {
          logger.error('Device registration error:', error);
          
          // Handle foreign key constraint violation specifically
          if (error.message.includes('foreign key constraint') || error.message.includes('user_devices_user_id_fkey')) {
            logger.error('Foreign key constraint violation - user does not exist in auth.users', { userId });
            throw new Error('Invalid user ID - user not found in authentication system');
          }
          
          // If it's a schema cache issue, try to refresh the connection
          if (error.message.includes('schema cache') || error.message.includes('column')) {
            logger.warn('Schema cache issue detected in device service, attempting to refresh connection');
            // Force refresh by creating a new client instance using existing config
            const { supabaseAdmin: freshClient } = require('../config/supabase');
            
            const { data: retryData, error: retryError } = await freshClient
              .from('user_devices')
              .insert(insertData)
              .select()
              .single();
              
            if (retryError) {
              if (retryError.message.includes('foreign key constraint')) {
                throw new Error('Invalid user ID - user not found in authentication system');
              }
              throw new Error(`Failed to register device: ${retryError.message}`);
            }
            
            logger.info('New device registered with fresh connection', { userId, deviceId: retryData.id, hasFcm: !!pushToken });
            return retryData;
          } else {
            throw error;
          }
        }

        logger.info('New device registered', { userId, deviceId: data.id, hasFcm: !!pushToken });

        return data;
      }
    } catch (error) {
      logger.error('Failed to register device:', { error: error.message, userId });
      throw error;
    }
  }

  /**
   * Get user devices
   */
  async getUserDevices(userId) {
    try {
      const { data, error } = await supabaseAdmin
        .from('user_devices')
        .select('*')
        .eq('user_id', userId)
        .order('last_active_at', { ascending: false });

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('Failed to get user devices:', { error: error.message, userId });
      return [];
    }
  }

  /**
   * Trust a device
   */
  async trustDevice(userId, deviceId) {
    try {
      const { data, error} = await supabaseAdmin
        .from('user_devices')
        .update({ trusted: true })
        .eq('id', deviceId)
        .eq('user_id', userId) // Ensure user owns device
        .select()
        .single();

      if (error) throw error;

      logger.info('Device trusted', { userId, deviceId });
      return data;
    } catch (error) {
      logger.error('Failed to trust device:', { error: error.message, userId, deviceId });
      throw error;
    }
  }

  /**
   * Revoke (delete) a device
   */
  async revokeDevice(userId, deviceId) {
    try {
      // Delete associated sessions first
      await supabaseAdmin
        .from('active_sessions')
        .delete()
        .eq('device_id', deviceId);

      // Delete the device
      const { error } = await supabaseAdmin
        .from('user_devices')
        .delete()
        .eq('id', deviceId)
        .eq('user_id', userId); // Ensure user owns device

      if (error) throw error;

      logger.info('Device revoked', { userId, deviceId });
    } catch (error) {
      logger.error('Failed to revoke device:', { error: error.message, userId, deviceId });
      throw error;
    }
  }

  /**
   * Check if device is new (not seen before)
   */
  async isNewDevice(userId, userAgent) {
    try {
      const { data } = await supabaseAdmin
        .from('user_devices')
        .select('id')
        .eq('user_id', userId)
        .eq('user_agent', userAgent)
        .single();

      return !data; // New if not found
    } catch (error) {
      return true; // Assume new on error
    }
  }
}

module.exports = new DeviceService();
