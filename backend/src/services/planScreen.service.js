/**
 * Plan Screen Service
 * Consolidated service for the student plan screen
 * Fetches study plans, study tasks, and upcoming exams in parallel
 */

const { supabaseAdmin } = require('../config/supabase');
const cacheService = require('./cache.service');
const logger = require('../config/logger');
const { normalizeLocale } = require('../utils/translations');

// Cache TTL for plan screen data (5 minutes)
const CACHE_TTL = 300;

/**
 * Get plan screen data (consolidated endpoint)
 * @param {string} userId - User ID
 * @param {Object} options - Options
 * @param {string} options.locale - Locale code (en, ar) - default: 'en'
 * @param {number} options.upcomingDays - Days to look ahead for upcoming exams (default: 30)
 * @param {number} options.tasksLimit - Limit for tasks (default: 50)
 * @returns {Promise<Object>} Plan screen data
 */
async function getPlanScreenData(userId, options = {}) {
  const { 
    locale = 'en',
    upcomingDays = 30,
    tasksLimit = 50
  } = options;
  
  const normalizedLocale = normalizeLocale(locale);
  
  // Get today's date
  const today = new Date().toISOString().split('T')[0];
  const upcomingDate = new Date();
  upcomingDate.setDate(upcomingDate.getDate() + upcomingDays);
  const upcomingDateStr = upcomingDate.toISOString().split('T')[0];

  const cacheKey = `plan:${userId}:${normalizedLocale}:${today}`;

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    // Fetch all data in parallel for optimal performance
    const [
      activePlanResult,
      allPlansResult,
      todayTasksResult,
      pendingTasksResult,
      upcomingTasksResult,
      upcomingExamsResult,
      taskStatsResult
    ] = await Promise.all([
      // Active study plan
      supabaseAdmin
        .from('study_plans')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true)
        .lte('start_date', today)
        .gte('end_date', today)
        .order('start_date', { ascending: false })
        .limit(1)
        .maybeSingle(),

      // All study plans (limited to recent/active)
      supabaseAdmin
        .from('study_plans')
        .select('*')
        .eq('user_id', userId)
        .order('start_date', { ascending: false })
        .limit(10),

      // Today's study tasks
      supabaseAdmin
        .from('study_tasks')
        .select(`
          id,
          title,
          subject,
          task_type,
          status,
          task_date,
          start_time,
          end_time,
          priority,
          duration,
          plan_id,
          course_id,
          courses(title, color, icon)
        `)
        .eq('user_id', userId)
        .eq('task_date', today)
        .order('priority', { ascending: false })
        .order('start_time', { ascending: true, nullsFirst: false }),

      // Pending tasks (not completed, not missed)
      supabaseAdmin
        .from('study_tasks')
        .select(`
          id,
          title,
          subject,
          task_type,
          status,
          task_date,
          start_time,
          end_time,
          priority,
          duration,
          plan_id,
          course_id,
          courses(title, color, icon)
        `)
        .eq('user_id', userId)
        .eq('status', 'pending')
        .gte('task_date', today)
        .order('task_date', { ascending: true })
        .order('priority', { ascending: false })
        .limit(tasksLimit),

      // Upcoming tasks (next 7 days)
      supabaseAdmin
        .from('study_tasks')
        .select(`
          id,
          title,
          subject,
          task_type,
          status,
          task_date,
          start_time,
          end_time,
          priority,
          duration,
          plan_id,
          course_id,
          courses(title, color, icon)
        `)
        .eq('user_id', userId)
        .gt('task_date', today)
        .lte('task_date', new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0])
        .order('task_date', { ascending: true })
        .order('start_time', { ascending: true, nullsFirst: false }),

      // Upcoming exams from calendar events
      supabaseAdmin
        .from('calendar_events')
        .select(`
          id,
          title,
          description,
          event_type,
          color,
          start_time,
          end_time,
          all_day,
          status,
          course_id,
          courses(title, color),
          location
        `)
        .eq('user_id', userId)
        .in('event_type', ['exam', 'quiz_scheduled'])
        .gte('start_time', today + 'T00:00:00.000Z')
        .lt('start_time', upcomingDate.toISOString())
        .not('status', 'eq', 'cancelled')
        .order('start_time', { ascending: true })
        .limit(10),

      // Task statistics
      supabaseAdmin
        .from('study_tasks')
        .select('status, task_type, priority')
        .eq('user_id', userId)
    ]);

    // Process study plans
    const activePlan = activePlanResult.data || null;
    const allPlans = allPlansResult.data || [];

    // Process tasks
    const processTask = (task) => ({
      id: task.id,
      title: task.title,
      subject: task.subject,
      task_type: task.task_type,
      status: task.status,
      task_date: task.task_date,
      start_time: task.start_time,
      end_time: task.end_time,
      priority: task.priority,
      duration: task.duration,
      plan_id: task.plan_id,
      course_id: task.course_id,
      course: task.courses ? {
        name: task.courses.title,
        color: task.courses.color,
        icon: task.courses.icon
      } : null
    });

    const todayTasks = (todayTasksResult.data || []).map(processTask);
    const pendingTasks = (pendingTasksResult.data || []).map(processTask);
    const upcomingTasks = (upcomingTasksResult.data || []).map(processTask);

    // Process upcoming exams
    const upcomingExams = (upcomingExamsResult.data || []).map(exam => ({
      id: exam.id,
      title: exam.title,
      description: exam.description,
      event_type: exam.event_type,
      color: exam.color,
      start_time: exam.start_time,
      end_time: exam.end_time,
      all_day: exam.all_day,
      status: exam.status,
      location: exam.location,
      course: exam.courses ? {
        name: exam.courses.title,
        color: exam.courses.color
      } : null
    }));

    // Calculate statistics
    const taskStats = taskStatsResult.data || [];
    const stats = {
      total_tasks: taskStats.length,
      completed_tasks: taskStats.filter(t => t.status === 'completed').length,
      pending_tasks: taskStats.filter(t => t.status === 'pending').length,
      missed_tasks: taskStats.filter(t => t.status === 'missed').length,
      high_priority_pending: taskStats.filter(t => t.status === 'pending' && t.priority >= 1).length,
      completion_rate: taskStats.length > 0 
        ? ((taskStats.filter(t => t.status === 'completed').length / taskStats.length) * 100).toFixed(1)
        : 0
    };

    // Build response
    const planScreenData = {
      locale: normalizedLocale,
      date: today,
      
      // Study Plans Section
      study_plans: {
        active: activePlan,
        total_count: allPlans.length,
        recent_plans: allPlans.slice(0, 5)
      },

      // Study Tasks Section
      study_tasks: {
        today: {
          date: today,
          tasks: todayTasks,
          total: todayTasks.length,
          completed: todayTasks.filter(t => t.status === 'completed').length,
          pending: todayTasks.filter(t => t.status === 'pending').length
        },
        pending: pendingTasks,
        upcoming_7_days: upcomingTasks,
        stats: stats
      },

      // Upcoming Exams Section
      upcoming_exams: {
        exams: upcomingExams,
        total: upcomingExams.length,
        next_exam: upcomingExams[0] || null
      }
    };

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(planScreenData), CACHE_TTL);

    return planScreenData;
  } catch (error) {
    logger.error('Failed to get plan screen data', { error: error.message, userId });
    throw error;
  }
}

/**
 * Invalidate plan screen cache for user
 * @param {string} userId - User ID
 * @param {string} date - Optional date (YYYY-MM-DD) to invalidate specific date cache
 */
async function invalidateCache(userId, date = null) {
  try {
    const today = date || new Date().toISOString().split('T')[0];
    const cacheKey = `plan:${userId}:*:${today}`;
    
    await cacheService.delPattern(cacheKey);
    logger.info('Plan screen cache invalidated', { userId, date: today });
  } catch (error) {
    logger.error('Failed to invalidate plan screen cache', { error: error.message, userId });
  }
}

module.exports = {
  getPlanScreenData,
  invalidateCache
};
