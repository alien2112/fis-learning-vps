/**
 * Global Error Handling Middleware
 * Task 9: Comprehensive Error Handling
 *
 * PRODUCTION HARDENING (2026-01-21):
 * - Added CircuitBreakerOpenError handling for AI service resilience
 */

const logger = require('../config/logger');
const { AppError } = require('../utils/errors');
const { CircuitBreakerOpenError } = require('../utils/circuitBreaker');
const multer = require('multer');

/**
 * Format error response based on error type
 */
function formatErrorResponse(err, req) {
  // If it's our custom AppError, use its toJSON method
  if (err instanceof AppError) {
    return err.toJSON();
  }

  // Handle Supabase errors
  if (err.code && err.message && typeof err.code === 'string') {
    return handleSupabaseError(err);
  }

  // Handle validation errors from express-validator
  if (err.array && typeof err.array === 'function') {
    return {
      success: false,
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: {
        errors: err.array()
      }
    };
  }

  // Handle JWT errors
  if (err.name === 'JsonWebTokenError') {
    return {
      success: false,
      error: 'Invalid authentication token',
      code: 'INVALID_TOKEN',
      details: { message: err.message }
    };
  }

  if (err.name === 'TokenExpiredError') {
    return {
      success: false,
      error: 'Authentication token has expired',
      code: 'TOKEN_EXPIRED',
      details: { expired_at: err.expiredAt }
    };
  }

  // Handle Circuit Breaker errors (AI service unavailable)
  if (err instanceof CircuitBreakerOpenError) {
    return {
      success: false,
      error: 'AI service temporarily unavailable. Please try again later.',
      code: 'SERVICE_UNAVAILABLE',
      details: {
        service: err.circuitName,
        retryAfter: Math.ceil(err.retryAfter / 1000) // seconds
      }
    };
  }

  // Handle Multer errors (file upload)
  if (err instanceof multer.MulterError) {
    const multerErrorMap = {
      'LIMIT_FILE_SIZE': {
        code: 'FILE_TOO_LARGE',
        message: 'File size exceeds the maximum allowed limit',
        status: 400
      },
      'LIMIT_FILE_COUNT': {
        code: 'TOO_MANY_FILES',
        message: 'Too many files uploaded',
        status: 400
      },
      'LIMIT_FIELD_KEY': {
        code: 'FIELD_NAME_TOO_LONG',
        message: 'Field name is too long',
        status: 400
      },
      'LIMIT_FIELD_VALUE': {
        code: 'FIELD_VALUE_TOO_LONG',
        message: 'Field value is too long',
        status: 400
      },
      'LIMIT_FIELD_COUNT': {
        code: 'TOO_MANY_FIELDS',
        message: 'Too many fields in the form',
        status: 400
      },
      'LIMIT_UNEXPECTED_FILE': {
        code: 'UNEXPECTED_FIELD',
        message: 'Unexpected field in file upload. Allowed fields: avatar, profile_image, profileImage, image, photo',
        status: 400
      },
      'MISSING_FIELD': {
        code: 'MISSING_FIELD',
        message: 'Required field is missing',
        status: 400
      }
    };

    const mappedError = multerErrorMap[err.code] || {
      code: 'UPLOAD_ERROR',
      message: 'File upload error occurred',
      status: 400
    };

    return {
      success: false,
      error: mappedError.message,
      code: mappedError.code,
      status: mappedError.status,
      details: {
        originalError: err.message,
        field: err.field || 'unknown'
      }
    };
  }

  // Default error response
  const statusCode = err.statusCode || err.status || 500;
  const isProduction = process.env.NODE_ENV === 'production';

  return {
    success: false,
    error: isProduction ? 'An error occurred while processing your request' : err.message,
    code: 'INTERNAL_ERROR',
    ...(err.details && { details: err.details }),
    ...(!isProduction && { stack: err.stack })
  };
}

/**
 * Handle Supabase-specific errors
 */
function handleSupabaseError(err) {
  const errorMap = {
    '23505': {
      // Unique constraint violation
      code: 'DUPLICATE_ENTRY',
      message: 'This record already exists',
      status: 409
    },
    '23503': {
      // Foreign key violation
      code: 'REFERENCE_NOT_FOUND',
      message: 'Referenced record not found',
      status: 404
    },
    '42P01': {
      // Table doesn't exist
      code: 'TABLE_NOT_FOUND',
      message: 'Database table not found',
      status: 500
    },
    'PGRST116': {
      // Row not found
      code: 'RECORD_NOT_FOUND',
      message: 'Record not found',
      status: 404
    }
  };

  const mappedError = errorMap[err.code] || {
    code: 'DATABASE_ERROR',
    message: 'A database error occurred',
    status: 500
  };

  return {
    success: false,
    error: mappedError.message,
    code: mappedError.code,
    ...(process.env.NODE_ENV === 'development' && {
      details: {
        db_code: err.code,
        db_message: err.message
      }
    })
  };
}

/**
 * Determine HTTP status code from error
 */
function getStatusCode(err) {
  if (err instanceof AppError) {
    return err.statusCode;
  }

  // Circuit breaker returns 503 Service Unavailable
  if (err instanceof CircuitBreakerOpenError) {
    return 503;
  }

  // Multer errors return 400 Bad Request
  if (err instanceof multer.MulterError) {
    const multerErrorMap = {
      'LIMIT_FILE_SIZE': 400,
      'LIMIT_FILE_COUNT': 400,
      'LIMIT_FIELD_KEY': 400,
      'LIMIT_FIELD_VALUE': 400,
      'LIMIT_FIELD_COUNT': 400,
      'LIMIT_UNEXPECTED_FILE': 400,
      'MISSING_FIELD': 400
    };
    return multerErrorMap[err.code] || 400;
  }

  if (err.statusCode || err.status) {
    return err.statusCode || err.status;
  }

  // Handle specific error types
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return 401;
  }

  if (err.code === '23505') return 409; // Duplicate entry
  if (err.code === '23503' || err.code === 'PGRST116') return 404; // Not found

  return 500; // Default
}

/**
 * Main error handling middleware
 */
function errorHandler(err, req, res, next) {
  // Log error
  const statusCode = getStatusCode(err);

  // Strip query params from logged URL to prevent token leakage
  const safeUrl = req.originalUrl?.split('?')[0] || req.originalUrl;

  if (statusCode >= 500) {
    logger.error({
      message: err.message,
      stack: err.stack,
      url: safeUrl,
      method: req.method,
      ip: req.ip,
      userId: req.user?.id,
      errorCode: err.errorCode || err.code
    });
  } else {
    logger.warn({
      message: err.message,
      url: safeUrl,
      method: req.method,
      userId: req.user?.id,
      errorCode: err.errorCode || err.code
    });
  }

  // Format and send error response
  const errorResponse = formatErrorResponse(err, req);

  res.status(statusCode).json(errorResponse);
}

/**
 * 404 Not Found handler
 */
function notFoundHandler(req, res, next) {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found',
    code: 'ENDPOINT_NOT_FOUND',
    details: {
      method: req.method,
      path: req.originalUrl
    }
  });
}

/**
 * Async route wrapper to catch errors in async functions
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Validate request and throw errors
 */
function validateRequest(validationResult) {
  return (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: {
          errors: errors.array().map(err => ({
            field: err.path || err.param,
            message: err.msg,
            value: err.value
          }))
        }
      });
    }
    next();
  };
}

module.exports = {
  errorHandler,
  notFoundHandler,
  asyncHandler,
  validateRequest,
  formatErrorResponse
};
