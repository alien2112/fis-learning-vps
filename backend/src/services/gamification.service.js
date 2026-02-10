const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');

class GamificationService {
  /**
   * Add points to user account
   */
  async addPoints(pointsData) {
    const {
      userId,
      transactionType,
      points,
      referenceType = null,
      referenceId = null,
      description = null,
      metadata = null
    } = pointsData;

    try {
      logger.info('Adding points to user', { userId, points, transactionType });

      // Call the database function to add points
      const { data, error } = await supabaseAdmin
        .rpc('add_user_points', {
          p_user_id: userId,
          p_transaction_type: transactionType,
          p_points: points,
          p_reference_type: referenceType,
          p_reference_id: referenceId,
          p_description: description,
          p_metadata: metadata
        });

      if (error) throw new Error(`Failed to add points: ${error.message}`);

      const result = data && data.length > 0 ? data[0] : null;

      logger.info('Points added successfully', {
        userId,
        points,
        newBalance: result?.new_balance
      });

      // Check for new achievements
      try {
        await this.checkAndUnlockAchievements(userId);
      } catch (achievementError) {
        logger.error('Error checking achievements:', achievementError);
        // Don't fail the points transaction if achievement check fails
      }

      return {
        transactionId: result?.transaction_id,
        newBalance: result?.new_balance
      };
    } catch (error) {
      logger.error('Add points error:', error);
      throw error;
    }
  }

  /**
   * Deduct points from user account
   */
  async deductPoints(pointsData) {
    return await this.addPoints({
      ...pointsData,
      points: -Math.abs(pointsData.points) // Ensure negative
    });
  }

  /**
   * Get user's point balance
   */
  async getUserBalance(userId) {
    try {
      const { data, error } = await supabaseAdmin
        .from('user_streaks')
        .select('total_points_earned, level, current_streak, longest_streak')
        .eq('user_id', userId)
        .single();

      if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
        throw new Error(`Failed to get user balance: ${error.message}`);
      }

      return data || {
        total_points_earned: 0,
        level: 1,
        current_streak: 0,
        longest_streak: 0
      };
    } catch (error) {
      logger.error('Get user balance error:', error);
      throw error;
    }
  }

  /**
   * Get user's point transaction history
   */
  async getUserPointsHistory(userId, options = {}) {
    const { page = 1, limit = 50, transactionType } = options;

    try {
      let query = supabaseAdmin
        .from('user_points')
        .select('*', { count: 'exact' })
        .eq('user_id', userId);

      if (transactionType) {
        query = query.eq('transaction_type', transactionType);
      }

      query = query.order('created_at', { ascending: false });

      const offset = (page - 1) * limit;
      query = query.range(offset, offset + limit - 1);

      const { data, error, count } = await query;

      if (error) throw new Error(`Failed to get points history: ${error.message}`);

      return {
        transactions: data || [],
        pagination: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      };
    } catch (error) {
      logger.error('Get points history error:', error);
      throw error;
    }
  }

  /**
   * Update user streak
   */
  async updateStreak(userId, locale = 'en') {
    try {
      logger.info('Updating streak for user', { userId });

      const { data, error } = await supabaseAdmin
        .rpc('update_user_streak', {
          p_user_id: userId
        });

      if (error) throw new Error(`Failed to update streak: ${error.message}`);

      const result = data && data.length > 0 ? data[0] : null;

      if (result && result.streak_bonus_earned > 0) {
        const streakBonus = result.streak_bonus_earned;
        await this.addPoints({
          userId,
          transactionType: 'streak_bonus',
          points: streakBonus,
          description: locale === 'ar' 
            ? `مكافأة سلسلة ${result.current_streak} أيام` 
            : `${result.current_streak}-day streak bonus`,
          metadata: { streak_days: result.current_streak }
        });
      }

      // Award bonus points for streak milestones
      if (result?.streak_continued) {
        const streakBonus = this.calculateStreakBonus(result.current_streak);
        if (streakBonus > 0) {
          await this.addPoints({
            userId,
            transactionType: 'streak_bonus',
            points: streakBonus,
            description: locale === 'ar' 
              ? `مكافأة سلسلة ${result.current_streak} أيام` 
              : `${result.current_streak}-day streak bonus`,
            metadata: { streak_days: result.current_streak }
          });
        }
      }

      return result;
    } catch (error) {
      logger.error('Update streak error:', error);
      throw error;
    }
  }

  /**
   * Calculate streak bonus points
   */
  calculateStreakBonus(streakDays) {
    if (streakDays === 7) return 50;
    if (streakDays === 30) return 200;
    if (streakDays === 100) return 1000;
    if (streakDays % 10 === 0 && streakDays >= 10) return 20;
    return 0;
  }

  /**
   * Get user's streak information
   */
  async getUserStreak(userId) {
    try {
      const { data, error } = await supabaseAdmin
        .from('user_streaks')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (error && error.code !== 'PGRST116') {
        throw new Error(`Failed to get user streak: ${error.message}`);
      }

      return data || {
        current_streak: 0,
        longest_streak: 0,
        last_activity_date: null,
        streak_started_at: null,
        total_points_earned: 0,
        level: 1
      };
    } catch (error) {
      logger.error('Get user streak error:', error);
      throw error;
    }
  }

  /**
   * Check and unlock achievements for user
   */
  async checkAndUnlockAchievements(userId) {
    try {
      logger.info('Checking achievements for user', { userId });

      const { data, error } = await supabaseAdmin
        .rpc('check_and_unlock_achievements', {
          p_user_id: userId
        });

      if (error) throw new Error(`Failed to check achievements: ${error.message}`);

      if (data && data.length > 0) {
        logger.info('Achievements unlocked', {
          userId,
          count: data.length,
          achievements: data.map(a => a.achievement_name)
        });
      }

      return data || [];
    } catch (error) {
      logger.error('Check achievements error:', error);
    }
  }

  /**
   * Get user's unlocked achievements
   * @param {string} userId - User ID
   * @param {number} limit - Maximum number of results (default: 100)
   */
  async getUserAchievements(userId, limit = 100) {
    try {
      // Enforce maximum limit to prevent memory issues
      const safeLimit = Math.min(limit, 500);

      const { data, error } = await supabaseAdmin
        .from('user_achievements')
        .select('*, achievements(*)')
        .eq('user_id', userId)
        .order('unlocked_at', { ascending: false })
        .limit(safeLimit);

      if (error) throw new Error(`Failed to get user achievements: ${error.message}`);

      return data || [];
    } catch (error) {
      logger.error('Get user achievements error:', error);
      throw error;
    }
  }

  /**
   * Get leaderboard
   */
  async getLeaderboard(options = {}) {
    const { limit = 100, offset = 0 } = options;

    try {
      // Refresh leaderboard (you might want to do this on a schedule instead)
      try {
        await supabaseAdmin.rpc('refresh_leaderboard');
      } catch (refreshError) {
        logger.warn('Could not refresh leaderboard:', refreshError);
        // Continue with potentially stale data
      }

      const { data, error, count } = await supabaseAdmin
        .from('leaderboard')
        .select('*', { count: 'exact' })
        .range(offset, offset + limit - 1);

      if (error) throw new Error(`Failed to get leaderboard: ${error.message}`);

      return {
        leaderboard: data || [],
        total: count || 0
      };
    } catch (error) {
      logger.error('Get leaderboard error:', error);
      throw error;
    }
  }

  /**
   * Get user's rank on leaderboard
   */
  async getUserRank(userId) {
    try {
      const { data, error } = await supabaseAdmin
        .from('leaderboard')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (error && error.code !== 'PGRST116') {
        throw new Error(`Failed to get user rank: ${error.message}`);
      }

      return data || null;
    } catch (error) {
      logger.error('Get user rank error:', error);
      throw error;
    }
  }

  /**
   * Calculate user level based on points
   */
  calculateLevel(totalPoints) {
    // Simple level calculation: Level = sqrt(points / 100)
    // Level 1: 0-100 points
    // Level 2: 100-400 points
    // Level 3: 400-900 points
    // etc.
    return Math.max(1, Math.floor(Math.sqrt(totalPoints / 100)) + 1);
  }

  /**
   * Get points needed for next level
   */
  getPointsForNextLevel(currentLevel) {
    const nextLevel = currentLevel + 1;
    return Math.pow(nextLevel - 1, 2) * 100;
  }

  /**
   * Create a custom achievement (admin only)
   */
  async createAchievement(achievementData) {
    const {
      name,
      description,
      iconUrl,
      category,
      pointsReward = 0,
      requirementType,
      requirementValue
    } = achievementData;

    try {
      const { data, error } = await supabaseAdmin
        .from('achievements')
        .insert({
          name,
          description,
          icon_url: iconUrl,
          category,
          points_reward: pointsReward,
          requirement_type: requirementType,
          requirement_value: requirementValue,
          is_active: true
        })
        .select()
        .single();

      if (error) throw new Error(`Failed to create achievement: ${error.message}`);

      logger.info('Achievement created', { achievementId: data.id, name });
      return data;
    } catch (error) {
      logger.error('Create achievement error:', error);
      throw error;
    }
  }

  /**
   * Award daily login bonus
   */
  async awardDailyLoginBonus(userId, locale = 'en') {
    try {
      // Check if user already got daily bonus today
      const today = new Date().toISOString().split('T')[0];

      const { data: existingBonus } = await supabaseAdmin
        .from('user_points')
        .select('id')
        .eq('user_id', userId)
        .eq('transaction_type', 'daily_login')
        .gte('created_at', `${today}T00:00:00`)
        .limit(1)
        .single();

      if (existingBonus) {
        logger.info('User already received daily login bonus today', { userId });
        return null;
      }

      // Award daily bonus
      const result = await this.addPoints({
        userId,
        transactionType: 'daily_login',
        points: 10,
        description: locale === 'ar' ? 'مكافأة تسجيل الدخول اليومي' : 'Daily login bonus'
      });

      // Update streak
      await this.updateStreak(userId, locale);

      logger.info('Daily login bonus awarded', { userId });
      return result;
    } catch (error) {
      logger.error('Award daily login bonus error:', error);
      throw error;
    }
  }

  /**
   * Get user's gamification summary
   */
  async getUserGamificationSummary(userId) {
    try {
      const [balance, streak, achievements, rank] = await Promise.all([
        this.getUserBalance(userId),
        this.getUserStreak(userId),
        this.getUserAchievements(userId),
        this.getUserRank(userId)
      ]);

      const nextLevelPoints = this.getPointsForNextLevel(balance.level);
      const currentLevelPoints = balance.level > 1 ? Math.pow(balance.level - 2, 2) * 100 : 0;
      const progressToNextLevel = balance.total_points_earned - currentLevelPoints;
      const pointsNeededForNext = nextLevelPoints - balance.total_points_earned;

      return {
        points: {
          total: balance.total_points_earned,
          level: balance.level,
          nextLevelPoints,
          progressToNextLevel,
          pointsNeededForNext
        },
        streak: {
          current: streak.current_streak,
          longest: streak.longest_streak,
          lastActivityDate: streak.last_activity_date,
          streakStartedAt: streak.streak_started_at
        },
        achievements: {
          unlocked: achievements.length,
          recent: achievements.slice(0, 5)
        },
        leaderboard: rank ? {
          rank: rank.rank,
          totalUsers: rank.total || 0
        } : null
      };
    } catch (error) {
      logger.error('Get user gamification summary error:', error);
      throw error;
    }
  }

  // ==========================================
  // BADGES SYSTEM
  // ==========================================

  /**
   * Get all available badges
   */
  async getBadges(options = {}) {
    const { category, tier, isActive = true } = options;

    try {
      let query = supabaseAdmin
        .from('badges')
        .select('*')
        .eq('is_active', isActive);

      if (category) {
        query = query.eq('category', category);
      }

      if (tier) {
        query = query.eq('tier', tier);
      }

      query = query.order('sort_order', { ascending: true });

      const { data, error } = await query;

      if (error) throw new Error(`Failed to get badges: ${error.message}`);

      return data || [];
    } catch (error) {
      logger.error('Get badges error:', error);
      throw error;
    }
  }

  /**
   * Get user's badge progress (earned and in-progress)
   */
  async getUserBadges(userId) {
    try {
      // Get all badges with user progress
      const { data: badges, error: badgesError } = await supabaseAdmin
        .from('badges')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (badgesError) throw new Error(`Failed to get badges: ${badgesError.message}`);

      // Get user's badge progress
      const { data: userBadges, error: userBadgesError } = await supabaseAdmin
        .from('user_badges')
        .select('*')
        .eq('user_id', userId);

      if (userBadgesError) throw new Error(`Failed to get user badges: ${userBadgesError.message}`);

      const userBadgeMap = new Map(userBadges?.map(ub => [ub.badge_id, ub]) || []);

      const earned = [];
      const inProgress = [];

      for (const badge of badges || []) {
        const userBadge = userBadgeMap.get(badge.id);
        const progress = userBadge?.progress || 0;
        const progressPercentage = Math.min(100, Math.round((progress / badge.requirement_value) * 100));

        const badgeInfo = {
          id: badge.id,
          name: badge.name,
          description: badge.description,
          iconName: badge.icon_name,
          iconColor: badge.icon_color,
          category: badge.category,
          tier: badge.tier,
          requirementType: badge.requirement_type,
          requirementValue: badge.requirement_value,
          pointsReward: badge.points_reward,
          progress,
          progressPercentage,
          isEarned: userBadge?.is_earned || false,
          earnedAt: userBadge?.earned_at || null
        };

        if (userBadge?.is_earned) {
          earned.push(badgeInfo);
        } else {
          inProgress.push(badgeInfo);
        }
      }

      // Sort earned by date (most recent first)
      earned.sort((a, b) => new Date(b.earnedAt) - new Date(a.earnedAt));

      return {
        earned,
        inProgress,
        earnedCount: earned.length,
        inProgressCount: inProgress.length
      };
    } catch (error) {
      logger.error('Get user badges error:', error);
      throw error;
    }
  }

  /**
   * Update badge progress for a user
   */
  async updateBadgeProgress(userId, requirementType, newValue) {
    try {
      logger.info('Updating badge progress', { userId, requirementType, newValue });

      const { data, error } = await supabaseAdmin
        .rpc('update_badge_progress', {
          p_user_id: userId,
          p_requirement_type: requirementType,
          p_new_value: newValue
        });

      if (error) {
        // If function doesn't exist, do it manually
        if (error.message.includes('does not exist')) {
          logger.warn('update_badge_progress function not found, using fallback');
          return await this.updateBadgeProgressFallback(userId, requirementType, newValue);
        }
        throw new Error(`Failed to update badge progress: ${error.message}`);
      }

      return data || [];
    } catch (error) {
      logger.error('Update badge progress error:', error);
      throw error;
    }
  }

  /**
   * Fallback method for updating badge progress
   */
  async updateBadgeProgressFallback(userId, requirementType, newValue) {
    try {
      // Get badges of this type
      const { data: badges } = await supabaseAdmin
        .from('badges')
        .select('*')
        .eq('requirement_type', requirementType)
        .eq('is_active', true);

      const results = [];

      for (const badge of badges || []) {
        const isEarned = newValue >= badge.requirement_value;

        const { data: existing } = await supabaseAdmin
          .from('user_badges')
          .select('*')
          .eq('user_id', userId)
          .eq('badge_id', badge.id)
          .single();

        const wasAlreadyEarned = existing?.is_earned || false;
        const isNewlyEarned = isEarned && !wasAlreadyEarned;

        // Upsert the badge progress
        await supabaseAdmin
          .from('user_badges')
          .upsert({
            user_id: userId,
            badge_id: badge.id,
            progress: newValue,
            is_earned: isEarned || wasAlreadyEarned,
            earned_at: isNewlyEarned ? new Date().toISOString() : existing?.earned_at
          }, { onConflict: 'user_id,badge_id' });

        // Award points if newly earned
        if (isNewlyEarned && badge.points_reward > 0) {
          await this.addPoints({
            userId,
            transactionType: 'achievement_unlocked',
            points: badge.points_reward,
            referenceType: 'badge',
            referenceId: badge.id,
            description: `Earned badge: ${badge.name}`,
            metadata: { badge_name: badge.name, tier: badge.tier }
          });
        }

        results.push({
          badge_id: badge.id,
          badge_name: badge.name,
          is_newly_earned: isNewlyEarned,
          points_awarded: isNewlyEarned ? badge.points_reward : 0
        });
      }

      return results;
    } catch (error) {
      logger.error('Update badge progress fallback error:', error);
      throw error;
    }
  }

  // ==========================================
  // ENHANCED STREAK SYSTEM
  // ==========================================

  /**
   * Get detailed streak information with milestones and weekly view
   */
  async getDetailedStreak(userId) {
    try {
      // Get basic streak info
      const streak = await this.getUserStreak(userId);

      // Get weekly activity
      const weeklyActivity = await this.getWeeklyActivity(userId);

      // Get streak milestones (badge progress)
      const milestones = await this.getStreakMilestones(userId, streak.current_streak);

      return {
        currentStreak: streak.current_streak,
        longestStreak: streak.longest_streak,
        totalStudyDays: streak.total_study_days || 0,
        lastActivityDate: streak.last_activity_date,
        streakStartedAt: streak.streak_started_at,
        weeklyActivity,
        milestones
      };
    } catch (error) {
      logger.error('Get detailed streak error:', error);
      throw error;
    }
  }

  /**
   * Get weekly activity for streak screen
   */
  async getWeeklyActivity(userId) {
    try {
      // Try to use database function first
      const { data, error } = await supabaseAdmin
        .rpc('get_weekly_activity', { p_user_id: userId });

      if (!error && data) {
        return data.map(day => ({
          date: day.activity_date,
          dayName: day.day_name,
          hasActivity: day.has_activity,
          quizCompleted: day.quiz_completed,
          aiSummariesGenerated: day.ai_summaries_generated,
          pointsEarned: day.points_earned
        }));
      }

      // Fallback: calculate manually
      const today = new Date();
      const startOfWeek = new Date(today);
      startOfWeek.setDate(today.getDate() - today.getDay()); // Sunday

      const weekDays = [];
      for (let i = 0; i < 7; i++) {
        const date = new Date(startOfWeek);
        date.setDate(startOfWeek.getDate() + i);
        weekDays.push(date.toISOString().split('T')[0]);
      }

      const { data: activities } = await supabaseAdmin
        .from('daily_activity')
        .select('*')
        .eq('user_id', userId)
        .in('activity_date', weekDays);

      const activityMap = new Map(activities?.map(a => [a.activity_date, a]) || []);
      const dayNames = ['Sun', 'Sat', 'Fri', 'Thu', 'Wed', 'Tue', 'Mon'];

      return weekDays.map((date, index) => {
        const activity = activityMap.get(date);
        return {
          date,
          dayName: dayNames[index],
          hasActivity: !!activity,
          quizCompleted: activity?.quiz_completed || 0,
          aiSummariesGenerated: activity?.ai_summaries_generated || 0,
          pointsEarned: activity?.points_earned || 0
        };
      });
    } catch (error) {
      logger.error('Get weekly activity error:', error);
      throw error;
    }
  }

  /**
   * Get streak milestones (badge-based)
   */
  async getStreakMilestones(userId, currentStreak) {
    try {
      // Get streak badges
      const { data: streakBadges } = await supabaseAdmin
        .from('badges')
        .select('*')
        .eq('requirement_type', 'streak_days')
        .eq('is_active', true)
        .order('requirement_value', { ascending: true });

      // Get user's earned streak badges
      const { data: userBadges } = await supabaseAdmin
        .from('user_badges')
        .select('badge_id, is_earned, earned_at')
        .eq('user_id', userId);

      const userBadgeMap = new Map(userBadges?.map(ub => [ub.badge_id, ub]) || []);

      return (streakBadges || []).map(badge => {
        const userBadge = userBadgeMap.get(badge.id);
        const isAchieved = userBadge?.is_earned || false;
        const daysLeft = isAchieved ? 0 : Math.max(0, badge.requirement_value - currentStreak);

        return {
          id: badge.id,
          name: badge.name,
          tier: badge.tier,
          requiredDays: badge.requirement_value,
          isAchieved,
          earnedAt: userBadge?.earned_at || null,
          daysLeft,
          progress: Math.min(100, Math.round((currentStreak / badge.requirement_value) * 100))
        };
      });
    } catch (error) {
      logger.error('Get streak milestones error:', error);
      throw error;
    }
  }

  /**
   * Record daily activity (for streak tracking)
   */
  async recordDailyActivity(userId, activityType, count = 1, points = 0) {
    try {
      const today = new Date().toISOString().split('T')[0];

      // Try to use database function
      const { error } = await supabaseAdmin
        .rpc('record_daily_activity', {
          p_user_id: userId,
          p_activity_type: activityType,
          p_count: count,
          p_points: points
        });

      if (error && error.message.includes('does not exist')) {
        // Fallback: manual insert/update
        await supabaseAdmin
          .from('daily_activity')
          .upsert({
            user_id: userId,
            activity_date: today
          }, { onConflict: 'user_id,activity_date' });

        const updateData = {};
        if (activityType === 'quiz') updateData.quiz_completed = count;
        else if (activityType === 'ai_summary') updateData.ai_summaries_generated = count;
        else if (activityType === 'material') updateData.materials_uploaded = count;

        if (Object.keys(updateData).length > 0) {
          await supabaseAdmin
            .from('daily_activity')
            .update(updateData)
            .eq('user_id', userId)
            .eq('activity_date', today);
        }
      }

      // Update streak
      await this.updateStreak(userId);

      logger.info('Daily activity recorded', { userId, activityType, count });
    } catch (error) {
      logger.error('Record daily activity error:', error);
      // Don't throw - this is supplementary functionality
    }
  }

  // ==========================================
  // ENHANCED LEVEL & POINTS SYSTEM
  // ==========================================

  /**
   * Get detailed level and points information
   */
  async getLevelAndPointsDetails(userId) {
    try {
      const [balance, pointsBreakdown, recentActivity] = await Promise.all([
        this.getUserBalance(userId),
        this.getPointsBreakdown(userId),
        this.getRecentActivity(userId)
      ]);

      const currentLevel = balance.level || 1;
      const totalPoints = balance.total_points_earned || 0;

      // Calculate level progress
      const currentLevelMinPoints = this.getPointsForLevel(currentLevel);
      const nextLevelMinPoints = this.getPointsForLevel(currentLevel + 1);
      const pointsInCurrentLevel = totalPoints - currentLevelMinPoints;
      const pointsNeededForLevel = nextLevelMinPoints - currentLevelMinPoints;
      const pointsToNextLevel = nextLevelMinPoints - totalPoints;
      const levelProgress = Math.round((pointsInCurrentLevel / pointsNeededForLevel) * 100);

      // How to earn points info
      const howToEarnPoints = [
        { action: 'Complete a quiz', points: '50-100', icon: 'quiz' },
        { action: 'Perfect score bonus', points: '50+', icon: 'star' },
        { action: 'Speed completion bonus', points: '30+', icon: 'speed' },
        { action: 'Generate AI summary', points: '20+', icon: 'ai' },
        { action: 'Daily login', points: '10', icon: 'login' },
        { action: 'Streak bonus', points: '20-200', icon: 'streak' }
      ];

      return {
        totalPoints,
        level: currentLevel,
        pointsToNextLevel,
        levelProgress,
        nextLevel: currentLevel + 1,
        pointsBreakdown,
        recentActivity,
        howToEarnPoints
      };
    } catch (error) {
      logger.error('Get level and points details error:', error);
      throw error;
    }
  }

  /**
   * Get points for a specific level
   */
  getPointsForLevel(level) {
    if (level <= 1) return 0;
    // Level 2: 100, Level 3: 400, Level 4: 900, etc.
    return Math.pow(level - 1, 2) * 100;
  }

  /**
   * Get points breakdown by category
   */
  async getPointsBreakdown(userId) {
    try {
      // Try database function first
      const { data, error } = await supabaseAdmin
        .rpc('get_points_breakdown', { p_user_id: userId });

      if (!error && data) {
        return data.map(item => ({
          category: item.point_category,
          points: parseInt(item.point_total) || 0
        }));
      }

      // Fallback: calculate manually
      const { data: transactions } = await supabaseAdmin
        .from('user_points')
        .select('transaction_type, reference_type, points')
        .eq('user_id', userId)
        .gt('points', 0);

      const breakdown = {};

      for (const tx of transactions || []) {
        let category = 'other';
        if (tx.transaction_type === 'quiz_completed') category = 'quizzes';
        else if (tx.transaction_type === 'streak_bonus') category = 'study_streak';
        else if (tx.transaction_type === 'daily_login' || tx.transaction_type === 'achievement_unlocked') category = 'bonuses';
        else if (tx.reference_type === 'ai_summary') category = 'ai_summaries';

        breakdown[category] = (breakdown[category] || 0) + tx.points;
      }

      return Object.entries(breakdown).map(([category, points]) => ({
        category,
        points
      })).sort((a, b) => b.points - a.points);
    } catch (error) {
      logger.error('Get points breakdown error:', error);
      return [];
    }
  }

  /**
   * Get recent activity for points/level screen
   */
  async getRecentActivity(userId, limit = 10, locale = 'en') {
    try {
      const { data, error } = await supabaseAdmin
        .from('user_points')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw new Error(`Failed to get recent activity: ${error.message}`);

      return (data || []).map(tx => ({
        id: tx.id,
        type: tx.transaction_type,
        points: tx.points,
        description: tx.description || this.getActivityDescription(tx, locale),
        icon: this.getActivityIcon(tx.transaction_type),
        createdAt: tx.created_at,
        timeAgo: this.getTimeAgo(tx.created_at)
      }));
    } catch (error) {
      logger.error('Get recent activity error:', error);
      return [];
    }
  }

  /**
   * Get human-readable activity description
   */
  getActivityDescription(transaction, locale = 'en') {
    const descriptions = {
      'quiz_completed': locale === 'ar' ? 'اكتمل الاختبار' : 'Completed Quiz',
      'daily_login': locale === 'ar' ? 'مكافأة تسجيل الدخول اليومي' : 'Daily Login Bonus',
      'streak_bonus': locale === 'ar' ? 'مكافأة السلسلة' : 'Streak Bonus',
      'task_completed': locale === 'ar' ? 'اكتملت المهمة' : 'Task Completed',
      'course_completed': locale === 'ar' ? 'اكتمل الدورة' : 'Course Completed',
      'achievement_unlocked': locale === 'ar' ? 'تم فتح الإنجاز' : 'Achievement Unlocked',
      'referral_bonus': locale === 'ar' ? 'مكافأة الإحالة' : 'Referral Bonus',
      'manual_adjustment': locale === 'ar' ? 'تعديل النقاط' : 'Points Adjustment'
    };
    return descriptions[transaction.transaction_type] || (locale === 'ar' ? 'نشاط' : 'Activity');
  }

  /**
   * Get icon for activity type
   */
  getActivityIcon(transactionType) {
    const icons = {
      'quiz_completed': 'quiz',
      'daily_login': 'login',
      'streak_bonus': 'flame',
      'task_completed': 'task',
      'course_completed': 'course',
      'achievement_unlocked': 'trophy',
      'referral_bonus': 'referral',
      'manual_adjustment': 'admin'
    };
    return icons[transactionType] || 'activity';
  }

  /**
   * Get time ago string
   */
  getTimeAgo(dateString) {
    const now = new Date();
    const date = new Date(dateString);
    const seconds = Math.floor((now - date) / 1000);

    if (seconds < 60) return 'Just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)} minutes ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
    if (seconds < 172800) return 'Yesterday';
    return `${Math.floor(seconds / 86400)} days ago`;
  }
}

module.exports = new GamificationService();
