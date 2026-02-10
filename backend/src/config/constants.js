/**
 * Application Constants
 * Central location for all magic numbers and configuration values
 */

module.exports = {
  // AI Service Constants
  AI: {
    CONVERSATION_HISTORY_LIMIT: 10, // Number of messages to include in conversation context
    MATERIAL_CONTEXT_MAX_CHARS: 4000, // Maximum characters for material context
    MIN_CONTENT_LENGTH_FOR_SUMMARY: 10, // Minimum content length to summarize
    MAX_CACHED_SUMMARIES_LIMIT: 200, // Maximum number of cached summaries per query

    // Token estimates (when actual counts not available)
    DEFAULT_TOKENS: {
      QUIZ: { prompt: 500, completion: 1000, total: 1500 },
      QUESTIONS: { prompt: 300, completion: 700, total: 1000 },
      STUDY_PLAN: { prompt: 600, completion: 1200, total: 1800 },
      SUMMARY: { prompt: 400, completion: 400, total: 800 },
      CHAT: { prompt: 200, completion: 300, total: 500 }
    },

    // Cost estimates in USD (when actual costs not available)
    DEFAULT_COSTS: {
      QUIZ: 0.03,
      QUESTIONS: 0.02,
      STUDY_PLAN: 0.036,
      SUMMARY: 0.016,
      CHAT: 0.01
    },

    // Retry configuration
    MAX_RETRIES: 3,
    RETRY_BASE_DELAY_MS: 1000, // Base delay for exponential backoff
    RETRYABLE_STATUS_CODES: [429, 500, 502, 503, 504],

    // Summary length limits (in words)
    SUMMARY_LENGTH_LIMITS: {
      short: 100,
      medium: 300,
      long: 500
    },

    // Token limits for different summary lengths
    SUMMARY_TOKEN_LIMITS: {
      short: 1000,
      medium: 2000,
      long: 3000
    }
  },

  // Rate Limiting Constants
  RATE_LIMIT: {
    CACHE_TTL_SECONDS: 60, // How long to cache rate limit results
    WINDOW_FLOOR_DIVISOR: 60 * 1000, // For calculating window ID from timestamp
  },

  // Cache Constants
  CACHE: {
    PATTERN_DELETE_BATCH_SIZE: 1000, // Batch size for pattern-based deletion
    DEFAULT_TTL_SECONDS: 3600, // 1 hour default TTL
    SCAN_COUNT: 100 // Number of keys to scan at once
  },

  // Pagination Constants
  PAGINATION: {
    DEFAULT_LIMIT: 50,
    MAX_LIMIT: 200,
    DEFAULT_PAGE: 1
  },

  // Request Constants
  REQUEST: {
    MAX_MESSAGE_LENGTH: 2000,
    DEFAULT_TIMEOUT_MS: 30000,
    BODY_LIMIT: '10mb'
  },

  // Localization Constants
  LOCALIZATION: {
    SUPPORTED_LOCALES: ['en', 'ar'], // English and Arabic
    DEFAULT_LOCALE: 'en',
    FALLBACK_LOCALE: 'en',

    // Cache TTLs for localized content
    CACHE_TTL: {
      STATIC_CONTENT: 3600,   // 1 hour - Rewards, categories, FAQ
      DYNAMIC_CONTENT: 300,   // 5 minutes - Calendar events
      USER_SETTINGS: 300      // 5 minutes - User preferences
    }
  },

  // Parent Link Constants
  PARENT_LINK: {
    // QR Token Configuration
    QR_TOKEN_BYTES: 32,
    QR_EXPIRY_MINUTES: parseInt(process.env.QR_EXPIRY_MINUTES, 10) || 15, // 15 minutes default, configurable via env
    QR_PREFIX: 'FISLINK:v1:',

    // Manual Link Code Configuration
    // 6-character code with ambiguous characters removed (0,O,I,L,1)
    LINK_CODE: {
      LENGTH: 6,
      CHARSET: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', // 30 chars (excludes 0,O,I,L,1)
      MAX_FAILED_ATTEMPTS: 5,           // Max failed attempts before lockout
      LOCKOUT_DURATION_MINUTES: 15,     // Lockout duration after max attempts
      RATE_LIMIT_WINDOW_MINUTES: 5      // Window for counting failed attempts
    },

    // Request Configuration
    REQUEST_EXPIRY_HOURS: 24,

    // Weekly Goals (configurable defaults)
    WEEKLY_GOALS: {
      STUDY_TIME_MINUTES: 600,  // 10 hours
      QUIZZES_COMPLETED: 12
    },

    // Query Limits
    MAX_QUIZ_ATTEMPTS_PER_QUERY: 500,
    MAX_ACTIVITY_ITEMS: 100,
    MAX_EVENTS_PER_QUERY: 200,
    MAX_NOTIFICATIONS_PER_QUERY: 100,

    // Cache TTLs (in seconds)
    CACHE_TTL: {
      PARENT_HOME: 60,           // 1 minute - frequently changing data
      CHILD_PROGRESS: 120,       // 2 minutes
      CHILD_REPORTS: 300,        // 5 minutes
      CHILD_SCHEDULE: 300,       // 5 minutes
      CHILD_DASHBOARD: 120,      // 2 minutes
      GAMIFICATION_STATS: 300,   // 5 minutes
      LINKED_CHILDREN: 60,       // 1 minute
      CHILD_SUMMARY: 60,         // 1 minute - lightweight stats
      CHILDREN_OVERVIEW: 60      // 1 minute - all children summaries
    },

    // Cache Key Prefixes
    CACHE_KEYS: {
      PARENT_HOME: 'parent:home',
      CHILD_PROGRESS: 'parent:child:progress',
      CHILD_REPORTS: 'parent:child:reports',
      CHILD_SCHEDULE: 'parent:child:schedule',
      CHILD_DASHBOARD: 'parent:child:dashboard',
      GAMIFICATION_STATS: 'parent:child:gamification',
      LINKED_CHILDREN: 'parent:children',
      CHILD_SUMMARY: 'parent:child:summary',
      CHILDREN_OVERVIEW: 'parent:children:overview'
    }
  }
};
