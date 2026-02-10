const { supabaseAdmin } = require('../config/supabase');
const storageService = require('./storage.service');
const logger = require('../config/logger');

class MaterialService {
  /**
   * Upload and create a new material
   * @param {Object} materialData - Material data
   * @param {string} materialData.userId - User ID
   * @param {string} materialData.title - Material title
   * @param {string} materialData.description - Material description
   * @param {Buffer} materialData.fileBuffer - File buffer
   * @param {string} materialData.fileName - Original filename
   * @param {string} materialData.mimeType - File MIME type
   * @param {number} materialData.fileSize - File size in bytes
   * @returns {Promise<Object>} - Created material record
   */
  async createMaterial(materialData) {
    const { userId, title, description, fileBuffer, fileName, mimeType, fileSize } = materialData;

    try {
      logger.info('Creating material', { userId, title, fileName });

      // Upload file to Supabase Storage
      const uploadResult = await storageService.uploadFile(userId, fileBuffer, fileName, mimeType);

      // Create database record
      const { data, error } = await supabaseAdmin
        .from('materials')
        .insert({
          user_id: userId,
          title,
          description,
          file_path: uploadResult.path,
          file_url: uploadResult.url,
          file_type: mimeType,
          file_size: fileSize,
          original_filename: fileName
        })
        .select()
        .single();

      if (error) {
        // Rollback: delete the uploaded file if database insert fails
        logger.error('Database insert failed, rolling back file upload', error);
        await storageService.deleteFile(uploadResult.path).catch(err => {
          logger.error('Failed to rollback file upload', err);
        });
        throw new Error(`Failed to create material record: ${error.message}`);
      }

      logger.info('Material created successfully', { materialId: data.id, userId });

      return data;
    } catch (error) {
      logger.error('Material creation error:', error);
      throw error;
    }
  }

  /**
   * Get all materials for a user with pagination
   * @param {string} userId - User ID
   * @param {Object} options - Query options
   * @param {number} options.page - Page number (default: 1)
   * @param {number} options.limit - Items per page (default: 20)
   * @param {string} options.sortBy - Sort field (default: 'created_at')
   * @param {string} options.sortOrder - Sort order: 'asc' or 'desc' (default: 'desc')
   * @returns {Promise<Object>} - Materials with pagination info
   */
  async getUserMaterials(userId, options = {}) {
    const {
      page = 1,
      limit = 20,
      sortBy = 'created_at',
      sortOrder = 'desc'
    } = options;

    try {
      const offset = (page - 1) * limit;

      logger.info('Fetching user materials', { userId, page, limit });

      // Get total count
      const { count, error: countError } = await supabaseAdmin
        .from('materials')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId);

      if (countError) {
        throw new Error(`Failed to count materials: ${countError.message}`);
      }

      // Get paginated materials
      const { data, error } = await supabaseAdmin
        .from('materials')
        .select('*')
        .eq('user_id', userId)
        .order(sortBy, { ascending: sortOrder === 'asc' })
        .range(offset, offset + limit - 1);

      if (error) {
        throw new Error(`Failed to fetch materials: ${error.message}`);
      }

      const totalPages = Math.ceil(count / limit);

      return {
        materials: data,
        pagination: {
          page,
          limit,
          total: count,
          totalPages,
          hasMore: page < totalPages
        }
      };
    } catch (error) {
      logger.error('Error fetching user materials:', error);
      throw error;
    }
  }

  /**
   * Get a single material by ID
   * @param {string} materialId - Material ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - Material record
   */
  async getMaterialById(materialId, userId) {
    try {
      logger.info('Fetching material by ID', { materialId, userId });

      const { data, error } = await supabaseAdmin
        .from('materials')
        .select('*')
        .eq('id', materialId)
        .eq('user_id', userId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          throw new Error('Material not found or you do not have permission to access it');
        }
        throw new Error(`Failed to fetch material: ${error.message}`);
      }

      return data;
    } catch (error) {
      logger.error('Error fetching material:', error);
      throw error;
    }
  }

  /**
   * Update material metadata (title and description only)
   * @param {string} materialId - Material ID
   * @param {string} userId - User ID (for ownership verification)
   * @param {Object} updates - Fields to update
   * @param {string} updates.title - New title
   * @param {string} updates.description - New description
   * @returns {Promise<Object>} - Updated material record
   */
  async updateMaterial(materialId, userId, updates) {
    try {
      logger.info('Updating material', { materialId, userId, updates });

      // Verify ownership first
      await this.getMaterialById(materialId, userId);

      // Only allow updating title and description
      const allowedUpdates = {};
      if (updates.title !== undefined) allowedUpdates.title = updates.title;
      if (updates.description !== undefined) allowedUpdates.description = updates.description;

      if (Object.keys(allowedUpdates).length === 0) {
        throw new Error('No valid fields to update');
      }

      const { data, error } = await supabaseAdmin
        .from('materials')
        .update(allowedUpdates)
        .eq('id', materialId)
        .eq('user_id', userId)
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to update material: ${error.message}`);
      }

      // Task 8: Invalidate AI summary cache when material is updated
      try {
        const { error: cacheError } = await supabaseAdmin
          .from('ai_summaries')
          .delete()
          .eq('material_id', materialId);

        if (cacheError) {
          logger.warn('Failed to invalidate AI summary cache', { materialId, error: cacheError.message });
        } else {
          logger.info('AI summary cache invalidated for material', { materialId });
        }
      } catch (cacheErr) {
        logger.warn('Error invalidating AI summary cache', { materialId, error: cacheErr.message });
      }

      logger.info('Material updated successfully', { materialId });

      return data;
    } catch (error) {
      logger.error('Error updating material:', error);
      throw error;
    }
  }

  /**
   * Delete a material
   * @param {string} materialId - Material ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - Success message
   */
  async deleteMaterial(materialId, userId) {
    try {
      logger.info('Deleting material', { materialId, userId });

      // Get material first to verify ownership and get file path
      const material = await this.getMaterialById(materialId, userId);

      // Delete from database
      const { error: dbError } = await supabaseAdmin
        .from('materials')
        .delete()
        .eq('id', materialId)
        .eq('user_id', userId);

      if (dbError) {
        throw new Error(`Failed to delete material from database: ${dbError.message}`);
      }

      // Delete file from storage
      try {
        await storageService.deleteFile(material.file_path);
      } catch (storageError) {
        // Log error but don't fail the entire operation if storage deletion fails
        logger.error('Failed to delete file from storage, but database record deleted', {
          materialId,
          filePath: material.file_path,
          error: storageError
        });
      }

      logger.info('Material deleted successfully', { materialId });

      return {
        message: 'Material deleted successfully',
        id: materialId
      };
    } catch (error) {
      logger.error('Error deleting material:', error);
      throw error;
    }
  }

  /**
   * Get materials by file type
   * @param {string} userId - User ID
   * @param {string} fileType - File type (e.g., 'application/pdf', 'image/png')
   * @param {number} limit - Maximum number of results (default: 100)
   * @returns {Promise<Array>} - List of materials
   */
  async getMaterialsByType(userId, fileType, limit = 100) {
    try {
      // Enforce maximum limit to prevent memory issues
      const safeLimit = Math.min(limit, 500);
      logger.info('Fetching materials by type', { userId, fileType, limit: safeLimit });

      const { data, error } = await supabaseAdmin
        .from('materials')
        .select('*')
        .eq('user_id', userId)
        .eq('file_type', fileType)
        .order('created_at', { ascending: false })
        .limit(safeLimit);

      if (error) {
        throw new Error(`Failed to fetch materials by type: ${error.message}`);
      }

      return data;
    } catch (error) {
      logger.error('Error fetching materials by type:', error);
      throw error;
    }
  }

  /**
   * Search materials by title or description
   * @param {string} userId - User ID
   * @param {string} query - Search query
   * @param {number} limit - Maximum number of results (default: 100)
   * @returns {Promise<Array>} - List of matching materials
   */
  async searchMaterials(userId, query, limit = 100) {
    try {
      logger.info('Searching materials', { userId, query, limit });

      // Enforce maximum limit to prevent memory issues
      const safeLimit = Math.min(limit, 500);

      const { data, error } = await supabaseAdmin
        .from('materials')
        .select('*')
        .eq('user_id', userId)
        .or(`title.ilike.%${query}%,description.ilike.%${query}%`)
        .order('created_at', { ascending: false })
        .limit(safeLimit);

      if (error) {
        throw new Error(`Failed to search materials: ${error.message}`);
      }

      return data;
    } catch (error) {
      logger.error('Error searching materials:', error);
      throw error;
    }
  }

  /**
   * Get a signed download URL for a material
   * @param {string} materialId - Material ID
   * @param {string} userId - User ID (for ownership verification)
   * @param {number} expiresIn - Expiration time in seconds (default: 1 hour)
   * @returns {Promise<Object>} - Download info with signed URL
   */
  async getDownloadUrl(materialId, userId, expiresIn = 3600) {
    try {
      logger.info('Generating download URL', { materialId, userId, expiresIn });

      // Get material first to verify ownership
      const material = await this.getMaterialById(materialId, userId);

      // Generate signed URL for secure download
      const signedUrl = await storageService.getSignedUrl(material.file_path, expiresIn);

      return {
        downloadUrl: signedUrl,
        fileName: material.original_filename,
        fileType: material.file_type,
        fileSize: material.file_size,
        expiresIn
      };
    } catch (error) {
      logger.error('Error generating download URL:', error);
      throw error;
    }
  }

  /**
   * Get view URL for in-app material viewing
   * @param {string} materialId - Material ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - View info with URL and content details
   */
  async getViewUrl(materialId, userId) {
    try {
      logger.info('Generating view URL', { materialId, userId });

      // Get material first to verify ownership
      const material = await this.getMaterialById(materialId, userId);

      // Determine viewer type based on file type
      let viewerType = 'unknown';
      const mimeType = material.file_type.toLowerCase();

      if (mimeType === 'application/pdf') {
        viewerType = 'pdf';
      } else if (mimeType.startsWith('image/')) {
        viewerType = 'image';
      } else if (mimeType.startsWith('text/')) {
        viewerType = 'text';
      } else if (mimeType.includes('word') || mimeType.includes('document')) {
        viewerType = 'document';
      }

      // For viewing, we can use the public URL directly if the bucket is public
      // Otherwise, generate a signed URL with longer expiration for comfortable viewing
      const viewUrl = material.file_url;

      // Also generate a signed URL as fallback (for private buckets)
      const signedUrl = await storageService.getSignedUrl(material.file_path, 7200); // 2 hours for viewing

      return {
        viewUrl: viewUrl,
        signedUrl: signedUrl,
        fileName: material.original_filename,
        title: material.title,
        description: material.description,
        fileType: material.file_type,
        fileSize: material.file_size,
        viewerType: viewerType,
        createdAt: material.created_at,
        updatedAt: material.updated_at
      };
    } catch (error) {
      logger.error('Error generating view URL:', error);
      throw error;
    }
  }

  /**
   * Get storage statistics for a user
   * @param {string} userId - User ID
   * @returns {Promise<Object>} - Storage statistics
   */
  async getUserStorageStats(userId) {
    try {
      logger.info('Fetching user storage stats', { userId });

      const { data, error } = await supabaseAdmin
        .from('materials')
        .select('file_size, file_type')
        .eq('user_id', userId);

      if (error) {
        throw new Error(`Failed to fetch storage stats: ${error.message}`);
      }

      const totalSize = data.reduce((sum, item) => sum + item.file_size, 0);
      const fileTypeCounts = data.reduce((acc, item) => {
        acc[item.file_type] = (acc[item.file_type] || 0) + 1;
        return acc;
      }, {});

      return {
        totalFiles: data.length,
        totalSize,
        totalSizeMB: (totalSize / (1024 * 1024)).toFixed(2),
        fileTypeCounts
      };
    } catch (error) {
      logger.error('Error fetching storage stats:', error);
      throw error;
    }
  }
}

module.exports = new MaterialService();
