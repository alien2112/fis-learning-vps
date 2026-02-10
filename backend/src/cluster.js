/**
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20
 * Phase 2.1: Node.js Cluster Mode for horizontal scaling
 *
 * This file enables multi-process mode to utilize all CPU cores.
 * Each worker is an independent Node.js process running the Express app.
 *
 * Usage:
 *   Production: node src/cluster.js
 *   Development: node src/index.js (single process for easier debugging)
 *
 * Benefits:
 *   - Utilizes all CPU cores (default: all available)
 *   - Automatic worker restart on crash
 *   - Graceful shutdown support
 *   - Can handle ~5-10k connections per worker
 *
 * Configuration:
 *   CLUSTER_WORKERS: Number of workers (default: CPU count)
 *
 * To rollback: Use 'npm start' instead of 'npm run start:cluster'
 * =============================================================================
 */

require('dotenv').config();

const cluster = require('cluster');
const os = require('os');

// Number of workers (default to CPU count, can be overridden)
const numWorkers = parseInt(process.env.CLUSTER_WORKERS) || os.cpus().length;

if (cluster.isMaster) {
  console.log('=============================================================================');
  console.log(`CLUSTER MODE - Master process ${process.pid} starting`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`CPU cores available: ${os.cpus().length}`);
  console.log(`Starting ${numWorkers} worker(s)...`);
  console.log('=============================================================================');

  // Track worker restarts to prevent restart loops
  const workerRestarts = new Map();
  const MAX_RESTARTS = 5;
  const RESTART_WINDOW = 60000; // 1 minute

  // Fork workers
  for (let i = 0; i < numWorkers; i++) {
    cluster.fork();
  }

  // Handle worker exit
  cluster.on('exit', (worker, code, signal) => {
    const workerId = worker.id;
    const now = Date.now();

    console.log(`Worker ${worker.process.pid} died (code: ${code}, signal: ${signal})`);

    // Track restarts
    const restarts = workerRestarts.get(workerId) || [];
    const recentRestarts = restarts.filter(time => now - time < RESTART_WINDOW);

    if (recentRestarts.length >= MAX_RESTARTS) {
      console.error(`Worker ${workerId} has restarted ${MAX_RESTARTS} times in the last minute. Not restarting.`);

      // Check if all workers have crashed
      if (Object.keys(cluster.workers).length === 0) {
        console.error('All workers have crashed. Shutting down master process.');
        process.exit(1);
      }
      return;
    }

    // Record this restart and fork a new worker
    recentRestarts.push(now);
    workerRestarts.set(workerId, recentRestarts);

    console.log('Starting a new worker...');
    cluster.fork();
  });

  // Handle worker online
  cluster.on('online', (worker) => {
    console.log(`Worker ${worker.process.pid} is online`);
  });

  // Graceful shutdown for master
  const gracefulShutdown = (signal) => {
    console.log(`\n${signal} received. Shutting down cluster gracefully...`);

    // Send shutdown signal to all workers
    for (const id in cluster.workers) {
      const worker = cluster.workers[id];
      if (worker) {
        worker.process.kill('SIGTERM');
      }
    }

    // Force exit after timeout
    setTimeout(() => {
      console.log('Forcing shutdown after timeout');
      process.exit(1);
    }, 30000);
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  // Log cluster status periodically
  setInterval(() => {
    const workers = Object.keys(cluster.workers).length;
    console.log(`Cluster status: ${workers}/${numWorkers} workers active`);
  }, 60000); // Every minute

} else {
  // Worker process - load the Express app
  console.log(`Worker ${process.pid} starting...`);
  require('./index.js');
}
