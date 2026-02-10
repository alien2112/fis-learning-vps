const studyPlanService = require('../services/studyPlan.service');
const { validationResult } = require('express-validator');

class StudyPlanController {
  /**
   * POST /study-plans
   * Create a new study plan
   */
  async createPlan(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { title, description, startDate, endDate } = req.body;
      const userId = req.user.id;

      const plan = await studyPlanService.createPlan({
        userId,
        title,
        description,
        startDate,
        endDate
      });

      res.status(201).json({
        message: 'Study plan created successfully',
        plan
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /study-plans
   * Get all study plans for the authenticated user
   */
  async getUserPlans(req, res, next) {
    try {
      const userId = req.user.id;
      const { page, limit, activeOnly, sortBy, sortOrder } = req.query;

      const result = await studyPlanService.getUserPlans(userId, {
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 20,
        activeOnly: activeOnly === 'true',
        sortBy: sortBy || 'start_date',
        sortOrder: sortOrder || 'desc'
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /study-plans/:id
   * Get a single study plan by ID
   */
  async getPlanById(req, res, next) {
    try {
      const userId = req.user.id;
      const planId = req.params.id;

      const plan = await studyPlanService.getPlanById(planId, userId);

      res.json({ plan });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /study-plans/:id
   * Update a study plan
   */
  async updatePlan(req, res, next) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const userId = req.user.id;
      const planId = req.params.id;
      const updates = req.body;

      const plan = await studyPlanService.updatePlan(planId, userId, updates);

      res.json({
        message: 'Study plan updated successfully',
        plan
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /study-plans/:id
   * Delete a study plan
   */
  async deletePlan(req, res, next) {
    try {
      const userId = req.user.id;
      const planId = req.params.id;

      const result = await studyPlanService.deletePlan(planId, userId);

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /study-plans/active
   * Get active study plan for current date
   */
  async getActivePlan(req, res, next) {
    try {
      const userId = req.user.id;

      const plan = await studyPlanService.getActivePlan(userId);

      if (!plan) {
        return res.json({
          message: 'No active study plan found',
          plan: null
        });
      }

      res.json({ plan });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /study-plans/stats
   * Get study plan statistics
   */
  async getPlanStats(req, res, next) {
    try {
      const userId = req.user.id;

      const stats = await studyPlanService.getPlanStats(userId);

      res.json({ stats });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new StudyPlanController();
