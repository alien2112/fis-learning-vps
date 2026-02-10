// Import with `import * as Sentry from "@sentry/node"` if you are using ESM
const Sentry = require("@sentry/node");

// Ensure Sentry is initialized as early as possible
const dsn = process.env.SENTRY_DSN;

if (dsn) {
    Sentry.init({
        dsn,
        sendDefaultPii: false,
        enableTracing: process.env.NODE_ENV === 'production',
        environment: process.env.NODE_ENV || 'development',
    });
} else if (process.env.NODE_ENV === 'production') {
    console.warn('SENTRY_DSN not set - error tracking disabled in production');
}

module.exports = Sentry;
