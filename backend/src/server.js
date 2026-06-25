const app = require('./app');
const config = require('./config');
const logger = require('./utils/logger');
const { checkConnection } = require('./config/database');

async function start() {
  try {
    await checkConnection();
    logger.info('Database connection verified.');
  } catch (err) {
    logger.error('Failed to connect to the database on startup. Check DATABASE_URL.', { error: err.message });
    process.exit(1);
  }

  const server = app.listen(config.port, () => {
    logger.info(`SmartPark API listening on port ${config.port} [${config.env}]`);
  });

  const shutdown = (signal) => {
    logger.info(`${signal} received. Shutting down gracefully.`);
    server.close(() => {
      logger.info('Server closed.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start();
