import { createApp } from './app.js';
import { config } from './config.js';
import { ping, closePool } from './db/pool.js';

const app = createApp();

const server = app.listen(config.port, '0.0.0.0', async () => {
  // eslint-disable-next-line no-console
  console.log(`\n🎵 MUSICVERSE API listening on http://0.0.0.0:${config.port}  (${config.env})`);
  try {
    await ping();
    // eslint-disable-next-line no-console
    console.log(`🗄  MySQL connected: ${config.db.user}@${config.db.host}:${config.db.port}/${config.db.database}`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`⚠️  MySQL not reachable (${err.code || err.message}). API will return 5xx until the database is up.`);
    console.warn('   → Check server/.env, run `npm run db:init && npm run db:seed`, then restart.');
  }
});

// Large video uploads may take longer than ordinary API requests.
server.requestTimeout = 60 * 60 * 1000;
server.headersTimeout = 65_000;

function shutdown(signal) {
  // eslint-disable-next-line no-console
  console.log(`\n${signal} received – shutting down gracefully...`);
  server.close(async () => {
    await closePool().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 8000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
