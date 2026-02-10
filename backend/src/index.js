require("./instrument");
const Sentry = require("@sentry/node");
require('dotenv').config();

// Validate environment variables first
const { validateEnv } = require('./config/env.validation');
try {
  validateEnv();
} catch (error) {
  console.error('❌ Environment validation failed:', error.message);
  process.exit(1);
}

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { v4: uuidv4 } = require('uuid');

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2025-01-20
// Phase 1 & 2: Added compression and overload protection for 50k+ scalability
// =============================================================================
const compression = require('compression');
const toobusy = require('toobusy-js');

// Import configuration
const logger = require('./config/logger');
// const { initSentry, sentryErrorHandler } = require('./config/sentry'); // Removed: Sentry initialized via instrument.js
const cacheService = require('./services/cache.service');
const realtimeService = require('./services/realtime.service');
const auditLogService = require('./services/auditLog.service');
const parentLinkCron = require('./workers/parentLinkCron');
const notificationCron = require('./workers/notificationCron');
const reportGeneratorWorker = require('./workers/reportGenerator.worker');
const dataRetentionWorker = require('./workers/dataRetention.worker');
const { getRedisClient, closeRedis } = require('./config/redis');

// Import routes
const authRoutes = require('./routes/auth.routes');
const profileRoutes = require('./routes/profile.routes');
const avatarRoutes = require('./routes/avatar.routes');
const avatarDebugRoutes = require('./routes/avatar-debug.routes');
const profileDebugRoutes = require('./routes/profile-debug.routes');
const profileTestRoutes = require('./routes/profile-test.routes');
const sessionRoutes = require('./routes/session.routes');
const healthRoutes = require('./routes/health.routes');
const courseRoutes = require('./routes/course.routes');
const materialRoutes = require('./routes/material.routes');
const studyPlanRoutes = require('./routes/studyPlan.routes');
const studyTaskRoutes = require('./routes/studyTask.routes');
const quizRoutes = require('./routes/quiz.routes');
const aiRoutes = require('./routes/ai.routes');
const gamificationRoutes = require('./routes/gamification.routes');
const parentLinkRoutes = require('./routes/parentLink.routes');
const notificationRoutes = require('./routes/notification.routes');
const calendarRoutes = require('./routes/calendar.routes');
const settingsRoutes = require('./routes/settings.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const homeRoutes = require('./routes/home.routes');
const studentPagesRoutes = require('./routes/studentPages.routes');
const feedbackRoutes = require('./routes/feedback.routes');
const rewardsRoutes = require('./routes/rewards.routes');
const bannerRoutes = require('./routes/banner.routes');
const bannerUploadRoutes = require('./routes/banner-upload.routes');
const metricsRoutes = require('./routes/metrics.routes');
const adminRoutes = require('./routes/admin.routes');
const planScreenRoutes = require('./routes/planScreen.routes');

const app = express();

// Security middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// CORS configuration - must come after helmet
const envOrigins = process.env.CORS_ORIGINS?.split(',').map(origin => origin.trim()) || [];
const corsOrigins = [
  'http://localhost:3000',
  'http://localhost:5173', 
  'http://localhost:8080',
  'http://localhost:8081',
  'http://localhost:8082',
  'http://localhost:8083',
  ...envOrigins
];

// Production CORS validation
if (process.env.NODE_ENV === 'production' && !process.env.CORS_ORIGINS) {
  logger.error('❌ CORS_ORIGINS must be explicitly set in production environment');
  process.exit(1);
}

// If HOST is set to 0.0.0.0 and CORS_ORIGINS is not explicitly set, allow all origins in development
// In production, always require explicit CORS_ORIGINS
const allowAllOrigins = process.env.NODE_ENV !== 'production' &&
  process.env.HOST === '0.0.0.0' &&
  !process.env.CORS_ORIGINS;

if (allowAllOrigins) {
  logger.warn('CORS is allowing ALL origins (credentials disabled) - development only');
}

app.use(cors({
  origin: allowAllOrigins ? true : corsOrigins,
  credentials: !allowAllOrigins, // Never send credentials with wildcard origins
}));

// Additional CORS middleware to ensure headers are set AFTER helmet
app.use((req, res, next) => {
  const origin = req.headers.origin;
  console.log(`[CORS DEBUG] ${req.method} ${req.path} - Origin: ${origin}`);
  console.log(`[CORS DEBUG] Allowed origins: ${JSON.stringify(corsOrigins)}`);
  console.log(`[CORS DEBUG] allowAllOrigins: ${allowAllOrigins}`);
  
  // Allow requests with no origin header (like mobile apps or local requests)
  if (!origin || corsOrigins.includes(origin) || allowAllOrigins) {
    res.header('Access-Control-Allow-Origin', origin || '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.header('Access-Control-Allow-Credentials', 'true');
    console.log(`[CORS DEBUG] Headers set for origin: ${origin || 'no-origin'}`);
  } else {
    console.log(`[CORS DEBUG] Origin ${origin} not in allowed list`);
  }
  
  if (req.method === 'OPTIONS') {
    console.log(`[CORS DEBUG] OPTIONS request, sending 200`);
    res.status(200).end();
    return;
  }
  next();
});

// Global OPTIONS handler to catch all preflight requests
app.options('*', (req, res) => {
  const origin = req.headers.origin;
  console.log(`[CORS DEBUG] Global OPTIONS handler - Origin: ${origin}`);
  
  if (corsOrigins.includes(origin) || allowAllOrigins) {
    res.header('Access-Control-Allow-Origin', origin || '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.header('Access-Control-Allow-Credentials', 'true');
  }
  
  res.status(200).end();
});

// Rate limiting - DISABLED for development
// To enable: set DISABLE_RATE_LIMITING=false in .env
if (process.env.DISABLE_RATE_LIMITING !== 'true') {
  let limiter;
  try {
    const redisClient = getRedisClient();
    if (redisClient && redisClient.status === 'ready') {
      // Use Redis-backed rate limiting for distributed systems
      const RedisStore = require('rate-limit-redis');
      limiter = rateLimit({
        store: new RedisStore({
          client: redisClient,
          prefix: 'rl:',
        }),
        windowMs: 15 * 60 * 1000, // 15 minutes
        max: 100, // Limit each IP to 100 requests per windowMs
        message: { error: 'Too many requests, please try again later.' },
        standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
        legacyHeaders: false, // Disable the `X-RateLimit-*` headers
      });
      logger.info('Rate limiting using Redis store');
    } else {
      throw new Error('Redis not available for rate limiting');
    }
  } catch (error) {
    // Fallback to in-memory rate limiting if Redis is not available
    logger.warn('Redis not available for rate limiting, using in-memory store:', error.message);
    limiter = rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 100, // Limit each IP to 100 requests per windowMs
      message: { error: 'Too many requests, please try again later.' },
      standardHeaders: true,
      legacyHeaders: false,
    });
  }
  app.use(limiter);
} else {
  logger.warn('⚠️  GLOBAL RATE LIMITING DISABLED - This should only be used for testing!');
}

// Request timeout middleware (configurable)
app.use((req, res, next) => {
  const timeout = parseInt(process.env.REQUEST_TIMEOUT_MS) || 30000;
  req.setTimeout(timeout, () => {
    if (!res.headersSent) {
      logger.warn('Request timeout', { requestId: req.id, url: req.originalUrl, timeout });
      res.status(408).json({
        success: false,
        error: 'Request timeout',
        code: 'REQUEST_TIMEOUT',
        message: 'The request took too long to process'
      });
    }
  });
  next();
});

// Normalize double slashes in URLs (Flutter API constants have trailing slashes)
app.use((req, res, next) => {
  if (req.url.includes('//')) {
    req.url = req.url.replace(/\/+/g, '/');
  }
  next();
});

// Body parsing
// =============================================================================
// PERFORMANCE OPTIMIZATION - 2025-01-20
// Phase 1.2: Reduced body limit from 10MB to 1MB to prevent memory attacks
// Original: app.use(express.json({ limit: '10mb' }));
// For endpoints that need larger payloads, add specific middleware to those routes
// =============================================================================
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Logging with request ID
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(':method :url :status :res[content-length] - :response-time ms', {
    stream: {
      write: (message) => logger.http(message.trim())
    }
  }));
}

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2025-01-20
// Phase 2.2: Prometheus metrics endpoint (for scraping by Prometheus)
// Access: /metrics
// Security: Restrict access in production using METRICS_ALLOWED_IPS
// =============================================================================

// Locale detection middleware (for localization support)
const localeMiddleware = require('./middleware/locale.middleware');
app.use(localeMiddleware);

// Health check routes - moved to API prefix
// app.use('/health', healthRoutes);

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2025-01-20
// Phase 2.2: Prometheus metrics endpoint (for scraping by Prometheus)
// Access: /metrics
// Security: Restrict access in production using METRICS_ALLOWED_IPS
// =============================================================================
app.use('/metrics', metricsRoutes);

// API routes
const API_PREFIX = process.env.API_PREFIX || '/api/v1';

app.use(`${API_PREFIX}/auth`, authRoutes);
app.use(`${API_PREFIX}/profile`, profileRoutes);
app.use(`${API_PREFIX}/profile`, avatarRoutes);
app.use(`${API_PREFIX}/profile`, avatarDebugRoutes);
app.use(`${API_PREFIX}/profile`, profileDebugRoutes);
app.use(`${API_PREFIX}/profile`, profileTestRoutes);
app.use(`${API_PREFIX}/sessions`, sessionRoutes);
app.use(`${API_PREFIX}/health`, healthRoutes);
app.use(`${API_PREFIX}/courses`, courseRoutes);
app.use(`${API_PREFIX}/materials`, materialRoutes);
app.use(`${API_PREFIX}/study-plans`, studyPlanRoutes);
app.use(`${API_PREFIX}/study-tasks`, studyTaskRoutes);
app.use(`${API_PREFIX}/quizzes`, quizRoutes);
app.use(`${API_PREFIX}/ai`, aiRoutes);
app.use(`${API_PREFIX}/gamification`, gamificationRoutes);
app.use(`${API_PREFIX}/parents`, parentLinkRoutes);
// Phase 1 & 2 Gap Implementation Routes
app.use(`${API_PREFIX}/notifications`, notificationRoutes);
app.use(`${API_PREFIX}/calendar`, calendarRoutes);
app.use(`${API_PREFIX}/settings`, settingsRoutes);
app.use(`${API_PREFIX}/analytics`, analyticsRoutes);
app.use(`${API_PREFIX}/home`, homeRoutes);
app.use(`${API_PREFIX}/student`, studentPagesRoutes);
// Phase 3 Gap Implementation Routes
app.use(`${API_PREFIX}/feedback`, feedbackRoutes);
app.use(`${API_PREFIX}/rewards`, rewardsRoutes);
app.use(`${API_PREFIX}/banners`, bannerRoutes);
app.use(`${API_PREFIX}/banners`, bannerUploadRoutes);

// Admin Dashboard Routes
app.use(`${API_PREFIX}/admin`, adminRoutes);

// Plan Screen Routes
app.use(`${API_PREFIX}/plan-screen`, planScreenRoutes);

// Sentry error handler (must be before other error handlers)
Sentry.setupExpressErrorHandler(app);

// Task 9: Comprehensive error handling middleware
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler.middleware');

// 404 handler - must be after all routes
app.use(notFoundHandler);

// Global error handler - must be last
app.use(errorHandler);

// Start server only if this file is run directly (not imported by tests)
let server;
if (require.main === module) {
  const HOST = process.env.HOST || '0.0.0.0';
  const PORT = process.env.PORT || 3000;

  server = app.listen(PORT, HOST, async () => {
    // Get network IP addresses for display
    const os = require('os');
    const networkInterfaces = os.networkInterfaces();
    const networkIPs = [];

    Object.keys(networkInterfaces).forEach((interfaceName) => {
      networkInterfaces[interfaceName].forEach((iface) => {
        if (iface.family === 'IPv4' && !iface.internal) {
          networkIPs.push(iface.address);
        }
      });
    });

    logger.info(`🚀 FIS Learning API running on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}${API_PREFIX}`);

    if (HOST === '0.0.0.0' && networkIPs.length > 0) {
      logger.info(`🌐 Network access available at:`);
      networkIPs.forEach(ip => {
        logger.info(`   http://${ip}:${PORT}${API_PREFIX}`);
      });
    }

    logger.info(`📋 Health check: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/health`);
    logger.info(`🔐 Security features: Login tracking, Device management, Session control`);
    logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);

    // Verify database connectivity
    try {
      const { supabaseAdmin } = require('./config/supabase');
      const { data, error } = await supabaseAdmin.from('users').select('id').limit(1);
      if (error) throw error;
      logger.info('Database connectivity verified');
    } catch (error) {
      logger.error('Database connectivity check failed:', error.message);
      logger.warn('Application starting with potentially unavailable database');
    }

    // Initialize cache service
    try {
      await cacheService.initialize();
    } catch (error) {
      logger.warn('Cache service initialization failed, continuing without cache');
    }

    // Start parent link cron jobs
    try {
      parentLinkCron.start();
      logger.info('Parent link cron jobs started');
    } catch (error) {
      logger.error('Failed to start parent link cron jobs:', error);
    }

    // Start notification cron jobs (daily reminders, exam notifications)
    try {
      await notificationCron.start();
      logger.info('Notification cron jobs started');
    } catch (error) {
      logger.error('Failed to start notification cron jobs:', error);
    }

    // Start admin dashboard workers
    try {
      reportGeneratorWorker.start();
      logger.info('Report generation worker started');
    } catch (error) {
      logger.error('Failed to start report generation worker:', error);
    }

    try {
      dataRetentionWorker.start();
      logger.info('Data retention worker started');
    } catch (error) {
      logger.error('Failed to start data retention worker:', error);
    }

    // Initialize realtime service (Socket.IO)
    try {
      const io = realtimeService.initializeSocketIO(server);
      if (io) {
        logger.info('Realtime notifications enabled via Socket.IO');
      }
    } catch (error) {
      logger.warn('Failed to initialize realtime service, continuing without it:', error.message);
    }
  });

  // Handle server startup errors (e.g., port already in use)
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      logger.error(`❌ Port ${PORT} is already in use on ${HOST}. Please stop the other process or use a different port.`);
      logger.error(`   You can set a different port with: PORT=3001 npm start`);
      logger.error(`   Or bind to a specific interface with: HOST=0.0.0.0 PORT=3001 npm start`);
      process.exit(1);
    } else if (error.code === 'EADDRNOTAVAIL') {
      logger.error(`❌ Address ${HOST}:${PORT} is not available.`);
      logger.error(`   Try using HOST=0.0.0.0 to bind to all interfaces`);
      process.exit(1);
    } else {
      logger.error('Server error:', error);
      process.exit(1);
    }
  });
}

// Graceful shutdown handler
const gracefulShutdown = async (signal) => {
  logger.info(`${signal} signal received: starting graceful shutdown`);

  // Set timeout for forced shutdown
  const shutdownTimeout = setTimeout(() => {
    logger.error('Forced shutdown after 30 seconds timeout');
    process.exit(1);
  }, 30000);

  try {
    // Stop accepting new requests
    if (server && server.listening) {
      await new Promise((resolve) => {
        server.close(() => {
          logger.info('HTTP server closed');
          resolve();
        });
      });

      // Wait for active requests to drain (max 15 seconds)
      if (activeRequests > 0) {
        logger.info(`Waiting for ${activeRequests} active requests to complete...`);
        const drainStart = Date.now();
        while (activeRequests > 0 && (Date.now() - drainStart) < 15000) {
          await new Promise(r => setTimeout(r, 500));
        }
        if (activeRequests > 0) {
          logger.warn(`Forced shutdown with ${activeRequests} requests still active`);
        }
      }
    } else if (server) {
      logger.info('HTTP server was not listening, skipping close');
    }

    // Stop cron jobs
    try {
      parentLinkCron.stop();
      logger.info('Parent link cron jobs stopped');
    } catch (error) {
      logger.error('Error stopping cron jobs:', error);
    }

    try {
      notificationCron.stop();
      logger.info('Notification cron jobs stopped');
    } catch (error) {
      logger.error('Error stopping notification cron jobs:', error);
    }

    // Stop admin dashboard workers
    try {
      reportGeneratorWorker.stop();
      logger.info('Report generation worker stopped');
    } catch (error) {
      logger.error('Error stopping report generation worker:', error);
    }

    try {
      dataRetentionWorker.stop();
      logger.info('Data retention worker stopped');
    } catch (error) {
      logger.error('Error stopping data retention worker:', error);
    }

    // Close realtime service
    try {
      await realtimeService.close();
    } catch (error) {
      logger.error('Error closing realtime service:', error);
    }

    // Close cache service
    try {
      await cacheService.close();
    } catch (error) {
      logger.error('Error closing cache service:', error);
    }

    // Flush and persist audit log queue
    try {
      await auditLogService.shutdown();
      logger.info('Audit log service shut down');
    } catch (error) {
      logger.error('Error shutting down audit log service:', error);
    }

    // Close Redis connection
    try {
      await closeRedis();
    } catch (error) {
      logger.error('Error closing Redis connection:', error);
    }

    clearTimeout(shutdownTimeout);
    logger.info('Graceful shutdown completed');
    process.exit(0);
  } catch (error) {
    logger.error('Error during graceful shutdown:', error);
    clearTimeout(shutdownTimeout);
    process.exit(1);
  }
};

// Handle shutdown signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
// Only trigger graceful shutdown if server is running
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);

  // Don't trigger graceful shutdown for startup errors (server not running yet)
  if (server && server.listening) {
    gracefulShutdown('uncaughtException');
  } else {
    // For startup errors, just exit
    logger.error('Application failed to start. Exiting...');
    process.exit(1);
  }
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
  // Don't exit on unhandled rejection, just log it
  // The application should continue running
});

module.exports = app;



























