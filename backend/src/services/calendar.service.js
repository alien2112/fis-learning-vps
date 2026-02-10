/**
 * Calendar Service
 * Production-ready calendar event management with recurring events support
 */

const { supabaseAdmin } = require('../config/supabase');
const cacheService = require('./cache.service');
const logger = require('../config/logger');
const { LOCALIZATION } = require('../config/constants');

// Cache TTLs
const CACHE_TTL = {
  TODAY_EVENTS: 300, // 5 minutes
  UPCOMING_EVENTS: 300, // 5 minutes
  STATS: 600, // 10 minutes
};

// Cache key generators
const cacheKeys = {
  todayEvents: (userId, locale = 'en') => `calendar:today:${userId}:lang:${locale}`,
  upcomingEvents: (userId, locale = 'en') => `calendar:upcoming:${userId}:lang:${locale}`,
  stats: (userId, start, end) => `calendar:stats:${userId}:${start}:${end}`,
};

/**
 * Create a new calendar event
 * @param {string} userId - User ID
 * @param {Object} eventData - Event data
 * @returns {Promise<Object>} Created event
 */
async function createEvent(userId, eventData) {
  try {
    const {
      title,
      description,
      eventType = 'custom',
      color = '#6366f1',
      startTime,
      endTime,
      allDay = false,
      timezone = 'UTC',
      location,
      locationUrl,
      courseId,
      materialId,
      quizId,
      studyPlanId,
      studyTaskId,
      reminders = [{ minutes_before: 30, type: 'notification' }],
      metadata = {},
      recurrence,
    } = eventData;

    // Validate time range
    if (new Date(endTime) <= new Date(startTime)) {
      throw new Error('End time must be after start time');
    }

    let recurrenceRuleId = null;

    // Create recurrence rule if needed
    if (recurrence) {
      const { data: rule, error: ruleError } = await supabaseAdmin
        .from('recurrence_rules')
        .insert({
          user_id: userId,
          frequency: recurrence.frequency,
          interval_value: recurrence.interval || 1,
          days_of_week: recurrence.daysOfWeek,
          day_of_month: recurrence.dayOfMonth,
          end_type: recurrence.endType || 'never',
          end_date: recurrence.endDate,
          occurrence_count: recurrence.occurrenceCount,
        })
        .select()
        .single();

      if (ruleError) throw ruleError;
      recurrenceRuleId = rule.id;
    }

    const { data, error } = await supabaseAdmin
      .from('calendar_events')
      .insert({
        user_id: userId,
        title,
        description,
        event_type: eventType,
        color,
        start_time: startTime,
        end_time: endTime,
        all_day: allDay,
        timezone,
        location,
        location_url: locationUrl,
        course_id: courseId,
        material_id: materialId,
        quiz_id: quizId,
        study_plan_id: studyPlanId,
        study_task_id: studyTaskId,
        is_recurring: !!recurrence,
        recurrence_rule_id: recurrenceRuleId,
        reminders,
        metadata,
      })
      .select(`
        *,
        course:courses(id, title, color),
        quiz:quizzes(id, title)
      `)
      .single();

    if (error) throw error;

    // Generate recurring instances if needed
    if (recurrence) {
      await generateRecurringInstances(data.id);
    }

    // Invalidate caches
    await invalidateUserCalendarCache(userId);

    logger.info('Calendar event created', {
      eventId: data.id,
      userId,
      type: eventType,
      isRecurring: !!recurrence,
    });

    return data;
  } catch (error) {
    logger.error('Failed to create calendar event', {
      error: error.message,
      userId,
    });
    throw error;
  }
}

/**
 * Get events in a date range
 * @param {string} userId - User ID
 * @param {Object} options - Query options
 * @returns {Promise<Array>} Events
 */
async function getEventsInRange(userId, options = {}) {
  const {
    startDate,
    endDate,
    eventType,
    courseId,
    includeCancelled = false,
    locale = LOCALIZATION.DEFAULT_LOCALE,
  } = options;

  try {
    let query = supabaseAdmin
      .from('calendar_events')
      .select(`
        *,
        course:courses(id, title, color, icon),
        quiz:quizzes(id, title),
        material:materials(id, title),
        translations:calendar_event_translations(language, title, description)
      `)
      .eq('user_id', userId)
      .lt('start_time', endDate)
      .gt('end_time', startDate)
      .order('start_time', { ascending: true });

    if (!includeCancelled) {
      query = query.neq('status', 'cancelled');
    }

    if (eventType) {
      query = query.eq('event_type', eventType);
    }

    if (courseId) {
      query = query.eq('course_id', courseId);
    }

    const { data, error } = await query;

    if (error) throw error;

    // Apply localization to system events
    const localizedData = data.map(event => applyLocalizedEvent(event, locale));

    return localizedData;
  } catch (error) {
    logger.error('Failed to get events in range', {
      error: error.message,
      userId,
      locale,
    });
    throw error;
  }
}

/**
 * Helper function to apply localization to a calendar event
 * Only applies translations to system-generated events
 */
function applyLocalizedEvent(event, locale = 'en') {
  if (!event || !event.translations) {
    return event;
  }

  // Only apply localization to system events
  if (!event.is_system_event) {
    // Remove translations array from response for non-system events
    return {
      ...event,
      translations: undefined,
    };
  }

  // Find translation for requested locale
  const translation = event.translations.find(t => t.language === locale);

  // Fallback to English if locale not found
  const fallbackTranslation = event.translations.find(t => t.language === 'en');

  return {
    ...event,
    // Apply localized fields
    title: translation?.title || fallbackTranslation?.title || event.title,
    description: translation?.description || fallbackTranslation?.description || event.description,
    translations: undefined,
  };
}

/**
 * Get today's events (with caching)
 * @param {string} userId - User ID
 * @param {string} timezone - User timezone
 * @param {string} locale - User locale
 * @returns {Promise<Array>} Today's events
 */
async function getTodayEvents(userId, timezone = 'UTC', locale = LOCALIZATION.DEFAULT_LOCALE) {
  const cacheKey = cacheKeys.todayEvents(userId, locale);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const { data, error } = await supabaseAdmin.rpc('get_todays_events', {
      p_user_id: userId,
      p_timezone: timezone,
    });

    if (error) throw error;

    // Apply localization to system events
    const localizedData = data.map(event => applyLocalizedEvent(event, locale));

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(localizedData), CACHE_TTL.TODAY_EVENTS);

    return localizedData;
  } catch (error) {
    logger.error('Failed to get today events', {
      error: error.message,
      userId,
      locale,
    });
    throw error;
  }
}

/**
 * Get upcoming events (with caching)
 * @param {string} userId - User ID
 * @param {number} limit - Number of events to return
 * @param {string} locale - User locale
 * @returns {Promise<Array>} Upcoming events
 */
async function getUpcomingEvents(userId, limit = 10, locale = LOCALIZATION.DEFAULT_LOCALE) {
  const cacheKey = cacheKeys.upcomingEvents(userId, locale);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const { data, error } = await supabaseAdmin.rpc('get_upcoming_events', {
      p_user_id: userId,
      p_limit: limit,
    });

    if (error) throw error;

    // Apply localization to system events
    const localizedData = data.map(event => applyLocalizedEvent(event, locale));

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(localizedData), CACHE_TTL.UPCOMING_EVENTS);

    return localizedData;
  } catch (error) {
    logger.error('Failed to get upcoming events', {
      error: error.message,
      userId,
      locale,
    });
    throw error;
  }
}

/**
 * Get event by ID
 * @param {string} eventId - Event ID
 * @param {string} userId - User ID (for authorization)
 * @param {string} locale - User locale (for system event translations)
 * @returns {Promise<Object>} Event
 */
async function getEventById(eventId, userId, locale = LOCALIZATION.DEFAULT_LOCALE) {
  try {
    const { data, error } = await supabaseAdmin
      .from('calendar_events')
      .select(`
        *,
        course:courses(id, title, color, icon),
        quiz:quizzes(id, title),
        material:materials(id, title),
        study_plan:study_plans(id, title),
        recurrence_rule:recurrence_rules(*),
        translations:calendar_event_translations(language, title, description)
      `)
      .eq('id', eventId)
      .eq('user_id', userId)
      .single();

    if (error) throw error;

    // Apply localization for system events
    return applyLocalizedEvent(data, locale);
  } catch (error) {
    if (error.code === 'PGRST116') {
      return null;
    }
    logger.error('Failed to get event by ID', {
      error: error.message,
      eventId,
      userId,
      locale,
    });
    throw error;
  }
}

/**
 * Update a calendar event
 * @param {string} eventId - Event ID
 * @param {string} userId - User ID
 * @param {Object} updates - Updates to apply
 * @param {string} updateScope - 'this', 'following', or 'all' (for recurring events)
 * @returns {Promise<Object>} Updated event
 */
async function updateEvent(eventId, userId, updates, updateScope = 'this') {
  try {
    // Get current event
    const existing = await getEventById(eventId, userId);
    if (!existing) {
      throw new Error('Event not found');
    }

    // Handle recurring event updates
    if (existing.parent_event_id && updateScope !== 'this') {
      // Update parent and potentially other instances
      if (updateScope === 'all') {
        // Update parent event
        await supabaseAdmin
          .from('calendar_events')
          .update(prepareUpdates(updates))
          .eq('id', existing.parent_event_id)
          .eq('user_id', userId);

        // Update all future instances
        await supabaseAdmin
          .from('calendar_events')
          .update(prepareUpdates(updates))
          .eq('parent_event_id', existing.parent_event_id)
          .eq('user_id', userId)
          .gte('start_time', new Date().toISOString());
      } else if (updateScope === 'following') {
        // Update this and all following instances
        await supabaseAdmin
          .from('calendar_events')
          .update(prepareUpdates(updates))
          .eq('parent_event_id', existing.parent_event_id)
          .eq('user_id', userId)
          .gte('start_time', existing.start_time);
      }
    }

    // Update the specific event
    const { data, error } = await supabaseAdmin
      .from('calendar_events')
      .update(prepareUpdates(updates))
      .eq('id', eventId)
      .eq('user_id', userId)
      .select(`
        *,
        course:courses(id, title, color)
      `)
      .single();

    if (error) throw error;

    // Invalidate caches
    await invalidateUserCalendarCache(userId);

    logger.info('Calendar event updated', {
      eventId,
      userId,
      updateScope,
    });

    return data;
  } catch (error) {
    logger.error('Failed to update calendar event', {
      error: error.message,
      eventId,
      userId,
    });
    throw error;
  }
}

/**
 * Delete a calendar event
 * @param {string} eventId - Event ID
 * @param {string} userId - User ID
 * @param {string} deleteScope - 'this', 'following', or 'all' (for recurring events)
 * @returns {Promise<boolean>} Success
 */
async function deleteEvent(eventId, userId, deleteScope = 'this') {
  try {
    // Get current event
    const existing = await getEventById(eventId, userId);
    if (!existing) {
      throw new Error('Event not found');
    }

    // Handle recurring event deletion
    if (existing.is_recurring || existing.parent_event_id) {
      const parentId = existing.parent_event_id || eventId;

      if (deleteScope === 'all') {
        // Delete parent and all instances
        await supabaseAdmin
          .from('calendar_events')
          .delete()
          .or(`id.eq.${parentId},parent_event_id.eq.${parentId}`)
          .eq('user_id', userId);

        // Delete recurrence rule
        if (existing.recurrence_rule_id) {
          await supabaseAdmin
            .from('recurrence_rules')
            .delete()
            .eq('id', existing.recurrence_rule_id);
        }
      } else if (deleteScope === 'following' && existing.parent_event_id) {
        // Delete this and all following instances
        await supabaseAdmin
          .from('calendar_events')
          .delete()
          .eq('parent_event_id', existing.parent_event_id)
          .eq('user_id', userId)
          .gte('start_time', existing.start_time);
      } else {
        // Delete only this instance
        await supabaseAdmin
          .from('calendar_events')
          .delete()
          .eq('id', eventId)
          .eq('user_id', userId);
      }
    } else {
      // Non-recurring event, simple delete
      await supabaseAdmin
        .from('calendar_events')
        .delete()
        .eq('id', eventId)
        .eq('user_id', userId);
    }

    // Invalidate caches
    await invalidateUserCalendarCache(userId);

    logger.info('Calendar event deleted', {
      eventId,
      userId,
      deleteScope,
    });

    return true;
  } catch (error) {
    logger.error('Failed to delete calendar event', {
      error: error.message,
      eventId,
      userId,
    });
    throw error;
  }
}

/**
 * Update event status
 * @param {string} eventId - Event ID
 * @param {string} userId - User ID
 * @param {string} status - New status
 * @returns {Promise<Object>} Updated event
 */
async function updateEventStatus(eventId, userId, status) {
  try {
    const { data, error } = await supabaseAdmin
      .from('calendar_events')
      .update({ status })
      .eq('id', eventId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;

    // Invalidate caches
    await invalidateUserCalendarCache(userId);

    return data;
  } catch (error) {
    logger.error('Failed to update event status', {
      error: error.message,
      eventId,
      userId,
      status,
    });
    throw error;
  }
}

/**
 * Get calendar statistics
 * @param {string} userId - User ID
 * @param {string} startDate - Start date
 * @param {string} endDate - End date
 * @returns {Promise<Object>} Statistics
 */
async function getCalendarStats(userId, startDate, endDate) {
  const cacheKey = cacheKeys.stats(userId, startDate, endDate);

  try {
    // Try cache first
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const { data, error } = await supabaseAdmin.rpc('get_calendar_stats', {
      p_user_id: userId,
      p_start_date: startDate,
      p_end_date: endDate,
    });

    if (error) throw error;

    const stats = data[0] || {
      total_events: 0,
      completed_events: 0,
      missed_events: 0,
      upcoming_events: 0,
      study_sessions: 0,
      total_study_hours: 0,
    };

    // Cache the result
    await cacheService.set(cacheKey, JSON.stringify(stats), CACHE_TTL.STATS);

    return stats;
  } catch (error) {
    logger.error('Failed to get calendar stats', {
      error: error.message,
      userId,
    });
    throw error;
  }
}

/**
 * Generate recurring event instances
 * @param {string} eventId - Parent event ID
 * @param {string} untilDate - Generate until this date
 * @returns {Promise<number>} Number of instances created
 */
async function generateRecurringInstances(eventId, untilDate = null) {
  try {
    const { data, error } = await supabaseAdmin.rpc('generate_recurring_instances', {
      p_event_id: eventId,
      p_until_date: untilDate,
    });

    if (error) throw error;

    logger.info('Generated recurring instances', {
      eventId,
      count: data,
    });

    return data;
  } catch (error) {
    logger.error('Failed to generate recurring instances', {
      error: error.message,
      eventId,
    });
    throw error;
  }
}

/**
 * Create event from study task
 * @param {string} userId - User ID
 * @param {Object} task - Study task
 * @returns {Promise<Object>} Created event
 */
async function createEventFromTask(userId, task) {
  return createEvent(userId, {
    title: task.title,
    description: task.description,
    eventType: 'study_session',
    startTime: task.scheduled_date || new Date().toISOString(),
    endTime: new Date(
      new Date(task.scheduled_date || new Date()).getTime() +
        (task.estimated_minutes || 60) * 60 * 1000
    ).toISOString(),
    studyPlanId: task.study_plan_id,
    studyTaskId: task.id,
    courseId: task.course_id,
    metadata: { source: 'study_task' },
  });
}

// =====================================================
// HELPER FUNCTIONS
// =====================================================

/**
 * Prepare updates object for database
 */
function prepareUpdates(updates) {
  const prepared = {};
  const fieldMap = {
    title: 'title',
    description: 'description',
    eventType: 'event_type',
    color: 'color',
    startTime: 'start_time',
    endTime: 'end_time',
    allDay: 'all_day',
    timezone: 'timezone',
    location: 'location',
    locationUrl: 'location_url',
    status: 'status',
    courseId: 'course_id',
    materialId: 'material_id',
    quizId: 'quiz_id',
    reminders: 'reminders',
    metadata: 'metadata',
  };

  for (const [key, value] of Object.entries(updates)) {
    const dbField = fieldMap[key];
    if (dbField && value !== undefined) {
      prepared[dbField] = value;
    }
  }

  return prepared;
}

/**
 * Invalidate user calendar caches (all locales)
 */
async function invalidateUserCalendarCache(userId) {
  // Invalidate all locale variants
  await cacheService.invalidateLocalized(`calendar:today:${userId}`);
  await cacheService.invalidateLocalized(`calendar:upcoming:${userId}`);
}

module.exports = {
  createEvent,
  getEventsInRange,
  getTodayEvents,
  getUpcomingEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  updateEventStatus,
  getCalendarStats,
  generateRecurringInstances,
  createEventFromTask,
};
