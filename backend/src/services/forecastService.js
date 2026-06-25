const forecastRepository = require('../repositories/forecastRepository');
const analyticsRepository = require('../repositories/analyticsRepository');
const parkingLotRepository = require('../repositories/parkingLotRepository');
const { NotFoundError } = require('../utils/errors');

/**
 * Forecast service.
 *
 * The Node backend NEVER runs the XGBoost model directly — that would
 * couple the API's runtime to Python/ML dependencies. Instead:
 *
 *   1. The ML pipeline (ml/src/inference/generate_forecasts.py) runs
 *      on a schedule (or manually), computes predictions, and writes
 *      them into occupancy_forecasts.
 *   2. This service reads the latest matching row for the requested
 *      lot + horizon.
 *   3. If no forecast row exists yet (e.g. fresh setup before the ML
 *      pipeline has run once), we fall back to the hourly_analytics
 *      historical average for that day-of-week/hour as a reasonable
 *      placeholder — clearly labelled as a fallback, never silently
 *      presented as a model prediction.
 *
 * This separation is also what makes "time travel" queries cheap:
 * for arbitrary future timestamps we either find the closest
 * pre-generated forecast or fall back to the historical-average
 * heuristic, both of which are simple reads.
 */

function confidenceFromModelAge(generatedAt) {
  if (!generatedAt) return { confidence: 'low', confidenceScore: 35 };
  const ageHours = (Date.now() - new Date(generatedAt).getTime()) / (1000 * 60 * 60);
  if (ageHours <= 24) return { confidence: 'high', confidenceScore: 90 };
  if (ageHours <= 24 * 7) return { confidence: 'medium', confidenceScore: 65 };
  return { confidence: 'low', confidenceScore: 40 };
}

function confidenceFromSampleCount(sampleCount) {
  if (sampleCount >= 30) return { confidence: 'medium', confidenceScore: 55 };
  if (sampleCount > 0) return { confidence: 'low', confidenceScore: 35 };
  return { confidence: 'low', confidenceScore: 20 };
}

async function getForecastByHorizon(lotId, horizonHours) {
  const lot = await parkingLotRepository.findById(lotId);
  if (!lot) {
    throw new NotFoundError(`No parking lot found with id ${lotId}`);
  }

  const forecast = await forecastRepository.findByLotAndHorizon(lotId, horizonHours);

  if (forecast) {
    const { confidence, confidenceScore } = confidenceFromModelAge(forecast.generated_at);
    return {
      lotId,
      horizonHours,
      source: 'model',
      modelVersion: forecast.model_version,
      targetTimestamp: forecast.target_timestamp,
      predictedOccupancyPct: Number(forecast.predicted_occupancy_pct),
      predictedAvailableSpots: forecast.predicted_available_spots,
      generatedAt: forecast.generated_at,
      confidence,
      confidenceScore,
    };
  }

  const targetTimestamp = new Date(Date.now() + horizonHours * 60 * 60 * 1000);
  return buildHeuristicForecast(lot, targetTimestamp);
}

async function getTimeTravelForecast(lotId, targetDateTime) {
  const lot = await parkingLotRepository.findById(lotId);
  if (!lot) {
    throw new NotFoundError(`No parking lot found with id ${lotId}`);
  }

  const target = new Date(targetDateTime);
  const closest = await forecastRepository.findClosestToTimestamp(lotId, target);

  const NINETY_MINUTES_MS = 90 * 60 * 1000;
  if (closest && Math.abs(new Date(closest.target_timestamp).getTime() - target.getTime()) <= NINETY_MINUTES_MS) {
    const { confidence, confidenceScore } = confidenceFromModelAge(closest.generated_at);
    return {
      lotId,
      source: 'model',
      modelVersion: closest.model_version,
      targetTimestamp: closest.target_timestamp,
      requestedTimestamp: target.toISOString(),
      predictedOccupancyPct: Number(closest.predicted_occupancy_pct),
      predictedAvailableSpots: closest.predicted_available_spots,
      generatedAt: closest.generated_at,
      confidence,
      confidenceScore,
    };
  }

  return buildHeuristicForecast(lot, target);
}

/**
 * Heuristic fallback: looks up the historical average occupancy for
 * the target's day-of-week + hour-of-day from hourly_analytics. This
 * is intentionally simple — it's a placeholder for when the ML model
 * hasn't produced a forecast for that exact slot, not a replacement
 * for it.
 */
async function buildHeuristicForecast(lot, targetTimestamp) {
  const dayOfWeek = (targetTimestamp.getDay() + 6) % 7; // convert JS Sun=0 to Mon=0 convention used in DB
  const hourOfDay = targetTimestamp.getHours();

  const rows = await analyticsRepository.getHourlyAnalytics(lot.id);
  const match = rows.find((r) => r.day_of_week === dayOfWeek && r.hour_of_day === hourOfDay);

  const predictedOccupancyPct = match ? Number(match.avg_occupancy_pct) : 50; // neutral default if truly no data
  const predictedAvailableSpots = Math.round(lot.capacity * (1 - predictedOccupancyPct / 100));
  const { confidence, confidenceScore } = confidenceFromSampleCount(match ? match.sample_count : 0);

  return {
    lotId: lot.id,
    source: lot.data_source === 'osm_estimated' ? 'assumed' : 'heuristic_fallback',
    modelVersion: null,
    targetTimestamp: targetTimestamp.toISOString(),
    requestedTimestamp: targetTimestamp.toISOString(),
    predictedOccupancyPct,
    predictedAvailableSpots,
    generatedAt: null,
    confidence,
    confidenceScore,
    note:
      lot.data_source === 'osm_estimated'
        ? 'This lot was just discovered and has no usage history yet. This estimate is based on typical patterns for similar locations, not real data.'
        : 'No trained-model forecast available for this slot yet; showing historical average instead.',
  };
}

module.exports = {
  getForecastByHorizon,
  getTimeTravelForecast,
  confidenceFromModelAge,
  confidenceFromSampleCount,
};
