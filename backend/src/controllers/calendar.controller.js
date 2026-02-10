/**
 * Calendar Controller
 * Handles HTTP requests for calendar event management
 */

const calendarService = require('../services/calendar.service');
const { validationResult } = require('express-validator');
const logger = require('../config/logger');

/**
 * Create a new calendar event
 * POST /api/v1/calendar/events
 */
async function createEvent(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const event = await calendarService.createEvent(userId, req.body);

    res.status(201).json({
      success: true,
      data: event,
      message: 'Event created successfully',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get events in a date range
 * GET /api/v1/calendar/events
 */
async function getEvents(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const locale = req.locale || 'en';
    const {
      start_date,
      end_date,
      event_type,
      course_id,
      include_cancelled = 'false',
    } = req.query;

    const events = await calendarService.getEventsInRange(userId, {
      locale,
      startDate: start_date,
      endDate: end_date,
      eventType: event_type,
      courseId: course_id,
      includeCancelled: include_cancelled === 'true',
    });

    res.json({
      success: true,
      data: events,
      meta: {
        count: events.length,
        start_date,
        end_date,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get today's events
 * GET /api/v1/calendar/today
 */
async function getTodayEvents(req, res, next) {
  try {
    const userId = req.user.id;
    const locale = req.locale || 'en';
    const timezone = req.query.timezone || 'UTC';

    const events = await calendarService.getTodayEvents(userId, timezone, locale);

    res.json({
      success: true,
      data: events,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get upcoming events
 * GET /api/v1/calendar/upcoming
 */
async function getUpcomingEvents(req, res, next) {
  try {
    const userId = req.user.id;
    const locale = req.locale || 'en';
    const limit = Math.min(parseInt(req.query.limit, 10) || 10, 50);

    const events = await calendarService.getUpcomingEvents(userId, limit, locale);

    res.json({
      success: true,
      data: events,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get event by ID
 * GET /api/v1/calendar/events/:id
 */
async function getEventById(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const locale = req.locale || 'en';
    const { id } = req.params;

    const event = await calendarService.getEventById(id, userId, locale);

    if (!event) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Event not found' },
      });
    }

    res.json({
      success: true,
      data: event,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update a calendar event
 * PATCH /api/v1/calendar/events/:id
 */
async function updateEvent(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { id } = req.params;
    const { update_scope = 'this', ...updates } = req.body;

    const event = await calendarService.updateEvent(id, userId, updates, update_scope);

    res.json({
      success: true,
      data: event,
      message: 'Event updated successfully',
    });
  } catch (error) {
    if (error.message === 'Event not found') {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Event not found' },
      });
    }
    next(error);
  }
}

/**
 * Delete a calendar event
 * DELETE /api/v1/calendar/events/:id
 */
async function deleteEvent(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { id } = req.params;
    const { delete_scope = 'this' } = req.query;

    await calendarService.deleteEvent(id, userId, delete_scope);

    res.json({
      success: true,
      message: 'Event deleted successfully',
    });
  } catch (error) {
    if (error.message === 'Event not found') {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Event not found' },
      });
    }
    next(error);
  }
}

/**
 * Update event status
 * PATCH /api/v1/calendar/events/:id/status
 */
async function updateEventStatus(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { id } = req.params;
    const { status } = req.body;

    const event = await calendarService.updateEventStatus(id, userId, status);

    res.json({
      success: true,
      data: event,
      message: `Event marked as ${status}`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get calendar statistics
 * GET /api/v1/calendar/stats
 */
async function getCalendarStats(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { start_date, end_date } = req.query;

    const stats = await calendarService.getCalendarStats(userId, start_date, end_date);

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Quick add event (simplified creation)
 * POST /api/v1/calendar/quick-add
 */
async function quickAddEvent(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: errors.array() },
      });
    }

    const userId = req.user.id;
    const { title, date, duration_minutes = 60, event_type = 'study_session' } = req.body;

    const startTime = new Date(date);
    const endTime = new Date(startTime.getTime() + duration_minutes * 60 * 1000);

    const event = await calendarService.createEvent(userId, {
      title,
      eventType: event_type,
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
    });

    res.status(201).json({
      success: true,
      data: event,
      message: 'Event created successfully',
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createEvent,
  getEvents,
  getTodayEvents,
  getUpcomingEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  updateEventStatus,
  getCalendarStats,
  quickAddEvent,
};
