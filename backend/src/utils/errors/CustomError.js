/**
 * Base Custom Error Class
 */
class CustomError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      error: {
        code: this.code,
        message: this.message,
        details: this.details,
      },
    };
  }
}

/**
 * Validation Error (400)
 */
class ValidationError extends CustomError {
  constructor(message, details = null) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

/**
 * Authentication Error (401)
 */
class AuthenticationError extends CustomError {
  constructor(message = 'Authentication failed', details = null) {
    super(message, 401, 'AUTHENTICATION_ERROR', details);
  }
}

/**
 * Authorization Error (403)
 */
class AuthorizationError extends CustomError {
  constructor(message = 'Insufficient permissions', details = null) {
    super(message, 403, 'AUTHORIZATION_ERROR', details);
  }
}

/**
 * Not Found Error (404)
 */
class NotFoundError extends CustomError {
  constructor(resource = 'Resource', details = null) {
    super(`${resource} not found`, 404, 'NOT_FOUND', details);
  }
}

/**
 * Conflict Error (409)
 */
class ConflictError extends CustomError {
  constructor(message, details = null) {
    super(message, 409, 'CONFLICT_ERROR', details);
  }
}

/**
 * Rate Limit Error (429)
 */
class RateLimitError extends CustomError {
  constructor(message = 'Too many requests', retryAfter = null) {
    super(message, 429, 'RATE_LIMIT_ERROR', { retryAfter });
  }
}

/**
 * Database Error (500)
 */
class DatabaseError extends CustomError {
  constructor(message = 'Database operation failed', details = null) {
    super(message, 500, 'DATABASE_ERROR', details);
  }
}

/**
 * External API Error (502)
 */
class ExternalAPIError extends CustomError {
  constructor(service = 'External service', message = 'Service unavailable', details = null) {
    super(`${service}: ${message}`, 502, 'EXTERNAL_API_ERROR', details);
  }
}

/**
 * Account Locked Error (423)
 */
class AccountLockedError extends CustomError {
  constructor(lockedUntil = null) {
    super(
      'Account temporarily locked due to failed login attempts',
      423,
      'ACCOUNT_LOCKED',
      { lockedUntil }
    );
  }
}

/**
 * Token Expired Error (401)
 */
class TokenExpiredError extends CustomError {
  constructor(message = 'Token has expired') {
    super(message, 401, 'TOKEN_EXPIRED');
  }
}

/**
 * Invalid Token Error (401)
 */
class InvalidTokenError extends CustomError {
  constructor(message = 'Invalid token') {
    super(message, 401, 'INVALID_TOKEN');
  }
}

module.exports = {
  CustomError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  DatabaseError,
  ExternalAPIError,
  AccountLockedError,
  TokenExpiredError,
  InvalidTokenError,
};
