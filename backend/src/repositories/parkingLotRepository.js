const { query } = require('../config/database');

/**
 * Repository layer: owns SQL, nothing else. No business rules here —
 * suitability scoring, filtering decisions, etc. all belong in the
 * service layer. This keeps the SQL easy to find and the service layer
 * easy to unit-test with a mocked repository.
 */

async function findNearby({ lat, lng, radiusMeters }) {
  const result = await query(
    `SELECT * FROM find_nearby_lots($1, $2, $3)`,
    [lng, lat, radiusMeters]
  );
  return result.rows;
}

async function findById(id) {
  const result = await query(
    `SELECT
        id, code, name, parking_type, capacity, hourly_rate, currency,
        address, is_synthetic, city_id, data_source, has_forecast_model,
        ST_X(location::geometry) AS longitude,
        ST_Y(location::geometry) AS latitude,
        created_at, updated_at
     FROM parking_lots
     WHERE id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

async function findAll() {
  const result = await query(
    `SELECT
        id, code, name, parking_type, capacity, hourly_rate, currency,
        address, is_synthetic, city_id, data_source, has_forecast_model,
        ST_X(location::geometry) AS longitude,
        ST_Y(location::geometry) AS latitude
     FROM parking_lots
     ORDER BY name ASC`
  );
  return result.rows;
}

async function findByOsmId(osmId) {
  const result = await query(`SELECT id FROM parking_lots WHERE osm_id = $1`, [osmId]);
  return result.rows[0] || null;
}

async function insertOsmLot({ osmId, name, parkingType, capacity, hourlyRate, currency, address, lng, lat, cityId }) {
  const result = await query(
    `INSERT INTO parking_lots
        (code, name, parking_type, capacity, hourly_rate, currency, address, is_synthetic, data_source, osm_id, has_forecast_model, city_id, location)
     VALUES
        ($1, $2, $3, $4, $5, $6, $7, FALSE, 'osm_estimated', $8, FALSE, $9, ST_SetSRID(ST_MakePoint($10, $11), 4326)::geography)
     ON CONFLICT (osm_id) WHERE osm_id IS NOT NULL DO UPDATE SET
        name = EXCLUDED.name,
        updated_at = now()
     RETURNING id, code, name, parking_type, capacity, hourly_rate, currency, address, data_source, has_forecast_model,
        ST_X(location::geometry) AS longitude, ST_Y(location::geometry) AS latitude`,
    [`OSM${osmId}`, name, parkingType, capacity, hourlyRate, currency, address, osmId, cityId, lng, lat]
  );
  return result.rows[0];
}

async function findNearestCity({ lat, lng, maxMeters = 50000 }) {
  const result = await query(`SELECT * FROM find_nearest_city($1, $2, $3)`, [lng, lat, maxMeters]);
  return result.rows[0] || null;
}

async function getLatestOccupancy(lotId) {
  const result = await query(
    `SELECT occupancy, capacity, occupancy_pct, recorded_at
     FROM occupancy_records
     WHERE lot_id = $1
     ORDER BY recorded_at DESC
     LIMIT 1`,
    [lotId]
  );
  return result.rows[0] || null;
}

module.exports = {
  findNearby,
  findById,
  findAll,
  getLatestOccupancy,
  findByOsmId,
  insertOsmLot,
  findNearestCity,
};
