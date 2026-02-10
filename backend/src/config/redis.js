/**
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20 (Updated 2026-01-31)
 * Phase 3.3: Redis Configuration with Cluster and Sentinel Support
 *
 * Supports standalone, Redis Cluster, and Redis Sentinel for high availability.
 *
 * Environment variables:
 *   REDIS_ENABLED=true              - Enable/disable Redis
 *   REDIS_MODE=standalone           - 'standalone', 'cluster', or 'sentinel'
 *   REDIS_HOST=localhost            - Redis host (standalone mode)
 *   REDIS_PORT=6379                 - Redis port (standalone mode)
 *   REDIS_PASSWORD=                 - Redis password
 *   REDIS_DB=0                     - Redis database number (standalone/sentinel)
 *   REDIS_CLUSTER_NODES=            - Comma-separated cluster nodes (host:port,host:port)
 *   REDIS_CLUSTER_SCALE_READS=slave - Read from slaves ('master', 'slave', 'all')
 *   REDIS_SENTINEL_NODES=           - Comma-separated sentinel nodes (host:port,host:port)
 *   REDIS_SENTINEL_NAME=mymaster   - Sentinel master group name
 *   REDIS_SENTINEL_PASSWORD=        - Sentinel auth password (optional)
 *
 * Rollback: Set REDIS_MODE=standalone to use single Redis instance
 * =============================================================================
 */

const Redis = require('ioredis');
const logger = require('./logger');

let redisClient = null;

// Configuration
const REDIS_MODE = process.env.REDIS_MODE || 'standalone';
const REDIS_CLUSTER_NODES = process.env.REDIS_CLUSTER_NODES || '';
const REDIS_CLUSTER_SCALE_READS = process.env.REDIS_CLUSTER_SCALE_READS || 'slave';
const REDIS_SENTINEL_NODES = process.env.REDIS_SENTINEL_NODES || '';
const REDIS_SENTINEL_NAME = process.env.REDIS_SENTINEL_NAME || 'mymaster';
const REDIS_SENTINEL_PASSWORD = process.env.REDIS_SENTINEL_PASSWORD || undefined;

/**
 * Parse cluster nodes from environment variable
 * Format: "host1:port1,host2:port2,host3:port3"
 */
function parseClusterNodes(nodesString) {
  if (!nodesString) return [];

  return nodesString.split(',').map(node => {
    const [host, port] = node.trim().split(':');
    return {
      host: host || 'localhost',
      port: parseInt(port) || 6379
    };
  });
}

const createRedisClient = () => {
  // Allow disabling Redis entirely (e.g., local dev without Redis)
  const redisEnabled = process.env.REDIS_ENABLED !== 'false' && process.env.REDIS_ENABLED !== '0';
  if (!redisEnabled) {
    logger.warn('Redis disabled via REDIS_ENABLED flag');
    return null;
  }

  if (redisClient) {
    return redisClient;
  }

  // =============================================================================
  // PERFORMANCE OPTIMIZATION - 2025-01-20
  // Phase 3.3: Redis Cluster support for high availability
  // Original: Single instance only
  // =============================================================================
  if (REDIS_MODE === 'cluster') {
    const clusterNodes = parseClusterNodes(REDIS_CLUSTER_NODES);

    if (clusterNodes.length === 0) {
      logger.error('Redis Cluster mode enabled but REDIS_CLUSTER_NODES is empty');
      logger.warn('Falling back to standalone mode');
      // Fall through to standalone mode
    } else {
      logger.info('Creating Redis Cluster client', {
        nodes: clusterNodes.length,
        scaleReads: REDIS_CLUSTER_SCALE_READS
      });

      redisClient = new Redis.Cluster(clusterNodes, {
        scaleReads: REDIS_CLUSTER_SCALE_READS,
        redisOptions: {
          password: process.env.REDIS_PASSWORD || undefined,
          maxRetriesPerRequest: 3,
          connectTimeout: 10000,
          retryStrategy: (times) => {
            const delay = Math.min(times * 100, 3000);
            logger.warn(`Redis Cluster retry attempt ${times}, waiting ${delay}ms`);
            return delay;
          }
        },
        clusterRetryStrategy: (times) => {
          const delay = Math.min(times * 100, 3000);
          logger.warn(`Redis Cluster node retry attempt ${times}, waiting ${delay}ms`);
          return delay;
        },
        enableReadyCheck: true,
        lazyConnect: process.env.NODE_ENV === 'test'
      });

      // Cluster event handlers
      redisClient.on('connect', () => logger.info('Redis Cluster client connected'));
      redisClient.on('ready', () => logger.info('Redis Cluster client ready'));
      redisClient.on('error', (err) => logger.error('Redis Cluster error:', { error: err.message }));
      redisClient.on('close', () => logger.warn('Redis Cluster connection closed'));
      redisClient.on('+node', (node) => logger.info('Redis Cluster: Node added', { host: node.options.host }));
      redisClient.on('-node', (node) => logger.warn('Redis Cluster: Node removed', { host: node.options.host }));
      redisClient.on('node error', (err, node) => {
        logger.error('Redis Cluster node error', { error: err.message, host: node.options.host });
      });

      return redisClient;
    }
  }

  // =============================================================================
  // SCALABILITY OPTIMIZATION - 2026-01-31
  // Phase 2: Redis Sentinel support for master-replica failover
  // Sentinel monitors master/replica topology and handles automatic failover
  // =============================================================================
  if (REDIS_MODE === 'sentinel') {
    const sentinelNodes = parseClusterNodes(REDIS_SENTINEL_NODES);

    if (sentinelNodes.length === 0) {
      logger.error('Redis Sentinel mode enabled but REDIS_SENTINEL_NODES is empty');
      logger.warn('Falling back to standalone mode');
      // Fall through to standalone mode
    } else {
      logger.info('Creating Redis Sentinel client', {
        sentinels: sentinelNodes.length,
        masterName: REDIS_SENTINEL_NAME
      });

      redisClient = new Redis({
        sentinels: sentinelNodes,
        name: REDIS_SENTINEL_NAME,
        password: process.env.REDIS_PASSWORD || undefined,
        sentinelPassword: REDIS_SENTINEL_PASSWORD,
        db: parseInt(process.env.REDIS_DB || '0'),
        maxRetriesPerRequest: 3,
        enableReadyCheck: true,
        lazyConnect: process.env.NODE_ENV === 'test',
        retryStrategy: (times) => {
          const delay = Math.min(times * 100, 3000);
          logger.warn(`Redis Sentinel retry attempt ${times}, waiting ${delay}ms`);
          return delay;
        },
        sentinelRetryStrategy: (times) => {
          const delay = Math.min(times * 100, 3000);
          logger.warn(`Redis Sentinel node retry attempt ${times}, waiting ${delay}ms`);
          return delay;
        },
      });

      // Sentinel event handlers
      redisClient.on('connect', () => logger.info('Redis Sentinel client connected'));
      redisClient.on('ready', () => logger.info('Redis Sentinel client ready'));
      redisClient.on('error', (err) => logger.error('Redis Sentinel error:', { error: err.message }));
      redisClient.on('close', () => logger.warn('Redis Sentinel connection closed'));
      redisClient.on('reconnecting', () => logger.info('Redis Sentinel client reconnecting'));

      return redisClient;
    }
  }

  // Standalone mode (original implementation)
  const redisConfig = {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB || '0'),
    retryStrategy: (times) => {
      const delay = Math.min(times * 50, 2000);
      logger.warn(`Redis connection retry attempt ${times}, waiting ${delay}ms`);
      return delay;
    },
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: process.env.NODE_ENV === 'test', // Don't auto-connect in tests
  };

  // Create Redis client
  redisClient = new Redis(redisConfig);

  // Event handlers
  redisClient.on('connect', () => logger.info('Redis client connected'));
  redisClient.on('ready', () => logger.info('Redis client ready to accept commands'));
  redisClient.on('error', (err) => logger.error('Redis client error:', { error: err.message, stack: err.stack }));
  redisClient.on('close', () => logger.warn('Redis connection closed'));
  redisClient.on('reconnecting', () => logger.info('Redis client reconnecting'));

  return redisClient;
};

// Graceful shutdown
const closeRedis = async () => {
  if (redisClient) {
    logger.info('Closing Redis connection');
    await redisClient.quit();
    redisClient = null;
  }
};

// Export Redis client and helper functions
module.exports = {
  getRedisClient: createRedisClient,
  closeRedis,

  // Check if Redis is available
  isRedisAvailable: async () => {
    try {
      if (!redisClient || redisClient.status !== 'ready') {
        return false;
      }
      await redisClient.ping();
      return true;
    } catch (error) {
      logger.error('Redis health check failed:', { error: error.message });
      return false;
    }
  },
};
