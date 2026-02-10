const bannerService = require('../services/banner.service');
const { validationResult } = require('express-validator');
const logger = require('../config/logger');

class BannerController {
  /**
   * GET /banners
   * Get active banners for the user's role
   */
  async getBanners(req, res, next) {
    try {
      const role = req.user?.role || 'student';
      console.log('🔥 DEBUG: Admin getBanners - User role:', role);
      console.log('🔥 DEBUG: Admin getBanners - User:', req.user);
      const banners = await bannerService.getActiveBanners(role);

      console.log('🔥 DEBUG: Admin getBanners - Banners returned:', banners);

      res.json({
        success: true,
        data: banners,
      });
    } catch (error) {
      console.error('🔥 DEBUG: Admin getBanners - Error:', error);
      next(error);
    }
  }

  /**
   * POST /banners
   * Create a new banner (admin only)
   */
  async createBanner(req, res, next) {
    try {
      console.log('🔥 DEBUG: BannerController.createBanner - req.body:', req.body);
      
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const userId = req.user.id;
      const banner = await bannerService.createBanner(userId, req.body);

      console.log('🔥 DEBUG: BannerController.createBanner - Banner created:', banner);

      res.status(201).json({
        success: true,
        message: 'Banner created successfully',
        data: banner,
      });
    } catch (error) {
      console.error('🔥 DEBUG: BannerController.createBanner - Error:', error);
      next(error);
    }
  }

  /**
   * PATCH /banners/:id
   * Update a banner (admin only)
   */
  async updateBanner(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const bannerId = req.params.id;
      const banner = await bannerService.updateBanner(bannerId, req.body);

      res.json({
        success: true,
        message: 'Banner updated successfully',
        data: banner,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /banners/:id
   * Delete a banner (admin only)
   */
  async deleteBanner(req, res, next) {
    try {
      const bannerId = req.params.id;
      const result = await bannerService.deleteBanner(bannerId);

      res.json({
        success: true,
        message: result.message,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new BannerController();
