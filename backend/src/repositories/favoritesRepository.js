const { query } = require('../config/database');

async function listSavedPlaces(userId) {
  const result = await query(
    `SELECT id, label, name, ST_X(location::geometry) AS longitude, ST_Y(location::geometry) AS latitude, created_at
     FROM saved_places WHERE user_id = $1 ORDER BY created_at ASC`,
    [userId]
  );
  return result.rows;
}

async function upsertSavedPlace({ userId, label, name, lat, lng }) {
  const result = await query(
    `INSERT INTO saved_places (user_id, label, name, location)
     VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography)
     ON CONFLICT (user_id, label) DO UPDATE SET name = EXCLUDED.name, location = EXCLUDED.location
     RETURNING id, label, name, ST_X(location::geometry) AS longitude, ST_Y(location::geometry) AS latitude, created_at`,
    [userId, label, name, lng, lat]
  );
  return result.rows[0];
}

async function deleteSavedPlace(userId, label) {
  await query(`DELETE FROM saved_places WHERE user_id = $1 AND label = $2`, [userId, label]);
}

async function listSavedLots(userId) {
  const result = await query(
    `SELECT pl.id, pl.code, pl.name, pl.parking_type, pl.capacity, pl.hourly_rate, pl.currency, pl.address,
            ST_X(pl.location::geometry) AS longitude, ST_Y(pl.location::geometry) AS latitude,
            sl.created_at AS saved_at
     FROM saved_lots sl
     JOIN parking_lots pl ON pl.id = sl.lot_id
     WHERE sl.user_id = $1
     ORDER BY sl.created_at DESC`,
    [userId]
  );
  return result.rows;
}

async function addSavedLot(userId, lotId) {
  const result = await query(
    `INSERT INTO saved_lots (user_id, lot_id) VALUES ($1, $2)
     ON CONFLICT (user_id, lot_id) DO NOTHING
     RETURNING id`,
    [userId, lotId]
  );
  return result.rows[0] || null;
}

async function removeSavedLot(userId, lotId) {
  await query(`DELETE FROM saved_lots WHERE user_id = $1 AND lot_id = $2`, [userId, lotId]);
}

module.exports = { listSavedPlaces, upsertSavedPlace, deleteSavedPlace, listSavedLots, addSavedLot, removeSavedLot };
