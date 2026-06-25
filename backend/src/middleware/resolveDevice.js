const { query } = require('../config/database');
const { BadRequestError } = require('../utils/errors');

async function resolveDevice(req, res, next) {
  const deviceId = req.header('x-device-id');

  if (!deviceId || deviceId.length < 8 || deviceId.length > 120) {
    return next(new BadRequestError('Missing or invalid X-Device-Id header.'));
  }

  const result = await query(
    `INSERT INTO users (device_id) VALUES ($1)
     ON CONFLICT (device_id) DO UPDATE SET device_id = EXCLUDED.device_id
     RETURNING id`,
    [deviceId]
  );

  req.userId = result.rows[0].id;
  next();
}

module.exports = resolveDevice;
