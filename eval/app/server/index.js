// Starts the server and the background jobs.

import http from 'node:http';
import { config } from './config.js';
import { handle } from './app.js';
import { startJobs } from './jobs.js';
import { log } from './log.js';

process.on('uncaughtException', (err) => {
  log.error('uncaught exception', { reason: err.message, stack: err.stack });
});

process.on('unhandledRejection', (reason) => {
  log.error('unhandled rejection', { reason: String(reason) });
});

const server = http.createServer(handle);
const stopJobs = startJobs();

server.listen(config.port, () => {
  log.info('listening', { port: config.port });
});

process.on('SIGTERM', () => {
  stopJobs();
  server.close(() => process.exit(0));
});
