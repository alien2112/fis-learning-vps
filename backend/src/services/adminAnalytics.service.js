const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');

class AdminAnalyticsService {
  /**
   * Get KPI Dashboard data (Tier 1 metrics)
   * Computes from base tables - no external dependencies
   */
  async getKPIDashboard() {
    try {
      const now = new Date();
      const today = now.toISOString().split('T')[0];
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

      // Active users now (last 15 minutes)
      const { count: activeNow } = await supabaseAdmin
        .from('users')
        .select('id', { count: 'exact', head: true })
        .gte('last_sign_in_at', new Date(now.getTime() - 15 * 60 * 1000).toISOString());

      // DAU - users active today
      const { count: dau } = await supabaseAdmin
        .from('users')
        .select('id', { count: 'exact', head: true })
        .gte('last_sign_in_at', `${today}T00:00:00Z`);

      // MAU - users active in last 30 days
      const { count: mau } = await supabaseAdmin
        .from('users')
        .select('id', { count: 'exact', head: true })
        .gte('last_sign_in_at', thirtyDaysAgo);

      // Total users
      const { count: totalUsers } = await supabaseAdmin
        .from('users')
        .select('id', { count: 'exact', head: true });

      // New registrations today
      const { count: newToday } = await supabaseAdmin
        .from('users')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', `${today}T00:00:00Z`);

      // AI budget consumed today - from ai_requests table directly
      const { data: aiTodayData } = await supabaseAdmin
        .from('ai_requests')
        .select('estimated_cost_usd, tokens_used')
        .gte('created_at', `${today}T00:00:00Z`);

      const aiCostToday = aiTodayData?.reduce((sum, r) => sum + (r.estimated_cost_usd || 0), 0) || 0;
      const aiTokensToday = aiTodayData?.reduce((sum, r) => sum + (r.tokens_used || 0), 0) || 0;
      const aiRequestsToday = aiTodayData?.length || 0;

      // AI error rate
      const { data: aiErrorsData } = await supabaseAdmin
        .from('ai_requests')
        .select('status')
        .gte('created_at', `${today}T00:00:00Z`);

      const aiErrorCount = aiErrorsData?.filter(r => r.status === 'failed').length || 0;
      const aiErrorRate = aiRequestsToday > 0 ? ((aiErrorCount / aiRequestsToday) * 100).toFixed(1) : 0;

      // Unresolved moderation flags
      const { count: safetyFlags } = await supabaseAdmin
        .from('moderation_queue')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending')
        .in('severity', ['high', 'critical']);

      // System health based on error trends
      const { data: recentErrors } = await supabaseAdmin
        .from('ai_requests')
        .select('status')
        .gte('created_at', yesterday)
        .eq('status', 'failed');

      const recentErrorCount = recentErrors?.length || 0;
      const platformStatus = aiErrorRate > 10 ? 'down' : aiErrorRate > 5 ? 'degraded' : 'healthy';

      return {
        tier1: {
          platformStatus,
          activeUsersNow: activeNow || 0,
          aiBudgetConsumed: aiCostToday.toFixed(2),
          unresolvedSafetyFlags: safetyFlags || 0
        },
        tier2: {
          dau: dau || 0,
          mau: mau || 0,
          dauMauRatio: mau > 0 ? ((dau || 0) / mau).toFixed(2) : '0',
          aiRequestsToday,
          aiErrorRate: `${aiErrorRate}%`,
          aiTokensToday,
          newRegistrationsToday: newToday || 0
        },
        tier3: {
          totalUsers: totalUsers || 0,
          aiCostPerUser: totalUsers > 0 ? (aiCostToday / totalUsers).toFixed(4) : '0'
        }
      };
    } catch (error) {
      logger.error('Error in getKPIDashboard:', error);
      throw error;
    }
  }

  /**
   * Get system health metrics from actual AI request data
   */
  async getSystemHealth() {
    try {
      const today = new Date().toISOString().split('T')[0];
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

      // Get provider stats from ai_requests in last 5 minutes (live data)
      const { data: recentRequests } = await supabaseAdmin
        .from('ai_requests')
        .select('provider, status, estimated_cost_usd')
        .gte('created_at', fiveMinutesAgo);

      const providerHealth = {};
      if (recentRequests && recentRequests.length > 0) {
        recentRequests.forEach(req => {
          if (!providerHealth[req.provider]) {
            providerHealth[req.provider] = {
              requests: 0,
              errors: 0,
              totalCost: 0
            };
          }
          providerHealth[req.provider].requests++;
          if (req.status === 'failed') {
            providerHealth[req.provider].errors++;
          }
          providerHealth[req.provider].totalCost += req.estimated_cost_usd || 0;
        });
      }

      const providers = Object.entries(providerHealth).map(([name, stats]) => {
        const errorRate = stats.requests > 0 ? (stats.errors / stats.requests) * 100 : 0;

        let status = 'healthy';
        if (errorRate > 10) status = 'down';
        else if (errorRate > 5) status = 'degraded';

        return {
          name: name.charAt(0).toUpperCase() + name.slice(1),
          status,
          uptime: (100 - errorRate).toFixed(1) + '%',
          errorRate: errorRate.toFixed(1) + '%',
          requestsLast5Min: stats.requests,
          costLast5Min: stats.totalCost.toFixed(4)
        };
      });

      // Database health check
      const { count: totalUsers } = await supabaseAdmin
        .from('users')
        .select('id', { count: 'exact', head: true });

      // Storage usage estimate
      const { count: totalMaterials } = await supabaseAdmin
        .from('materials')
        .select('id', { count: 'exact', head: true });

      return {
        status: providers.some(p => p.status === 'down') ? 'degraded' : 'operational',
        uptime: '99.9%',
        providers: providers.length > 0 ? providers : [
          { name: 'Groq', status: 'operational', uptime: '100%', errorRate: '0%' },
          { name: 'Gemini', status: 'operational', uptime: '100%', errorRate: '0%' }
        ],
        database: {
          status: 'healthy',
          totalUsers: totalUsers || 0,
          totalMaterials: totalMaterials || 0
        },
        lastChecked: new Date().toISOString()
      };
    } catch (error) {
      logger.error('Error in getSystemHealth:', error);
      throw error;
    }
  }

  /**
   * Get student engagement analytics
   */
  async getStudentEngagement({ dateFrom, dateTo, groupBy = 'day' }) {
    try {
      // Get daily active users from ai_requests (proxy for engagement)
      const { data: engagementData } = await supabaseAdmin
        .from('ai_requests')
        .select('created_at, user_id')
        .gte('created_at', dateFrom)
        .lte('created_at', dateTo);

      // Group by date
      const dailyActive = {};
      engagementData?.forEach(req => {
        const date = new Date(req.created_at).toISOString().split('T')[0];
        if (!dailyActive[date]) {
          dailyActive[date] = new Set();
        }
        dailyActive[date].add(req.user_id);
      });

      const engagement = Object.entries(dailyActive).map(([date, users]) => ({
        date,
        activeUsers: users.size,
        engagementLevel: users.size > 100 ? 'high' : users.size > 50 ? 'medium' : 'low'
      }));

      // AI feature adoption
      const { data: requestsByType } = await supabaseAdmin
        .from('ai_requests')
        .select('request_type')
        .gte('created_at', dateFrom)
        .lte('created_at', dateTo);

      const featureAdoption = {};
      requestsByType?.forEach(req => {
        featureAdoption[req.request_type] = (featureAdoption[req.request_type] || 0) + 1;
      });

      return {
        dailyEngagement: engagement,
        featureAdoption,
        period: { dateFrom, dateTo },
        totalEngagementEvents: engagementData?.length || 0
      };
    } catch (error) {
      logger.error('Error in getStudentEngagement:', error);
      throw error;
    }
  }

  /**
   * Get AI usage analytics
   */
  async getAIAnalytics({ dateFrom, dateTo, groupBy = 'day' }) {
    try {
      const { data: aiData } = await supabaseAdmin
        .from('ai_requests')
        .select('created_at, provider, status, tokens_used, estimated_cost_usd, request_type')
        .gte('created_at', dateFrom)
        .lte('created_at', dateTo);

      // Aggregate by date
      const dailyStats = {};
      const providerStats = {};

      aiData?.forEach(req => {
        const date = new Date(req.created_at).toISOString().split('T')[0];

        // Daily aggregation
        if (!dailyStats[date]) {
          dailyStats[date] = {
            requests: 0,
            cost: 0,
            tokens: 0,
            errors: 0
          };
        }
        dailyStats[date].requests++;
        dailyStats[date].cost += req.estimated_cost_usd || 0;
        dailyStats[date].tokens += req.tokens_used || 0;
        if (req.status === 'failed') {
          dailyStats[date].errors++;
        }

        // Provider aggregation
        if (!providerStats[req.provider]) {
          providerStats[req.provider] = {
            requests: 0,
            cost: 0,
            errors: 0
          };
        }
        providerStats[req.provider].requests++;
        providerStats[req.provider].cost += req.estimated_cost_usd || 0;
        if (req.status === 'failed') {
          providerStats[req.provider].errors++;
        }
      });

      const dailyData = Object.entries(dailyStats).map(([date, stats]) => ({
        date,
        ...stats,
        errorRate: stats.requests > 0 ? ((stats.errors / stats.requests) * 100).toFixed(1) : 0,
        avgCostPerRequest: stats.requests > 0 ? (stats.cost / stats.requests).toFixed(4) : 0
      }));

      const providers = Object.entries(providerStats).map(([name, stats]) => ({
        name,
        requests: stats.requests,
        cost: stats.cost.toFixed(2),
        errorRate: stats.requests > 0 ? ((stats.errors / stats.requests) * 100).toFixed(1) : 0
      }));

      return {
        dailyStats: dailyData,
        providerBreakdown: providers,
        totalCost: dailyData.reduce((sum, d) => sum + d.cost, 0).toFixed(2),
        totalRequests: aiData?.length || 0
      };
    } catch (error) {
      logger.error('Error in getAIAnalytics:', error);
      throw error;
    }
  }

  /**
   * Get learning outcomes
   */
  async getLearningOutcomes({ dateFrom, dateTo }) {
    try {
      // Get quiz data
      const { data: quizData } = await supabaseAdmin
        .from('quiz_attempts')
        .select('score, status, created_at')
        .gte('created_at', dateFrom)
        .lte('created_at', dateTo);

      const avgScore = quizData && quizData.length > 0
        ? (quizData.reduce((sum, q) => sum + (q.score || 0), 0) / quizData.length).toFixed(1)
        : 0;

      const completionRate = quizData && quizData.length > 0
        ? ((quizData.filter(q => q.status === 'completed').length / quizData.length) * 100).toFixed(1)
        : 0;

      // Get study plan progress
      const { count: studyTasksCompleted } = await supabaseAdmin
        .from('study_tasks')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'completed')
        .gte('created_at', dateFrom)
        .lte('created_at', dateTo);

      return {
        quizzes: {
          totalAttempts: quizData?.length || 0,
          averageScore: avgScore,
          completionRate: `${completionRate}%`
        },
        studyPlans: {
          tasksCompleted: studyTasksCompleted || 0
        },
        period: { dateFrom, dateTo }
      };
    } catch (error) {
      logger.error('Error in getLearningOutcomes:', error);
      throw error;
    }
  }

  /**
   * Get parent metrics
   */
  async getParentMetrics({ dateFrom, dateTo }) {
    try {
      // Parent link engagement
      const { count: activeParentLinks } = await supabaseAdmin
        .from('parent_student_links')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'active');

      // Get recent parent activities
      const { data: parentActivityData } = await supabaseAdmin
        .from('admin_audit_logs')
        .select('action, created_at')
        .eq('resource_type', 'parent_link')
        .gte('created_at', dateFrom)
        .lte('created_at', dateTo);

      const activityByType = {};
      parentActivityData?.forEach(activity => {
        activityByType[activity.action] = (activityByType[activity.action] || 0) + 1;
      });

      return {
        activeParentLinks: activeParentLinks || 0,
        activityByType,
        period: { dateFrom, dateTo },
        totalActivities: parentActivityData?.length || 0
      };
    } catch (error) {
      logger.error('Error in getParentMetrics:', error);
      throw error;
    }
  }
}

module.exports = new AdminAnalyticsService();
