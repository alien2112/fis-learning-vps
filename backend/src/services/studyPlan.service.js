const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const planScreenService = require('./planScreen.service');

class StudyPlanService {
  /**
   * Create a new study plan
   * @param {Object} planData - Plan data
   * @param {string} planData.userId - User ID
   * @param {string} planData.title - Plan title
   * @param {string} planData.description - Plan description
   * @param {string} planData.startDate - Start date (YYYY-MM-DD)
   * @param {string} planData.endDate - End date (YYYY-MM-DD)
   * @returns {Promise<Object>} - Created plan record
   */
  async createPlan(planData) {
    const { userId, title, description, startDate, endDate } = planData;

    try {
      logger.info('Creating study plan', { userId, title, startDate, endDate });

      // Validate date range
      const start = new Date(startDate);
      const end = new Date(endDate);

      if (end < start) {
        throw new Error('End date must be after or equal to start date');
      }

      const { data, error } = await supabaseAdmin
        .from('study_plans')
        .insert({
          user_id: userId,
          title,
          description,
          start_date: startDate,
          end_date: endDate,
          is_active: true
        })
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to create study plan: ${error.message}`);
      }

      logger.info('Study plan created successfully', { planId: data.id, userId });

      // Invalidate plan screen cache
      planScreenService.invalidateCache(userId).catch(err =>
        logger.warn('Failed to invalidate plan screen cache after plan creation', { error: err.message })
      );

      return data;
    } catch (error) {
      logger.error('Study plan creation error:', error);
      throw error;
    }
  }

  /**
   * Get all study plans for a user with pagination
   * @param {string} userId - User ID
   * @param {Object} options - Query options
   * @param {number} options.page - Page number (default: 1)
   * @param {number} options.limit - Items per page (default: 20)
   * @param {boolean} options.activeOnly - Filter active plans only (default: false)
   * @param {string} options.sortBy - Sort field (default: 'start_date')
   * @param {string} options.sortOrder - Sort order: 'asc' or 'desc' (default: 'desc')
   * @returns {Promise<Object>} - Plans with pagination info
   */
  async getUserPlans(userId, options = {}) {
    const {
      page = 1,
      limit = 20,
      activeOnly = false,
      sortBy = 'start_date',
      sortOrder = 'desc'
    } = options;

    try {
      const offset = (page - 1) * limit;

      logger.info('Fetching user study plans', { userId, page, limit, activeOnly });

      // Build query
      let countQuery = supabaseAdmin
        .from('study_plans')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId);

      let dataQuery = supabaseAdmin
        .from('study_plans')
        .select('*')
        .eq('user_id', userId);

      // Apply filters
      if (activeOnly) {
        countQuery = countQuery.eq('is_active', true);
        dataQuery = dataQuery.eq('is_active', true);
      }

      // Get total count
      const { count, error: countError } = await countQuery;

      if (countError) {
        throw new Error(`Failed to count study plans: ${countError.message}`);
      }

      // Get paginated plans
      const { data, error } = await dataQuery
        .order(sortBy, { ascending: sortOrder === 'asc' })
        .range(offset, offset + limit - 1);

      if (error) {
        throw new Error(`Failed to fetch study plans: ${error.message}`);
      }

      const totalPages = Math.ceil(count / limit);

      return {
        plans: data,
        pagination: {
          page,
          limit,
          total: count,
          totalPages,
          hasMore: page < totalPages
        }
      };
    } catch (error) {
      logger.error('Error fetching user study plans:', error);
      throw error;
    }
  }

  /**
   * Get a single study plan by ID
   * @param {string} planId - Plan ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - Plan record
   */
  async getPlanById(planId, userId) {
    try {
      logger.info('Fetching study plan by ID', { planId, userId });

      const { data, error } = await supabaseAdmin
        .from('study_plans')
        .select('*')
        .eq('id', planId)
        .eq('user_id', userId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          throw new Error('Study plan not found or you do not have permission to access it');
        }
        throw new Error(`Failed to fetch study plan: ${error.message}`);
      }

      return data;
    } catch (error) {
      logger.error('Error fetching study plan:', error);
      throw error;
    }
  }

  /**
   * Update study plan
   * @param {string} planId - Plan ID
   * @param {string} userId - User ID (for ownership verification)
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object>} - Updated plan record
   */
  async updatePlan(planId, userId, updates) {
    try {
      logger.info('Updating study plan', { planId, userId, updates });

      // Verify ownership first
      const existingPlan = await this.getPlanById(planId, userId);

      // Only allow updating specific fields
      const allowedUpdates = {};
      if (updates.title !== undefined) allowedUpdates.title = updates.title;
      if (updates.description !== undefined) allowedUpdates.description = updates.description;
      if (updates.start_date !== undefined) allowedUpdates.start_date = updates.start_date;
      if (updates.end_date !== undefined) allowedUpdates.end_date = updates.end_date;
      if (updates.is_active !== undefined) allowedUpdates.is_active = updates.is_active;

      if (Object.keys(allowedUpdates).length === 0) {
        throw new Error('No valid fields to update');
      }

      // Validate date range if dates are being updated
      const startDate = allowedUpdates.start_date || existingPlan.start_date;
      const endDate = allowedUpdates.end_date || existingPlan.end_date;

      if (new Date(endDate) < new Date(startDate)) {
        throw new Error('End date must be after or equal to start date');
      }

      const { data, error } = await supabaseAdmin
        .from('study_plans')
        .update(allowedUpdates)
        .eq('id', planId)
        .eq('user_id', userId)
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to update study plan: ${error.message}`);
      }

      logger.info('Study plan updated successfully', { planId });

      // Invalidate plan screen cache (active status may have changed)
      planScreenService.invalidateCache(userId).catch(err =>
        logger.warn('Failed to invalidate plan screen cache after plan update', { error: err.message })
      );

      return data;
    } catch (error) {
      logger.error('Error updating study plan:', error);
      throw error;
    }
  }

  /**
   * Delete a study plan
   * @param {string} planId - Plan ID
   * @param {string} userId - User ID (for ownership verification)
   * @returns {Promise<Object>} - Success message
   */
  async deletePlan(planId, userId) {
    try {
      logger.info('Deleting study plan', { planId, userId });

      // Verify ownership first
      await this.getPlanById(planId, userId);

      // Delete from database (cascade will handle related tasks if plan_id is set)
      const { error } = await supabaseAdmin
        .from('study_plans')
        .delete()
        .eq('id', planId)
        .eq('user_id', userId);

      if (error) {
        throw new Error(`Failed to delete study plan: ${error.message}`);
      }

      logger.info('Study plan deleted successfully', { planId });

      // Invalidate plan screen cache
      planScreenService.invalidateCache(userId).catch(err =>
        logger.warn('Failed to invalidate plan screen cache after plan deletion', { error: err.message })
      );

      return {
        message: 'Study plan deleted successfully',
        id: planId
      };
    } catch (error) {
      logger.error('Error deleting study plan:', error);
      throw error;
    }
  }

  /**
   * Get active study plan for current date
   * @param {string} userId - User ID
   * @returns {Promise<Object|null>} - Active plan or null
   */
  async getActivePlan(userId) {
    try {
      logger.info('Fetching active study plan', { userId });

      const today = new Date().toISOString().split('T')[0];

      const { data, error } = await supabaseAdmin
        .from('study_plans')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true)
        .lte('start_date', today)
        .gte('end_date', today)
        .order('start_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        logger.error('Supabase error in getActivePlan:', error);
        throw new Error(`Failed to fetch active study plan: ${error.message || JSON.stringify(error)}`);
      }

      return data;
    } catch (error) {
      logger.error('Error fetching active study plan:', error);
      throw error;
    }
  }

  /**
   * Get study plan statistics
   * @param {string} userId - User ID
   * @returns {Promise<Object>} - Plan statistics
   */
  async getPlanStats(userId) {
    try {
      logger.info('Fetching study plan stats', { userId });

      const { data, error } = await supabaseAdmin
        .from('study_plans')
        .select('is_active, start_date, end_date')
        .eq('user_id', userId);

      if (error) {
        throw new Error(`Failed to fetch study plan stats: ${error.message}`);
      }

      const totalPlans = data.length;
      const activePlans = data.filter(p => p.is_active).length;
      const completedPlans = data.filter(p => !p.is_active).length;

      const today = new Date().toISOString().split('T')[0];
      const currentPlans = data.filter(p =>
        p.is_active &&
        p.start_date <= today &&
        p.end_date >= today
      ).length;

      return {
        totalPlans,
        activePlans,
        completedPlans,
        currentPlans
      };
    } catch (error) {
      logger.error('Error fetching study plan stats:', error);
      throw error;
    }
  }
}

module.exports = new StudyPlanService();
