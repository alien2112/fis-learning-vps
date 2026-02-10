const courseService = require('../services/course.service');
const { validationResult } = require('express-validator');
const logger = require('../config/logger');

class CourseController {
  /**
   * POST /courses
   * Create a new course
   */
  async createCourse(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { title, description, category, color, icon } = req.body;
      const userId = req.user.id;

      const course = await courseService.createCourse({
        userId,
        title,
        description,
        category,
        color,
        icon
      });

      res.status(201).json({
        message: 'Course created successfully',
        course
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /courses/with-materials
   * Create a new course with materials attached
   */
  async createCourseWithMaterials(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { title, description, category, color, icon } = req.body;
      const userId = req.user.id;
      const files = req.files;

      const result = await courseService.createCourseWithMaterials({
        userId,
        title,
        description,
        category,
        color,
        icon
      }, files);

      res.status(201).json({
        message: 'Course and materials created successfully',
        ...result
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /courses
   * Get all courses for the authenticated user
   */
  async getUserCourses(req, res, next) {
    try {
      const userId = req.user.id;
      const { page, limit, category, includeArchived, sortBy, sortOrder } = req.query;

      const result = await courseService.getUserCourses(userId, {
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 20,
        category,
        includeArchived: includeArchived === 'true',
        sortBy: sortBy || 'created_at',
        sortOrder: sortOrder || 'desc'
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /courses/:id
   * Get a single course by ID
   */
  async getCourseById(req, res, next) {
    try {
      const userId = req.user.id;
      const courseId = req.params.id;

      const course = await courseService.getCourseById(courseId, userId);

      res.json({ course });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /courses/:id
   * Update a course
   */
  async updateCourse(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const courseId = req.params.id;
      const updates = req.body;

      const course = await courseService.updateCourse(courseId, userId, updates);

      res.json({
        message: 'Course updated successfully',
        course
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /courses/:id
   * Delete a course
   */
  async deleteCourse(req, res, next) {
    try {
      const userId = req.user.id;
      const courseId = req.params.id;

      const result = await courseService.deleteCourse(courseId, userId);

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /courses/:id/archive
   * Archive a course
   */
  async archiveCourse(req, res, next) {
    try {
      const userId = req.user.id;
      const courseId = req.params.id;

      const course = await courseService.archiveCourse(courseId, userId);

      res.json({
        message: 'Course archived successfully',
        course
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /courses/:id/unarchive
   * Unarchive a course
   */
  async unarchiveCourse(req, res, next) {
    try {
      const userId = req.user.id;
      const courseId = req.params.id;

      const course = await courseService.unarchiveCourse(courseId, userId);

      res.json({
        message: 'Course unarchived successfully',
        course
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /courses/:id/materials
   * Attach a material to a course
   */
  async attachMaterial(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const courseId = req.params.id;
      const { materialId } = req.body;

      const result = await courseService.attachMaterialToCourse(courseId, materialId, userId);

      res.status(201).json({
        message: 'Material attached to course successfully',
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /courses/:id/materials/upload
   * Upload and attach materials to course
   */
  async uploadMaterials(req, res, next) {
    try {
      const userId = req.user.id;
      const courseId = req.params.id;
      const files = req.files;
      const { title, description } = req.body;

      if (!files || files.length === 0) {
        return res.status(400).json({ error: 'No files provided' });
      }

      const materials = await courseService.uploadAndAttachMaterials(courseId, userId, files, { title, description });

      res.status(201).json({
        message: 'Materials uploaded and attached successfully',
        materials,
        count: materials.length
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /courses/:id/materials/:materialId
   * Detach a material from a course
   */
  async detachMaterial(req, res, next) {
    try {
      const userId = req.user.id;
      const courseId = req.params.id;
      const materialId = req.params.materialId;

      const result = await courseService.detachMaterialFromCourse(courseId, materialId, userId);

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /courses/:id/materials
   * Get all materials attached to a course
   */
  async getCourseMaterials(req, res, next) {
    try {
      const userId = req.user.id;
      const courseId = req.params.id;

      const materials = await courseService.getCourseMaterials(courseId, userId);

      res.json({
        materials,
        count: materials.length
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /courses/stats
   * Get course statistics
   */
  async getCourseStats(req, res, next) {
    try {
      const userId = req.user.id;

      const stats = await courseService.getCourseStats(userId);

      res.json({ stats });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /courses/search
   * Search courses
   */
  async searchCourses(req, res, next) {
    try {
      const userId = req.user.id;
      const { q } = req.query;

      if (!q) {
        return res.status(400).json({ error: 'Search query is required' });
      }

      const courses = await courseService.searchCourses(userId, q);

      res.json({
        courses,
        count: courses.length
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new CourseController();
