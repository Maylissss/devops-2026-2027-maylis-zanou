const { createApp } = require('./app');

const SHUTDOWN_TIMEOUT_MS = 5000;

function start() {
  const app = createApp();
  const { service, port, environment, storage, version } = app.locals.config;
  const log = app.locals.log;
  let shuttingDown = false;

  const server = app.listen(port, '0.0.0.0', (err) => {
    if (err) {
      log.error('listen failed', { port, error: err.code || err.message });
      process.exit(1);
    }
    log.info('service started', {
      port,
      environment,
      storage,
      version,
      node: process.version,
      logLevel: log.level,
      dbHost: storage === 'mysql' ? process.env.DB_HOST : undefined,
      productsUrl: app.locals.config.productsUrl,
    });
  });

  function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    const startedAt = Date.now();
    log.info('shutdown requested, closing server', { signal });
    setTimeout(() => {
      log.error('shutdown forced after timeout', { timeoutMs: SHUTDOWN_TIMEOUT_MS });
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    server.close(() => {
      log.info('server closed', { durationMs: Date.now() - startedAt });
      process.exit(0);
    });
  }

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

try {
  start();
} catch (err) {
  process.stderr.write(`${new Date().toISOString()} ERROR products startup failed error=${JSON.stringify(err.message)}\n`);
  process.exit(1);
}
