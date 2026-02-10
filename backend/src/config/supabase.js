/**
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20 (Updated 2026-01-31)
 * Phase 3.4: Supabase Configuration with Connection Pooler Support
 * Phase 1 (2026-01-31): Added query timeout enforcement
 *
 * For 50k+ concurrent users, use Supabase's connection pooler (PgBouncer)
 * to avoid exhausting the database connection limit.
 *
 * Environment variables:
 *   SUPABASE_URL=                   - Standard Supabase URL
 *   SUPABASE_POOLER_URL=            - Connection pooler URL (transaction mode)
 *   SUPABASE_ANON_KEY=              - Anonymous key
 *   SUPABASE_SERVICE_KEY=           - Service role key (admin)
 *   SUPABASE_USE_POOLER=true        - Enable connection pooler (default: true in production)
 *   SUPABASE_REQUEST_TIMEOUT=10000  - Request timeout in ms (default: 10s)
 *
 * Connection pooler modes:
 *   - Transaction mode: Best for short-lived queries (recommended)
 *   - Session mode: Use for long-running connections
 *
 * To use pooler, set SUPABASE_POOLER_URL to your pooler endpoint, e.g.:
 *   https://[project-ref].pooler.supabase.com
 *
 * Rollback: Set SUPABASE_USE_POOLER=false
 * =============================================================================
 */

const { createClient } = require('@supabase/supabase-js');
const logger = require('./logger');

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2026-01-31
// Phase 1: Query timeout enforcement using AbortController
// Prevents connection pool exhaustion from slow/hanging queries
// =============================================================================

/**
 * TimeoutError class for query timeout identification
 */
class QueryTimeoutError extends Error {
  constructor(timeoutMs, operation = 'query') {
    super(`Supabase ${operation} timed out after ${timeoutMs}ms`);
    this.name = 'QueryTimeoutError';
    this.code = 'QUERY_TIMEOUT';
    this.timeoutMs = timeoutMs;
    this.operation = operation;
  }
}

// Configuration
const supabaseUrl = process.env.SUPABASE_URL;
const supabasePoolerUrl = process.env.SUPABASE_POOLER_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const requestTimeout = parseInt(process.env.SUPABASE_REQUEST_TIMEOUT) || 10000;

// Use pooler in production by default if SUPABASE_POOLER_URL is set
const usePooler = process.env.SUPABASE_USE_POOLER !== 'false' &&
                  process.env.NODE_ENV === 'production' &&
                  !!supabasePoolerUrl;

// Determine which URL to use
const effectiveUrl = usePooler ? supabasePoolerUrl : supabaseUrl;

if (!supabaseUrl || !supabaseAnonKey) {
  logger.error('Missing Supabase environment variables: SUPABASE_URL and SUPABASE_ANON_KEY are required');
  process.exit(1);
}

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2026-01-31
// Phase 1: Connection pooler is now REQUIRED in production
// Without pooler, Supabase free tier (60 connections) exhausts at ~1k concurrent users
// Set SUPABASE_POOLER_OPTIONAL=true to bypass (not recommended)
// =============================================================================
const poolerOptional = process.env.SUPABASE_POOLER_OPTIONAL === 'true';

if (process.env.NODE_ENV === 'production' && !supabasePoolerUrl) {
  if (poolerOptional) {
    logger.warn('SUPABASE_POOLER_URL not set in production - connection pooler disabled.');
    logger.warn('This may cause connection exhaustion under high load (60 connection limit).');
    logger.warn('Set SUPABASE_POOLER_URL to enable pooler or remove SUPABASE_POOLER_OPTIONAL to enforce.');
  } else {
    logger.error('===========================================================================');
    logger.error('CRITICAL: SUPABASE_POOLER_URL is REQUIRED in production');
    logger.error('===========================================================================');
    logger.error('Without connection pooling, database connections will exhaust at ~1k users.');
    logger.error('Supabase free tier has only 60 direct connections.');
    logger.error('');
    logger.error('To fix:');
    logger.error('  1. Set SUPABASE_POOLER_URL to your pooler endpoint:');
    logger.error('     SUPABASE_POOLER_URL=https://[project-ref].pooler.supabase.com');
    logger.error('');
    logger.error('  2. OR temporarily bypass (NOT RECOMMENDED for production):');
    logger.error('     SUPABASE_POOLER_OPTIONAL=true');
    logger.error('===========================================================================');
    process.exit(1);
  }
}

// Log connection mode
if (usePooler) {
  logger.info('Supabase: Using connection pooler for high-traffic scalability');
} else if (supabasePoolerUrl && process.env.NODE_ENV === 'production') {
  logger.info('Supabase: Pooler URL available but SUPABASE_USE_POOLER=false');
} else {
  logger.info('Supabase: Using direct connection (standalone mode)');
}

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2025-01-20
// Phase 3.4: Configure clients with pooler-aware settings
// =============================================================================

// Client options for pooler mode
const poolerOptions = {
  auth: {
    autoRefreshToken: true,
    persistSession: false
  },
  db: {
    // For transaction mode pooler, disable prepared statements
    // as they don't work well with connection pooling
    schema: 'public'
  },
  global: {
    headers: {
      // Add custom header for tracing
      'x-connection-mode': usePooler ? 'pooler' : 'direct'
    }
  }
};

// Client options for direct connection
const directOptions = {
  auth: {
    autoRefreshToken: true,
    persistSession: false
  }
};

// Select options based on connection mode
const clientOptions = usePooler ? poolerOptions : directOptions;
const adminOptions = usePooler ? {
  ...poolerOptions,
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
} : {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
};

// Client for public operations (respects RLS)
// =============================================================================
// ORIGINAL CODE (before 2025-01-20):
// const supabase = createClient(supabaseUrl, supabaseAnonKey);
// =============================================================================
const supabase = createClient(effectiveUrl, supabaseAnonKey, clientOptions);

// Admin client for server-side operations (bypasses RLS)
// =============================================================================
// ORIGINAL CODE (before 2025-01-20):
// const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
//   auth: {
//     autoRefreshToken: false,
//     persistSession: false
//   }
// });
// =============================================================================
const supabaseAdmin = createClient(
  effectiveUrl,
  supabaseServiceKey || supabaseAnonKey,
  adminOptions
);

// Export connection info for debugging
const connectionInfo = {
  mode: usePooler ? 'pooler' : 'direct',
  url: effectiveUrl?.replace(/\/\/.*@/, '//***@') || 'not-set', // Mask credentials
  poolerAvailable: !!supabasePoolerUrl,
  requestTimeout
};

/**
 * Health check for Supabase connection
 * @returns {Promise<{healthy: boolean, latencyMs: number, error?: string}>}
 */
async function checkHealth() {
  const start = Date.now();
  try {
    // Simple query to check connection
    const { error } = await supabaseAdmin
      .from('users')
      .select('id', { count: 'exact', head: true })
      .limit(1);

    const latencyMs = Date.now() - start;

    if (error) {
      return {
        healthy: false,
        latencyMs,
        error: error.message
      };
    }

    return {
      healthy: true,
      latencyMs,
      mode: connectionInfo.mode
    };
  } catch (error) {
    return {
      healthy: false,
      latencyMs: Date.now() - start,
      error: error.message
    };
  }
}

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2026-01-31
// Phase 1: Query timeout utilities
// =============================================================================

/**
 * Create an AbortController with timeout
 * @param {number} timeoutMs - Timeout in milliseconds (defaults to SUPABASE_REQUEST_TIMEOUT)
 * @returns {{ controller: AbortController, timeoutId: NodeJS.Timeout, cleanup: Function }}
 */
function createTimeout(timeoutMs = requestTimeout) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  return {
    controller,
    timeoutId,
    signal: controller.signal,
    cleanup: () => clearTimeout(timeoutId),
  };
}

/**
 * Execute a Supabase query with timeout
 * Wraps any Supabase query builder to enforce timeout
 *
 * @param {Function} queryFn - Function that receives AbortSignal and returns Supabase query
 * @param {Object} options - Options
 * @param {number} options.timeout - Timeout in ms (default: SUPABASE_REQUEST_TIMEOUT)
 * @param {string} options.operation - Operation name for error messages
 * @returns {Promise<{data: any, error: any}>}
 *
 * @example
 * // Basic usage
 * const result = await withTimeout(
 *   (signal) => supabaseAdmin.from('users').select('*').abortSignal(signal),
 *   { timeout: 5000, operation: 'fetch users' }
 * );
 *
 * @example
 * // With RPC call
 * const result = await withTimeout(
 *   (signal) => supabaseAdmin.rpc('my_function', { p_id: 123 }).abortSignal(signal),
 *   { timeout: 30000, operation: 'run my_function' }
 * );
 */
async function withTimeout(queryFn, options = {}) {
  const {
    timeout = requestTimeout,
    operation = 'query',
  } = options;

  const { controller, timeoutId, cleanup } = createTimeout(timeout);

  try {
    const result = await queryFn(controller.signal);
    cleanup();
    return result;
  } catch (error) {
    cleanup();

    // Check if it was an abort (timeout)
    if (error.name === 'AbortError' || controller.signal.aborted) {
      logger.warn('Supabase query timeout', {
        operation,
        timeoutMs: timeout,
      });
      throw new QueryTimeoutError(timeout, operation);
    }

    throw error;
  }
}

/**
 * Execute a Supabase query with timeout (convenience wrapper)
 * Use this for simple queries that return { data, error }
 *
 * @param {Promise} query - Supabase query promise (already built, not a function)
 * @param {Object} options - Options
 * @returns {Promise<{data: any, error: any}>}
 *
 * @example
 * const { data, error } = await queryWithTimeout(
 *   supabaseAdmin.from('users').select('*'),
 *   { timeout: 5000 }
 * );
 */
async function queryWithTimeout(query, options = {}) {
  const {
    timeout = requestTimeout,
    operation = 'query',
  } = options;

  return Promise.race([
    query,
    new Promise((_, reject) => {
      setTimeout(() => {
        reject(new QueryTimeoutError(timeout, operation));
      }, timeout);
    }),
  ]);
}

/**
 * Timeout-aware wrapper for supabaseAdmin
 * Provides same interface but with automatic timeout enforcement
 *
 * @example
 * const { data, error } = await timedQuery
 *   .from('users')
 *   .select('*')
 *   .eq('id', userId)
 *   .timeout(5000)  // Custom timeout
 *   .execute();
 */
const createTimedQueryBuilder = (client) => {
  return {
    /**
     * Start a timed query from a table
     * @param {string} table - Table name
     * @param {Object} options - Query options
     * @returns {Object} Query builder with timeout support
     */
    from: (table, options = {}) => {
      let timeoutMs = requestTimeout;
      let queryBuilder = client.from(table, options);
      let operationName = `query ${table}`;

      return {
        // Proxy all query builder methods
        select: (...args) => {
          queryBuilder = queryBuilder.select(...args);
          return this;
        },
        insert: (...args) => {
          queryBuilder = queryBuilder.insert(...args);
          operationName = `insert ${table}`;
          return this;
        },
        update: (...args) => {
          queryBuilder = queryBuilder.update(...args);
          operationName = `update ${table}`;
          return this;
        },
        delete: (...args) => {
          queryBuilder = queryBuilder.delete(...args);
          operationName = `delete ${table}`;
          return this;
        },
        upsert: (...args) => {
          queryBuilder = queryBuilder.upsert(...args);
          operationName = `upsert ${table}`;
          return this;
        },
        // Filter methods
        eq: (...args) => { queryBuilder = queryBuilder.eq(...args); return this; },
        neq: (...args) => { queryBuilder = queryBuilder.neq(...args); return this; },
        gt: (...args) => { queryBuilder = queryBuilder.gt(...args); return this; },
        gte: (...args) => { queryBuilder = queryBuilder.gte(...args); return this; },
        lt: (...args) => { queryBuilder = queryBuilder.lt(...args); return this; },
        lte: (...args) => { queryBuilder = queryBuilder.lte(...args); return this; },
        like: (...args) => { queryBuilder = queryBuilder.like(...args); return this; },
        ilike: (...args) => { queryBuilder = queryBuilder.ilike(...args); return this; },
        is: (...args) => { queryBuilder = queryBuilder.is(...args); return this; },
        in: (...args) => { queryBuilder = queryBuilder.in(...args); return this; },
        not: (...args) => { queryBuilder = queryBuilder.not(...args); return this; },
        or: (...args) => { queryBuilder = queryBuilder.or(...args); return this; },
        and: (...args) => { queryBuilder = queryBuilder.and(...args); return this; },
        // Modifier methods
        order: (...args) => { queryBuilder = queryBuilder.order(...args); return this; },
        limit: (...args) => { queryBuilder = queryBuilder.limit(...args); return this; },
        range: (...args) => { queryBuilder = queryBuilder.range(...args); return this; },
        single: () => { queryBuilder = queryBuilder.single(); return this; },
        maybeSingle: () => { queryBuilder = queryBuilder.maybeSingle(); return this; },
        // Custom timeout
        timeout: (ms) => { timeoutMs = ms; return this; },
        // Execute with timeout
        execute: () => queryWithTimeout(queryBuilder, { timeout: timeoutMs, operation: operationName }),
        // Also support direct then for Promise interface
        then: (resolve, reject) => queryWithTimeout(queryBuilder, { timeout: timeoutMs, operation: operationName }).then(resolve, reject),
      };
    },

    /**
     * Execute RPC with timeout
     * @param {string} fn - Function name
     * @param {Object} args - Function arguments
     * @param {Object} options - Options including timeout
     * @returns {Promise}
     */
    rpc: (fn, args = {}, options = {}) => {
      const timeoutMs = options.timeout || requestTimeout;
      const query = client.rpc(fn, args, options);
      return queryWithTimeout(query, { timeout: timeoutMs, operation: `rpc ${fn}` });
    },
  };
};

// Create timeout-aware query builder
const timedAdmin = createTimedQueryBuilder(supabaseAdmin);
const timedClient = createTimedQueryBuilder(supabase);

module.exports = {
  supabase,
  supabaseAdmin,
  connectionInfo,       // NEW - 2025-01-20: Export connection info
  usePooler,            // NEW - 2025-01-20: Export pooler status
  checkHealth,          // NEW - 2026-01-21: Health check function
  // NEW - 2026-01-31: Query timeout utilities
  requestTimeout,       // Export configured timeout for reference
  QueryTimeoutError,    // Export error class for instanceof checks
  createTimeout,        // Low-level timeout creation
  withTimeout,          // Flexible timeout wrapper for query functions
  queryWithTimeout,     // Simple timeout wrapper for query promises
  timedAdmin,           // Timeout-aware admin client wrapper
  timedClient,          // Timeout-aware public client wrapper
};



























