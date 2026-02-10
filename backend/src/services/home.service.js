/**
 * Home Service
 * Consolidated service for home page data
 * Fetches user profile, statistics, and recent activities in parallel
 *
 * Performance optimizations:
 * - Stale-while-revalidate: serves cached data instantly, refreshes in background
 * - Promise.allSettled: non-critical queries (activities, banners) degrade gracefully
 * - Non-blocking cache write: response returns before cache is written
 * - Banners cached separately by role (shared across all users of same role)
 * - DB-level sort trusted (no redundant in-memory re-sort for tasks)
 */

const { supabaseAdmin } = require('../config/supabase');
const cacheService = require('./cache.service');
const bannerService = require('./banner.service');
const logger = require('../config/logger');
const { formatRelativeTime, formatTime, translateTaskType, translateTaskStatus, translatePriority, translateActivityCategory, normalizeLocale } = require('../utils/translations');
const { LOCALIZATION } = require('../config/constants');

// Freshness window - data is considered fresh within this period
const FRESH_TTL = 300; // 5 minutes
// Stale window - data can be served stale while refreshing in background
const STALE_TTL = 600; // 10 minutes (data lives in cache for this long)
// Cache TTL for banners (24 hours, shared across users of same role)
const BANNER_CACHE_TTL = 86400;

/**
 * Get home page data (consolidated endpoint)
 * Uses stale-while-revalidate: returns cached data immediately,
 * triggers background refresh when data is stale but not expired.
 *
 * @param {string} userId - User ID
 * @param {Object} options - Options
 * @param {string} options.locale - Locale code (en, ar) - default: 'en'
 * @param {number} options.recentActivitiesLimit - Limit for recent activities (default: 10)
 * @param {number} options.recentActivitiesDays - Days to look back for activities (default: 7)
 * @returns {Promise<Object>} Home page data
 */
async function getHomeData(userId, options = {}) {
  const {
    locale = LOCALIZATION.DEFAULT_LOCALE,
    recentActivitiesLimit = 10,
    recentActivitiesDays = 7
  } = options;

  // Normalize locale
  const normalizedLocale = normalizeLocale(locale);

  // Get today's date in YYYY-MM-DD format
  const today = new Date().toISOString().split('T')[0];

  // Include locale and today's date in cache key so it refreshes daily for today's plan
  const cacheKey = `home:${userId}:${normalizedLocale}:${today}`;
  const freshKey = `${cacheKey}:fresh`;

  try {
    // Try cache first (cacheService.get already parses JSON)
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      // Check if data is still fresh
      const isFresh = await cacheService.get(freshKey);
      if (!isFresh) {
        // Data is stale but usable - trigger background refresh
        _refreshInBackground(userId, options, cacheKey, freshKey);
      }
      return cached;
    }

    // Cache miss - fetch fresh data
    const homeData = await _fetchHomeData(userId, normalizedLocale, today, recentActivitiesLimit, recentActivitiesDays);

    // Cache the result in background (don't block the response)
    cacheService.set(cacheKey, homeData, STALE_TTL).catch(() => {});
    cacheService.set(freshKey, 1, FRESH_TTL).catch(() => {});

    return homeData;
  } catch (error) {
    logger.error('Failed to get home data', { error: error.message, userId });
    throw error;
  }
}

/**
 * Background refresh for stale-while-revalidate pattern
 */
function _refreshInBackground(userId, options, cacheKey, freshKey) {
  const {
    locale = LOCALIZATION.DEFAULT_LOCALE,
    recentActivitiesLimit = 10,
    recentActivitiesDays = 7
  } = options;
  const normalizedLocale = normalizeLocale(locale);
  const today = new Date().toISOString().split('T')[0];

  // Set fresh key immediately to prevent multiple concurrent refreshes
  cacheService.set(freshKey, 1, FRESH_TTL).catch(() => {});

  _fetchHomeData(userId, normalizedLocale, today, recentActivitiesLimit, recentActivitiesDays)
    .then(homeData => {
      cacheService.set(cacheKey, homeData, STALE_TTL).catch(() => {});
    })
    .catch(err => {
      logger.warn('Background home refresh failed', { error: err.message, userId });
      // Clear fresh key so next request retries the refresh
      cacheService.del(freshKey).catch(() => {});
    });
}

/**
 * Core data fetching logic - separated for reuse by both foreground and background paths
 */
async function _fetchHomeData(userId, normalizedLocale, today, recentActivitiesLimit, recentActivitiesDays) {
  const sinceDate = new Date();
  sinceDate.setDate(sinceDate.getDate() - recentActivitiesDays);
  const sinceISO = sinceDate.toISOString();

  // Use Promise.allSettled so non-critical queries don't break the whole endpoint
  const results = await Promise.allSettled([
    // [0] User profile (name, avatar, role for banner filtering) - CRITICAL
    supabaseAdmin
      .from('users')
      .select('id, name, username, avatar_url, role')
      .eq('id', userId)
      .single(),

    // [1] User points and level
    supabaseAdmin
      .from('user_points')
      .select('total_points, level')
      .eq('user_id', userId)
      .single(),

    // [2] User streak
    supabaseAdmin
      .from('user_streaks')
      .select('current_streak, longest_streak')
      .eq('user_id', userId)
      .single(),

    // [3] Badges count
    supabaseAdmin
      .from('user_badges')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId),

    // [4] Recent quiz attempts (for recent activities)
    supabaseAdmin
      .from('quiz_attempts')
      .select('id, quiz_id, percentage, completed_at, quiz:quizzes(title, subject)')
      .eq('user_id', userId)
      .eq('status', 'completed')
      .not('completed_at', 'is', null)
      .gte('completed_at', sinceISO)
      .order('completed_at', { ascending: false })
      .limit(recentActivitiesLimit),

    // [5] Recent materials (for recent activities)
    supabaseAdmin
      .from('materials')
      .select('id, title, file_type, created_at')
      .eq('user_id', userId)
      .gte('created_at', sinceISO)
      .order('created_at', { ascending: false })
      .limit(recentActivitiesLimit),

    // [6] Recent achievements (for recent activities)
    supabaseAdmin
      .from('user_badges')
      .select('earned_at, badges(name, icon)')
      .eq('user_id', userId)
      .gte('earned_at', sinceISO)
      .order('earned_at', { ascending: false })
      .limit(5),

    // [7] Today's study tasks (already sorted by DB: priority DESC, start_time ASC)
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
        course_id,
        courses(title, color, icon)
      `)
      .eq('user_id', userId)
      .eq('task_date', today)
      .order('priority', { ascending: false })
      .order('start_time', { ascending: true, nullsFirst: false })
  ]);

  // Extract results with fallbacks for non-critical data
  const userResult = _getSettledValue(results[0], { data: {} });
  const pointsResult = _getSettledValue(results[1], { data: null });
  const streakResult = _getSettledValue(results[2], { data: null });
  const badgesCountResult = _getSettledValue(results[3], { count: 0 });
  const quizAttemptsResult = _getSettledValue(results[4], { data: [] });
  const materialsResult = _getSettledValue(results[5], { data: [] });
  const achievementsResult = _getSettledValue(results[6], { data: [] });
  const todayTasksResult = _getSettledValue(results[7], { data: [] });

  // Fetch banners using role from user query (cached separately since banners are shared by role)
  const userRole = userResult.data?.role || 'student';
  const bannerCacheKey = `banners:active:${userRole}`;
  const bannersResult = await cacheService.getOrSet(
    bannerCacheKey,
    () => bannerService.getActiveBanners(userRole),
    BANNER_CACHE_TTL
  );

  // Build user info
  const user = userResult.data || {};
  const userName = user.name || user.username || 'User';

  // Build statistics
  const points = pointsResult.data?.total_points || 0;
  const badgesCount = badgesCountResult.count || 0;
  const streak = streakResult.data?.current_streak || 0;

  // Build recent activities array
  const activities = [];

  // Add quiz attempts as activities
  for (const attempt of quizAttemptsResult.data || []) {
    activities.push({
      type: 'quiz_completed',
      category: translateActivityCategory(normalizedLocale, 'quiz_completed'),
      title: attempt.quiz?.title || (normalizedLocale === 'ar' ? 'اختبار' : 'Quiz'),
      subject: attempt.quiz?.subject,
      score: attempt.percentage,
      timestamp: attempt.completed_at,
      time: formatTime(normalizedLocale, attempt.completed_at),
      relativeTime: formatRelativeTime(normalizedLocale, attempt.completed_at)
    });
  }

  // Add materials as activities
  for (const material of materialsResult.data || []) {
    activities.push({
      type: 'material_created',
      category: translateActivityCategory(normalizedLocale, 'material_created'),
      title: material.title,
      fileType: material.file_type,
      timestamp: material.created_at,
      time: formatTime(normalizedLocale, material.created_at),
      relativeTime: formatRelativeTime(normalizedLocale, material.created_at)
    });
  }

  // Add achievements as activities
  for (const achievement of achievementsResult.data || []) {
    activities.push({
      type: 'achievement_earned',
      category: translateActivityCategory(normalizedLocale, 'achievement_earned'),
      title: achievement.badges?.name || (normalizedLocale === 'ar' ? 'إنجاز' : 'Achievement'),
      icon: achievement.badges?.icon,
      timestamp: achievement.earned_at,
      time: formatTime(normalizedLocale, achievement.earned_at),
      relativeTime: formatRelativeTime(normalizedLocale, achievement.earned_at)
    });
  }

  // Sort activities by timestamp (ISO strings are lexicographically sortable in UTC)
  activities.sort((a, b) => (b.timestamp > a.timestamp ? 1 : b.timestamp < a.timestamp ? -1 : 0));

  // Limit to requested number
  const recentActivities = activities.slice(0, recentActivitiesLimit);

  // Build today's study plan tasks (already sorted by DB: priority DESC, start_time ASC)
  const tasksData = todayTasksResult.data || [];
  let completedCount = 0;

  const todayTasks = tasksData.map(task => {
    const isCompleted = task.status === 'completed';
    if (isCompleted) completedCount++;

    // Build course/subject info
    const courseInfo = task.courses ? {
      name: task.courses.title,
      color: task.courses.color,
      icon: task.courses.icon
    } : null;

    // Build subtitle (course + subject or just subject)
    let subtitle = '';
    if (courseInfo && task.subject) {
      subtitle = `${courseInfo.name} - ${task.subject}`;
    } else if (courseInfo) {
      subtitle = courseInfo.name;
    } else if (task.subject) {
      subtitle = task.subject;
    }

    return {
      id: task.id,
      title: task.title,
      subtitle: subtitle,
      task_type: task.task_type,
      task_type_label: translateTaskType(normalizedLocale, task.task_type),
      status: task.status,
      status_label: translateTaskStatus(normalizedLocale, task.status),
      progress: isCompleted ? 100 : 0,
      due_today: true,
      overdue: false,
      priority: task.priority,
      priority_label: translatePriority(normalizedLocale, task.priority),
      start_time: task.start_time,
      end_time: task.end_time,
      course: courseInfo
    };
  });

  return {
    locale: normalizedLocale,
    user: {
      name: userName,
      avatar_url: user.avatar_url
    },
    statistics: {
      badges: badgesCount,
      points: points,
      streak: streak
    },
    todays_plan: {
      date: today,
      tasks: todayTasks,
      total_tasks: todayTasks.length,
      completed_tasks: completedCount,
      pending_tasks: todayTasks.length - completedCount
    },
    recent_activities: recentActivities,
    banners: bannersResult || []
  };
}

/**
 * Safely extract value from a Promise.allSettled result
 */
function _getSettledValue(result, fallback) {
  if (result.status === 'fulfilled') {
    return result.value;
  }
  logger.warn('Home query failed, using fallback', { error: result.reason?.message });
  return fallback;
}

/**
 * Invalidate home cache for user
 * @param {string} userId - User ID
 * @param {string} date - Optional date (YYYY-MM-DD) to invalidate specific date cache, defaults to today
 * @param {string} locale - Optional locale to invalidate specific locale cache, defaults to all locales
 */
async function invalidateCache(userId, date = null, locale = null) {
  try {
    const today = date || new Date().toISOString().split('T')[0];

    if (locale) {
      // Invalidate specific locale
      const normalizedLocale = normalizeLocale(locale);
      const cacheKey = `home:${userId}:${normalizedLocale}:${today}`;
      await Promise.all([
        cacheService.del(cacheKey),
        cacheService.del(`${cacheKey}:fresh`)
      ]);
      logger.info('Home cache invalidated', { userId, date: today, locale: normalizedLocale });
    } else {
      // Invalidate all locales for the date and freshness markers
      await cacheService.delPattern(`home:${userId}:*`);
      logger.info('Home cache invalidated for all locales', { userId, date: today });
    }
  } catch (error) {
    logger.error('Failed to invalidate home cache', { error: error.message, userId });
  }
}

/**
 * Invalidate banner cache (call when banners are created/updated/deleted)
 */
async function invalidateBannerCache() {
  try {
    await cacheService.delPattern('banners:active:*');
    logger.info('Banner cache invalidated');
  } catch (error) {
    logger.error('Failed to invalidate banner cache', { error: error.message });
  }
}

module.exports = {
  getHomeData,
  invalidateCache,
  invalidateBannerCache
};
