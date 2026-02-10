const crypto = require('crypto');
const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const webhookService = require('../services/admin/webhook.service');

class ReportGeneratorWorker {
  constructor() {
    this.isRunning = false;
    this.currentJobs = new Map();
    this.maxConcurrentJobs = 3;
  }

  /**
   * Start the report generator worker
   */
  start() {
    if (this.isRunning) {
      logger.warn('Report generator worker is already running');
      return;
    }

    this.isRunning = true;
    logger.info('Report generator worker started');

    // Process scheduled reports every minute
    this.processInterval = setInterval(() => {
      this.processScheduledReports();
    }, 60 * 1000);

    // Process on-demand reports every 30 seconds
    this.ondemandInterval = setInterval(() => {
      this.processOnDemandReports();
    }, 30 * 1000);
  }

  /**
   * Stop the report generator worker
   */
  stop() {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;
    
    if (this.processInterval) {
      clearInterval(this.processInterval);
    }
    
    if (this.ondemandInterval) {
      clearInterval(this.ondemandInterval);
    }

    logger.info('Report generator worker stopped');
  }

  /**
   * Process scheduled reports that are due
   */
  async processScheduledReports() {
    try {
      const now = new Date().toISOString();

      // Get scheduled reports that are due and active
      const { data: reports, error } = await supabaseAdmin
        .from('scheduled_reports')
        .select('*')
        .eq('is_active', true)
        .lte('next_run_at', now)
        .order('next_run_at', { ascending: true });

      if (error) {
        logger.error('Failed to fetch scheduled reports:', error);
        return;
      }

      if (reports.length === 0) {
        return;
      }

      logger.info(`Found ${reports.length} scheduled reports to process`);

      // Process reports up to concurrency limit
      const availableSlots = this.maxConcurrentJobs - this.currentJobs.size;
      const reportsToProcess = reports.slice(0, availableSlots);

      for (const report of reportsToProcess) {
        this.processReport(report);
      }
    } catch (error) {
      logger.error('Error processing scheduled reports:', error);
    }
  }

  /**
   * Process on-demand reports (user-initiated)
   */
  async processOnDemandReports() {
    try {
      // Get on-demand reports with status 'generating'
      const { data: reports, error } = await supabaseAdmin
        .from('generated_reports')
        .select('*')
        .eq('status', 'generating')
        .order('created_at', { ascending: true })
        .limit(this.maxConcurrentJobs - this.currentJobs.size);

      if (error) {
        logger.error('Failed to fetch on-demand reports:', error);
        return;
      }

      for (const report of reports) {
        this.processOnDemandReport(report);
      }
    } catch (error) {
      logger.error('Error processing on-demand reports:', error);
    }
  }

  /**
   * Process a scheduled report
   * @param {Object} scheduledReport - Scheduled report configuration
   */
  async processReport(scheduledReport) {
    const jobId = crypto.randomUUID();
    
    try {
      // Check if already processing
      if (this.currentJobs.has(scheduledReport.id)) {
        return;
      }

      this.currentJobs.set(scheduledReport.id, jobId);

      logger.info(`Processing scheduled report: ${scheduledReport.name}`, {
        reportId: scheduledReport.id,
        jobId
      });

      // Create generated report entry
      const { data: generatedReport, error: createError } = await supabaseAdmin
        .from('generated_reports')
        .insert({
          schedule_id: scheduledReport.id,
          report_type: scheduledReport.report_type,
          format: scheduledReport.format,
          date_range_start: this.calculateDateRange(scheduledReport).start,
          date_range_end: this.calculateDateRange(scheduledReport).end,
          status: 'generating',
          generated_by: null, // System generated
          filters: scheduledReport.filters
        })
        .select()
        .single();

      if (createError) {
        throw createError;
      }

      // Generate the report
      const result = await this.generateReport(generatedReport, scheduledReport);

      // Update schedule for next run
      await this.updateScheduleNextRun(scheduledReport);

      logger.info(`Scheduled report completed: ${scheduledReport.name}`, {
        reportId: generatedReport.id,
        format: result.format,
        fileSize: result.fileSize
      });

      // Trigger webhook for report completion
      await webhookService.triggerEvent('report.completed', {
        reportId: generatedReport.id,
        reportName: scheduledReport.name,
        reportType: scheduledReport.report_type,
        format: result.format,
        fileSize: result.fileSize,
        downloadUrl: result.downloadUrl
      });

    } catch (error) {
      logger.error(`Failed to process scheduled report: ${scheduledReport.name}`, {
        reportId: scheduledReport.id,
        error: error.message
      });

      // Update report status to failed
      await this.markReportFailed(scheduledReport.id, error.message);
    } finally {
      this.currentJobs.delete(scheduledReport.id);
    }
  }

  /**
   * Process an on-demand report
   * @param {Object} report - Generated report entry
   */
  async processOnDemandReport(report) {
    const jobId = crypto.randomUUID();

    try {
      if (this.currentJobs.has(report.id)) {
        return;
      }

      this.currentJobs.set(report.id, jobId);

      logger.info(`Processing on-demand report: ${report.id}`, {
        reportId: report.id,
        jobId
      });

      // Get schedule configuration if available
      let scheduleConfig = null;
      if (report.schedule_id) {
        const { data } = await supabaseAdmin
          .from('scheduled_reports')
          .select('*')
          .eq('id', report.schedule_id)
          .single();
        scheduleConfig = data;
      }

      // Generate the report
      const result = await this.generateReport(report, scheduleConfig);

      logger.info(`On-demand report completed: ${report.id}`, {
        format: result.format,
        fileSize: result.fileSize
      });

      // Trigger webhook for report completion
      await webhookService.triggerEvent('report.completed', {
        reportId: report.id,
        format: result.format,
        fileSize: result.fileSize,
        downloadUrl: result.downloadUrl,
        userId: report.generated_by
      });

    } catch (error) {
      logger.error(`Failed to process on-demand report: ${report.id}`, {
        error: error.message
      });

      await this.markReportFailed(report.id, error.message);
    } finally {
      this.currentJobs.delete(report.id);
    }
  }

  /**
   * Generate the actual report file
   * @param {Object} report - Report configuration
   * @param {Object} scheduleConfig - Schedule configuration (optional)
   * @returns {Promise<Object>} Generation result
   */
  async generateReport(report, scheduleConfig = null) {
    const reportType = report.report_type;
    const format = report.format;
    const filters = { ...scheduleConfig?.filters, ...report.filters };

    logger.info(`Generating ${reportType} report in ${format} format`);

    // Get report data based on type
    let reportData;
    switch (reportType) {
      case 'user_activity':
        reportData = await this.generateUserActivityReport(report, filters);
        break;
      case 'ai_usage':
        reportData = await this.generateAIUsageReport(report, filters);
        break;
      case 'learning_outcomes':
        reportData = await this.generateLearningOutcomesReport(report, filters);
        break;
      case 'safety':
        reportData = await this.generateSafetyReport(report, filters);
        break;
      case 'financial':
        reportData = await this.generateFinancialReport(report, filters);
        break;
      case 'parent_engagement':
        reportData = await this.generateParentEngagementReport(report, filters);
        break;
      case 'system_health':
        reportData = await this.generateSystemHealthReport(report, filters);
        break;
      default:
        throw new Error(`Unknown report type: ${reportType}`);
    }

    // Generate file based on format
    let fileResult;
    switch (format) {
      case 'pdf':
        fileResult = await this.generatePDFReport(reportData, reportType);
        break;
      case 'csv':
        fileResult = await this.generateCSVReport(reportData, reportType);
        break;
      case 'xlsx':
        fileResult = await this.generateExcelReport(reportData, reportType);
        break;
      default:
        throw new Error(`Unsupported format: ${format}`);
    }

    // Update report with file info
    const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000); // 90 days
    await supabaseAdmin
      .from('generated_reports')
      .update({
        file_url: fileResult.url,
        file_size_bytes: fileResult.size,
        status: 'completed',
        expires_at: expiresAt.toISOString()
      })
      .eq('id', report.id);

    return {
      format,
      fileSize: fileResult.size,
      downloadUrl: fileResult.url
    };
  }

  /**
   * Generate user activity report data
   */
  async generateUserActivityReport(report, filters) {
    const { date_range_start, date_range_end } = report;
    
    const { data, error } = await supabaseAdmin
      .from('users')
      .select(`
        id,
        email,
        full_name,
        role,
        created_at,
        last_sign_in_at,
        ai_requests(count),
        quiz_attempts(count)
      `)
      .gte('created_at', date_range_start)
      .lte('created_at', date_range_end)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return {
      title: 'User Activity Report',
      period: { start: date_range_start, end: date_range_end },
      summary: {
        totalUsers: data.length,
        newUsers: data.length,
        activeUsers: data.filter(u => u.last_sign_in_at).length
      },
      users: data
    };
  }

  /**
   * Generate AI usage report data
   */
  async generateAIUsageReport(report, filters) {
    const { date_range_start, date_range_end } = report;
    
    const { data, error } = await supabaseAdmin
      .from('ai_requests')
      .select(`
        user_id,
        feature,
        provider,
        model,
        tokens_input,
        tokens_output,
        estimated_cost_usd,
        created_at,
        users!inner(email, role)
      `)
      .gte('created_at', date_range_start)
      .lte('created_at', date_range_end)
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Aggregate data
    const summary = {
      totalRequests: data.length,
      totalTokens: {
        input: data.reduce((sum, r) => sum + (r.tokens_input || 0), 0),
        output: data.reduce((sum, r) => sum + (r.tokens_output || 0), 0)
      },
      totalCost: data.reduce((sum, r) => sum + (r.estimated_cost_usd || 0), 0),
      byFeature: {},
      byProvider: {},
      byRole: {}
    };

    data.forEach(request => {
      // By feature
      summary.byFeature[request.feature] = (summary.byFeature[request.feature] || 0) + 1;
      
      // By provider
      summary.byProvider[request.provider] = (summary.byProvider[request.provider] || 0) + 1;
      
      // By role
      summary.byRole[request.users.role] = (summary.byRole[request.users.role] || 0) + 1;
    });

    return {
      title: 'AI Usage Report',
      period: { start: date_range_start, end: date_range_end },
      summary,
      requests: data
    };
  }

  /**
   * Generate learning outcomes report data
   */
  async generateLearningOutcomesReport(report, filters) {
    const { date_range_start, date_range_end } = report;
    
    const { data, error } = await supabaseAdmin
      .from('quiz_attempts')
      .select(`
        id,
        user_id,
        quiz_id,
        score,
        total_questions,
        completed_at,
        users!inner(email, role),
        quizzes!inner(title, difficulty, subject)
      `)
      .gte('completed_at', date_range_start)
      .lte('completed_at', date_range_end)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false });

    if (error) throw error;

    // Calculate statistics
    const scores = data.map(attempt => (attempt.score / attempt.total_questions) * 100);
    const avgScore = scores.reduce((sum, score) => sum + score, 0) / scores.length;

    const summary = {
      totalAttempts: data.length,
      averageScore: Math.round(avgScore),
      passRate: scores.filter(score => score >= 70).length / scores.length * 100,
      bySubject: {},
      byDifficulty: {}
    };

    data.forEach(attempt => {
      // By subject
      summary.bySubject[attempt.quizzes.subject] = (summary.bySubject[attempt.quizzes.subject] || 0) + 1;
      
      // By difficulty
      summary.byDifficulty[attempt.quizzes.difficulty] = (summary.byDifficulty[attempt.quizzes.difficulty] || 0) + 1;
    });

    return {
      title: 'Learning Outcomes Report',
      period: { start: date_range_start, end: date_range_end },
      summary,
      attempts: data
    };
  }

  /**
   * Generate safety report data
   */
  async generateSafetyReport(report, filters) {
    const { date_range_start, date_range_end } = report;
    
    const { data, error } = await supabaseAdmin
      .from('moderation_queue')
      .select(`
        *,
        users!inner(email, role),
        detection_rules!inner(name, severity, category)
      `)
      .gte('created_at', date_range_start)
      .lte('created_at', date_range_end)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const summary = {
      totalFlags: data.length,
      byStatus: {},
      bySeverity: {},
      byCategory: {},
      avgResolutionTime: 0
    };

    // Calculate resolution time
    const resolvedItems = data.filter(item => item.resolved_at);
    if (resolvedItems.length > 0) {
      const totalTime = resolvedItems.reduce((sum, item) => {
        const created = new Date(item.created_at);
        const resolved = new Date(item.resolved_at);
        return sum + (resolved - created);
      }, 0);
      summary.avgResolutionTime = Math.round(totalTime / resolvedItems.length / (1000 * 60)); // minutes
    }

    data.forEach(item => {
      // By status
      summary.byStatus[item.status] = (summary.byStatus[item.status] || 0) + 1;
      
      // By severity
      summary.bySeverity[item.severity] = (summary.bySeverity[item.severity] || 0) + 1;
      
      // By category
      summary.byCategory[item.detection_rules.category] = (summary.byCategory[item.detection_rules.category] || 0) + 1;
    });

    return {
      title: 'Safety Report',
      period: { start: date_range_start, end: date_range_end },
      summary,
      flags: data
    };
  }

  /**
   * Generate financial report data
   */
  async generateFinancialReport(report, filters) {
    // This would aggregate AI costs, subscription revenue, etc.
    // For now, return placeholder data
    return {
      title: 'Financial Report',
      period: { start: report.date_range_start, end: report.date_range_end },
      summary: {
        totalAICosts: 0,
        costPerUser: 0,
        budgetUtilization: 0
      },
      details: []
    };
  }

  /**
   * Generate parent engagement report data
   */
  async generateParentEngagementReport(report, filters) {
    const { date_range_start, date_range_end } = report;
    
    const { data, error } = await supabaseAdmin
      .from('parent_links')
      .select(`
        *,
        parent:users!parent_id(email, created_at),
        student:users!student_id(email, role, created_at)
      `)
      .gte('created_at', date_range_start)
      .lte('created_at', date_range_end)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const summary = {
      totalLinks: data.length,
      activeLinks: data.filter(link => link.is_active).length,
      uniqueParents: new Set(data.map(link => link.parent_id)).size,
      uniqueStudents: new Set(data.map(link => link.student_id)).size
    };

    return {
      title: 'Parent Engagement Report',
      period: { start: date_range_start, end: date_range_end },
      summary,
      links: data
    };
  }

  /**
   * Generate system health report data
   */
  async generateSystemHealthReport(report, filters) {
    // This would aggregate health metrics, uptime, errors, etc.
    return {
      title: 'System Health Report',
      period: { start: report.date_range_start, end: report.date_range_end },
      summary: {
        uptime: 99.9,
        avgResponseTime: 120,
        errorRate: 0.1,
        activeUsers: 0
      },
      details: []
    };
  }

  /**
   * Generate PDF report (placeholder - would use PDF library)
   */
  async generatePDFReport(data, reportType) {
    // In production, use a library like puppeteer or pdfkit
    const filename = `${reportType}_${Date.now()}.pdf`;
    const mockContent = JSON.stringify(data, null, 2);
    
    // For now, create a simple text file and mark as PDF
    // In production, generate actual PDF
    return {
      url: `https://storage.example.com/reports/${filename}`,
      size: mockContent.length
    };
  }

  /**
   * Generate CSV report
   */
  async generateCSVReport(data, reportType) {
    const filename = `${reportType}_${Date.now()}.csv`;
    const csvContent = this.convertToCSV(data);
    
    // In production, upload to Supabase Storage
    return {
      url: `https://storage.example.com/reports/${filename}`,
      size: csvContent.length
    };
  }

  /**
   * Generate Excel report (placeholder)
   */
  async generateExcelReport(data, reportType) {
    const filename = `${reportType}_${Date.now()}.xlsx`;
    
    // In production, use a library like exceljs
    return {
      url: `https://storage.example.com/reports/${filename}`,
      size: 1024 // placeholder
    };
  }

  /**
   * Convert data to CSV format
   */
  convertToCSV(data) {
    if (Array.isArray(data.summary?.users)) {
      // User activity report
      const headers = ['ID', 'Email', 'Name', 'Role', 'Created At', 'Last Sign In'];
      const rows = data.summary.users.map(user => [
        user.id,
        user.email,
        user.full_name,
        user.role,
        user.created_at,
        user.last_sign_in_at
      ]);
      
      return [headers, ...rows].map(row => row.join(',')).join('\n');
    }
    
    // Fallback to JSON stringified
    return JSON.stringify(data, null, 2);
  }

  /**
   * Calculate date range for a scheduled report
   */
  calculateDateRange(schedule) {
    const now = new Date();
    let start, end;

    switch (schedule.frequency) {
      case 'daily':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        break;
      case 'weekly':
        const dayOfWeek = schedule.schedule_config?.dayOfWeek || 1; // Monday
        start = new Date(now);
        start.setDate(now.getDate() - now.getDay() + dayOfWeek);
        start.setHours(0, 0, 0, 0);
        end = new Date(start);
        end.setDate(start.getDate() + 7);
        break;
      case 'monthly':
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        break;
      default:
        start = new Date(now.getTime() - 24 * 60 * 60 * 1000); // Last 24 hours
        end = now;
    }

    return {
      start: start.toISOString(),
      end: end.toISOString()
    };
  }

  /**
   * Update schedule for next run
   */
  async updateScheduleNextRun(schedule) {
    let nextRun;

    switch (schedule.frequency) {
      case 'daily':
        nextRun = new Date();
        nextRun.setDate(nextRun.getDate() + 1);
        break;
      case 'weekly':
        nextRun = new Date();
        nextRun.setDate(nextRun.getDate() + 7);
        break;
      case 'monthly':
        nextRun = new Date();
        nextRun.setMonth(nextRun.getMonth() + 1);
        break;
      default:
        nextRun = new Date(Date.now() + 24 * 60 * 60 * 1000);
    }

    await supabaseAdmin
      .from('scheduled_reports')
      .update({
        last_run_at: new Date().toISOString(),
        next_run_at: nextRun.toISOString()
      })
      .eq('id', schedule.id);
  }

  /**
   * Mark report as failed
   */
  async markReportFailed(reportId, errorMessage) {
    await supabaseAdmin
      .from('generated_reports')
      .update({
        status: 'failed',
        error_message: errorMessage
      })
      .eq('id', reportId);
  }

  /**
   * Get worker status
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      activeJobs: this.currentJobs.size,
      maxConcurrentJobs: this.maxConcurrentJobs,
      currentJobs: Array.from(this.currentJobs.entries())
    };
  }
}

module.exports = new ReportGeneratorWorker();
