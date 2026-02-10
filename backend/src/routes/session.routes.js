const express = require('express');
const { authenticate } = require('../middleware/auth.middleware');
const sessionService = require('../services/session.service');
const deviceService = require('../services/device.service');

const router = express.Router();

/**
 * @route   GET /api/v1/sessions
 * @desc    Get user's active sessions
 * @access  Private
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const sessions = await sessionService.getUserSessions(req.user.id);
    res.json({ sessions });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/v1/sessions/stats
 * @desc    Get session statistics
 * @access  Private
 */
router.get('/stats', authenticate, async (req, res, next) => {
  try {
    const stats = await sessionService.getSessionStats(req.user.id);
    res.json({ stats });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   DELETE /api/v1/sessions/:id
 * @desc    Revoke a specific session
 * @access  Private
 */
router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    await sessionService.revokeSession(req.user.id, req.params.id);
    res.json({ message: 'Session revoked successfully' });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   DELETE /api/v1/sessions
 * @desc    Revoke all sessions except current
 * @access  Private
 */
router.delete('/', authenticate, async (req, res, next) => {
  try {
    // Get current session ID from token (simplified - in production track this properly)
    const currentSessionId = req.query.current_session_id;

    await sessionService.revokeAllOtherSessions(req.user.id, currentSessionId);
    res.json({ message: 'All other sessions revoked successfully' });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/v1/sessions/devices
 * @desc    Get user's registered devices
 * @access  Private
 */
router.get('/devices', authenticate, async (req, res, next) => {
  try {
    const devices = await deviceService.getUserDevices(req.user.id);
    res.json({ devices });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PUT /api/v1/sessions/devices/:id/trust
 * @desc    Trust a device
 * @access  Private
 */
router.put('/devices/:id/trust', authenticate, async (req, res, next) => {
  try {
    const device = await deviceService.trustDevice(req.user.id, req.params.id);
    res.json({ message: 'Device trusted successfully', device });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   DELETE /api/v1/sessions/devices/:id
 * @desc    Revoke (remove) a device
 * @access  Private
 */
router.delete('/devices/:id', authenticate, async (req, res, next) => {
  try {
    await deviceService.revokeDevice(req.user.id, req.params.id);
    res.json({ message: 'Device revoked successfully' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
