const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const planScreenService = require('./planScreen.service');

class StudyTaskService {
  /**
   * Create a new study task
   * @param {Object} taskData - Task data
   * @param {string} taskData.userId - User ID
   * @param {string} taskData.planId - Plan ID (optional)
   * @param {string} taskData.courseId - Course ID (optional)
   * @param {string} taskData.title - Task title
   * @param {string} taskData.subject - Subject
   * @param {string} taskData.description - Task description
   * @param {string} taskData.taskType - Task type (reading, homework, revision, quiz, exam)
   * @param {string} taskData.taskDate - Task date (YYYY-MM-DD)
   * @param {string} taskData.startTime - Start time (HH:MM:SS)
   * @param {string} taskData.endTime - End time (HH:MM:SS)
   * @param {number} taskData.duration - Duration in minutes
   * @param {number} taskData.priority - Priority level (0=normal, 1=high, 2=urgent)
   * @param {number} taskData.reminderMinutes - Reminder minutes before task
   * @param {string} taskData.notes - Additional notes
   * @returns {Promise<Object>} - Created task record
   */
  async createTask(taskData) {
    const {
      userId,
      planId,
      courseId,
      title,
      subject,
      description,
      taskType: rawTaskType = 'reading',
      taskDate,
      startTime,
      endTime,
      duration,
      priority = 0,
      reminderMinutes,
      notes
    } = taskData;

    // Normalize 'study' type to 'reading' for backwards compatibility
    const taskType = rawTaskType === 'study' ? 'reading' : rawTaskType;

    try {
      logger.info('Creating study task', { userId, title, taskDate, taskType });

      // Validate time range if both provided
      if (startTime && endTime) {
        const start = new Date(`2000-01-01T${startTime}`);
        const end = new Date(`2000-01-01T${endTime}`);

        if (end <= start) {
          throw new Error('End time must be after start time');
        }
      }

      const { data, error } = await supabaseAdmin
        .from('study_tasks')
        .insert({
          user_id: userId,
          plan_id: planId || null,
          course_id: courseId || null,
          title,
          subject,
          description,
          task_type: taskType,
          status: 'pending',
          task_date: taskDate,
          start_time: startTime || null,
          end_time: endTime || null,
          duration: duration || null,
          priority,
          reminder_minutes: reminderMinutes || null,
          notes
        })
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to create study task: ${error.message}`);
      }

      logger.info('Study task created successfully', { taskId: data.id, userId });

      // Invalidate plan screen cache so next load reflects new task
      planScreenService.invalidateCache(userId).catch(err =>
        logger.warn('Failed to invalidate plan screen cache after task creation', { error: err.message })
      );

      return data;
    } catch (error) {
      logger.error('Study task creation error:', error);
      throw error;
    }
  }

  /**
   * Get all study tasks for a user with pagination and filters
   * @param {string} userId - User ID
   * @param {Object} options - Query options
   * @param {number} options.page - Page number (default: 1)
   * @param {number} options.limit - Items per page (default: 20)
   * @param {string} options.status - Filter by status (pending, completed, missed)
   * @param {string} options.taskType - Filter by task type
   * @param {string} options.taskDate - Filter by specific date (YYYY-MM-DD)
   * @param {string} options.startDate - Filter by date range start
   * @param {string} options.endDate - Filter by date range end
   * @param {string} options.planId - Filter by plan ID
   * @param {string} options.courseId - Filter by course ID
   * @param {string} options.sortBy - Sort field (default: 'task_date')
   * @param {string} options.sortOrder - Sort order: 'asc' or 'desc' (default: 'asc')
   * @returns {Promise<Object>} - Tasks with pagination info
   */
  async getUserTasks(userId, options = {}) {
    const {
      page = 1,
      limit = 20,
      status,
      taskType,
      taskDate,
      startDate,
      endDate,
      planId,
      courseId,
      sortBy = 'task_date',
      sortOrder = 'asc'
    } = options;

    try {
      const offset = (page - 1) * limit;

      logger.info('Fetching user study tasks', { userId, page, limit, status, taskDate });

      // Build query
      let countQuery = supabaseAdmin
        .from('study_tasks')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId);

      let dataQuery = supabaseAdmin
        .from('study_tasks')
        .select('*')
        .eq('user_id', userId);

      // Apply filters
      if (status) {
        countQuery = countQuery.eq('status', status);
        dataQuery = dataQuery.eq('status', status);
      }

      if (taskType) {
        countQuery = countQuery.eq('task_type', taskType);
        dataQuery = dataQuery.eq('task_type', taskType);
      }

      if (taskDate) {
        countQuery = countQuery.eq('task_date', taskDate);
        dataQuery = dataQuery.eq('task_date', taskDate);
      }

      if (startDate && endDate) {
        countQuery = countQuery.gte('task_date', startDate).lte('task_date', endDate);
        dataQuery = dataQuery.gte('task_date', startDate).lte('task_date', endDate);
      }

      if (planId) {
        countQuery = countQuery.eq('plan_id', planId);
        dataQuery = dataQuery.eq('plan_id', planId);
      }

      if (courseId) {
        countQuery = countQuery.eq('course_id', courseId);
        dataQuery = dataQuery.eq('course_id', courseId);
      }

      // Get total count
      const { count, error: countError } = await countQuery;

      if (countError) {
        throw new Error(`Failed to count study tasks: ${countError.message}`);
      }

      // Get paginated tasks
      const { data, error } = await dataQuery
        .order(sortBy, { ascending: sortOrder === 'asc' })
        .range(offset, offset + limit - 1);

      if (error) {
        throw new Error(`Failed to fetch study tasks: ${error.message}`);
      }

      const totalPages = Math.ceil(count / limit);

      return {
        tasks: data,
        pagination: {
          page,
          limit,
          total: count,
          totalPages,
          hasMore: page < totalPages
        }
      };
    } catch (error) {
      logger.error('Error fetching user study tasks:', error);
      throw error;
    }
  }

  /**
   * Get tasks by day
   * @param {string} userId - User ID
   * @param {string} date - Date (YYYY-MM-DD)
   * @returns {Promise<Array>} - List of tasks for the day
   */
  async getTasksByDay(userId, date) {
    try {
      logger.info('Fetching tasks by day', { userId, date });

      const { data, error } = await supabaseAdmin
        .from('study_tasks')
        .select('*')
        .eq('user_id', userId)
        .eq('task_date', date)
        .order('start_time', { ascending: true, nullsFirst: false });

      if (error) {
        throw new Error(`Failed to fetch tasks by day: ${error.message}`);
      }

      return data;
    } catch (error) {
      logger.error('Error fetching tasks by day:', error);
      throw error;
    }
  }

  /**
   * Get a single study task by ID
   * @param {string} taskId - Task ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - Task record
   */
  async getTaskById(taskId, userId) {
    try {
      logger.info('Fetching study task by ID', { taskId, userId });

      const { data, error } = await supabaseAdmin
        .from('study_tasks')
        .select('*')
        .eq('id', taskId)
        .eq('user_id', userId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          throw new Error('Study task not found or you do not have permission to access it');
        }
        throw new Error(`Failed to fetch study task: ${error.message}`);
      }

      return data;
    } catch (error) {
      logger.error('Error fetching study task:', error);
      throw error;
    }
  }

  /**
   * Update study task
   * @param {string} taskId - Task ID
   * @param {string} userId - User ID (for ownership verification)
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object>} - Updated task record
   */
  async updateTask(taskId, userId, updates) {
    try {
      logger.info('Updating study task', { taskId, userId, updates });

      // Verify ownership first
      const existingTask = await this.getTaskById(taskId, userId);

      // Build allowed updates - support both snake_case and camelCase from Flutter
      const allowedUpdates = {};
      if (updates.plan_id !== undefined) allowedUpdates.plan_id = updates.plan_id;
      if (updates.planId !== undefined) allowedUpdates.plan_id = updates.planId;
      if (updates.course_id !== undefined) allowedUpdates.course_id = updates.course_id;
      if (updates.courseId !== undefined) allowedUpdates.course_id = updates.courseId;
      if (updates.title !== undefined) allowedUpdates.title = updates.title;
      if (updates.subject !== undefined) allowedUpdates.subject = updates.subject;
      if (updates.description !== undefined) allowedUpdates.description = updates.description;
      if (updates.task_type !== undefined) allowedUpdates.task_type = updates.task_type;
      if (updates.taskType !== undefined) allowedUpdates.task_type = updates.taskType;
      if (updates.status !== undefined) allowedUpdates.status = updates.status;
      if (updates.task_date !== undefined) allowedUpdates.task_date = updates.task_date;
      if (updates.taskDate !== undefined) allowedUpdates.task_date = updates.taskDate;
      if (updates.start_time !== undefined) allowedUpdates.start_time = updates.start_time;
      if (updates.startTime !== undefined) allowedUpdates.start_time = updates.startTime;
      if (updates.end_time !== undefined) allowedUpdates.end_time = updates.end_time;
      if (updates.endTime !== undefined) allowedUpdates.end_time = updates.endTime;
      if (updates.duration !== undefined) allowedUpdates.duration = updates.duration;
      if (updates.priority !== undefined) {
        // Convert string priorities to integers
        const priorityMap = { low: 0, normal: 0, high: 1, urgent: 2 };
        allowedUpdates.priority = priorityMap[updates.priority] !== undefined 
          ? priorityMap[updates.priority] 
          : parseInt(updates.priority);
      }
      if (updates.reminder_minutes !== undefined) allowedUpdates.reminder_minutes = updates.reminder_minutes;
      if (updates.reminderMinutes !== undefined) allowedUpdates.reminder_minutes = updates.reminderMinutes;
      if (updates.notes !== undefined) allowedUpdates.notes = updates.notes;

      if (Object.keys(allowedUpdates).length === 0) {
        throw new Error('No valid fields to update');
      }

      // Validate time range if both times are being updated or exist
      const startTime = allowedUpdates.start_time || existingTask.start_time;
      const endTime = allowedUpdates.end_time || existingTask.end_time;

      if (startTime && endTime) {
        const start = new Date(`2000-01-01T${startTime}`);
        const end = new Date(`2000-01-01T${endTime}`);

        if (end <= start) {
          throw new Error('End time must be after start time');
        }
      }

      const { data, error } = await supabaseAdmin
        .from('study_tasks')
        .update(allowedUpdates)
        .eq('id', taskId)
        .eq('user_id', userId)
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to update study task: ${error.message}`);
      }

      logger.info('Study task updated successfully', { taskId });

      // Invalidate plan screen cache on status changes (task completion toggles)
      if (allowedUpdates.status) {
        planScreenService.invalidateCache(userId).catch(err =>
          logger.warn('Failed to invalidate plan screen cache after task update', { error: err.message })
        );
      }

      return data;
    } catch (error) {
      logger.error('Error updating study task:', error);
      throw error;
    }
  }

  /**
   * Update task status
   * @param {string} taskId - Task ID
   * @param {string} userId - User ID (for ownership verification)
   * @param {string} status - New status (pending, completed, missed)
   * @returns {Promise<Object>} - Updated task record
   */
  async updateTaskStatus(taskId, userId, status) {
    try {
      logger.info('Updating task status', { taskId, userId, status });

      return await this.updateTask(taskId, userId, { status });
    } catch (error) {
      logger.error('Error updating task status:', error);
      throw error;
    }
  }

  /**
   * Delete a study task
   * @param {string} taskId - Task ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - Success message
   */
  async deleteTask(taskId, userId) {
    try {
      logger.info('Deleting study task', { taskId, userId });

      // Verify ownership first
      await this.getTaskById(taskId, userId);

      // Delete from database
      const { error } = await supabaseAdmin
        .from('study_tasks')
        .delete()
        .eq('id', taskId)
        .eq('user_id', userId);

      if (error) {
        throw new Error(`Failed to delete study task: ${error.message}`);
      }

      logger.info('Study task deleted successfully', { taskId });

      // Invalidate plan screen cache so next load reflects deletion
      planScreenService.invalidateCache(userId).catch(err =>
        logger.warn('Failed to invalidate plan screen cache after task deletion', { error: err.message })
      );

      return {
        message: 'Study task deleted successfully',
        id: taskId
      };
    } catch (error) {
      logger.error('Error deleting study task:', error);
      throw error;
    }
  }

  /**
   * Get task statistics
   * @param {string} userId - User ID
   * @param {Object} options - Filter options
   * @param {string} options.startDate - Start date for stats
   * @param {string} options.endDate - End date for stats
   * @returns {Promise<Object>} - Task statistics
   */
  async getTaskStats(userId, options = {}) {
    const { startDate, endDate } = options;

    try {
      logger.info('Fetching task stats', { userId, startDate, endDate });

      let query = supabaseAdmin
        .from('study_tasks')
        .select('status, task_type, priority')
        .eq('user_id', userId);

      if (startDate && endDate) {
        query = query.gte('task_date', startDate).lte('task_date', endDate);
      }

      const { data, error } = await query;

      if (error) {
        throw new Error(`Failed to fetch task stats: ${error.message}`);
      }

      const totalTasks = data.length;
      const pendingTasks = data.filter(t => t.status === 'pending').length;
      const completedTasks = data.filter(t => t.status === 'completed').length;
      const missedTasks = data.filter(t => t.status === 'missed').length;

      const taskTypeCount = data.reduce((acc, task) => {
        acc[task.task_type] = (acc[task.task_type] || 0) + 1;
        return acc;
      }, {});

      const highPriorityTasks = data.filter(t => t.priority >= 1 && t.status === 'pending').length;

      return {
        totalTasks,
        pendingTasks,
        completedTasks,
        missedTasks,
        highPriorityTasks,
        completionRate: totalTasks > 0 ? ((completedTasks / totalTasks) * 100).toFixed(2) : 0,
        taskTypeCount
      };
    } catch (error) {
      logger.error('Error fetching task stats:', error);
      throw error;
    }
  }

  /**
   * Mark overdue pending tasks as missed
   * @param {string} userId - User ID
   * @returns {Promise<Object>} - Number of tasks marked as missed
   */
  async markOverdueTasksAsMissed(userId) {
    try {
      const today = new Date().toISOString().split('T')[0];

      logger.info('Marking overdue tasks as missed', { userId, today });

      const { data, error } = await supabaseAdmin
        .from('study_tasks')
        .update({ status: 'missed' })
        .eq('user_id', userId)
        .eq('status', 'pending')
        .lt('task_date', today)
        .select();

      if (error) {
        throw new Error(`Failed to mark overdue tasks as missed: ${error.message}`);
      }

      logger.info('Overdue tasks marked as missed', { count: data.length });

      return {
        message: 'Overdue tasks marked as missed',
        count: data.length
      };
    } catch (error) {
      logger.error('Error marking overdue tasks as missed:', error);
      throw error;
    }
  }
}

module.exports = new StudyTaskService();
