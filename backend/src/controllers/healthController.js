const { checkConnection } = require('../config/database');

async function getHealth(req, res) {
  let dbHealthy = false;
  try {
    dbHealthy = await checkConnection();
  } catch {
    dbHealthy = false;
  }

  const status = dbHealthy ? 200 : 503;

  res.status(status).json({
    status: dbHealthy ? 'ok' : 'degraded',
    database: dbHealthy ? 'connected' : 'unreachable',
    timestamp: new Date().toISOString(),
  });
}

module.exports = { getHealth };
