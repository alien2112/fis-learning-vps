/**
 * Environment Variable Validation
 * Validates all required environment variables at startup
 */

const logger = require('./logger');

const REQUIRED_ENV_VARS = {
  SUPABASE_URL: {
    required: true,
    description: 'Supabase project URL',
  },
  SUPABASE_ANON_KEY: {
    required: true,
    description: 'Supabase anonymous key',
  },
  SUPABASE_SERVICE_KEY: {
    required: false,
    description: 'Supabase service role key (optional, but recommended for admin operations)',
  },
};

const OPTIONAL_ENV_VARS = {
  HOST: {
    default: '0.0.0.0',
    description: 'Server host (0.0.0.0 for all interfaces, localhost for local only)',
  },
  PORT: {
    default: '3000',
    description: 'Server port',
  },
  NODE_ENV: {
    default: 'development',
    description: 'Node environment (development, production, test)',
    validate: (value) => ['development', 'production', 'test'].includes(value),
  },
  REDIS_HOST: {
    default: 'localhost',
    description: 'Redis host',
  },
  REDIS_PORT: {
    default: '6379',
    description: 'Redis port',
    validate: (value) => {
      const port = parseInt(value);
      return !isNaN(port) && port > 0 && port < 65536;
    },
  },
  REDIS_ENABLED: {
    default: 'true',
    description: 'Enable Redis caching',
    validate: (value) => ['true', 'false', '1', '0'].includes(value),
  },
  CORS_ORIGINS: {
    default: 'http://localhost:3000,http://localhost:5173',
    description: 'Comma-separated list of allowed CORS origins',
  },
  API_PREFIX: {
    default: '/api/v1',
    description: 'API route prefix',
  },
  LOGS_DIR: {
    default: 'logs',
    description: 'Directory for log files',
  },
  ENABLE_FILE_LOGGING: {
    default: 'false',
    description: 'Enable file logging',
    validate: (value) => ['true', 'false', '1', '0'].includes(value),
  },
  AI_PROVIDER: {
    default: 'mock',
    description: 'AI provider (openai, gemini, mock)',
  },
  OPENAI_API_KEY: {
    required: false,
    description: 'OpenAI API key (required if AI_PROVIDER is openai)',
  },
  GEMINI_API_KEY: {
    required: false,
    description: 'Google Gemini API key (required if AI_PROVIDER is gemini)',
  },
  STORAGE_BUCKET_NAME: {
    default: 'study-materials',
    description: 'Supabase storage bucket name',
  },
  FIREBASE_SERVICE_ACCOUNT_JSON: {
    required: false,
    description: 'Firebase service account JSON string for FCM push notifications',
  },
  FIREBASE_SERVICE_ACCOUNT_PATH: {
    required: false,
    description: 'Path to Firebase service account JSON file',
  },
  AUDIT_LOG_RETENTION_DAYS: {
    default: '90',
    description: 'Number of days to retain audit logs',
    validate: (value) => {
      const days = parseInt(value);
      return !isNaN(days) && days > 0;
    },
  },
};

/**
 * Validate environment variables
 */
function validateEnv() {
  const errors = [];
  const warnings = [];

  // Check required variables
  for (const [key, config] of Object.entries(REQUIRED_ENV_VARS)) {
    if (config.required && !process.env[key]) {
      errors.push(`Missing required environment variable: ${key} (${config.description})`);
    }
  }

  // Validate optional variables
  for (const [key, config] of Object.entries(OPTIONAL_ENV_VARS)) {
    const value = process.env[key];
    
    if (value && config.validate) {
      if (!config.validate(value)) {
        errors.push(`Invalid value for ${key}: ${value} (${config.description})`);
      }
    }

    // Set defaults if not provided
    if (!value && config.default) {
      process.env[key] = config.default;
      logger.debug(`Using default value for ${key}: ${config.default}`);
    }
  }

  // Conditional validation
  if (process.env.AI_PROVIDER === 'openai' && !process.env.OPENAI_API_KEY) {
    warnings.push('AI_PROVIDER is set to openai but OPENAI_API_KEY is not provided');
  }

  if (process.env.AI_PROVIDER === 'gemini' && !process.env.GEMINI_API_KEY) {
    warnings.push('AI_PROVIDER is set to gemini but GEMINI_API_KEY is not provided');
  }

  // CRITICAL: DEV_MODE_SKIP_EXPIRY is REMOVED - always reject if set to true
  if (process.env.DEV_MODE_SKIP_EXPIRY === 'true') {
    errors.push('DEV_MODE_SKIP_EXPIRY is deprecated and must not be true. Auth bypass has been removed for security.');
  }

  // Production-specific validation
  if (process.env.NODE_ENV === 'production') {

    if (!process.env.SENTRY_DSN) {
      warnings.push('SENTRY_DSN not set in production - error tracking disabled');
    }

    if (!process.env.SUPABASE_SERVICE_KEY) {
      errors.push('SUPABASE_SERVICE_KEY is required in production for admin operations');
    }

    if (process.env.AI_PROVIDER === 'mock') {
      warnings.push('Using mock AI provider in production - this should only be for testing');
    }

    if (!process.env.REDIS_HOST || process.env.REDIS_HOST === 'localhost') {
      warnings.push('Redis host is localhost in production - ensure this is intentional');
    }

    if (process.env.REDIS_ENABLED === 'false') {
      warnings.push('Redis is disabled in production - cache will not work and rate limiting will use memory');
    }

    if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON && !process.env.FIREBASE_SERVICE_ACCOUNT_PATH) {
      warnings.push('Firebase not configured - push notifications will be disabled');
    }

    // Ensure CORS is properly configured
    if (!process.env.CORS_ORIGINS) {
      errors.push('CORS_ORIGINS must be explicitly set in production');
    }
  }

  // Log warnings
  if (warnings.length > 0) {
    logger.warn('Environment variable warnings:');
    warnings.forEach(warning => logger.warn(`  - ${warning}`));
  }

  // Throw error if required variables are missing
  if (errors.length > 0) {
    logger.error('Environment variable validation failed:');
    errors.forEach(error => logger.error(`  - ${error}`));
    throw new Error('Environment variable validation failed. Please check your .env file.');
  }

  logger.info('Environment variables validated successfully');
}

module.exports = {
  validateEnv,
  REQUIRED_ENV_VARS,
  OPTIONAL_ENV_VARS,
};
