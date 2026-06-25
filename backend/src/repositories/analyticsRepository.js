const { query, getClient } = require('../config/database');

/**
 * Reads from hourly_analytics — the pre-aggregated table the ML
 * pipeline's analytics-refresh step writes to. The API never computes
 * averages on the fly; it just serves what's already aggregated.
 */

async function getHourlyAnalytics(lotId) {
  const result = await query(
    `SELECT day_of_week, hour_of_day, avg_occupancy_pct, sample_count, is_peak, computed_at
     FROM hourly_analytics
     WHERE lot_id = $1
     ORDER BY day_of_week ASC, hour_of_day ASC`,
    [lotId]
  );
  return result.rows;
}

async function getPeakHoursSummary(lotId) {
  const result = await query(
    `SELECT
        hour_of_day,
        ROUND(AVG(avg_occupancy_pct), 2) AS avg_occupancy_pct
     FROM hourly_analytics
     WHERE lot_id = $1
     GROUP BY hour_of_day
     ORDER BY hour_of_day ASC`,
    [lotId]
  );
  return result.rows;
}

async function bulkUpsertHourlyAnalytics(lotId, buckets) {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    for (const bucket of buckets) {
      await client.query(
        `INSERT INTO hourly_analytics (lot_id, day_of_week, hour_of_day, avg_occupancy_pct, sample_count, is_peak)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (lot_id, day_of_week, hour_of_day)
         DO UPDATE SET avg_occupancy_pct = EXCLUDED.avg_occupancy_pct, sample_count = EXCLUDED.sample_count, is_peak = EXCLUDED.is_peak, computed_at = now()`,
        [lotId, bucket.dayOfWeek, bucket.hourOfDay, bucket.avgOccupancyPct, bucket.sampleCount, bucket.isPeak]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { getHourlyAnalytics, getPeakHoursSummary, bulkUpsertHourlyAnalytics };
