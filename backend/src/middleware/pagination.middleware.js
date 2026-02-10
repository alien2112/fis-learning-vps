// =============================================================================
// BUG FIX - 2025-01-20
// Phase 1.5: Fixed incorrect import path (was: ../utils/errors/CustomError)
// Original: const { ValidationError } = require('../utils/errors/CustomError');
// =============================================================================
const { ValidationError } = require('../utils/errors');

/**
 * Pagination middleware
 * Adds pagination parameters to req object
 */
const paginate = (req, res, next) => {
  // Get pagination params from query
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;

  // Validate pagination params
  if (page < 1) {
    throw new ValidationError('Page number must be greater than 0');
  }

  if (limit < 1 || limit > 100) {
    throw new ValidationError('Limit must be between 1 and 100');
  }

  // Calculate offset
  const offset = (page - 1) * limit;

  // Attach pagination to request
  req.pagination = {
    page,
    limit,
    offset,
  };

  // Helper to build pagination response
  req.paginatedResponse = (data, total) => {
    const totalPages = Math.ceil(total / limit);
    const hasNext = page < totalPages;
    const hasPrev = page > 1;

    return {
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNext,
        hasPrev,
      },
    };
  };

  next();
};

/**
 * Cursor-based pagination middleware
 * Better for real-time data and large datasets
 */
const cursorPaginate = (req, res, next) => {
  const cursor = req.query.cursor || null;
  const limit = parseInt(req.query.limit) || 20;

  // Validate limit
  if (limit < 1 || limit > 100) {
    throw new ValidationError('Limit must be between 1 and 100');
  }

  // Attach cursor pagination to request
  req.cursorPagination = {
    cursor,
    limit,
  };

  // Helper to build cursor response
  req.cursorResponse = (data, hasMore, nextCursor = null) => {
    return {
      data,
      pagination: {
        limit,
        hasMore,
        nextCursor,
        prevCursor: cursor,
      },
    };
  };

  next();
};

module.exports = {
  paginate,
  cursorPaginate,
};
