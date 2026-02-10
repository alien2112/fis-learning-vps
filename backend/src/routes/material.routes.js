const express = require('express');
const router = express.Router();
const materialController = require('../controllers/material.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { handleUpload, validateMaterialFields } = require('../middleware/upload.middleware');
const { localizationMiddleware } = require('../middleware/localization.middleware');

/**
 * All routes require authentication
 */
router.use(authenticate);

/**
 * @route   POST /api/v1/materials/upload
 * @desc    Upload a new study material
 * @access  Private (authenticated users only)
 * @body    {title, description, file}
 */
router.post(
  '/upload',
  handleUpload,
  validateMaterialFields,
  materialController.uploadMaterial
);

/**
 * @route   GET /api/v1/materials
 * @desc    Get all materials for the authenticated user
 * @access  Private
 * @query   language=en|ar - Language preference
 * @query   {page, limit, sortBy, sortOrder}
 */
router.get('/', localizationMiddleware, materialController.getUserMaterials);

/**
 * @route   GET /api/v1/materials/stats
 * @desc    Get storage statistics for the authenticated user
 * @access  Private
 * @query   language=en|ar - Language preference
 */
router.get('/stats', localizationMiddleware, materialController.getStorageStats);

/**
 * @route   GET /api/v1/materials/search
 * @desc    Search materials by title or description
 * @access  Private
 * @query   {q} - search query
 */
router.get('/search', materialController.searchMaterials);

/**
 * @route   GET /api/v1/materials/type/:fileType
 * @desc    Get materials by file type
 * @access  Private
 * @params  {fileType} - MIME type (e.g., 'application/pdf')
 */
router.get('/type/:fileType', materialController.getMaterialsByType);

/**
 * @route   GET /api/v1/materials/:id/download
 * @desc    Get a signed download URL for a material
 * @access  Private
 * @params  {id} - Material ID
 * @query   {expiresIn} - URL expiration in seconds (default: 3600)
 */
router.get('/:id/download', materialController.downloadMaterial);

/**
 * @route   GET /api/v1/materials/:id/view
 * @desc    Get URL and metadata for in-app material viewing
 * @access  Private
 * @params  {id} - Material ID
 */
router.get('/:id/view', materialController.viewMaterial);

/**
 * @route   GET /api/v1/materials/:id
 * @desc    Get a single material by ID
 * @access  Private
 * @params  {id} - Material ID
 */
router.get('/:id', materialController.getMaterialById);

/**
 * @route   PATCH /api/v1/materials/:id
 * @desc    Update material metadata (title and description)
 * @access  Private
 * @params  {id} - Material ID
 * @body    {title, description}
 */
router.patch('/:id', materialController.updateMaterial);

/**
 * @route   DELETE /api/v1/materials/:id
 * @desc    Delete a material
 * @access  Private
 * @params  {id} - Material ID
 */
router.delete('/:id', materialController.deleteMaterial);

module.exports = router;
