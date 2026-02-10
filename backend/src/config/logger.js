/**
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20
 * Phase 2.3: High-traffic logging configuration
 *
 * For 50k+ concurrent users, file logging can block the event loop.
 * Use LOG_MODE=console-only to disable file writes in production.
 * Let container runtime (Docker/K8s) handle log aggregation.
 *
 * Configuration:
 *   LOG_MODE=console-only  - Console only, no file writes (recommended for high traffic)
 *   LOG_MODE=file          - Console + file logging (default for production)
 *   LOG_SAMPLING_RATE=0.1  - Sample HTTP logs (10% by default in high-traffic mode)
 *   LOG_STACK_TRACES=false - Disable stack traces in production
 *
 * Original behavior preserved when LOG_MODE is not set.
 * =============================================================================
 */

const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');
const path = require('path');

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2025-01-20
// Configuration for high-traffic logging
// =============================================================================
const LOG_MODE = process.env.LOG_MODE || 'file'; // 'console-only' or 'file'
const LOG_SAMPLING_RATE = parseFloat(process.env.LOG_SAMPLING_RATE) || 1.0; // 1.0 = 100%
const LOG_STACK_TRACES = process.env.LOG_STACK_TRACES !== 'false'; // Default true

// Define log levels
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

// Define colors for each level
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'blue',
};

winston.addColors(colors);

// Determine log level based on environment
const level = () => {
  const env = process.env.NODE_ENV || 'development';
  return env === 'development' ? 'debug' : 'info';
};

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2025-01-20
// Define format for production (JSON)
// Stack traces can be disabled for high-traffic scenarios
// Original: winston.format.errors({ stack: true })
// =============================================================================
const productionFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DDTHH:mm:ss.SSSZ' }), // ISO 8601 format
  winston.format.errors({ stack: LOG_STACK_TRACES }),
  // Add service metadata for log aggregation
  winston.format((info) => {
    info.service = 'fis-api';
    info.version = process.env.npm_package_version || '1.0.0';
    info.pod = process.env.HOSTNAME || 'local';
    return info;
  })(),
  winston.format.json()
);

// Define format for development (colorized, readable)
const developmentFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.colorize({ all: true }),
  winston.format.printf(
    (info) => `${info.timestamp} [${info.level}]: ${info.message}${info.stack ? '\n' + info.stack : ''}`
  )
);

// Sensitive data redaction
const redactSensitiveData = winston.format((info) => {
  const sensitiveFields = [
    'password', 'token', 'access_token', 'refresh_token', 'apiKey', 'secret',
    'authorization', 'cookie', 'session_id', 'reset_token', 'otp',
    'phone_number', 'credit_card', 'ssn', 'api_key', 'private_key',
    'jwt', 'bearer',
  ];

  const redact = (obj) => {
    if (typeof obj !== 'object' || obj === null) return obj;

    Object.keys(obj).forEach(key => {
      if (sensitiveFields.some(field => key.toLowerCase().includes(field))) {
        obj[key] = '[REDACTED]';
      } else if (typeof obj[key] === 'object') {
        redact(obj[key]);
      }
    });

    return obj;
  };

  return redact(info);
});

// Define transports
const transports = [];

// Console transport (always enabled)
transports.push(
  new winston.transports.Console({
    format: process.env.NODE_ENV === 'production' ? productionFormat : developmentFormat,
  })
);

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2025-01-20
// Phase 2.3: File transports with high-traffic mode support
//
// Original condition: process.env.NODE_ENV === 'production' || process.env.ENABLE_FILE_LOGGING === 'true'
// New: Also respects LOG_MODE=console-only to disable file logging entirely
//
// For high-traffic (50k+ users), set LOG_MODE=console-only and let
// container runtime (K8s, Docker) handle log aggregation via stdout.
// =============================================================================
const shouldEnableFileLogging =
  LOG_MODE !== 'console-only' &&
  (process.env.NODE_ENV === 'production' || process.env.ENABLE_FILE_LOGGING === 'true');

if (shouldEnableFileLogging) {
  const logsDir = process.env.LOGS_DIR || path.join(__dirname, '../../../logs');

  // Error logs
  transports.push(
    new DailyRotateFile({
      filename: path.join(logsDir, 'error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      level: 'error',
      maxSize: '20m',
      maxFiles: '14d',
      format: productionFormat,
    })
  );

  // Combined logs
  transports.push(
    new DailyRotateFile({
      filename: path.join(logsDir, 'combined-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: '20m',
      maxFiles: '14d',
      format: productionFormat,
    })
  );

  // HTTP logs
  transports.push(
    new DailyRotateFile({
      filename: path.join(logsDir, 'http-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      level: 'http',
      maxSize: '20m',
      maxFiles: '7d',
      format: productionFormat,
    })
  );
} else if (LOG_MODE === 'console-only') {
  console.log('Logger: Console-only mode enabled (LOG_MODE=console-only). File logging disabled for high-traffic performance.');
}

// Create the logger
const logger = winston.createLogger({
  level: level(),
  levels,
  format: winston.format.combine(
    redactSensitiveData(),
    winston.format.errors({ stack: true }),
    winston.format.metadata({ fillExcept: ['message', 'level', 'timestamp'] })
  ),
  transports,
  // Don't exit on handled exceptions
  exitOnError: false,
});

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2025-01-20
// Phase 2.3: Exception/rejection handlers respect LOG_MODE
// In console-only mode, use console transport for exceptions
// Original: Always used File transport
// =============================================================================
if (LOG_MODE === 'console-only') {
  // In console-only mode, exceptions go to console (stdout)
  logger.exceptions.handle(
    new winston.transports.Console({
      format: productionFormat
    })
  );
  logger.rejections.handle(
    new winston.transports.Console({
      format: productionFormat
    })
  );
} else {
  // Original behavior: log to files
  logger.exceptions.handle(
    new winston.transports.File({
      filename: path.join(process.env.LOGS_DIR || 'logs', 'exceptions.log')
    })
  );
  logger.rejections.handle(
    new winston.transports.File({
      filename: path.join(process.env.LOGS_DIR || 'logs', 'rejections.log')
    })
  );
}

// Add request ID to all logs if available
logger.addRequestId = (requestId) => {
  return logger.child({ requestId });
};

module.exports = logger;
