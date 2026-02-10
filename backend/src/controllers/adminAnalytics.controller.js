const { validationResult, body, param, query } = require('express-validator');
const adminAnalyticsService = require('../services/adminAnalytics.service');
const adminAuditService = require('../services/adminAudit.service');
const logger = require('../config/logger');

class AdminAnalyticsController {
  /**
   * Get KPI Dashboard
   */
  async getKPIDashboard(req, res, next) {
    try {
      const kpi = await adminAnalyticsService.getKPIDashboard();
      res.json({ success: true, data: kpi });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get system health
   */
  async getSystemHealth(req, res, next) {
    try {
      const health = await adminAnalyticsService.getSystemHealth();
      res.json({ success: true, data: health });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get student engagement analytics
   */
  async getStudentEngagement(req, res, next) {
    try {
      const { dateFrom, dateTo, groupBy } = req.query;

      const analytics = await adminAnalyticsService.getStudentEngagement({
        dateFrom: dateFrom || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        dateTo: dateTo || new Date().toISOString(),
        groupBy: groupBy || 'day'
      });

      res.json({ success: true, data: analytics });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get AI usage analytics
   */
  async getAIAnalytics(req, res, next) {
    try {
      const { dateFrom, dateTo, groupBy } = req.query;

      const analytics = await adminAnalyticsService.getAIAnalytics({
        dateFrom: dateFrom || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        dateTo: dateTo || new Date().toISOString(),
        groupBy: groupBy || 'day'
      });

      res.json({ success: true, data: analytics });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get learning outcomes
   */
  async getLearningOutcomes(req, res, next) {
    try {
      const { dateFrom, dateTo } = req.query;

      const outcomes = await adminAnalyticsService.getLearningOutcomes({
        dateFrom: dateFrom || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        dateTo: dateTo || new Date().toISOString()
      });

      res.json({ success: true, data: outcomes });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get parent metrics
   */
  async getParentMetrics(req, res, next) {
    try {
      const { dateFrom, dateTo } = req.query;

      const metrics = await adminAnalyticsService.getParentMetrics({
        dateFrom: dateFrom || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        dateTo: dateTo || new Date().toISOString()
      });

      res.json({ success: true, data: metrics });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get AI provider breakdown
   */
  async getAIProviders(req, res, next) {
    try {
      const { dateFrom, dateTo } = req.query;

      const analytics = await adminAnalyticsService.getAIAnalytics({
        dateFrom: dateFrom || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        dateTo: dateTo || new Date().toISOString()
      });

      res.json({ success: true, data: analytics.providerBreakdown || [] });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get AI cost analysis
   */
  async getAICosts(req, res, next) {
    try {
      const { dateFrom, dateTo } = req.query;
      const fromDate = dateFrom || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const toDate = dateTo || new Date().toISOString();

      const analytics = await adminAnalyticsService.getAIAnalytics({
        dateFrom: fromDate,
        dateTo: toDate
      });

      res.json({
        success: true,
        data: analytics.costAnalysis || []
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AdminAnalyticsController();
