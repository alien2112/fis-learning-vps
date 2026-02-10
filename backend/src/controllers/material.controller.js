const materialService = require('../services/material.service');
const logger = require('../config/logger');

class MaterialController {
  /**
   * Upload a new material
   * POST /api/v1/materials/upload
   */
  async uploadMaterial(req, res) {
    try {
      const userId = req.user.id;
      const { title, description } = req.body;
      const file = req.file;

      // File should already be validated by multer middleware
      if (!file) {
        return res.status(400).json({
          error: 'File upload error',
          message: 'No file provided'
        });
      }

      logger.info('Uploading material', {
        userId,
        title,
        fileName: file.originalname,
        fileSize: file.size,
        mimeType: file.mimetype
      });

      // Create material
      const material = await materialService.createMaterial({
        userId,
        title,
        description: description || null,
        fileBuffer: file.buffer,
        fileName: file.originalname,
        mimeType: file.mimetype,
        fileSize: file.size
      });

      res.status(201).json({
        message: 'Material uploaded successfully',
        material: {
          id: material.id,
          title: material.title,
          description: material.description,
          file_url: material.file_url,
          file_type: material.file_type,
          file_size: material.file_size,
          original_filename: material.original_filename,
          uploaded_at: material.created_at
        }
      });
    } catch (error) {
      logger.error('Material upload error:', error);
      res.status(500).json({
        error: 'Upload failed',
        message: error.message || 'Failed to upload material'
      });
    }
  }

  /**
   * Get all materials for the authenticated user
   * GET /api/v1/materials
   */
  async getUserMaterials(req, res) {
    try {
      const userId = req.user.id;
      const {
        page = 1,
        limit = 20,
        sortBy = 'created_at',
        sortOrder = 'desc'
      } = req.query;

      logger.info('Fetching user materials', { userId, page, limit });

      const result = await materialService.getUserMaterials(userId, {
        page: parseInt(page),
        limit: parseInt(limit),
        sortBy,
        sortOrder
      });

      res.status(200).json({
        success: true,
        ...result
      });
    } catch (error) {
      logger.error('Error fetching user materials:', error);
      res.status(500).json({
        error: 'Fetch failed',
        message: error.message || 'Failed to fetch materials'
      });
    }
  }

  /**
   * Get a single material by ID
   * GET /api/v1/materials/:id
   */
  async getMaterialById(req, res) {
    try {
      const userId = req.user.id;
      const { id } = req.params;

      logger.info('Fetching material by ID', { userId, materialId: id });

      const material = await materialService.getMaterialById(id, userId);

      res.status(200).json({
        success: true,
        material
      });
    } catch (error) {
      logger.error('Error fetching material:', error);

      if (error.message.includes('not found') || error.message.includes('permission')) {
        return res.status(404).json({
          error: 'Not found',
          message: error.message
        });
      }

      res.status(500).json({
        error: 'Fetch failed',
        message: error.message || 'Failed to fetch material'
      });
    }
  }

  /**
   * Update material metadata (title and description only)
   * PATCH /api/v1/materials/:id
   */
  async updateMaterial(req, res) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const { title, description } = req.body;

      // Validate input
      if (!title && description === undefined) {
        return res.status(400).json({
          error: 'Validation error',
          message: 'At least one field (title or description) must be provided'
        });
      }

      if (title && title.trim() === '') {
        return res.status(400).json({
          error: 'Validation error',
          message: 'Title cannot be empty'
        });
      }

      if (title && title.length > 255) {
        return res.status(400).json({
          error: 'Validation error',
          message: 'Title must not exceed 255 characters'
        });
      }

      logger.info('Updating material', { userId, materialId: id });

      const material = await materialService.updateMaterial(id, userId, {
        title,
        description
      });

      res.status(200).json({
        success: true,
        message: 'Material updated successfully',
        material
      });
    } catch (error) {
      logger.error('Error updating material:', error);

      if (error.message.includes('not found') || error.message.includes('permission')) {
        return res.status(404).json({
          error: 'Not found',
          message: error.message
        });
      }

      res.status(500).json({
        error: 'Update failed',
        message: error.message || 'Failed to update material'
      });
    }
  }

  /**
   * Delete a material
   * DELETE /api/v1/materials/:id
   */
  async deleteMaterial(req, res) {
    try {
      const userId = req.user.id;
      const { id } = req.params;

      logger.info('Deleting material', { userId, materialId: id });

      const result = await materialService.deleteMaterial(id, userId);

      res.status(200).json({
        success: true,
        ...result
      });
    } catch (error) {
      logger.error('Error deleting material:', error);

      if (error.message.includes('not found') || error.message.includes('permission')) {
        return res.status(404).json({
          error: 'Not found',
          message: error.message
        });
      }

      res.status(500).json({
        error: 'Deletion failed',
        message: error.message || 'Failed to delete material'
      });
    }
  }

  /**
   * Search materials
   * GET /api/v1/materials/search
   */
  async searchMaterials(req, res) {
    try {
      const userId = req.user.id;
      const { q } = req.query;

      if (!q || q.trim() === '') {
        return res.status(400).json({
          error: 'Validation error',
          message: 'Search query is required'
        });
      }

      logger.info('Searching materials', { userId, query: q });

      const materials = await materialService.searchMaterials(userId, q);

      res.status(200).json({
        success: true,
        query: q,
        count: materials.length,
        materials
      });
    } catch (error) {
      logger.error('Error searching materials:', error);
      res.status(500).json({
        error: 'Search failed',
        message: error.message || 'Failed to search materials'
      });
    }
  }

  /**
   * Get storage statistics
   * GET /api/v1/materials/stats
   */
  async getStorageStats(req, res) {
    try {
      const userId = req.user.id;

      logger.info('Fetching storage stats', { userId });

      const stats = await materialService.getUserStorageStats(userId);

      res.status(200).json({
        success: true,
        stats
      });
    } catch (error) {
      logger.error('Error fetching storage stats:', error);
      res.status(500).json({
        error: 'Fetch failed',
        message: error.message || 'Failed to fetch storage statistics'
      });
    }
  }

  /**
   * Get materials by file type
   * GET /api/v1/materials/type/:fileType
   */
  async getMaterialsByType(req, res) {
    try {
      const userId = req.user.id;
      const { fileType } = req.params;

      logger.info('Fetching materials by type', { userId, fileType });

      const materials = await materialService.getMaterialsByType(userId, fileType);

      res.status(200).json({
        success: true,
        fileType,
        count: materials.length,
        materials
      });
    } catch (error) {
      logger.error('Error fetching materials by type:', error);
      res.status(500).json({
        error: 'Fetch failed',
        message: error.message || 'Failed to fetch materials by type'
      });
    }
  }

  /**
   * Get download URL for a material
   * GET /api/v1/materials/:id/download
   */
  async downloadMaterial(req, res) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const { expiresIn = 3600 } = req.query;

      logger.info('Generating download URL for material', { userId, materialId: id });

      const downloadInfo = await materialService.getDownloadUrl(
        id,
        userId,
        parseInt(expiresIn)
      );

      res.status(200).json({
        success: true,
        message: 'Download URL generated successfully',
        download: {
          url: downloadInfo.downloadUrl,
          fileName: downloadInfo.fileName,
          fileType: downloadInfo.fileType,
          fileSize: downloadInfo.fileSize,
          expiresIn: downloadInfo.expiresIn,
          expiresAt: new Date(Date.now() + downloadInfo.expiresIn * 1000).toISOString()
        }
      });
    } catch (error) {
      logger.error('Error generating download URL:', error);

      if (error.message.includes('not found') || error.message.includes('permission')) {
        return res.status(404).json({
          error: 'Not found',
          message: error.message
        });
      }

      res.status(500).json({
        error: 'Download failed',
        message: error.message || 'Failed to generate download URL'
      });
    }
  }

  /**
   * Get view URL for in-app material viewing
   * GET /api/v1/materials/:id/view
   */
  async viewMaterial(req, res) {
    try {
      const userId = req.user.id;
      const { id } = req.params;

      logger.info('Generating view URL for material', { userId, materialId: id });

      const viewInfo = await materialService.getViewUrl(id, userId);

      res.status(200).json({
        success: true,
        message: 'View URL generated successfully',
        view: {
          url: viewInfo.viewUrl,
          signedUrl: viewInfo.signedUrl,
          fileName: viewInfo.fileName,
          title: viewInfo.title,
          description: viewInfo.description,
          fileType: viewInfo.fileType,
          fileSize: viewInfo.fileSize,
          viewerType: viewInfo.viewerType,
          createdAt: viewInfo.createdAt,
          updatedAt: viewInfo.updatedAt
        }
      });
    } catch (error) {
      logger.error('Error generating view URL:', error);

      if (error.message.includes('not found') || error.message.includes('permission')) {
        return res.status(404).json({
          error: 'Not found',
          message: error.message
        });
      }

      res.status(500).json({
        error: 'View failed',
        message: error.message || 'Failed to generate view URL'
      });
    }
  }
}

module.exports = new MaterialController();
