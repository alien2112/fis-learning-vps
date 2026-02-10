const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');

class GamificationLocalizationService {
  /**
   * Get localized achievements
   * @param {string} language - Language code ('en' or 'ar') from query parameter
   * @param {Object} options - Query options
   * @returns {Promise<Array>} Localized achievements
   */
  async getLocalizedAchievements(language = 'en', options = {}) {
    try {
      const { isActive = true, category = null, limit = 50 } = options;
      const safeLimit = Math.min(limit, 100);
      
      let query = supabaseAdmin
        .from('achievements')
        .select('*')
        .eq('is_active', isActive);

      if (category) {
        query = query.eq('category', category);
      }

      query = query.order('requirement_value', { ascending: true }).limit(safeLimit);

      const { data, error } = await query;

      if (error) throw new Error(`Failed to get achievements: ${error.message}`);

      // Return only the requested language
      return (data || []).map(achievement => ({
        ...achievement,
        name: language === 'ar' && achievement.name_ar ? achievement.name_ar : achievement.name,
        description: language === 'ar' && achievement.description_ar ? achievement.description_ar : achievement.description
      }));
    } catch (error) {
      logger.error('Get localized achievements error:', error);
      throw error;
    }
  }

  /**
   * Get localized badges
   * @param {string} language - Language code ('en' or 'ar') from query parameter
   * @param {Object} options - Query options
   * @returns {Promise<Array>} Localized badges
   */
  async getLocalizedBadges(language = 'en', options = {}) {
    try {
      const { category = null, tier = null, isActive = true, limit = 50 } = options;
      const safeLimit = Math.min(limit, 100);
      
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

      query = query.order('sort_order', { ascending: true }).limit(safeLimit);

      const { data, error } = await query;

      if (error) throw new Error(`Failed to get badges: ${error.message}`);

      // Return only the requested language
      return (data || []).map(badge => ({
        ...badge,
        name: language === 'ar' && badge.name_ar ? badge.name_ar : badge.name,
        description: language === 'ar' && badge.description_ar ? badge.description_ar : badge.description
      }));
    } catch (error) {
      logger.error('Get localized badges error:', error);
      throw error;
    }
  }

  /**
   * Get localized user achievements with achievement details
   * @param {string} userId - User ID
   * @param {string} language - Language code ('en' or 'ar') from query parameter
   * @param {number} limit - Maximum results
   * @returns {Promise<Array>} Localized user achievements
   */
  async getLocalizedUserAchievements(userId, language = 'en', limit = 100) {
    try {
      const safeLimit = Math.min(limit, 500);

      const { data, error } = await supabaseAdmin
        .from('user_achievements')
        .select('*, achievements(*)')
        .eq('user_id', userId)
        .order('unlocked_at', { ascending: false })
        .limit(safeLimit);

      if (error) throw new Error(`Failed to get user achievements: ${error.message}`);

      // Return only the requested language
      return (data || []).map(userAchievement => ({
        ...userAchievement,
        achievement: {
          ...userAchievement.achievements,
          name: language === 'ar' && userAchievement.achievements.name_ar 
            ? userAchievement.achievements.name_ar 
            : userAchievement.achievements.name,
          description: language === 'ar' && userAchievement.achievements.description_ar 
            ? userAchievement.achievements.description_ar 
            : userAchievement.achievements.description
        }
      }));
    } catch (error) {
      logger.error('Get localized user achievements error:', error);
      throw error;
    }
  }

  /**
   * Get localized user badges with badge details
   * @param {string} userId - User ID
   * @param {string} language - Language code ('en' or 'ar') from query parameter
   * @param {Object} options - Query options
   * @returns {Promise<Array>} Localized user badges
   */
  async getLocalizedUserBadges(userId, language = 'en', options = {}) {
    try {
      const { category = null, earnedOnly = false, limit = 50 } = options;
      const safeLimit = Math.min(limit, 100);
      
      let query = supabaseAdmin
        .from('user_badges')
        .select('*, badges(*)')
        .eq('user_id', userId);

      if (category) {
        query = query.eq('badges.category', category);
      }
      
      if (earnedOnly) {
        query = query.eq('is_earned', true);
      }

      query = query.order('earned_at', { ascending: false, nullsLast: true }).limit(safeLimit);

      const { data, error } = await query;

      if (error) throw new Error(`Failed to get user badges: ${error.message}`);

      // Return only the requested language
      return (data || []).map(userBadge => ({
        ...userBadge,
        badge: {
          ...userBadge.badges,
          name: language === 'ar' && userBadge.badges.name_ar 
            ? userBadge.badges.name_ar 
            : userBadge.badges.name,
          description: language === 'ar' && userBadge.badges.description_ar 
            ? userBadge.badges.description_ar 
            : userBadge.badges.description
        }
      }));
    } catch (error) {
      logger.error('Get localized user badges error:', error);
      throw error;
    }
  }

  /**
   * Get localized notification template
   * @param {string} templateKey - Template key
   * @param {string} locale - Locale code ('en' or 'ar')
   * @returns {Promise<Object>} Localized template
   */
  async getLocalizedNotificationTemplate(templateKey, locale = 'en') {
    try {
      const { data, error } = await supabaseAdmin
        .from('notification_templates')
        .select('*')
        .eq('key', templateKey)
        .eq('is_active', true)
        .single();

      if (error) throw new Error(`Failed to get notification template: ${error.message}`);

      // Apply localization
      return {
        ...data,
        name: locale === 'ar' && data.name_ar ? data.name_ar : data.name,
        subject: locale === 'ar' && data.subject_ar ? data.subject_ar : data.subject,
        body: locale === 'ar' && data.body_ar ? data.body_ar : data.body
      };
    } catch (error) {
      logger.error('Get localized notification template error:', error);
      throw error;
    }
  }

  /**
   * Get localized level name (if levels table exists)
   * @param {number} level - Level number
   * @param {string} locale - Locale code ('en' or 'ar')
   * @returns {Promise<Object>} Localized level info
   */
  async getLocalizedLevel(level, locale = 'en') {
    try {
      // Check if levels table exists
      const { data, error } = await supabaseAdmin
        .from('levels')
        .select('*')
        .eq('level', level)
        .single();

      if (error) {
        // Fallback: generate level name
        return {
          level,
          name: locale === 'ar' ? `المستوى ${level}` : `Level ${level}`,
          description: locale === 'ar' 
            ? `لقد وصلت إلى المستوى ${level}` 
            : `You've reached level ${level}`
        };
      }

      // Apply localization
      return {
        ...data,
        name: locale === 'ar' && data.name_ar ? data.name_ar : data.name,
        description: locale === 'ar' && data.description_ar ? data.description_ar : data.description
      };
    } catch (error) {
      logger.error('Get localized level error:', error);
      // Fallback: generate level name
      return {
        level,
        name: locale === 'ar' ? `المستوى ${level}` : `Level ${level}`,
        description: locale === 'ar' 
          ? `لقد وصلت إلى المستوى ${level}` 
          : `You've reached level ${level}`
      };
    }
  }

  /**
   * Get localized achievement notification content
   * @param {Object} achievement - Achievement data
   * @param {string} locale - Locale code
   * @returns {Promise<Object>} Localized notification content
   */
  async getAchievementNotificationContent(achievement, locale = 'en') {
    try {
      const templateKey = 'achievement_unlocked';
      const template = await this.getLocalizedNotificationTemplate(templateKey, locale);
      
      // Replace placeholders
      const body = (template.body || '')
        .replace('{{achievement_name}}', locale === 'ar' && achievement.name_ar ? achievement.name_ar : achievement.name)
        .replace('{{achievement_description}}', locale === 'ar' && achievement.description_ar ? achievement.description_ar : achievement.description)
        .replace('{{points_reward}}', achievement.points_reward || 0);

      return {
        title: template.subject || (locale === 'ar' ? 'إنجاز جديد!' : 'New Achievement!'),
        body: body,
        data: {
          achievement_id: achievement.id,
          points: achievement.points_reward
        }
      };
    } catch (error) {
      logger.error('Get achievement notification content error:', error);
      // Fallback
      const achievementName = locale === 'ar' && achievement.name_ar ? achievement.name_ar : achievement.name;
      return {
        title: locale === 'ar' ? 'إنجاز جديد!' : 'New Achievement!',
        body: locale === 'ar' 
          ? `تهانينا! لقد حققت إنجازًا جديدً: ${achievementName}`
          : `Congratulations! You've unlocked a new achievement: ${achievementName}`,
        data: {
          achievement_id: achievement.id,
          points: achievement.points_reward
        }
      };
    }
  }

  /**
   * Get localized badge notification content
   * @param {Object} badge - Badge data
   * @param {string} locale - Locale code
   * @returns {Promise<Object>} Localized notification content
   */
  async getBadgeNotificationContent(badge, locale = 'en') {
    try {
      const templateKey = 'badge_earned';
      const template = await this.getLocalizedNotificationTemplate(templateKey, locale);
      
      // Replace placeholders
      const body = (template.body || '')
        .replace('{{badge_name}}', locale === 'ar' && badge.name_ar ? badge.name_ar : badge.name)
        .replace('{{badge_description}}', locale === 'ar' && badge.description_ar ? badge.description_ar : badge.description)
        .replace('{{points_reward}}', badge.points_reward || 0);

      return {
        title: template.subject || (locale === 'ar' ? 'شارة جديدة!' : 'New Badge!'),
        body: body,
        data: {
          badge_id: badge.id,
          points: badge.points_reward
        }
      };
    } catch (error) {
      logger.error('Get badge notification content error:', error);
      // Fallback
      const badgeName = locale === 'ar' && badge.name_ar ? badge.name_ar : badge.name;
      return {
        title: locale === 'ar' ? 'شارة جديدة!' : 'New Badge!',
        body: locale === 'ar' 
          ? `رائع! لقد حصلت على شارة جديدة: ${badgeName}`
          : `Awesome! You've earned a new badge: ${badgeName}`,
        data: {
          badge_id: badge.id,
          points: badge.points_reward
        }
      };
    }
  }
}

module.exports = new GamificationLocalizationService();
