/**
 * Student Pages Service
 * Consolidated services for student pages: points, streak, badges
 */

const { supabaseAdmin } = require('../config/supabase');
const cacheService = require('./cache.service');
const logger = require('../config/logger');
const gamificationLocalizationService = require('./gamificationLocalization.service');
const { formatRelativeTime, normalizeLocale } = require('../utils/translations');
const { LOCALIZATION } = require('../config/constants');

// Cache TTLs
const CACHE_TTL = {
  POINTS_PAGE: 300, // 5 minutes
  STREAK_PAGE: 300, // 5 minutes
  BADGES_PAGE: 600, // 10 minutes (badges change less frequently)
};

/**
 * Helper function to query user_points table with fallback
 * @param {Function} queryFn - Function that returns a Supabase query
 * @returns {Promise} Query result
 */
async function queryUserPoints(queryFn) {
  const result = await queryFn('user_points_transactions');
  if (result.error) {
    // Fallback to user_points if user_points_transactions returns (likely missing table)
    logger.debug('user_points_transactions error, trying user_points', { error: result.error });
    return await queryFn('user_points');
  }
  return result;
}

/**
 * Get comprehensive points page data
 * @param {string} userId - User ID
 * @param {Object} options - Options
 * @param {string} options.locale - Locale code
 * @param {number} options.historyLimit - Limit for transaction history (default: 50)
 * @param {number} options.historyPage - Page number for history (default: 1)
 * @returns {Promise<Object>} Points page data
 */
async function getPointsPageData(userId, options = {}) {
  const {
    locale = LOCALIZATION.DEFAULT_LOCALE,
    historyLimit = 50,
    historyPage = 1
  } = options;

  const normalizedLocale = normalizeLocale(locale);
  const cacheKey = `points_page:${userId}:${normalizedLocale}`;

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const offset = (historyPage - 1) * historyLimit;

    // Fetch all data in parallel
    const [
      balanceResult,
      historyResult,
      levelStatsResult,
      recentTransactionsResult
    ] = await Promise.all([
      // User balance and level
      supabaseAdmin
        .from('user_streaks')
        .select('total_points_earned, level, current_streak, longest_streak')
        .eq('user_id', userId)
        .single(),

      // Transaction history (paginated)
      queryUserPoints(tableName => supabaseAdmin
        .from(tableName)
        .select('*', { count: 'exact' })
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + historyLimit - 1)
      ),

      // Level statistics
      supabaseAdmin
        .from('user_streaks')
        .select('total_points_earned, level')
        .eq('user_id', userId)
        .single(),

      // Recent transactions for summary
      queryUserPoints(tableName => supabaseAdmin
        .from(tableName)
        .select('transaction_type, points, created_at, description')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(10)
      )
    ]);

    const balance = balanceResult.data || {
      total_points_earned: 0,
      level: 1,
      current_streak: 0,
      longest_streak: 0
    };

    // Calculate level progress
    const currentLevel = balance.level || 1;
    const currentLevelPoints = currentLevel === 1 ? 0 : Math.pow(currentLevel - 1, 2) * 100;
    const nextLevelPoints = Math.pow(currentLevel, 2) * 100;
    const pointsInCurrentLevel = balance.total_points_earned - currentLevelPoints;
    const pointsNeededForNextLevel = nextLevelPoints - balance.total_points_earned;
    const levelProgress = nextLevelPoints > currentLevelPoints
      ? Math.round((pointsInCurrentLevel / (nextLevelPoints - currentLevelPoints)) * 100)
      : 100;

    // Format transaction history
    const transactions = (historyResult.data || []).map(transaction => ({
      id: transaction.id,
      type: transaction.transaction_type,
      points: transaction.points,
      balance_after: transaction.balance_after,
      description: transaction.description,
      reference_type: transaction.reference_type,
      reference_id: transaction.reference_id,
      metadata: transaction.metadata,
      timestamp: transaction.created_at,
      relativeTime: formatRelativeTime(normalizedLocale, transaction.created_at)
    }));

    // Calculate statistics
    const totalTransactions = historyResult.count || 0;
    const totalEarned = (historyResult.data || []).reduce((sum, t) => sum + (t.points > 0 ? t.points : 0), 0);
    const totalSpent = Math.abs((historyResult.data || []).reduce((sum, t) => sum + (t.points < 0 ? t.points : 0), 0));

    // Group transactions by type for summary
    const transactionsByType = {};
    (recentTransactionsResult.data || []).forEach(t => {
      if (!transactionsByType[t.transaction_type]) {
        transactionsByType[t.transaction_type] = {
          count: 0,
          total_points: 0
        };
      }
      transactionsByType[t.transaction_type].count++;
      transactionsByType[t.transaction_type].total_points += t.points;
    });

    const pointsData = {
      locale: normalizedLocale,
      balance: {
        total_points: balance.total_points_earned,
        level: currentLevel,
        current_streak: balance.current_streak,
        longest_streak: balance.longest_streak
      },
      level_progress: {
        current_level: currentLevel,
        current_level_points: pointsInCurrentLevel,
        next_level_points: nextLevelPoints,
        points_needed: pointsNeededForNextLevel,
        progress_percentage: levelProgress
      },
      statistics: {
        total_transactions: totalTransactions,
        total_earned: totalEarned,
        total_spent: totalSpent,
        transactions_by_type: transactionsByType
      },
      history: {
        transactions: transactions,
        pagination: {
          page: historyPage,
          limit: historyLimit,
          total: totalTransactions,
          total_pages: Math.ceil(totalTransactions / historyLimit)
        }
      }
    };

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(pointsData), CACHE_TTL.POINTS_PAGE);

    return pointsData;
  } catch (error) {
    logger.error('Failed to get points page data', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get comprehensive streak page data
 * @param {string} userId - User ID
 * @param {Object} options - Options
 * @param {string} options.locale - Locale code
 * @param {number} options.days - Number of days to look back (default: 30)
 * @returns {Promise<Object>} Streak page data
 */
async function getStreakPageData(userId, options = {}) {
  const {
    locale = LOCALIZATION.DEFAULT_LOCALE,
    days = 30
  } = options;

  const normalizedLocale = normalizeLocale(locale);
  const cacheKey = `streak_page:${userId}:${normalizedLocale}`;

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // Fetch all data in parallel
    const [
      streakResult,
      dailyLogsResult,
      streakHistoryResult
    ] = await Promise.all([
      // Current streak data
      supabaseAdmin
        .from('user_streaks')
        .select('*')
        .eq('user_id', userId)
        .single(),

      // Daily logs for calendar view (handle if table doesn't exist)
      supabaseAdmin
        .from('daily_logs')
        .select('log_date, study_minutes, mood, energy_level')
        .eq('user_id', userId)
        .gte('log_date', startDate.toISOString().split('T')[0])
        .order('log_date', { ascending: false })
        .then(result => result)
        .catch(() => ({ data: [], error: null })),

      // Streak milestones from points history
      queryUserPoints(tableName => supabaseAdmin
        .from(tableName)
        .select('points, description, created_at, metadata')
        .eq('user_id', userId)
        .eq('transaction_type', 'streak_bonus')
        .order('created_at', { ascending: false })
        .limit(20)
      )
    ]);

    const streak = streakResult.data || {
      current_streak: 0,
      longest_streak: 0,
      last_activity_date: null,
      streak_started_at: null,
      streak_freeze_count: 0
    };

    // Build calendar data
    const calendarData = {};
    const today = new Date();
    for (let i = 0; i < days; i++) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];

      const log = (dailyLogsResult.data || []).find(l => l.log_date === dateStr);
      calendarData[dateStr] = {
        date: dateStr,
        has_activity: !!log,
        study_minutes: log?.study_minutes || 0,
        mood: log?.mood,
        energy_level: log?.energy_level
      };
    }

    // Calculate streak milestones
    const milestones = [
      { days: 7, name: normalizedLocale === 'ar' ? 'أسبوع واحد' : 'One Week', bonus: 50 },
      { days: 30, name: normalizedLocale === 'ar' ? 'شهر واحد' : 'One Month', bonus: 200 },
      { days: 100, name: normalizedLocale === 'ar' ? '100 يوم' : '100 Days', bonus: 1000 }
    ];

    const upcomingMilestones = milestones
      .filter(m => m.days > streak.current_streak)
      .map(m => ({
        ...m,
        days_remaining: m.days - streak.current_streak,
        progress: Math.min(100, Math.round((streak.current_streak / m.days) * 100))
      }));

    const achievedMilestones = milestones
      .filter(m => m.days <= streak.current_streak)
      .map(m => ({
        ...m,
        achieved: true,
        achieved_date: streak.streak_started_at ?
          new Date(new Date(streak.streak_started_at).getTime() + (m.days - 1) * 24 * 60 * 60 * 1000).toISOString().split('T')[0] :
          null
      }));

    // Format streak history
    const streakHistory = (streakHistoryResult.data || []).map(transaction => ({
      days: transaction.metadata?.streak_days || 0,
      bonus_points: transaction.points,
      timestamp: transaction.created_at,
      relativeTime: formatRelativeTime(normalizedLocale, transaction.created_at)
    }));

    // Calculate statistics
    const totalDaysActive = Object.values(calendarData).filter(d => d.has_activity).length;
    const averageStudyMinutes = (dailyLogsResult.data || []).reduce((sum, log) => sum + (log.study_minutes || 0), 0) / Math.max(1, dailyLogsResult.data?.length || 1);

    const streakData = {
      locale: normalizedLocale,
      current_streak: {
        days: streak.current_streak,
        started_at: streak.streak_started_at,
        last_activity: streak.last_activity_date,
        freeze_count: streak.streak_freeze_count || 0
      },
      longest_streak: {
        days: streak.longest_streak
      },
      milestones: {
        upcoming: upcomingMilestones,
        achieved: achievedMilestones
      },
      calendar: {
        days: days,
        data: calendarData,
        total_days_active: totalDaysActive,
        average_study_minutes: Math.round(averageStudyMinutes)
      },
      history: streakHistory,
      statistics: {
        total_days_active: totalDaysActive,
        longest_streak: streak.longest_streak,
        current_streak: streak.current_streak,
        total_bonus_points: streakHistory.reduce((sum, h) => sum + h.bonus_points, 0)
      }
    };

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(streakData), CACHE_TTL.STREAK_PAGE);

    return streakData;
  } catch (error) {
    logger.error('Failed to get streak page data', { error: error.message, userId });
    throw error;
  }
}

/**
 * Get comprehensive badges page data
 * @param {string} userId - User ID
 * @param {Object} options - Options
 * @param {string} options.locale - Locale code
 * @param {string} options.category - Filter by category (optional)
 * @returns {Promise<Object>} Badges page data
 */
async function getBadgesPageData(userId, options = {}) {
  const {
    locale = LOCALIZATION.DEFAULT_LOCALE,
    category = null
  } = options;

  const normalizedLocale = normalizeLocale(locale);
  const cacheKey = `badges_page:${userId}:${normalizedLocale}${category ? `:${category}` : ''}`;

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    // Fetch all data in parallel
    const [
      userBadgesResult,
      allBadgesResult,
      userStatsResult,
      categoriesResult
    ] = await Promise.all([
      // User's earned badges with localization
      gamificationLocalizationService.getLocalizedUserBadges(userId, normalizedLocale, { earnedOnly: true }),

      // All available badges with localization
      gamificationLocalizationService.getLocalizedBadges(normalizedLocale, { isActive: true }),

      // User stats for progress calculation
      supabaseAdmin
        .from('user_streaks')
        .select('total_points_earned, current_streak')
        .eq('user_id', userId)
        .single(),

      // Get unique categories
      supabaseAdmin
        .from('badges')
        .select('category')
        .eq('is_active', true)
    ]);

    const userStats = userStatsResult.data || {
      total_points_earned: 0,
      current_streak: 0
    };

    // Get quiz count for progress calculation
    const { count: quizCount } = await supabaseAdmin
      .from('quiz_attempts')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('status', 'graded');

    // Process earned badges
    const earnedBadges = (userAchievementsResult.data || []).map(ua => ({
      id: ua.achievement?.id,
      name: ua.achievement?.name,
      description: ua.achievement?.description,
      icon: ua.achievement?.icon_url,
      category: ua.achievement?.category,
      points_reward: ua.achievement?.points_reward,
      unlocked_at: ua.unlocked_at,
      relativeTime: formatRelativeTime(normalizedLocale, ua.unlocked_at)
    }));

    // Process all achievements with progress
    const allAchievements = (allAchievementsResult.data || []).map(achievement => {
      const isEarned = earnedBadges.some(eb => eb.id === achievement.id);

      // Calculate progress
      let currentValue = 0;
      let targetValue = achievement.requirement_value;
      let progress = 0;

      switch (achievement.requirement_type) {
        case 'quiz_count':
          currentValue = quizCount || 0;
          break;
        case 'points_total':
          currentValue = userStats.total_points_earned || 0;
          break;
        case 'streak_days':
          currentValue = userStats.current_streak || 0;
          break;
        default:
          currentValue = 0;
      }

      progress = targetValue > 0 ? Math.min(100, Math.round((currentValue / targetValue) * 100)) : 0;

      return {
        id: achievement.id,
        name: achievement.name,
        description: achievement.description,
        icon: achievement.icon_url,
        category: achievement.category,
        points_reward: achievement.points_reward,
        requirement_type: achievement.requirement_type,
        requirement_value: targetValue,
        is_earned: isEarned,
        progress: {
          current: currentValue,
          target: targetValue,
          percentage: progress
        },
        unlocked_at: isEarned ? earnedBadges.find(eb => eb.id === achievement.id)?.unlocked_at : null
      };
    });

    // Filter by category if specified
    const filteredAchievements = category
      ? allAchievements.filter(a => a.category === category)
      : allAchievements;

    // Group by category
    const achievementsByCategory = {};
    filteredAchievements.forEach(achievement => {
      const cat = achievement.category || 'other';
      if (!achievementsByCategory[cat]) {
        achievementsByCategory[cat] = {
          category: cat,
          total: 0,
          earned: 0,
          achievements: []
        };
      }
      achievementsByCategory[cat].total++;
      if (achievement.is_earned) {
        achievementsByCategory[cat].earned++;
      }
      achievementsByCategory[cat].achievements.push(achievement);
    });

    // Get unique categories
    const categories = [...new Set((categoriesResult.data || []).map(c => c.category).filter(Boolean))];

    // Calculate statistics
    const totalAchievements = allAchievements.length;
    const earnedCount = earnedBadges.length;
    const completionRate = totalAchievements > 0 ? Math.round((earnedCount / totalAchievements) * 100) : 0;

    const badgesData = {
      locale: normalizedLocale,
      statistics: {
        total_achievements: totalAchievements,
        earned_count: earnedCount,
        remaining_count: totalAchievements - earnedCount,
        completion_rate: completionRate
      },
      categories: categories,
      achievements_by_category: achievementsByCategory,
      recent_earned: earnedBadges.slice(0, 10),
      all_achievements: filteredAchievements
    };

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(badgesData), CACHE_TTL.BADGES_PAGE);

    return badgesData;
  } catch (error) {
    logger.error('Failed to get badges page data', { error: error.message, userId });
    throw error;
  }
}

/**
 * Invalidate cache for student pages
 * @param {string} userId - User ID
 */
async function invalidateCache(userId) {
  try {
    await cacheService.delPattern(`points_page:${userId}:*`);
    await cacheService.delPattern(`streak_page:${userId}:*`);
    await cacheService.delPattern(`badges_page:${userId}:*`);
    logger.info('Student pages cache invalidated', { userId });
  } catch (error) {
    logger.error('Failed to invalidate student pages cache', { error: error.message, userId });
  }
}

module.exports = {
  getPointsPageData,
  getStreakPageData,
  getBadgesPageData,
  invalidateCache
};
