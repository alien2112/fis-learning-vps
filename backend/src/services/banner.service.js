const { supabaseAdmin } = require('../config/supabase');
const cacheService = require('./cache.service');
const logger = require('../config/logger');

class BannerService {
  /**
   * Get active banners for a user's role
   * @param {string} role - User role (student, parent, teacher, admin)
   * @returns {Promise<Array>} Active banners
   */
  async getActiveBanners(role = 'student') {
    try {
      const now = new Date().toISOString();

      const { data, error } = await supabaseAdmin
        .from('banners')
        .select('*')
        .eq('is_active', true)
        .or(`target_role.eq.all,target_role.eq.${role}`)
        .or(`starts_at.is.null,starts_at.lte.${now}`)
        .or(`ends_at.is.null,ends_at.gte.${now}`)
        .order('display_order', { ascending: true });

      if (error) throw error;

      console.log('🔥 DEBUG: Active banners fetched:', data);
      console.log('🔥 DEBUG: Role:', role);
      console.log('🔥 DEBUG: Now:', now);

      return data || [];
    } catch (error) {
      logger.error('Failed to get active banners', { error: error.message, role });
      throw error;
    }
  }

  /**
   * Get banner by ID
   * @param {string} bannerId - Banner UUID
   * @returns {Promise<Object>} Banner
   */
  async getBannerById(bannerId) {
    try {
      const { data, error } = await supabaseAdmin
        .from('banners')
        .select('*')
        .eq('id', bannerId)
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Failed to get banner', { error: error.message, bannerId });
      throw error;
    }
  }

  /**
   * Create a new banner (admin only)
   * @param {string} userId - Admin user ID
   * @param {Object} bannerData - Banner data
   * @returns {Promise<Object>} Created banner
   */
  async createBanner(userId, bannerData) {
    try {
      console.log('🔥 DEBUG: createBanner - bannerData received:', bannerData);
      
      const {
        title,
        description,
        image_url,
        action_url,
        action_type = 'none',
        action_data = {},
        target_role = 'all',
        is_active = true,
        display_order = 0,
        starts_at,
        ends_at,
      } = bannerData;

      console.log('🔥 DEBUG: createBanner - image_url extracted:', image_url);

      // Skip created_by field for now to avoid foreign key constraint
      const { data, error } = await supabaseAdmin
        .from('banners')
        .insert({
          title,
          description,
          image_url,
          action_url,
          action_type,
          action_data,
          target_role,
          is_active,
          display_order,
          starts_at: starts_at || null,
          ends_at: ends_at || null,
        })
        .select()
        .single();

      if (error) throw error;

      logger.info('Banner created', { bannerId: data.id, userId });
      this._invalidateBannerCache();
      return data;
    } catch (error) {
      logger.error('Failed to create banner', { error: error.message, userId });
      throw error;
    }
  }

  /**
   * Update a banner (admin only)
   * @param {string} bannerId - Banner UUID
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object>} Updated banner
   */
  async updateBanner(bannerId, updates) {
    try {
      const allowedFields = [
        'title', 'description', 'image_url', 'action_url', 'action_type',
        'action_data', 'target_role', 'is_active', 'display_order',
        'starts_at', 'ends_at',
      ];

      const updateData = {};
      for (const field of allowedFields) {
        if (updates[field] !== undefined) {
          updateData[field] = updates[field];
        }
      }
      updateData.updated_at = new Date().toISOString();

      const { data, error } = await supabaseAdmin
        .from('banners')
        .update(updateData)
        .eq('id', bannerId)
        .select()
        .single();

      if (error) throw error;

      logger.info('Banner updated', { bannerId });
      this._invalidateBannerCache();
      return data;
    } catch (error) {
      logger.error('Failed to update banner', { error: error.message, bannerId });
      throw error;
    }
  }

  /**
   * Delete a banner (admin only)
   * @param {string} bannerId - Banner UUID
   * @returns {Promise<Object>} Result
   */
  async deleteBanner(bannerId) {
    try {
      const { error } = await supabaseAdmin
        .from('banners')
        .delete()
        .eq('id', bannerId);

      if (error) throw error;

      logger.info('Banner deleted', { bannerId });
      this._invalidateBannerCache();
      return { message: 'Banner deleted successfully' };
    } catch (error) {
      logger.error('Failed to delete banner', { error: error.message, bannerId });
      throw error;
    }
  }

  /**
   * Invalidate cached banners for all roles
   */
  _invalidateBannerCache() {
    cacheService.delPattern('banners:active:*').catch(err => {
      logger.error('Failed to invalidate banner cache', { error: err.message });
    });
  }
}

module.exports = new BannerService();
