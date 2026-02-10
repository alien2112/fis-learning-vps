/**
 * Custom Error Classes and Error Codes
 * Task 9: Comprehensive Error Handling
 */

/**
 * Base Application Error
 */
class AppError extends Error {
  constructor(message, statusCode, errorCode, details = {}) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
    this.isOperational = true; // Distinguishes operational errors from programming errors

    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      success: false,
      error: this.message,
      code: this.errorCode,
      ...(Object.keys(this.details).length > 0 && { details: this.details }),
      ...(process.env.NODE_ENV === 'development' && { stack: this.stack })
    };
  }
}

/**
 * Validation Error (400)
 */
class ValidationError extends AppError {
  constructor(message, details = {}) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

/**
 * Authentication Error (401)
 */
class AuthenticationError extends AppError {
  constructor(message = 'Authentication required', details = {}) {
    super(message, 401, 'AUTHENTICATION_ERROR', details);
  }
}

/**
 * Authorization Error (403)
 */
class AuthorizationError extends AppError {
  constructor(message = 'Access denied', details = {}) {
    super(message, 403, 'AUTHORIZATION_ERROR', details);
  }
}

/**
 * Not Found Error (404)
 */
class NotFoundError extends AppError {
  constructor(resource, details = {}) {
    super(`${resource} not found`, 404, `${resource.toUpperCase().replace(/\s+/g, '_')}_NOT_FOUND`, details);
  }
}

/**
 * Material-specific errors
 */
class MaterialNotFoundError extends AppError {
  constructor(materialId) {
    super(
      'Material not found',
      404,
      'MATERIAL_NOT_FOUND',
      { material_id: materialId }
    );
  }
}

class MaterialAccessDeniedError extends AppError {
  constructor(materialId) {
    super(
      'You do not have permission to access this material',
      403,
      'MATERIAL_ACCESS_DENIED',
      { material_id: materialId }
    );
  }
}

/**
 * Conversation-specific errors
 */
class ConversationNotFoundError extends AppError {
  constructor(conversationId) {
    super(
      'Conversation not found',
      404,
      'CONVERSATION_NOT_FOUND',
      { conversation_id: conversationId }
    );
  }
}

class ConversationAccessDeniedError extends AppError {
  constructor(conversationId) {
    super(
      'You do not have permission to access this conversation',
      403,
      'CONVERSATION_ACCESS_DENIED',
      { conversation_id: conversationId }
    );
  }
}

/**
 * File and OCR errors
 */
class FileNotFoundError extends AppError {
  constructor(filename, details = {}) {
    super(
      'File not found or could not be accessed',
      404,
      'FILE_NOT_FOUND',
      { filename, ...details }
    );
  }
}

class OCRExtractionError extends AppError {
  constructor(message = 'Failed to extract text from file', details = {}) {
    super(message, 500, 'OCR_EXTRACTION_FAILED', details);
  }
}

class UnsupportedFileTypeError extends AppError {
  constructor(fileType, supportedTypes = []) {
    super(
      `Unsupported file type: ${fileType}`,
      400,
      'UNSUPPORTED_FILE_TYPE',
      {
        file_type: fileType,
        supported_types: supportedTypes
      }
    );
  }
}

/**
 * AI Service errors
 */
class AIServiceError extends AppError {
  constructor(message = 'AI service encountered an error', details = {}) {
    super(message, 500, 'AI_SERVICE_ERROR', details);
  }
}

class LLMAPIError extends AppError {
  constructor(provider, originalError = null, details = {}) {
    super(
      `Failed to communicate with AI provider: ${provider}`,
      502,
      'LLM_API_ERROR',
      {
        provider,
        ...(originalError && { original_error: originalError.message }),
        ...details
      }
    );
  }
}

class RateLimitError extends AppError {
  constructor(retryAfter = null) {
    super(
      'Rate limit exceeded. Please try again later.',
      429,
      'RATE_LIMIT_EXCEEDED',
      {
        ...(retryAfter && { retry_after: retryAfter }),
        message: 'You have made too many requests. Please wait before trying again.'
      }
    );
  }
}

class QuotaExceededError extends AppError {
  constructor(quotaType = 'general', details = {}) {
    super(
      'Your usage quota has been exceeded',
      429,
      'QUOTA_EXCEEDED',
      {
        quota_type: quotaType,
        ...details
      }
    );
  }
}

class TimeoutError extends AppError {
  constructor(operation = 'operation', timeout = null) {
    super(
      `Operation timed out: ${operation}`,
      504,
      'TIMEOUT_ERROR',
      {
        operation,
        ...(timeout && { timeout_seconds: timeout })
      }
    );
  }
}

/**
 * Input validation errors
 */
class InvalidInputError extends AppError {
  constructor(field, reason, details = {}) {
    super(
      `Invalid input for field '${field}': ${reason}`,
      400,
      'INVALID_INPUT',
      { field, reason, ...details }
    );
  }
}

class MessageTooLongError extends AppError {
  constructor(currentLength, maxLength = 2000) {
    super(
      `Message exceeds maximum length of ${maxLength} characters`,
      400,
      'MESSAGE_TOO_LONG',
      {
        current_length: currentLength,
        max_length: maxLength
      }
    );
  }
}

/**
 * Cache errors
 */
class CacheNotFoundError extends AppError {
  constructor(cacheKey, details = {}) {
    super(
      'Cached data not found',
      404,
      'CACHE_NOT_FOUND',
      { cache_key: cacheKey, ...details }
    );
  }
}

/**
 * Error code constants for easy reference
 */
const ErrorCodes = {
  // General
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  AUTHENTICATION_ERROR: 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR: 'AUTHORIZATION_ERROR',
  INTERNAL_ERROR: 'INTERNAL_ERROR',

  // Materials
  MATERIAL_NOT_FOUND: 'MATERIAL_NOT_FOUND',
  MATERIAL_ACCESS_DENIED: 'MATERIAL_ACCESS_DENIED',

  // Conversations
  CONVERSATION_NOT_FOUND: 'CONVERSATION_NOT_FOUND',
  CONVERSATION_ACCESS_DENIED: 'CONVERSATION_ACCESS_DENIED',

  // Files and OCR
  FILE_NOT_FOUND: 'FILE_NOT_FOUND',
  OCR_EXTRACTION_FAILED: 'OCR_EXTRACTION_FAILED',
  UNSUPPORTED_FILE_TYPE: 'UNSUPPORTED_FILE_TYPE',

  // AI Services
  AI_SERVICE_ERROR: 'AI_SERVICE_ERROR',
  LLM_API_ERROR: 'LLM_API_ERROR',
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  QUOTA_EXCEEDED: 'QUOTA_EXCEEDED',
  TIMEOUT_ERROR: 'TIMEOUT_ERROR',

  // Input validation
  INVALID_INPUT: 'INVALID_INPUT',
  MESSAGE_TOO_LONG: 'MESSAGE_TOO_LONG',

  // Cache
  CACHE_NOT_FOUND: 'CACHE_NOT_FOUND'
};

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  MaterialNotFoundError,
  MaterialAccessDeniedError,
  ConversationNotFoundError,
  ConversationAccessDeniedError,
  FileNotFoundError,
  OCRExtractionError,
  UnsupportedFileTypeError,
  AIServiceError,
  LLMAPIError,
  RateLimitError,
  QuotaExceededError,
  TimeoutError,
  InvalidInputError,
  MessageTooLongError,
  CacheNotFoundError,
  ErrorCodes
};
