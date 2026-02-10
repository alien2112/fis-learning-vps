/**
 * Realtime Service
 * WebSocket-based real-time notification delivery using Socket.IO
 *
 * Features:
 * - JWT authentication for WebSocket connections
 * - User-specific rooms for targeted notifications
 * - Connection tracking for monitoring
 * - Graceful reconnection handling
 *
 * PRODUCTION HARDENING (2026-01-21):
 * - Strict CORS enforcement in production
 * - Health check endpoint support
 *
 * Usage:
 *   // Initialize with HTTP server
 *   const { initializeSocketIO } = require('./realtime.service');
 *   initializeSocketIO(httpServer);
 *
 *   // Push notification to user
 *   const { pushToUser } = require('./realtime.service');
 *   pushToUser(userId, { type: 'NEW_NOTIFICATION', payload: notification });
 */

const logger = require('../config/logger');

// Socket.IO instance
let io = null;

// Connection tracking
const connections = {
  total: 0,
  byUser: new Map(), // userId -> Set<socketId>
};

// Check if Socket.IO is enabled
const isSocketEnabled = () => {
  return process.env.REALTIME_ENABLED !== 'false';
};

/**
 * Verify JWT token for WebSocket authentication
 * Uses the same auth logic as HTTP middleware
 */
async function verifySocketToken(token) {
  if (!token) {
    throw new Error('No token provided');
  }

  try {
    const { supabaseAdmin } = require('../config/supabase');
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !user) {
      logger.warn('Socket auth failed: Invalid token', { error: error?.message });
      throw new Error('Invalid token');
    }

    return user;
  } catch (error) {
    logger.warn('Socket token verification error', { error: error.message });
    throw new Error('Authentication failed');
  }
}

/**
 * Initialize Socket.IO server
 * @param {http.Server} httpServer - HTTP server instance
 * @returns {SocketIO.Server} Socket.IO server instance
 */
function initializeSocketIO(httpServer) {
  if (!isSocketEnabled()) {
    logger.info('Realtime service disabled (REALTIME_ENABLED=false)');
    return null;
  }

  try {
    const { Server } = require('socket.io');

    // =============================================================================
    // PRODUCTION HARDENING - 2026-01-21
    // Strict CORS enforcement: Never allow '*' in production
    // =============================================================================
    const isProduction = process.env.NODE_ENV === 'production';
    let corsOrigins;

    if (process.env.CORS_ORIGINS) {
      corsOrigins = process.env.CORS_ORIGINS.split(',').map((o) => o.trim());
    } else if (isProduction) {
      // In production, if CORS_ORIGINS is not set, reject all cross-origin requests
      logger.error('CORS_ORIGINS not set in production - WebSocket CORS will be restrictive');
      corsOrigins = false; // Reject all cross-origin requests
    } else {
      // In development, allow all origins
      corsOrigins = '*';
    }

    logger.info('Socket.IO CORS configuration', {
      mode: isProduction ? 'production' : 'development',
      origins: corsOrigins === '*' ? 'all' : (corsOrigins === false ? 'none' : corsOrigins)
    });

    io = new Server(httpServer, {
      cors: {
        origin: corsOrigins,
        credentials: true,
        methods: ['GET', 'POST']
      },
      transports: ['websocket', 'polling'],
      pingTimeout: 60000,
      pingInterval: 25000,
      // Connection state recovery (for brief disconnections)
      connectionStateRecovery: {
        maxDisconnectionDuration: 2 * 60 * 1000, // 2 minutes
        skipMiddlewares: true,
      },
    });

    // Authentication middleware
    io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');

        if (!token) {
          return next(new Error('Authentication required'));
        }

        const user = await verifySocketToken(token);
        socket.userId = user.id;
        socket.userEmail = user.email;
        next();
      } catch (error) {
        logger.debug('Socket authentication failed', { error: error.message });
        next(new Error('Authentication failed'));
      }
    });

    // Connection handling
    io.on('connection', (socket) => {
      const userId = socket.userId;

      // Track connection
      connections.total++;
      if (!connections.byUser.has(userId)) {
        connections.byUser.set(userId, new Set());
      }
      connections.byUser.get(userId).add(socket.id);

      // Join user's room for targeted notifications
      socket.join(`user:${userId}`);

      logger.info('User connected to realtime', {
        userId,
        socketId: socket.id,
        totalConnections: connections.total,
        userConnections: connections.byUser.get(userId).size,
      });

      // Handle client subscribing to specific events
      socket.on('subscribe', (channel) => {
        // Validate channel name (prevent joining arbitrary rooms)
        const allowedChannels = ['notifications', 'unread_count'];
        if (allowedChannels.includes(channel)) {
          socket.join(`${userId}:${channel}`);
          logger.debug('User subscribed to channel', { userId, channel });
        }
      });

      // Handle client requesting unread count
      socket.on('get_unread_count', async () => {
        try {
          const notificationService = require('./notification.service');
          const count = await notificationService.getUnreadCount(userId);
          socket.emit('unread_count', { count });
        } catch (error) {
          logger.error('Failed to get unread count for socket', { userId, error: error.message });
        }
      });

      // Handle disconnect
      socket.on('disconnect', (reason) => {
        connections.total--;
        const userSockets = connections.byUser.get(userId);
        if (userSockets) {
          userSockets.delete(socket.id);
          if (userSockets.size === 0) {
            connections.byUser.delete(userId);
          }
        }

        logger.info('User disconnected from realtime', {
          userId,
          socketId: socket.id,
          reason,
          totalConnections: connections.total,
        });
      });

      // Handle errors
      socket.on('error', (error) => {
        logger.error('Socket error', { userId, socketId: socket.id, error: error.message });
      });
    });

    logger.info('Realtime service initialized with Socket.IO');
    return io;
  } catch (error) {
    // Socket.IO not installed, continue without realtime
    logger.warn('Socket.IO not available, realtime notifications disabled', {
      error: error.message,
      hint: 'Install socket.io: npm install socket.io',
    });
    return null;
  }
}

/**
 * Push notification to a specific user
 * @param {string} userId - Target user ID
 * @param {Object} event - Event to send { type, payload }
 */
function pushToUser(userId, event) {
  if (!io) return;

  try {
    io.to(`user:${userId}`).emit('notification', event);
    logger.debug('Pushed notification to user', { userId, eventType: event.type });
  } catch (error) {
    logger.error('Failed to push notification to user', { userId, error: error.message });
  }
}

/**
 * Push notification to multiple users
 * @param {string[]} userIds - Target user IDs
 * @param {Object} event - Event to send { type, payload }
 */
function pushToUsers(userIds, event) {
  if (!io) return;

  try {
    userIds.forEach((userId) => {
      io.to(`user:${userId}`).emit('notification', event);
    });
    logger.debug('Pushed notification to users', { userCount: userIds.length, eventType: event.type });
  } catch (error) {
    logger.error('Failed to push notifications to users', { error: error.message });
  }
}

/**
 * Broadcast to all connected users
 * @param {Object} event - Event to send { type, payload }
 */
function broadcast(event) {
  if (!io) return;

  try {
    io.emit('notification', event);
    logger.info('Broadcast notification sent', { eventType: event.type, totalConnections: connections.total });
  } catch (error) {
    logger.error('Failed to broadcast notification', { error: error.message });
  }
}

/**
 * Push unread count update to a user
 * @param {string} userId - Target user ID
 * @param {number} count - New unread count
 */
function pushUnreadCount(userId, count) {
  if (!io) return;

  try {
    io.to(`user:${userId}`).emit('unread_count', { count });
  } catch (error) {
    logger.error('Failed to push unread count', { userId, error: error.message });
  }
}

/**
 * Check if realtime service is enabled and initialized
 * @returns {boolean}
 */
function isEnabled() {
  return io !== null;
}

/**
 * Get connection statistics
 * @returns {Object} Connection stats
 */
function getConnectionStats() {
  return {
    enabled: isEnabled(),
    totalConnections: connections.total,
    uniqueUsers: connections.byUser.size,
  };
}

/**
 * Health check for realtime service
 * @returns {Object} Health status
 */
function getHealthStatus() {
  const socketEnabled = isSocketEnabled();
  const ioInitialized = io !== null;

  return {
    enabled: socketEnabled,
    initialized: ioInitialized,
    healthy: !socketEnabled || ioInitialized, // Healthy if disabled or properly initialized
    connections: {
      total: connections.total,
      uniqueUsers: connections.byUser.size
    },
    status: !socketEnabled ? 'disabled' : (ioInitialized ? 'running' : 'failed')
  };
}

/**
 * Check if a user is currently connected
 * @param {string} userId - User ID
 * @returns {boolean}
 */
function isUserConnected(userId) {
  const userSockets = connections.byUser.get(userId);
  return userSockets && userSockets.size > 0;
}

/**
 * Close realtime service
 */
async function close() {
  if (io) {
    logger.info('Closing realtime service...');
    await new Promise((resolve) => {
      io.close(() => {
        logger.info('Realtime service closed');
        resolve();
      });
    });
    io = null;
    connections.total = 0;
    connections.byUser.clear();
  }
}

module.exports = {
  initializeSocketIO,
  pushToUser,
  pushToUsers,
  broadcast,
  pushUnreadCount,
  isEnabled,
  getConnectionStats,
  getHealthStatus,    // NEW - 2026-01-21: Health check function
  isUserConnected,
  close,
};
