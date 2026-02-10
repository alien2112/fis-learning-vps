const express = require('express');
const { body, param } = require('express-validator');
const studyPlanController = require('../controllers/studyPlan.controller');
const { authenticate } = require('../middleware/auth.middleware');

const router = express.Router();

/**
 * @route   GET /api/v1/study-plans/stats
 * @desc    Get study plan statistics
 * @access  Private
 */
router.get('/stats', authenticate, studyPlanController.getPlanStats);

/**
 * @route   GET /api/v1/study-plans/active
 * @desc    Get active study plan
 * @access  Private
 */
router.get('/active', authenticate, studyPlanController.getActivePlan);

/**
 * @route   POST /api/v1/study-plans
 * @desc    Create a new study plan
 * @access  Private
 */
router.post('/', authenticate, [
  body('title')
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage('Plan title must be between 2 and 255 characters'),
  body('description')
    .optional()
    .trim(),
  body('startDate')
    .isDate()
    .withMessage('Start date must be a valid date (YYYY-MM-DD)'),
  body('endDate')
    .isDate()
    .withMessage('End date must be a valid date (YYYY-MM-DD)')
], studyPlanController.createPlan);

/**
 * @route   GET /api/v1/study-plans
 * @desc    Get all study plans for authenticated user
 * @access  Private
 */
router.get('/', authenticate, studyPlanController.getUserPlans);

/**
 * @route   GET /api/v1/study-plans/:id
 * @desc    Get study plan details
 * @access  Private
 */
router.get('/:id', authenticate, [
  param('id').isUUID().withMessage('Invalid plan ID')
], studyPlanController.getPlanById);

/**
 * @route   PATCH /api/v1/study-plans/:id
 * @desc    Update study plan
 * @access  Private
 */
router.patch('/:id', authenticate, [
  param('id').isUUID().withMessage('Invalid plan ID'),
  body('title')
    .optional()
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage('Plan title must be between 2 and 255 characters'),
  body('description')
    .optional()
    .trim(),
  body('start_date')
    .optional()
    .isDate()
    .withMessage('Start date must be a valid date (YYYY-MM-DD)'),
  body('end_date')
    .optional()
    .isDate()
    .withMessage('End date must be a valid date (YYYY-MM-DD)'),
  body('is_active')
    .optional()
    .isBoolean()
], studyPlanController.updatePlan);

/**
 * @route   DELETE /api/v1/study-plans/:id
 * @desc    Delete study plan
 * @access  Private
 */
router.delete('/:id', authenticate, [
  param('id').isUUID().withMessage('Invalid plan ID')
], studyPlanController.deletePlan);

module.exports = router;
