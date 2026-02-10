const express = require('express');
const { body, param } = require('express-validator');
const studyTaskController = require('../controllers/studyTask.controller');
const { authenticate } = require('../middleware/auth.middleware');

const router = express.Router();

/**
 * @route   GET /api/v1/study-tasks/stats
 * @desc    Get task statistics
 * @access  Private
 */
router.get('/stats', authenticate, studyTaskController.getTaskStats);

/**
 * @route   POST /api/v1/study-tasks/mark-overdue
 * @desc    Mark overdue pending tasks as missed
 * @access  Private
 */
router.post('/mark-overdue', authenticate, studyTaskController.markOverdueTasksAsMissed);

/**
 * @route   GET /api/v1/study-tasks/day/:date
 * @desc    Get tasks by specific day
 * @access  Private
 */
router.get('/day/:date', authenticate, [
  param('date')
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('Date must be in YYYY-MM-DD format')
], studyTaskController.getTasksByDay);

/**
 * @route   POST /api/v1/study-tasks
 * @desc    Create a new study task
 * @access  Private
 */
router.post('/', authenticate, [
  body('planId')
    .optional()
    .isUUID()
    .withMessage('Invalid plan ID'),
  body('courseId')
    .optional()
    .isUUID()
    .withMessage('Invalid course ID'),
  body('title')
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage('Task title must be between 2 and 255 characters'),
  body('subject')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Subject must be max 100 characters'),
  body('description')
    .optional()
    .trim(),
  // Accept both 'taskType' and 'type' (Flutter alias)
  body('taskType')
    .optional()
    .isIn(['reading', 'homework', 'revision', 'quiz', 'exam', 'study'])
    .withMessage('Task type must be reading, homework, revision, quiz, exam, or study'),
  body('type')
    .optional()
    .isIn(['reading', 'homework', 'revision', 'quiz', 'exam', 'study'])
    .withMessage('Task type must be reading, homework, revision, quiz, exam, or study'),
  // Accept both 'taskDate' and 'date' (Flutter alias)
  body('taskDate')
    .optional()
    .isDate()
    .withMessage('Task date must be a valid date (YYYY-MM-DD)'),
  body('date')
    .optional()
    .isDate()
    .withMessage('Date must be a valid date (YYYY-MM-DD)'),
  // Require at least one date field
  body().custom((value) => {
    if (!value.taskDate && !value.date) {
      throw new Error('Task date is required (use taskDate or date field)');
    }
    return true;
  }),
  // Accept HH:MM, HH:MM:SS, or full ISO timestamps (controller normalizes them)
  body('startTime')
    .optional()
    .custom((value) => {
      if (!value) return true;
      const str = String(value);
      // HH:MM or HH:MM:SS
      if (/^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/.test(str)) return true;
      // ISO 8601 timestamp
      if (!isNaN(Date.parse(str))) return true;
      throw new Error('Start time must be in HH:MM, HH:MM:SS, or ISO 8601 format');
    }),
  body('endTime')
    .optional()
    .custom((value) => {
      if (!value) return true;
      const str = String(value);
      if (/^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/.test(str)) return true;
      if (!isNaN(Date.parse(str))) return true;
      throw new Error('End time must be in HH:MM, HH:MM:SS, or ISO 8601 format');
    }),
  body('duration')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Duration must be a positive integer (minutes)'),
  body('priority')
    .optional()
    .isInt({ min: 0, max: 2 })
    .withMessage('Priority must be 0 (normal), 1 (high), or 2 (urgent)'),
  body('reminderMinutes')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Reminder minutes must be a positive integer'),
  body('notes')
    .optional()
    .trim()
], studyTaskController.createTask);

/**
 * @route   GET /api/v1/study-tasks
 * @desc    Get all study tasks for authenticated user
 * @access  Private
 */
router.get('/', authenticate, studyTaskController.getUserTasks);

/**
 * @route   GET /api/v1/study-tasks/:id
 * @desc    Get study task details
 * @access  Private
 */
router.get('/:id', authenticate, [
  param('id').isUUID().withMessage('Invalid task ID')
], studyTaskController.getTaskById);

/**
 * @route   PATCH /api/v1/study-tasks/:id
 * @desc    Update study task
 * @access  Private
 */
router.patch('/:id', authenticate, [
  param('id').isUUID().withMessage('Invalid task ID'),
  body('planId')
    .optional()
    .isUUID()
    .withMessage('Invalid plan ID'),
  body('courseId')
    .optional()
    .isUUID()
    .withMessage('Invalid course ID'),
  body('title')
    .optional()
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage('Task title must be between 2 and 255 characters'),
  body('subject')
    .optional()
    .trim()
    .isLength({ max: 100 }),
  body('description')
    .optional()
    .trim(),
  body('task_type').optional().isIn(['reading', 'homework', 'revision', 'quiz', 'exam']),
  body('taskType').optional().isIn(['reading', 'homework', 'revision', 'quiz', 'exam']),
  body('status').optional().isIn(['pending', 'completed', 'missed']),
  body('task_date')
    .optional({ nullable: true })
    .if((value) => value !== null && value !== '')
    .isDate(),
  body('taskDate')
    .optional({ nullable: true })
    .if((value) => value !== null && value !== '')
    .isDate()
    .withMessage('Task date must be a valid date (YYYY-MM-DD)'),
  body('start_time')
    .optional({ nullable: true })
    .if((value) => value !== null && value !== '')
    .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/),
  body('startTime')
    .optional({ nullable: true })
    .if((value) => value !== null && value !== '')
    .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/)
    .withMessage('Start time must be in HH:MM or HH:MM:SS format'),
  body('end_time')
    .optional({ nullable: true })
    .if((value) => value !== null && value !== '')
    .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/),
  body('endTime')
    .optional({ nullable: true })
    .if((value) => value !== null && value !== '')
    .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/)
    .withMessage('End time must be in HH:MM or HH:MM:SS format'),
  body('duration').optional().isInt({ min: 1 }),
  body('priority')
    .optional()
    .custom((value) => {
      if (value === null || value === undefined || value === '') return true;
      const validInts = [0, 1, 2, '0', '1', '2'];
      const validStrings = ['low', 'normal', 'high'];
      if (validInts.includes(value)) return true;
      if (validStrings.includes(value)) return true;
      throw new Error('Priority must be 0 (normal), 1 (high), or 2 (urgent)');
    }),
  body('reminder_minutes').optional().isInt({ min: 0 }),
  body('reminderMinutes').optional().isInt({ min: 0 }),
  body('notes')
    .optional()
    .trim()
], studyTaskController.updateTask);

/**
 * @route   PATCH /api/v1/study-tasks/:id/status
 * @desc    Update task status
 * @access  Private
 */
router.patch('/:id/status', authenticate, [
  param('id').isUUID().withMessage('Invalid task ID'),
  body('status')
    .isIn(['pending', 'completed', 'missed'])
    .withMessage('Status must be pending, completed, or missed')
], studyTaskController.updateTaskStatus);

/**
 * @route   PUT /api/v1/study-tasks/:id/status
 * @desc    Update task status (alias for PATCH)
 * @access  Private
 */
router.put('/:id/status', authenticate, [
  param('id').isUUID().withMessage('Invalid task ID'),
  body('status')
    .isIn(['pending', 'completed', 'missed'])
    .withMessage('Status must be pending, completed, or missed')
], studyTaskController.updateTaskStatus);

/**
 * @route   DELETE /api/v1/study-tasks/:id
 * @desc    Delete study task
 * @access  Private
 */
router.delete('/:id', authenticate, [
  param('id').isUUID().withMessage('Invalid task ID')
], studyTaskController.deleteTask);

module.exports = router;
