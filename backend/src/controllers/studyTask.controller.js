const studyTaskService = require('../services/studyTask.service');
const calendarService = require('../services/calendar.service');
const { validationResult } = require('express-validator');
const logger = require('../config/logger');

/**
 * Extract HH:MM:SS from a time value that may be HH:MM, HH:MM:SS, or a full ISO timestamp.
 * Returns null if the value is falsy.
 */
function normalizeTimeField(value) {
  if (!value) return null;
  const str = String(value);
  // Already HH:MM or HH:MM:SS
  if (/^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/.test(str)) {
    return str;
  }
  // Full ISO timestamp – extract HH:MM
  if (str.includes('T')) {
    try {
      const d = new Date(str);
      if (!isNaN(d.getTime())) {
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        return `${hh}:${mm}`;
      }
    } catch (_) { /* fall through */ }
  }
  return str;
}

class StudyTaskController {
  /**
   * POST /study-tasks
   * Create a new study task
   * Accepts both Flutter field names (date, type) and canonical names (taskDate, taskType)
   */
  async createTask(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      // Accept both Flutter aliases and canonical field names
      const planId = req.body.planId;
      const courseId = req.body.courseId;
      const title = req.body.title;
      const subject = req.body.subject;
      const description = req.body.description;
      const taskType = req.body.taskType || req.body.type;
      const taskDate = req.body.taskDate || req.body.date;
      const startTime = normalizeTimeField(req.body.startTime);
      const endTime = normalizeTimeField(req.body.endTime);
      const duration = req.body.duration;
      const priority = req.body.priority;
      const reminderMinutes = req.body.reminderMinutes;
      const notes = req.body.notes;
      const userId = req.user.id;

      const task = await studyTaskService.createTask({
        userId,
        planId,
        courseId,
        title,
        subject,
        description,
        taskType,
        taskDate,
        startTime,
        endTime,
        duration,
        priority,
        reminderMinutes,
        notes
      });

      res.status(201).json({
        message: 'Study task created successfully',
        task
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /study-tasks
   * Get all study tasks for the authenticated user
   */
  async getUserTasks(req, res, next) {
    try {
      const userId = req.user.id;
      const {
        page,
        limit,
        status,
        taskType,
        type,
        taskDate,
        date,
        startDate,
        endDate,
        planId,
        plan_id,
        courseId,
        course_id,
        sortBy,
        sortOrder
      } = req.query;

      const result = await studyTaskService.getUserTasks(userId, {
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 20,
        status,
        taskType: taskType || type,
        taskDate: taskDate || date,
        startDate,
        endDate,
        planId: planId || plan_id,
        courseId: courseId || course_id,
        sortBy: sortBy || 'task_date',
        sortOrder: sortOrder || 'asc'
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /study-tasks/day/:date
   * Get tasks by specific day
   */
  async getTasksByDay(req, res, next) {
    try {
      const userId = req.user.id;
      const { date } = req.params;

      const tasks = await studyTaskService.getTasksByDay(userId, date);

      res.json({
        tasks,
        count: tasks.length,
        date
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /study-tasks/:id
   * Get a single study task by ID
   */
  async getTaskById(req, res, next) {
    try {
      const userId = req.user.id;
      const taskId = req.params.id;

      const task = await studyTaskService.getTaskById(taskId, userId);

      res.json({ task });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /study-tasks/:id
   * Update a study task
   */
  async updateTask(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const taskId = req.params.id;
      const updates = req.body;

      const task = await studyTaskService.updateTask(taskId, userId, updates);

      res.json({
        message: 'Study task updated successfully',
        task
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /study-tasks/:id/status
   * Update task status
   */
  async updateTaskStatus(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const taskId = req.params.id;
      const { status } = req.body;

      const task = await studyTaskService.updateTaskStatus(taskId, userId, status);

      res.json({
        message: 'Task status updated successfully',
        task
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /study-tasks/:id
   * Delete a study task.
   * Falls back to deleting from calendar_events if not found in study_tasks
   * (upcoming exams shown on the plan screen come from the calendar_events table).
   */
  async deleteTask(req, res, next) {
    try {
      const userId = req.user.id;
      const taskId = req.params.id;

      try {
        const result = await studyTaskService.deleteTask(taskId, userId);
        return res.json(result);
      } catch (taskError) {
        // If not found in study_tasks, try calendar_events (for exams)
        const isNotFound = taskError.message &&
          (taskError.message.includes('not found') || taskError.message.includes('permission'));

        if (isNotFound) {
          logger.info('Task not found in study_tasks, trying calendar_events', { taskId, userId });
          try {
            await calendarService.deleteEvent(taskId, userId, 'this');
            return res.json({
              message: 'Exam deleted successfully',
              id: taskId
            });
          } catch (calendarError) {
            // If also not found in calendar_events, return original error
            logger.warn('Also not found in calendar_events', { taskId, userId });
            throw taskError;
          }
        }
        throw taskError;
      }
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /study-tasks/stats
   * Get task statistics
   */
  async getTaskStats(req, res, next) {
    try {
      const userId = req.user.id;
      const { startDate, endDate } = req.query;

      const stats = await studyTaskService.getTaskStats(userId, {
        startDate,
        endDate
      });

      res.json({ stats });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /study-tasks/mark-overdue
   * Mark overdue pending tasks as missed
   */
  async markOverdueTasksAsMissed(req, res, next) {
    try {
      const userId = req.user.id;

      const result = await studyTaskService.markOverdueTasksAsMissed(userId);

      res.json(result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new StudyTaskController();
