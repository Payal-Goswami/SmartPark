const { query } = require('../config/database');

/**
 * Reads pre-generated forecasts written by the ML pipeline
 * (ml/src/inference/generate_forecasts.py) into occupancy_forecasts.
 * The API is a pure reader here — it never calls the model directly;
 * that decoupling is what lets the ML side be retrained/redeployed
 * independently of the Node backend.
 */

async function findByLotAndHorizon(lotId, horizonHours) {
  const result = await query(
    `SELECT target_timestamp, predicted_occupancy_pct, predicted_available_spots,
            model_version, generated_at
     FROM occupancy_forecasts
     WHERE lot_id = $1 AND horizon_hours = $2
     ORDER BY generated_at DESC
     LIMIT 1`,
    [lotId, horizonHours]
  );
  return result.rows[0] || null;
}

/**
 * Finds the closest pre-generated forecast to an arbitrary requested
 * timestamp (used as a fallback for "time travel" queries if no exact
 * match exists and the live-inference path is unavailable).
 */
async function findClosestToTimestamp(lotId, targetTimestamp) {
  const result = await query(
    `SELECT target_timestamp, predicted_occupancy_pct, predicted_available_spots,
            model_version, generated_at
     FROM occupancy_forecasts
     WHERE lot_id = $1
     ORDER BY ABS(EXTRACT(EPOCH FROM (target_timestamp - $2::timestamptz)))
     LIMIT 1`,
    [lotId, targetTimestamp]
  );
  return result.rows[0] || null;
}

async function insertForecast({
  lotId,
  targetTimestamp,
  horizonHours,
  predictedOccupancyPct,
  predictedAvailableSpots,
  modelVersion,
}) {
  const result = await query(
    `INSERT INTO occupancy_forecasts
        (lot_id, target_timestamp, horizon_hours, predicted_occupancy_pct, predicted_available_spots, model_version)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (lot_id, target_timestamp, model_version)
     DO UPDATE SET
        predicted_occupancy_pct = EXCLUDED.predicted_occupancy_pct,
        predicted_available_spots = EXCLUDED.predicted_available_spots,
        generated_at = now()
     RETURNING id`,
    [lotId, targetTimestamp, horizonHours, predictedOccupancyPct, predictedAvailableSpots, modelVersion]
  );
  return result.rows[0];
}

module.exports = { findByLotAndHorizon, findClosestToTimestamp, insertForecast };
