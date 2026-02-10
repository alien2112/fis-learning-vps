/**
 * =============================================================================
 * Notification Cron Jobs
 *
 * Automated push notification scheduling:
 *   1. Daily reminder (8:00 AM Cairo time) - reminds all users to open the app
 *   2. Exam day reminder (7:00 AM Cairo time) - notifies students with exams today
 *
 * Uses distributed locking (Redlock) to prevent duplicate execution
 * in multi-instance deployments.
 *
 * Environment variables:
 *   DAILY_REMINDER_CRON       - Cron schedule for daily reminder (default: '0 8 * * *')
 *   EXAM_REMINDER_CRON        - Cron schedule for exam reminder (default: '0 7 * * *')
 *   NOTIFICATION_TIMEZONE      - Timezone for exam date checks (default: 'Africa/Cairo')
 *   CRON_USE_DISTRIBUTED_LOCK - Enable distributed locking (default: true)
 *   CRON_LOCK_TTL             - Lock TTL in ms (default: 60000)
 * =============================================================================
 */

const cron = require('node-cron');
const { supabaseAdmin } = require('../config/supabase');
const notificationService = require('../services/notification.service');
const logger = require('../config/logger');
const { getRedisClient, isRedisAvailable } = require('../config/redis');

// Configuration
const DAILY_REMINDER_CRON = process.env.DAILY_REMINDER_CRON || '0 8 * * *';
const EXAM_REMINDER_CRON = process.env.EXAM_REMINDER_CRON || '0 7 * * *';
const NOTIFICATION_TIMEZONE = process.env.NOTIFICATION_TIMEZONE || 'Africa/Cairo';
const CRON_USE_DISTRIBUTED_LOCK = process.env.CRON_USE_DISTRIBUTED_LOCK !== 'false';
const CRON_LOCK_TTL = parseInt(process.env.CRON_LOCK_TTL) || 120000; // 2 minutes for notification jobs

// Distributed locking
let Redlock = null;
let redlock = null;

async function initializeRedlock() {
  if (!CRON_USE_DISTRIBUTED_LOCK) {
    logger.info('[NotifCron] Distributed locking DISABLED');
    return null;
  }

  try {
    const RedlockModule = await import('redlock');
    Redlock = RedlockModule.default;

    const redisClient = getRedisClient();
    if (!redisClient || !(await isRedisAvailable())) {
      logger.warn('[NotifCron] Redis not available, distributed locking disabled');
      return null;
    }

    redlock = new Redlock([redisClient], {
      driftFactor: 0.01,
      retryCount: 0,
      retryDelay: 200,
      retryJitter: 200,
      automaticExtensionThreshold: 500
    });

    redlock.on('error', (error) => {
      if (error.message !== 'Exceeded the maximum number of attempts to lock the resource.') {
        logger.error('[NotifCron] Redlock error:', { error: error.message });
      }
    });

    logger.info('[NotifCron] Distributed locking ENABLED', { ttl: CRON_LOCK_TTL });
    return redlock;
  } catch (error) {
    logger.warn('[NotifCron] Failed to initialize Redlock', { error: error.message });
    return null;
  }
}

async function executeWithLock(lockKey, jobFn, ttl = CRON_LOCK_TTL) {
  if (!redlock) {
    return await jobFn();
  }

  let lock = null;
  try {
    lock = await redlock.acquire([`cron:notif:${lockKey}`], ttl);
    logger.debug(`[NotifCron] Lock acquired: ${lockKey}`);
    const result = await jobFn();
    return result;
  } catch (error) {
    if (error.message === 'Exceeded the maximum number of attempts to lock the resource.') {
      logger.debug(`[NotifCron] Job skipped (lock held): ${lockKey}`);
      return null;
    }
    throw error;
  } finally {
    if (lock) {
      try {
        await lock.release();
      } catch (e) {
        logger.debug(`[NotifCron] Lock release skipped: ${lockKey}`);
      }
    }
  }
}

// =============================================================================
// JOB 1: Daily Reminder - Remind all users to open the app
// =============================================================================

async function sendDailyReminder() {
  const startTime = Date.now();
  logger.info('[NotifCron] Starting daily reminder job...');

  try {
    // Guard: check if daily reminder was already sent today (prevent duplicates)
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const { count: alreadySentCount } = await supabaseAdmin
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('type', 'study_reminder')
      .gte('created_at', todayStart.toISOString())
      .contains('metadata', { notification_source: 'daily_cron' });

    if (alreadySentCount && alreadySentCount > 0) {
      logger.info('[NotifCron] Daily reminder already sent today, skipping', { alreadySentCount });
      return { totalUsers: 0, created: 0, skipped: true, reason: 'already_sent_today' };
    }

    // Use broadcast_notification stored procedure for O(1) memory usage
    const result = await notificationService.broadcastNotification(
      {
        type: 'study_reminder',
        title: 'صباح الخير! حان وقت المذاكرة 📚',
        message: 'ابدأ يومك بمراجعة دروسك وحقق أهدافك الدراسية اليوم!',
        priority: 'normal',
        actionUrl: '/home',
        metadata: {
          notification_source: 'daily_cron',
          sent_at: new Date().toISOString(),
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // Expires in 24 hours
      },
      {
        useChunked: false, // Standard broadcast for most user bases
        pushRealtime: true,
      }
    );

    // Note: FCM push is already sent inside broadcastNotification() - no need to send again here

    const executionTime = Date.now() - startTime;
    logger.info('[NotifCron] Daily reminder completed', {
      totalUsers: result.totalUsers,
      created: result.created,
      executionTimeMs: executionTime,
    });

    return result;
  } catch (error) {
    logger.error('[NotifCron] Daily reminder failed', { error: error.message });
    throw error;
  }
}

// =============================================================================
// JOB 2: Exam Day Reminder - Notify students who have exams today
// =============================================================================

async function sendExamDayReminders() {
  const startTime = Date.now();
  logger.info('[NotifCron] Starting exam day reminder job...');

  try {
    // Guard: check if exam reminders were already sent today (prevent duplicates)
    const today = new Date();
    const startOfDay = new Date(today);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(today);
    endOfDay.setHours(23, 59, 59, 999);

    const { count: alreadySentCount } = await supabaseAdmin
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('type', 'study_reminder')
      .gte('created_at', startOfDay.toISOString())
      .contains('metadata', { notification_source: 'exam_cron' });

    if (alreadySentCount && alreadySentCount > 0) {
      logger.info('[NotifCron] Exam reminder already sent today, skipping', { alreadySentCount });
      return { totalNotifications: 0, sent: 0, skipped: true, reason: 'already_sent_today' };
    }

    // Query students with exams scheduled for today

    const { data: examEvents, error: examError } = await supabaseAdmin
      .from('calendar_events')
      .select(`
        id,
        user_id,
        title,
        start_time,
        end_time,
        description
      `)
      .eq('event_type', 'exam')
      .eq('status', 'scheduled')
      .gte('start_time', startOfDay.toISOString())
      .lte('start_time', endOfDay.toISOString());

    if (examError) {
      logger.error('[NotifCron] Failed to query exam events', { error: examError.message });
      throw examError;
    }

    if (!examEvents || examEvents.length === 0) {
      logger.info('[NotifCron] No exams scheduled for today');
      return { totalNotifications: 0, sent: 0 };
    }

    logger.info(`[NotifCron] Found ${examEvents.length} exam events for today`);

    // Group exams by user (a student might have multiple exams)
    const examsByUser = new Map();
    for (const exam of examEvents) {
      if (!examsByUser.has(exam.user_id)) {
        examsByUser.set(exam.user_id, []);
      }
      examsByUser.get(exam.user_id).push(exam);
    }

    // Create personalized notifications for each student
    const notifications = [];

    for (const [userId, userExams] of examsByUser) {
      const examCount = userExams.length;
      const firstExam = userExams[0];

      let title, message;
      if (examCount === 1) {
        const examTime = new Date(firstExam.start_time).toLocaleTimeString('ar-EG', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        });
        title = `تذكير: لديك امتحان اليوم! 📝`;
        message = `امتحان "${firstExam.title}" الساعة ${examTime}. بالتوفيق!`;
      } else {
        title = `تذكير: لديك ${examCount} امتحانات اليوم! 📝`;
        const examNames = userExams.map(e => e.title).join('، ');
        message = `امتحاناتك اليوم: ${examNames}. بالتوفيق!`;
      }

      notifications.push({
        userId,
        type: 'study_reminder',
        title,
        message,
        priority: 'high',
        actionUrl: '/calendar',
        referenceType: 'calendar_event',
        referenceId: firstExam.id,
        metadata: {
          notification_source: 'exam_cron',
          exam_count: examCount,
          exam_ids: userExams.map(e => e.id),
          sent_at: new Date().toISOString(),
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });

    }

    // Bulk create in-app notifications
    let result = { created: 0, failed: 0 };
    if (notifications.length > 0) {
      result = await notificationService.createBulkNotifications(notifications, {
        chunkSize: 500,
        delayBetweenChunks: 50,
        skipDedup: false,
        skipRateLimit: true, // Don't rate-limit system notifications
        pushRealtime: true,
      });
    }

    // Note: FCM push is already sent inside createBulkNotifications() - no need to send again here

    const executionTime = Date.now() - startTime;
    logger.info('[NotifCron] Exam day reminder completed', {
      studentsNotified: examsByUser.size,
      totalExams: examEvents.length,
      notificationsCreated: result.created,
      executionTimeMs: executionTime,
    });

    return {
      studentsNotified: examsByUser.size,
      totalExams: examEvents.length,
      notificationsCreated: result.created,
    };
  } catch (error) {
    logger.error('[NotifCron] Exam day reminder failed', { error: error.message });
    throw error;
  }
}

// =============================================================================
// CRON MANAGER
// =============================================================================

class NotificationCron {
  constructor() {
    this.jobs = [];
    this.isRunning = false;
    this.redlockInitialized = false;
  }

  async start() {
    if (this.isRunning) {
      logger.warn('[NotifCron] Notification cron jobs already running');
      return;
    }

    logger.info('[NotifCron] Starting notification cron jobs...');

    // Initialize distributed locking
    if (!this.redlockInitialized) {
      await initializeRedlock();
      this.redlockInitialized = true;
    }

    // Job 1: Daily reminder at 8:00 AM (Cairo time)
    const dailyReminderJob = cron.schedule(DAILY_REMINDER_CRON, async () => {
      await executeWithLock('daily-reminder', async () => {
        try {
          return await sendDailyReminder();
        } catch (error) {
          logger.error('[NotifCron] Daily reminder job error:', error);
        }
      });
    }, {
      scheduled: false,
      timezone: NOTIFICATION_TIMEZONE,
    });

    // Job 2: Exam day reminder at 7:00 AM (Cairo time)
    const examReminderJob = cron.schedule(EXAM_REMINDER_CRON, async () => {
      await executeWithLock('exam-day-reminder', async () => {
        try {
          return await sendExamDayReminders();
        } catch (error) {
          logger.error('[NotifCron] Exam day reminder job error:', error);
        }
      });
    }, {
      scheduled: false,
      timezone: NOTIFICATION_TIMEZONE,
    });

    // Start all jobs
    dailyReminderJob.start();
    examReminderJob.start();

    this.jobs = [dailyReminderJob, examReminderJob];
    this.isRunning = true;

    logger.info('[NotifCron] Notification cron jobs started successfully', {
      dailyReminderSchedule: DAILY_REMINDER_CRON,
      examReminderSchedule: EXAM_REMINDER_CRON,
      timezone: NOTIFICATION_TIMEZONE,
      distributedLocking: !!redlock,
    });
  }

  stop() {
    if (!this.isRunning) {
      logger.warn('[NotifCron] Notification cron jobs not running');
      return;
    }

    logger.info('[NotifCron] Stopping notification cron jobs...');
    this.jobs.forEach(job => job.stop());
    this.jobs = [];
    this.isRunning = false;
    logger.info('[NotifCron] Notification cron jobs stopped');
  }

  /**
   * Manually trigger daily reminder (for testing/admin use)
   */
  async triggerDailyReminder() {
    logger.info('[NotifCron] Manually triggering daily reminder...');
    return await sendDailyReminder();
  }

  /**
   * Manually trigger exam day reminder (for testing/admin use)
   */
  async triggerExamReminder() {
    logger.info('[NotifCron] Manually triggering exam day reminder...');
    return await sendExamDayReminders();
  }

  getStatus() {
    return {
      is_running: this.isRunning,
      active_jobs: this.jobs.length,
      timezone: NOTIFICATION_TIMEZONE,
      jobs: [
        {
          name: 'Daily App Reminder',
          schedule: DAILY_REMINDER_CRON,
          description: 'Sends daily reminder to all users to open the app',
          timezone: NOTIFICATION_TIMEZONE,
        },
        {
          name: 'Exam Day Reminder',
          schedule: EXAM_REMINDER_CRON,
          description: 'Sends notifications to students with exams today',
          timezone: NOTIFICATION_TIMEZONE,
        },
      ],
    };
  }
}

const notificationCron = new NotificationCron();

module.exports = notificationCron;
