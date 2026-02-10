const express = require('express');
const { body, param, query } = require('express-validator');
const courseController = require('../controllers/course.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { localizationMiddleware } = require('../middleware/localization.middleware');

const { handleMultiUpload } = require('../middleware/upload.middleware');

const router = express.Router();

/**
 * @route   GET /api/v1/courses/stats
 * @desc    Get course statistics
 * @access  Private
 * @query   language=en|ar - Language preference
 */
router.get('/stats', localizationMiddleware, authenticate, courseController.getCourseStats);

/**
 * @route   GET /api/v1/courses/search
 * @desc    Search courses
 * @access  Private
 * @query   language=en|ar - Language preference
 */
router.get('/search', localizationMiddleware, authenticate, courseController.searchCourses);

/**
 * @route   POST /api/v1/courses/with-materials
 * @desc    Create a new course with materials attached
 * @access  Private
 */
router.post('/with-materials', authenticate, handleMultiUpload, [
  body('title')
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage('Course title must be between 2 and 255 characters'),
  body('description')
    .optional()
    .trim(),
  body('category')
    .optional()
    .isIn(['high_school', 'university'])
    .withMessage('Category must be either high_school or university'),
  body('color')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage('Color must be a valid hex code (e.g., #6366f1)'),
  body('icon')
    .optional()
    .trim()
    .isLength({ max: 50 })
], courseController.createCourseWithMaterials);

/**
 * @route   POST /api/v1/courses
 * @desc    Create a new course
 * @access  Private
 */
router.post('/', authenticate, [
  body('title')
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage('Course title must be between 2 and 255 characters'),
  body('description')
    .optional()
    .trim(),
  body('category')
    .optional()
    .isIn(['high_school', 'university'])
    .withMessage('Category must be either high_school or university'),
  body('color')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage('Color must be a valid hex code (e.g., #6366f1)'),
  body('icon')
    .optional()
    .trim()
    .isLength({ max: 50 })
], courseController.createCourse);

/**
 * @route   GET /api/v1/courses
 * @desc    Get all courses for authenticated user
 * @access  Private
 * @query   language=en|ar - Language preference
 */
router.get('/', localizationMiddleware, authenticate, courseController.getUserCourses);

/**
 * @route   GET /api/v1/courses/:id
 * @desc    Get course details
 * @access  Private
 * @query   language=en|ar - Language preference
 */
router.get('/:id', localizationMiddleware, authenticate, [
  param('id').isUUID().withMessage('Invalid course ID'),
  query('language')
    .optional()
    .isIn(['en', 'ar'])
    .withMessage('Language must be en or ar')
], courseController.getCourseById);

/**
 * @route   PATCH /api/v1/courses/:id
 * @desc    Update course
 * @access  Private
 */
router.patch('/:id', authenticate, [
  param('id').isUUID().withMessage('Invalid course ID'),
  body('title')
    .optional()
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage('Course title must be between 2 and 255 characters'),
  body('description')
    .optional()
    .trim(),
  body('category')
    .optional()
    .isIn(['high_school', 'university'])
    .withMessage('Category must be either high_school or university'),
  body('color')
    .optional()
    .matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage('Color must be a valid hex code'),
  body('icon')
    .optional()
    .trim(),
  body('is_archived')
    .optional()
    .isBoolean()
], courseController.updateCourse);

/**
 * @route   DELETE /api/v1/courses/:id
 * @desc    Delete course
 * @access  Private
 */
router.delete('/:id', authenticate, [
  param('id').isUUID().withMessage('Invalid course ID')
], courseController.deleteCourse);

/**
 * @route   POST /api/v1/courses/:id/archive
 * @desc    Archive a course
 * @access  Private
 */
router.post('/:id/archive', authenticate, [
  param('id').isUUID().withMessage('Invalid course ID')
], courseController.archiveCourse);

/**
 * @route   POST /api/v1/courses/:id/unarchive
 * @desc    Unarchive a course
 * @access  Private
 */
router.post('/:id/unarchive', authenticate, [
  param('id').isUUID().withMessage('Invalid course ID')
], courseController.unarchiveCourse);

/**
 * @route   POST /api/v1/courses/:id/materials/upload
 * @desc    Upload and attach materials to course
 * @access  Private
 */
router.post('/:id/materials/upload', authenticate, handleMultiUpload, [
  param('id').isUUID().withMessage('Invalid course ID')
], courseController.uploadMaterials);

/**
 * @route   POST /api/v1/courses/:id/materials
 * @desc    Attach material to course
 * @access  Private
 */
router.post('/:id/materials', authenticate, [
  param('id').isUUID().withMessage('Invalid course ID'),
  body('materialId')
    .isUUID()
    .withMessage('Invalid material ID')
], courseController.attachMaterial);

/**
 * @route   GET /api/v1/courses/:id/materials
 * @desc    Get all materials attached to a course
 * @access  Private
 * @query   language=en|ar - Language preference
 */
router.get('/:id/materials', localizationMiddleware, authenticate, [
  param('id').isUUID().withMessage('Invalid course ID'),
  query('language')
    .optional()
    .isIn(['en', 'ar'])
    .withMessage('Language must be en or ar')
], courseController.getCourseMaterials);

/**
 * @route   DELETE /api/v1/courses/:id/materials/:materialId
 * @desc    Detach material from course
 * @access  Private
 */
router.delete('/:id/materials/:materialId', authenticate, [
  param('id').isUUID().withMessage('Invalid course ID'),
  param('materialId').isUUID().withMessage('Invalid material ID')
], courseController.detachMaterial);

module.exports = router;
