const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const storageService = require('./storage.service');

class CourseService {
  /**
   * Create a new course
   * @param {Object} courseData - Course data
   * @param {string} courseData.userId - User ID
   * @param {string} courseData.title - Course title
   * @param {string} courseData.description - Course description
   * @param {string} courseData.category - Course category (high_school or university)
   * @param {string} courseData.color - Hex color for UI
   * @param {string} courseData.icon - Icon name for UI
   * @returns {Promise<Object>} - Created course record
   */
  async createCourse(courseData) {
    const { userId, title, description, category = 'high_school', color, icon } = courseData;

    try {
      logger.info('Creating course', { userId, title, category });

      const { data, error } = await supabaseAdmin
        .from('courses')
        .insert({
          user_id: userId,
          title,
          description,
          category,
          color,
          icon,
          is_archived: false
        })
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to create course: ${error.message}`);
      }

      logger.info('Course created successfully', { courseId: data.id, userId });

      return data;
    } catch (error) {
      logger.error('Course creation error:', error);
      throw error;
    }
  }

  /**
   * Create a new course with materials attached
   * @param {Object} courseData - Course data
   * @param {string} courseData.userId - User ID
   * @param {string} courseData.title - Course title
   * @param {string} courseData.description - Course description
   * @param {string} courseData.category - Course category
   * @param {string} courseData.color - Hex color
   * @param {string} courseData.icon - Icon name
   * @param {Array} files - Array of file objects from multer
   * @returns {Promise<Object>} - Created course with attached materials
   */
  async createCourseWithMaterials(courseData, files = []) {
    const { userId, title, description, category, color, icon } = courseData;
    let createdCourse = null;
    const uploadedMaterials = [];

    try {
      logger.info('Creating course with materials', { userId, title, fileCount: files.length });

      // 1. Create the course first
      createdCourse = await this.createCourse({
        userId,
        title,
        description,
        category,
        color,
        icon
      });

      // 2. Process and upload each file if any
      if (files && files.length > 0) {
        for (const file of files) {
          try {
            // Upload file to storage
            // Use original filename as title if not provided (though this endpoint assumes simple file attachments)
            const materialTitle = file.originalname;
            const materialDescription = `Material for course: ${title}`;

            logger.info('Uploading material file', { userId, fileName: file.originalname });

            // Upload to storage
            const uploadResult = await storageService.uploadFile(userId, file.buffer, file.originalname, file.mimetype);

            // Create material record
            const { data: material, error: materialError } = await supabaseAdmin
              .from('materials')
              .insert({
                user_id: userId,
                title: materialTitle,
                description: materialDescription,
                file_path: uploadResult.path,
                file_url: uploadResult.url,
                file_type: file.mimetype,
                file_size: file.size,
                original_filename: file.originalname
              })
              .select()
              .single();

            if (materialError) {
              // Try to delete the uploaded file
              await storageService.deleteFile(uploadResult.path).catch(e => logger.error('Failed to cleanup file', e));
              throw new Error(`Failed to create material record: ${materialError.message}`);
            }

            uploadedMaterials.push(material);

            // Attach to course
            await this.attachMaterialToCourse(createdCourse.id, material.id, userId);

          } catch (fileError) {
            logger.error(`Failed to process file ${file.originalname}:`, fileError);
            // Continue with other files? Or fail whole request? 
            // For now, let's log and continue, but add to a failures list if we were returning distinct status
            // Depending on requirements, we might want to throw and fail everything.
            // Let's assume we want to attach as many as possible.
          }
        }
      }

      // Return the course with the list of successfully attached materials
      return {
        course: createdCourse,
        materials: uploadedMaterials,
        message: 'Course created and materials processed'
      };

    } catch (error) {
      logger.error('Error creating course with materials:', error);
      // If course was created but something catastrophic happened afterwards (unlikely with the try/catch inside loop),
      // we might want to delete the course to be atomic.
      // For now, simple error propagation.
      throw error;
    }
  }

  /**
   * Get all courses for a user with pagination and filters
   * @param {string} userId - User ID
   * @param {Object} options - Query options
   * @param {number} options.page - Page number (default: 1)
   * @param {number} options.limit - Items per page (default: 20)
   * @param {string} options.category - Filter by category
   * @param {boolean} options.includeArchived - Include archived courses (default: false)
   * @param {string} options.sortBy - Sort field (default: 'created_at')
   * @param {string} options.sortOrder - Sort order: 'asc' or 'desc' (default: 'desc')
   * @returns {Promise<Object>} - Courses with pagination info
   */
  async getUserCourses(userId, options = {}) {
    const {
      page = 1,
      limit = 20,
      category,
      includeArchived = false,
      sortBy = 'created_at',
      sortOrder = 'desc'
    } = options;

    try {
      const offset = (page - 1) * limit;

      logger.info('Fetching user courses', { userId, page, limit, category, includeArchived });

      // Build query
      let countQuery = supabaseAdmin
        .from('courses')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId);

      let dataQuery = supabaseAdmin
        .from('courses')
        .select('*')
        .eq('user_id', userId);

      // Apply filters
      if (!includeArchived) {
        countQuery = countQuery.eq('is_archived', false);
        dataQuery = dataQuery.eq('is_archived', false);
      }

      if (category) {
        countQuery = countQuery.eq('category', category);
        dataQuery = dataQuery.eq('category', category);
      }

      // Get total count
      const { count, error: countError } = await countQuery;

      if (countError) {
        throw new Error(`Failed to count courses: ${countError.message}`);
      }

      // Get paginated courses
      const { data, error } = await dataQuery
        .order(sortBy, { ascending: sortOrder === 'asc' })
        .range(offset, offset + limit - 1);

      if (error) {
        throw new Error(`Failed to fetch courses: ${error.message}`);
      }

      const totalPages = Math.ceil(count / limit);

      return {
        courses: data,
        pagination: {
          page,
          limit,
          total: count,
          totalPages,
          hasMore: page < totalPages
        }
      };
    } catch (error) {
      logger.error('Error fetching user courses:', error);
      throw error;
    }
  }

  /**
   * Get a single course by ID
   * @param {string} courseId - Course ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - Course record
   */
  async getCourseById(courseId, userId) {
    try {
      logger.info('Fetching course by ID', { courseId, userId });

      const { data, error } = await supabaseAdmin
        .from('courses')
        .select('*')
        .eq('id', courseId)
        .eq('user_id', userId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          throw new Error('Course not found or you do not have permission to access it');
        }
        throw new Error(`Failed to fetch course: ${error.message}`);
      }

      return data;
    } catch (error) {
      logger.error('Error fetching course:', error);
      throw error;
    }
  }

  /**
   * Update course
   * @param {string} courseId - Course ID
   * @param {string} userId - User ID (for ownership verification)
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object>} - Updated course record
   */
  async updateCourse(courseId, userId, updates) {
    try {
      logger.info('Updating course', { courseId, userId, updates });

      // Verify ownership first
      await this.getCourseById(courseId, userId);

      // Only allow updating specific fields
      const allowedUpdates = {};
      if (updates.title !== undefined) allowedUpdates.title = updates.title;
      if (updates.description !== undefined) allowedUpdates.description = updates.description;
      if (updates.category !== undefined) allowedUpdates.category = updates.category;
      if (updates.color !== undefined) allowedUpdates.color = updates.color;
      if (updates.icon !== undefined) allowedUpdates.icon = updates.icon;
      if (updates.is_archived !== undefined) allowedUpdates.is_archived = updates.is_archived;

      if (Object.keys(allowedUpdates).length === 0) {
        throw new Error('No valid fields to update');
      }

      const { data, error } = await supabaseAdmin
        .from('courses')
        .update(allowedUpdates)
        .eq('id', courseId)
        .eq('user_id', userId)
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to update course: ${error.message}`);
      }

      logger.info('Course updated successfully', { courseId });

      return data;
    } catch (error) {
      logger.error('Error updating course:', error);
      throw error;
    }
  }

  /**
   * Delete a course (hard delete)
   * @param {string} courseId - Course ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - Success message
   */
  async deleteCourse(courseId, userId) {
    try {
      logger.info('Deleting course', { courseId, userId });

      // Verify ownership first
      await this.getCourseById(courseId, userId);

      // Delete from database (cascade will handle course_materials)
      const { error } = await supabaseAdmin
        .from('courses')
        .delete()
        .eq('id', courseId)
        .eq('user_id', userId);

      if (error) {
        throw new Error(`Failed to delete course: ${error.message}`);
      }

      logger.info('Course deleted successfully', { courseId });

      return {
        message: 'Course deleted successfully',
        id: courseId
      };
    } catch (error) {
      logger.error('Error deleting course:', error);
      throw error;
    }
  }

  /**
   * Archive a course (soft delete)
   * @param {string} courseId - Course ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - Updated course record
   */
  async archiveCourse(courseId, userId) {
    try {
      logger.info('Archiving course', { courseId, userId });

      return await this.updateCourse(courseId, userId, { is_archived: true });
    } catch (error) {
      logger.error('Error archiving course:', error);
      throw error;
    }
  }

  /**
   * Unarchive a course
   * @param {string} courseId - Course ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - Updated course record
   */
  async unarchiveCourse(courseId, userId) {
    try {
      logger.info('Unarchiving course', { courseId, userId });

      return await this.updateCourse(courseId, userId, { is_archived: false });
    } catch (error) {
      logger.error('Error unarchiving course:', error);
      throw error;
    }
  }

  /**
   * Attach material to course
   * @param {string} courseId - Course ID
   * @param {string} materialId - Material ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - Created course_material record
   */
  async attachMaterialToCourse(courseId, materialId, userId) {
    try {
      logger.info('Attaching material to course', { courseId, materialId, userId });

      // Verify course ownership
      await this.getCourseById(courseId, userId);

      // Verify material ownership
      const { data: materialData, error: materialError } = await supabaseAdmin
        .from('materials')
        .select('id')
        .eq('id', materialId)
        .eq('user_id', userId)
        .single();

      if (materialError) {
        throw new Error('Material not found or you do not have permission to access it');
      }

      // Check if already attached
      const { data: existingData, error: existingError } = await supabaseAdmin
        .from('course_materials')
        .select('id')
        .eq('course_id', courseId)
        .eq('material_id', materialId)
        .maybeSingle();

      if (existingError) {
        throw new Error(`Failed to check existing attachment: ${existingError.message || JSON.stringify(existingError)}`);
      }

      if (existingData) {
        throw new Error('Material is already attached to this course');
      }

      // Create attachment
      const { data, error } = await supabaseAdmin
        .from('course_materials')
        .insert({
          course_id: courseId,
          material_id: materialId
        })
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to attach material to course: ${error.message}`);
      }

      logger.info('Material attached to course successfully', { courseId, materialId });

      return data;
    } catch (error) {
      logger.error('Error attaching material to course:', error);
      throw error;
    }
  }

  /**
   * Upload materials and attach them to an existing course
   * @param {string} courseId - Course ID
   * @param {string} userId - User ID
   * @param {Array} files - files to upload
   * @returns {Promise<Array>} - List of attached materials
   */
  async uploadAndAttachMaterials(courseId, userId, files, metadata = {}) {
    const uploadedMaterials = [];

    try {
      logger.info('Uploading and attaching materials to course', { courseId, userId, fileCount: files.length });

      // Verify course ownership
      const course = await this.getCourseById(courseId, userId);

      for (const file of files) {
        try {
          // Upload file to storage
          const materialTitle = metadata.title || file.originalname;
          const materialDescription = metadata.description || `Material for course: ${course.title}`;

          logger.info('Uploading material file', { userId, fileName: file.originalname });

          // Upload to storage
          const uploadResult = await storageService.uploadFile(userId, file.buffer, file.originalname, file.mimetype);

          // Create material record
          const { data: material, error: materialError } = await supabaseAdmin
            .from('materials')
            .insert({
              user_id: userId,
              title: materialTitle,
              description: materialDescription,
              file_path: uploadResult.path,
              file_url: uploadResult.url,
              file_type: file.mimetype,
              file_size: file.size,
              original_filename: file.originalname
            })
            .select()
            .single();

          if (materialError) {
            // Try to delete the uploaded file
            await storageService.deleteFile(uploadResult.path).catch(e => logger.error('Failed to cleanup file', e));
            throw new Error(`Failed to create material record: ${materialError.message}`);
          }

          uploadedMaterials.push(material);

          // Attach to course
          await this.attachMaterialToCourse(courseId, material.id, userId);
        } catch (fileError) {
          logger.error(`Failed to process file ${file.originalname}:`, fileError);
        }
      }

      return uploadedMaterials;

    } catch (error) {
      logger.error('Error in uploadAndAttachMaterials:', error);
      throw error;
    }
  }

  /**
   * Detach material from course
   * @param {string} courseId - Course ID
   * @param {string} materialId - Material ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - Success message
   */
  async detachMaterialFromCourse(courseId, materialId, userId) {
    try {
      logger.info('Detaching material from course', { courseId, materialId, userId });

      // Verify course ownership
      await this.getCourseById(courseId, userId);

      // Delete attachment
      const { error } = await supabaseAdmin
        .from('course_materials')
        .delete()
        .eq('course_id', courseId)
        .eq('material_id', materialId);

      if (error) {
        throw new Error(`Failed to detach material from course: ${error.message}`);
      }

      logger.info('Material detached from course successfully', { courseId, materialId });

      return {
        message: 'Material detached from course successfully',
        courseId,
        materialId
      };
    } catch (error) {
      logger.error('Error detaching material from course:', error);
      throw error;
    }
  }

  /**
   * Get all materials attached to a course
   * @param {string} courseId - Course ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Array>} - List of materials
   */
  async getCourseMaterials(courseId, userId) {
    try {
      logger.info('Fetching course materials', { courseId, userId });

      // Verify course ownership
      await this.getCourseById(courseId, userId);

      const { data, error } = await supabaseAdmin
        .from('course_materials')
        .select(`
          id,
          added_at,
          materials (
            id,
            title,
            description,
            file_url,
            file_type,
            file_size,
            original_filename,
            created_at,
            updated_at
          )
        `)
        .eq('course_id', courseId)
        .order('added_at', { ascending: false });

      if (error) {
        throw new Error(`Failed to fetch course materials: ${error.message}`);
      }

      // Flatten the response to make it cleaner
      const materials = data.map(item => ({
        ...item.materials,
        added_to_course_at: item.added_at,
        course_material_id: item.id
      }));

      return materials;
    } catch (error) {
      logger.error('Error fetching course materials:', error);
      throw error;
    }
  }

  /**
   * Get course statistics
   * @param {string} userId - User ID
   * @returns {Promise<Object>} - Course statistics
   */
  async getCourseStats(userId) {
    try {
      logger.info('Fetching course stats', { userId });

      const { data, error } = await supabaseAdmin
        .from('courses')
        .select('category, is_archived')
        .eq('user_id', userId);

      if (error) {
        throw new Error(`Failed to fetch course stats: ${error.message}`);
      }

      const totalCourses = data.length;
      const activeCourses = data.filter(c => !c.is_archived).length;
      const archivedCourses = data.filter(c => c.is_archived).length;
      const highSchoolCourses = data.filter(c => c.category === 'high_school' && !c.is_archived).length;
      const universityCourses = data.filter(c => c.category === 'university' && !c.is_archived).length;

      return {
        totalCourses,
        activeCourses,
        archivedCourses,
        highSchoolCourses,
        universityCourses,
        categoryCounts: {
          high_school: highSchoolCourses,
          university: universityCourses
        }
      };
    } catch (error) {
      logger.error('Error fetching course stats:', error);
      throw error;
    }
  }

  /**
   * Search courses by title or description
   * @param {string} userId - User ID
   * @param {string} query - Search query
   * @returns {Promise<Array>} - List of matching courses
   */
  async searchCourses(userId, query) {
    try {
      logger.info('Searching courses', { userId, query });

      const { data, error } = await supabaseAdmin
        .from('courses')
        .select('*')
        .eq('user_id', userId)
        .eq('is_archived', false)
        .or(`title.ilike.%${query}%,description.ilike.%${query}%`)
        .order('created_at', { ascending: false });

      if (error) {
        throw new Error(`Failed to search courses: ${error.message}`);
      }

      return data;
    } catch (error) {
      logger.error('Error searching courses:', error);
      throw error;
    }
  }
}

module.exports = new CourseService();
