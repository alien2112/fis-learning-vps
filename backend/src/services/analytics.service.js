/**
 * Analytics Service
 * Production-ready analytics and reporting with caching
 */

const { supabaseAdmin } = require('../config/supabase');
const cacheService = require('./cache.service');
const logger = require('../config/logger');

// Cache TTLs
const CACHE_TTL = {
  OVERVIEW: 300, // 5 minutes
  PROGRESS: 600, // 10 minutes
  PERFORMANCE: 600, // 10 minutes
  STUDY_TIME: 300, // 5 minutes
};

// Cache key generators
const cacheKeys = {
  overview: (userId) => `analytics:overview:${userId}`,
  progress: (userId, period) => `analytics:progress:${userId}:${period}`,
  performance: (userId, period) => `analytics:performance:${userId}:${period}`,
  studyTime: (userId, period) => `analytics:studytime:${userId}:${period}`,
};

/**
 * Get analytics overview for user
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Overview data
 */
async function getOverview(userId) {
  const cacheKey = cacheKeys.overview(userId);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    // Fetch multiple metrics in parallel
    const [
      pointsResult,
      streakResult,
      coursesResult,
      quizzesResult,
      materialsResult,
      studyPlansResult
    ] = await Promise.all([
      // User points and level
      supabaseAdmin
        .from('user_points')
        .select('total_points, level, current_level_points, points_to_next_level')
        .eq('user_id', userId)
        .single(),

      // User streak
      supabaseAdmin
        .from('user_streaks')
        .select('current_streak, longest_streak, last_activity_date')
        .eq('user_id', userId)
        .single(),

      // Courses stats
      supabaseAdmin
        .from('courses')
        .select('id, status, progress', { count: 'exact' })
        .eq('user_id', userId)
        .eq('is_archived', false),

      // Quiz stats (last 30 days)
      supabaseAdmin
        .from('quiz_attempts')
        .select('id, percentage, status', { count: 'exact' })
        .eq('user_id', userId)
        .eq('status', 'completed')
        .gte('completed_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()),

      // Materials count
      supabaseAdmin
        .from('materials')
        .select('id', { count: 'exact' })
        .eq('user_id', userId),

      // Active study plans
      supabaseAdmin
        .from('study_plans')
        .select('id, progress_percentage', { count: 'exact' })
        .eq('user_id', userId)
        .eq('status', 'active')
    ]);

    // Calculate metrics
    const courses = coursesResult.data || [];
    const completedCourses = courses.filter(c => c.status === 'completed').length;
    const avgCourseProgress = courses.length > 0
      ? Math.round(courses.reduce((sum, c) => sum + (c.progress || 0), 0) / courses.length)
      : 0;

    const quizzes = quizzesResult.data || [];
    const avgQuizScore = quizzes.length > 0
      ? Math.round(quizzes.reduce((sum, q) => sum + (q.percentage || 0), 0) / quizzes.length)
      : 0;

    const overview = {
      gamification: {
        total_points: pointsResult.data?.total_points || 0,
        level: pointsResult.data?.level || 1,
        current_level_points: pointsResult.data?.current_level_points || 0,
        points_to_next_level: pointsResult.data?.points_to_next_level || 100,
        current_streak: streakResult.data?.current_streak || 0,
        longest_streak: streakResult.data?.longest_streak || 0,
      },
      courses: {
        total: coursesResult.count || 0,
        completed: completedCourses,
        in_progress: courses.filter(c => c.status === 'in_progress').length,
        avg_progress: avgCourseProgress,
      },
      quizzes: {
        completed_last_30_days: quizzesResult.count || 0,
        avg_score: avgQuizScore,
      },
      materials: {
        total: materialsResult.count || 0,
      },
      study_plans: {
        active: studyPlansResult.count || 0,
        avg_progress: studyPlansResult.data?.length > 0
          ? Math.round(studyPlansResult.data.reduce((sum, p) => sum + (p.progress_percentage || 0), 0) / studyPlansResult.data.length)
          : 0,
      },
      last_activity: streakResult.data?.last_activity_date || null,
    };

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(overview), CACHE_TTL.OVERVIEW);

    return overview;
  } catch (error) {
    logger.error('Failed to get analytics overview', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get progress analytics over time
 * @param {string} userId - User ID
 * @param {Object} options - Options
 * @returns {Promise<Object>} Progress data
 */
async function getProgress(userId, options = {}) {
  const { period = '30d' } = options;
  const cacheKey = cacheKeys.progress(userId, period);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    // Calculate date range
    const days = parseInt(period.replace('d', ''), 10) || 30;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // Get daily study sessions
    const { data: sessions, error: sessionsError } = await supabaseAdmin
      .from('sessions')
      .select('id, duration_minutes, created_at')
      .eq('user_id', userId)
      .gte('created_at', startDate.toISOString())
      .order('created_at', { ascending: true });

    if (sessionsError) throw sessionsError;

    // Get quiz attempts over time
    const { data: quizzes, error: quizzesError } = await supabaseAdmin
      .from('quiz_attempts')
      .select('id, percentage, completed_at')
      .eq('user_id', userId)
      .eq('status', 'completed')
      .gte('completed_at', startDate.toISOString())
      .order('completed_at', { ascending: true });

    if (quizzesError) throw quizzesError;

    // Get points history
    const { data: pointsHistory, error: pointsError } = await supabaseAdmin
      .from('points_history')
      .select('points, action_type, created_at')
      .eq('user_id', userId)
      .gte('created_at', startDate.toISOString())
      .order('created_at', { ascending: true });

    if (pointsError) throw pointsError;

    // Aggregate by day
    const dailyData = {};
    const today = new Date();

    // Initialize all days
    for (let i = 0; i < days; i++) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      dailyData[dateStr] = {
        date: dateStr,
        study_minutes: 0,
        quizzes_completed: 0,
        avg_quiz_score: 0,
        quiz_scores: [],
        points_earned: 0,
      };
    }

    // Aggregate sessions
    for (const session of sessions || []) {
      const dateStr = new Date(session.created_at).toISOString().split('T')[0];
      if (dailyData[dateStr]) {
        dailyData[dateStr].study_minutes += session.duration_minutes || 0;
      }
    }

    // Aggregate quizzes
    for (const quiz of quizzes || []) {
      const dateStr = new Date(quiz.completed_at).toISOString().split('T')[0];
      if (dailyData[dateStr]) {
        dailyData[dateStr].quizzes_completed++;
        dailyData[dateStr].quiz_scores.push(quiz.percentage || 0);
      }
    }

    // Aggregate points
    for (const point of pointsHistory || []) {
      const dateStr = new Date(point.created_at).toISOString().split('T')[0];
      if (dailyData[dateStr]) {
        dailyData[dateStr].points_earned += point.points || 0;
      }
    }

    // Calculate averages and finalize
    const dailyProgress = Object.values(dailyData)
      .map(day => ({
        date: day.date,
        study_minutes: day.study_minutes,
        quizzes_completed: day.quizzes_completed,
        avg_quiz_score: day.quiz_scores.length > 0
          ? Math.round(day.quiz_scores.reduce((a, b) => a + b, 0) / day.quiz_scores.length)
          : null,
        points_earned: day.points_earned,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Calculate totals
    const totals = {
      total_study_minutes: dailyProgress.reduce((sum, d) => sum + d.study_minutes, 0),
      total_quizzes: dailyProgress.reduce((sum, d) => sum + d.quizzes_completed, 0),
      total_points: dailyProgress.reduce((sum, d) => sum + d.points_earned, 0),
      avg_daily_study: Math.round(dailyProgress.reduce((sum, d) => sum + d.study_minutes, 0) / days),
      days_active: dailyProgress.filter(d => d.study_minutes > 0 || d.quizzes_completed > 0).length,
    };

    const progress = {
      period,
      days,
      daily: dailyProgress,
      totals,
    };

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(progress), CACHE_TTL.PROGRESS);

    return progress;
  } catch (error) {
    logger.error('Failed to get progress analytics', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get performance analytics (quiz and course performance)
 * @param {string} userId - User ID
 * @param {Object} options - Options
 * @returns {Promise<Object>} Performance data
 */
async function getPerformance(userId, options = {}) {
  const { period = '30d' } = options;
  const cacheKey = cacheKeys.performance(userId, period);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const days = parseInt(period.replace('d', ''), 10) || 30;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // Get quiz attempts with quiz details
    const { data: attempts, error: attemptsError } = await supabaseAdmin
      .from('quiz_attempts')
      .select(`
        id,
        percentage,
        time_spent,
        completed_at,
        quiz:quizzes(id, title, subject, difficulty)
      `)
      .eq('user_id', userId)
      .eq('status', 'completed')
      .gte('completed_at', startDate.toISOString())
      .order('completed_at', { ascending: false });

    if (attemptsError) throw attemptsError;

    // Calculate subject breakdown
    const subjectStats = {};
    const difficultyStats = { easy: [], medium: [], hard: [] };

    for (const attempt of attempts || []) {
      const subject = attempt.quiz?.subject || 'Other';
      const difficulty = attempt.quiz?.difficulty || 'medium';

      if (!subjectStats[subject]) {
        subjectStats[subject] = {
          subject,
          attempts: 0,
          total_score: 0,
          avg_time: 0,
          total_time: 0,
          scores: [],
        };
      }

      subjectStats[subject].attempts++;
      subjectStats[subject].total_score += attempt.percentage || 0;
      subjectStats[subject].total_time += attempt.time_spent || 0;
      subjectStats[subject].scores.push(attempt.percentage || 0);

      if (difficultyStats[difficulty]) {
        difficultyStats[difficulty].push(attempt.percentage || 0);
      }
    }

    // Finalize subject stats
    const bySubject = Object.values(subjectStats).map(s => ({
      subject: s.subject,
      attempts: s.attempts,
      avg_score: Math.round(s.total_score / s.attempts),
      avg_time_seconds: Math.round(s.total_time / s.attempts),
      best_score: Math.max(...s.scores),
      worst_score: Math.min(...s.scores),
      improvement: s.scores.length >= 2
        ? Math.round(((s.scores[0] - s.scores[s.scores.length - 1]) / Math.max(1, s.scores[s.scores.length - 1])) * 100)
        : null,
    }));

    // Difficulty analysis
    const byDifficulty = {
      easy: {
        attempts: difficultyStats.easy.length,
        avg_score: difficultyStats.easy.length > 0
          ? Math.round(difficultyStats.easy.reduce((a, b) => a + b, 0) / difficultyStats.easy.length)
          : null,
      },
      medium: {
        attempts: difficultyStats.medium.length,
        avg_score: difficultyStats.medium.length > 0
          ? Math.round(difficultyStats.medium.reduce((a, b) => a + b, 0) / difficultyStats.medium.length)
          : null,
      },
      hard: {
        attempts: difficultyStats.hard.length,
        avg_score: difficultyStats.hard.length > 0
          ? Math.round(difficultyStats.hard.reduce((a, b) => a + b, 0) / difficultyStats.hard.length)
          : null,
      },
    };

    // Score distribution
    const scoreRanges = {
      '90-100': 0,
      '80-89': 0,
      '70-79': 0,
      '60-69': 0,
      'below_60': 0,
    };

    for (const attempt of attempts || []) {
      const score = attempt.percentage || 0;
      if (score >= 90) scoreRanges['90-100']++;
      else if (score >= 80) scoreRanges['80-89']++;
      else if (score >= 70) scoreRanges['70-79']++;
      else if (score >= 60) scoreRanges['60-69']++;
      else scoreRanges['below_60']++;
    }

    const performance = {
      period,
      total_quizzes: attempts?.length || 0,
      overall_avg_score: attempts?.length > 0
        ? Math.round(attempts.reduce((sum, a) => sum + (a.percentage || 0), 0) / attempts.length)
        : null,
      by_subject: bySubject.sort((a, b) => b.attempts - a.attempts),
      by_difficulty: byDifficulty,
      score_distribution: scoreRanges,
      recent_attempts: (attempts || []).slice(0, 10).map(a => ({
        quiz_title: a.quiz?.title,
        subject: a.quiz?.subject,
        score: a.percentage,
        time_spent: a.time_spent,
        completed_at: a.completed_at,
      })),
    };

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(performance), CACHE_TTL.PERFORMANCE);

    return performance;
  } catch (error) {
    logger.error('Failed to get performance analytics', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get study time analytics
 * @param {string} userId - User ID
 * @param {Object} options - Options
 * @returns {Promise<Object>} Study time data
 */
async function getStudyTime(userId, options = {}) {
  const { period = '30d' } = options;
  const cacheKey = cacheKeys.studyTime(userId, period);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const days = parseInt(period.replace('d', ''), 10) || 30;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // Get sessions with type
    const { data: sessions, error } = await supabaseAdmin
      .from('sessions')
      .select('id, session_type, duration_minutes, created_at')
      .eq('user_id', userId)
      .gte('created_at', startDate.toISOString())
      .order('created_at', { ascending: true });

    if (error) throw error;

    // Aggregate by day and hour
    const byDay = {};
    const byHour = Array(24).fill(0);
    const byDayOfWeek = Array(7).fill(0);
    const bySessionType = {};

    for (const session of sessions || []) {
      const date = new Date(session.created_at);
      const dateStr = date.toISOString().split('T')[0];
      const hour = date.getHours();
      const dayOfWeek = date.getDay();
      const type = session.session_type || 'study';
      const duration = session.duration_minutes || 0;

      // By day
      if (!byDay[dateStr]) {
        byDay[dateStr] = 0;
      }
      byDay[dateStr] += duration;

      // By hour
      byHour[hour] += duration;

      // By day of week
      byDayOfWeek[dayOfWeek] += duration;

      // By session type
      if (!bySessionType[type]) {
        bySessionType[type] = 0;
      }
      bySessionType[type] += duration;
    }

    // Find peak hours
    const peakHours = byHour
      .map((minutes, hour) => ({ hour, minutes }))
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 3)
      .map(h => ({
        hour: h.hour,
        label: `${h.hour.toString().padStart(2, '0')}:00`,
        minutes: h.minutes,
      }));

    // Day of week labels
    const dayLabels = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const weekdayStats = byDayOfWeek.map((minutes, idx) => ({
      day: dayLabels[idx],
      minutes,
      avg_minutes: Math.round(minutes / Math.ceil(days / 7)),
    }));

    // Calculate totals
    const totalMinutes = (sessions || []).reduce((sum, s) => sum + (s.duration_minutes || 0), 0);

    const studyTime = {
      period,
      total_minutes: totalMinutes,
      total_hours: Math.round(totalMinutes / 60 * 10) / 10,
      avg_daily_minutes: Math.round(totalMinutes / days),
      sessions_count: sessions?.length || 0,
      by_day: Object.entries(byDay)
        .map(([date, minutes]) => ({ date, minutes }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      by_hour: byHour.map((minutes, hour) => ({
        hour,
        label: `${hour.toString().padStart(2, '0')}:00`,
        minutes,
      })),
      by_day_of_week: weekdayStats,
      by_session_type: Object.entries(bySessionType)
        .map(([type, minutes]) => ({ type, minutes }))
        .sort((a, b) => b.minutes - a.minutes),
      peak_hours: peakHours,
      most_productive_day: weekdayStats.reduce((max, d) => d.minutes > max.minutes ? d : max, weekdayStats[0]),
    };

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(studyTime), CACHE_TTL.STUDY_TIME);

    return studyTime;
  } catch (error) {
    logger.error('Failed to get study time analytics', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get achievement analytics
 * @param {string} userId - User ID
 * @returns {Promise<Object>} Achievement data
 */
async function getAchievements(userId) {
  try {
    // Get all achievements
    const { data: allAchievements, error: allError } = await supabaseAdmin
      .from('achievements')
      .select('id, name, description, category, points, icon, is_active')
      .eq('is_active', true);

    if (allError) throw allError;

    // Get user's earned achievements
    const { data: earned, error: earnedError } = await supabaseAdmin
      .from('user_achievements')
      .select('achievement_id, earned_at')
      .eq('user_id', userId);

    if (earnedError) throw earnedError;

    const earnedIds = new Set((earned || []).map(e => e.achievement_id));
    const earnedMap = new Map((earned || []).map(e => [e.achievement_id, e.earned_at]));

    // Categorize achievements
    const byCategory = {};

    for (const achievement of allAchievements || []) {
      const category = achievement.category || 'general';
      if (!byCategory[category]) {
        byCategory[category] = {
          category,
          total: 0,
          earned: 0,
          achievements: [],
        };
      }

      byCategory[category].total++;
      const isEarned = earnedIds.has(achievement.id);
      if (isEarned) {
        byCategory[category].earned++;
      }

      byCategory[category].achievements.push({
        id: achievement.id,
        name: achievement.name,
        description: achievement.description,
        icon: achievement.icon,
        points: achievement.points,
        earned: isEarned,
        earned_at: earnedMap.get(achievement.id) || null,
      });
    }

    // Sort achievements within each category (earned first)
    for (const cat of Object.values(byCategory)) {
      cat.achievements.sort((a, b) => {
        if (a.earned && !b.earned) return -1;
        if (!a.earned && b.earned) return 1;
        return 0;
      });
    }

    return {
      total_available: allAchievements?.length || 0,
      total_earned: earned?.length || 0,
      completion_percentage: allAchievements?.length > 0
        ? Math.round((earned?.length || 0) / allAchievements.length * 100)
        : 0,
      total_points_from_achievements: (earned || []).reduce((sum, e) => {
        const achievement = allAchievements.find(a => a.id === e.achievement_id);
        return sum + (achievement?.points || 0);
      }, 0),
      by_category: Object.values(byCategory),
    };
  } catch (error) {
    logger.error('Failed to get achievement analytics', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get recent activity for user (activity timeline)
 * @param {string} userId - User ID
 * @param {Object} options - Options
 * @returns {Promise<Object>} Activity data
 */
async function getRecentActivity(userId, options = {}) {
  const { days = 7, limit = 50 } = options;

  try {
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - days);

    // Get activity from multiple sources in parallel
    const [
      sessionsResult,
      quizAttemptsResult,
      achievementsResult,
      pointsHistoryResult,
      materialsResult,
      studyTasksResult,
      coursesResult,
      streaksResult,
      pointsTransactionsResult,
      dailyClaimsResult
    ] = await Promise.all([
      // Study sessions
      supabaseAdmin
        .from('sessions')
        .select('id, session_type, duration_minutes, created_at')
        .eq('user_id', userId)
        .gte('created_at', sinceDate.toISOString())
        .order('created_at', { ascending: false })
        .limit(limit),

      // Quiz attempts
      supabaseAdmin
        .from('quiz_attempts')
        .select('id, quiz_id, percentage, status, completed_at, quiz:quizzes(title, subject)')
        .eq('user_id', userId)
        .gte('completed_at', sinceDate.toISOString())
        .eq('status', 'graded')
        .order('completed_at', { ascending: false })
        .limit(limit),

      // Achievements earned
      supabaseAdmin
        .from('user_achievements')
        .select('id, unlocked_at, achievement:achievements(name, icon, points_reward, category)')
        .eq('user_id', userId)
        .gte('unlocked_at', sinceDate.toISOString())
        .order('unlocked_at', { ascending: false })
        .limit(20),

      // Points earned
      supabaseAdmin
        .from('user_points_transactions')
        .select('id, points, transaction_type, description, created_at')
        .eq('user_id', userId)
        .gte('created_at', sinceDate.toISOString())
        .order('created_at', { ascending: false })
        .limit(30),

      // Materials uploaded/created
      supabaseAdmin
        .from('materials')
        .select('id, title, file_type, created_at')
        .eq('user_id', userId)
        .gte('created_at', sinceDate.toISOString())
        .order('created_at', { ascending: false })
        .limit(20),

      // Study tasks completed
      supabaseAdmin
        .from('study_tasks')
        .select('id, title, task_type, status, completed_at, course:courses(title)')
        .eq('user_id', userId)
        .eq('status', 'completed')
        .gte('completed_at', sinceDate.toISOString())
        .order('completed_at', { ascending: false })
        .limit(limit),

      // Course progress/completion
      supabaseAdmin
        .from('courses')
        .select('id, title, category, created_at, updated_at')
        .eq('user_id', userId)
        .gte('created_at', sinceDate.toISOString())
        .order('created_at', { ascending: false })
        .limit(20),

      // Streak data for milestone checks
      supabaseAdmin
        .from('user_streaks')
        .select('current_streak, longest_streak, last_activity_date, updated_at')
        .eq('user_id', userId)
        .gte('updated_at', sinceDate.toISOString())
        .single(),

      // Points transactions (detailed)
      supabaseAdmin
        .from('points_transactions')
        .select('id, type, amount, balance_after, description, created_at')
        .eq('user_id', userId)
        .gte('created_at', sinceDate.toISOString())
        .order('created_at', { ascending: false })
        .limit(30),

      // Daily rewards claimed
      supabaseAdmin
        .from('user_daily_claims')
        .select('id, day_number, points_claimed, claimed_at, bonus_reward:rewards(name)')
        .eq('user_id', userId)
        .gte('claimed_at', sinceDate.toISOString())
        .order('claimed_at', { ascending: false })
        .limit(20)
    ]);

    // Build activity timeline
    const activities = [];

    // Add sessions
    for (const session of sessionsResult.data || []) {
      activities.push({
        type: 'study_session',
        timestamp: session.created_at,
        data: {
          id: session.id,
          session_type: session.session_type || 'study',
          duration_minutes: session.duration_minutes
        }
      });
    }

    // Add quiz attempts
    for (const attempt of quizAttemptsResult.data || []) {
      activities.push({
        type: 'quiz_completed',
        timestamp: attempt.completed_at,
        data: {
          quiz_id: attempt.quiz_id,
          quiz_title: attempt.quiz?.title,
          subject: attempt.quiz?.subject,
          score: attempt.percentage,
          passed: attempt.percentage >= 70
        }
      });
    }

    // Add achievements
    for (const achievement of achievementsResult.data || []) {
      activities.push({
        type: 'achievement_earned',
        timestamp: achievement.unlocked_at,
        data: {
          name: achievement.achievement?.name,
          icon: achievement.achievement?.icon,
          points: achievement.achievement?.points_reward,
          category: achievement.achievement?.category
        }
      });
    }

    // Add materials
    for (const material of materialsResult.data || []) {
      activities.push({
        type: 'material_added',
        timestamp: material.created_at,
        data: {
          id: material.id,
          title: material.title,
          file_type: material.file_type
        }
      });
    }

    // Add study tasks completed
    for (const task of studyTasksResult.data || []) {
      activities.push({
        type: 'task_completed',
        timestamp: task.completed_at,
        data: {
          id: task.id,
          title: task.title,
          task_type: task.task_type,
          course_title: task.course?.title
        }
      });
    }

    // Add courses created/enrolled
    for (const course of coursesResult.data || []) {
      activities.push({
        type: 'course_added',
        timestamp: course.created_at,
        data: {
          id: course.id,
          title: course.title,
          category: course.category
        }
      });
    }

    // Add streak milestones (when streak reaches milestones)
    if (streaksResult.data) {
      const streak = streaksResult.data;
      const milestoneDays = [7, 14, 30, 60, 90, 100, 180, 365];
      if (milestoneDays.includes(streak.current_streak)) {
        activities.push({
          type: 'streak_milestone',
          timestamp: streak.last_activity_date || streak.updated_at,
          data: {
            days: streak.current_streak,
            longest_streak: streak.longest_streak
          }
        });
      }
    }

    // Add point transactions
    for (const transaction of pointsTransactionsResult.data || []) {
      activities.push({
        type: 'points_transaction',
        timestamp: transaction.created_at,
        data: {
          id: transaction.id,
          type: transaction.type,
          amount: transaction.amount,
          balance_after: transaction.balance_after,
          description: transaction.description
        }
      });
    }

    // Add daily rewards claimed
    for (const claim of dailyClaimsResult.data || []) {
      activities.push({
        type: 'daily_reward_claimed',
        timestamp: claim.claimed_at,
        data: {
          id: claim.id,
          day_number: claim.day_number,
          points_claimed: claim.points_claimed,
          bonus_reward: claim.bonus_reward?.name
        }
      });
    }

    // Sort by timestamp descending
    activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    // Calculate daily summary
    const dailyStudyMinutes = {};
    for (const session of sessionsResult.data || []) {
      const date = new Date(session.created_at).toISOString().split('T')[0];
      dailyStudyMinutes[date] = (dailyStudyMinutes[date] || 0) + (session.duration_minutes || 0);
    }

    // Group activities by date for easier display
    const groupedByDate = {};
    for (const activity of activities) {
      const date = new Date(activity.timestamp).toISOString().split('T')[0];
      if (!groupedByDate[date]) {
        groupedByDate[date] = [];
      }
      groupedByDate[date].push(activity);
    }

    return {
      period_days: days,
      summary: {
        total_sessions: sessionsResult.data?.length || 0,
        total_quizzes: quizAttemptsResult.data?.length || 0,
        achievements_earned: achievementsResult.data?.length || 0,
        points_earned: (pointsHistoryResult.data || []).reduce((sum, p) => sum + (p.points > 0 ? p.points : 0), 0),
        points_spent: Math.abs((pointsTransactionsResult.data || []).reduce((sum, p) => sum + (p.amount < 0 ? p.amount : 0), 0)),
        materials_added: materialsResult.data?.length || 0,
        tasks_completed: studyTasksResult.data?.length || 0,
        courses_added: coursesResult.data?.length || 0,
        daily_rewards_claimed: dailyClaimsResult.data?.length || 0,
        total_study_minutes: Object.values(dailyStudyMinutes).reduce((sum, m) => sum + m, 0),
        daily_study_minutes: dailyStudyMinutes,
        current_streak: streaksResult.data?.current_streak || 0,
        longest_streak: streaksResult.data?.longest_streak || 0
      },
      activities: activities.slice(0, limit),
      activities_by_date: groupedByDate,
      recent_achievements: (achievementsResult.data || []).slice(0, 5).map(a => ({
        name: a.achievement?.name,
        icon: a.achievement?.icon,
        points: a.achievement?.points_reward,
        earned_at: a.unlocked_at
      })),
      recent_quizzes: (quizAttemptsResult.data || []).slice(0, 5).map(q => ({
        quiz_id: q.quiz_id,
        title: q.quiz?.title,
        subject: q.quiz?.subject,
        score: q.percentage,
        passed: q.percentage >= 70,
        completed_at: q.completed_at
      })),
      recent_tasks: (studyTasksResult.data || []).slice(0, 5).map(t => ({
        task_id: t.id,
        title: t.title,
        type: t.task_type,
        course: t.course?.title,
        completed_at: t.completed_at
      }))
    };
  } catch (error) {
    logger.error('Failed to get recent activity', { error: error.message, userId });
    throw error;
  }
}

/**
 * Invalidate user analytics cache
 * @param {string} userId - User ID
 */
async function invalidateCache(userId) {
  try {
    const patterns = [
      cacheKeys.overview(userId),
      cacheKeys.progress(userId, '7d'),
      cacheKeys.progress(userId, '30d'),
      cacheKeys.progress(userId, '90d'),
      cacheKeys.performance(userId, '7d'),
      cacheKeys.performance(userId, '30d'),
      cacheKeys.performance(userId, '90d'),
      cacheKeys.studyTime(userId, '7d'),
      cacheKeys.studyTime(userId, '30d'),
      cacheKeys.studyTime(userId, '90d'),
    ];

    await Promise.all(patterns.map(key => cacheService.del(key)));

    logger.info('Analytics cache invalidated', { userId });
  } catch (error) {
    logger.error('Failed to invalidate analytics cache', { error: error.message, userId });
  }
}

module.exports = {
  getOverview,
  getProgress,
  getPerformance,
  getStudyTime,
  getAchievements,
  getRecentActivity,
  invalidateCache,
};
