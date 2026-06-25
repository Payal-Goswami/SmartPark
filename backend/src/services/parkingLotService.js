const parkingLotRepository = require('../repositories/parkingLotRepository');
const { scoreAndRankLots } = require('./suitabilityService');
const { buildScoreExplanation } = require('./scoreExplanationService');
const discoveryService = require('./discoveryService');
const { NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');

async function getNearbyLots({ lat, lng, radius, sortBy, mode }) {
  let lots = await parkingLotRepository.findNearby({ lat, lng, radiusMeters: radius });
  let discoveryAttempted = false;
  let discoveredCityName = null;

  if (lots.length === 0) {
    discoveryAttempted = true;
    try {
      const result = await discoveryService.discoverAndPersistLots(lat, lng);
      discoveredCityName = result.cityName;
      if (result.lotsDiscovered > 0) {
        lots = await parkingLotRepository.findNearby({ lat, lng, radiusMeters: radius });
      }
    } catch (err) {
      logger.warn(`On-demand discovery failed for (${lat}, ${lng}): ${err.message}`);
    }
  }

  if (lots.length === 0) {
    return {
      lots: [],
      count: 0,
      coverage: {
        hasData: false,
        discoveryAttempted,
        cityName: discoveredCityName,
      },
    };
  }

  const ranked = scoreAndRankLots(lots, sortBy, mode);

  return {
    lots: ranked.map(formatLotSummary),
    count: ranked.length,
    coverage: { hasData: true, discoveryAttempted, cityName: discoveredCityName },
  };
}

async function getLotDetail(id) {
  const lot = await parkingLotRepository.findById(id);
  if (!lot) {
    throw new NotFoundError(`No parking lot found with id ${id}`);
  }

  const latest = await parkingLotRepository.getLatestOccupancy(id);

  return {
    id: lot.id,
    code: lot.code,
    name: lot.name,
    parkingType: lot.parking_type,
    capacity: lot.capacity,
    hourlyRate: Number(lot.hourly_rate),
    currency: lot.currency,
    address: lot.address,
    isSynthetic: lot.is_synthetic,
    dataSource: lot.data_source || 'historical',
    hasForecastModel: lot.has_forecast_model !== false,
    location: { latitude: Number(lot.latitude), longitude: Number(lot.longitude) },
    currentOccupancy: latest
      ? {
          occupancyPct: Number(latest.occupancy_pct),
          availabilityPct: Math.round((100 - Number(latest.occupancy_pct)) * 100) / 100,
          recordedAt: latest.recorded_at,
        }
      : null,
  };
}

async function listAllLots() {
  const lots = await parkingLotRepository.findAll();
  return lots.map((lot) => ({
    id: lot.id,
    code: lot.code,
    name: lot.name,
    parkingType: lot.parking_type,
    capacity: lot.capacity,
    hourlyRate: Number(lot.hourly_rate),
    currency: lot.currency,
    address: lot.address,
    location: { latitude: Number(lot.latitude), longitude: Number(lot.longitude) },
  }));
}

function formatLotSummary(lot) {
  return {
    id: lot.id,
    code: lot.code,
    name: lot.name,
    parkingType: lot.parking_type,
    capacity: lot.capacity,
    hourlyRate: Number(lot.hourly_rate),
    currency: lot.currency,
    address: lot.address,
    location: { latitude: Number(lot.latitude), longitude: Number(lot.longitude) },
    distanceMeters: Math.round(Number(lot.distance_meters)),
    availabilityPct: lot.availability_pct,
    suitabilityScore: lot.suitability_score,
    scoreExplanation: buildScoreExplanation(lot.score_breakdown),
    lastUpdated: lot.latest_recorded_at || null,
    dataSource: lot.data_source || 'historical',
    hasForecastModel: lot.has_forecast_model !== false,
  };
}

module.exports = { getNearbyLots, getLotDetail, listAllLots };
