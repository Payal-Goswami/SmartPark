const osmDiscoveryService = require('./osmDiscoveryService');
const geocodeService = require('./geocodeService');
const parkingLotRepository = require('../repositories/parkingLotRepository');
const analyticsRepository = require('../repositories/analyticsRepository');
const { query } = require('../config/database');
const logger = require('../utils/logger');

const DISCOVERY_RADIUS_METERS = parseInt(process.env.OSM_DISCOVERY_RADIUS_METERS || '5000', 10);
const MAX_LOTS_PER_DISCOVERY = parseInt(process.env.OSM_DISCOVERY_MAX_RESULTS || '40', 10);
const CITY_LOOKUP_RADIUS_METERS = 50000;

async function findOrCreateCity(lat, lng) {
  const nearest = await parkingLotRepository.findNearestCity({ lat, lng, maxMeters: CITY_LOOKUP_RADIUS_METERS });
  if (nearest) {
    return nearest;
  }

  const reverse = await geocodeService.reverseGeocode(lat, lng);
  const cityName = reverse.city || reverse.displayName.split(',')[0];

  const result = await query(
    `INSERT INTO cities (name, country_code, state_region, center)
     VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography)
     ON CONFLICT (name, country_code) DO UPDATE SET center = EXCLUDED.center
     RETURNING id, name`,
    [cityName, reverse.countryCode || 'XX', reverse.state, lng, lat]
  );

  return result.rows[0];
}

async function discoverAndPersistLots(lat, lng) {
  const city = await findOrCreateCity(lat, lng);
  const discovered = await osmDiscoveryService.discoverParkingNearPoint(lat, lng, DISCOVERY_RADIUS_METERS);
  const toInsert = discovered.slice(0, MAX_LOTS_PER_DISCOVERY);

  const insertedIds = [];
  for (const candidate of toInsert) {
    const existing = await parkingLotRepository.findByOsmId(candidate.osmId);
    if (existing) {
      insertedIds.push(existing.id);
      continue;
    }

    const inserted = await parkingLotRepository.insertOsmLot({
      osmId: candidate.osmId,
      name: candidate.name,
      parkingType: candidate.parkingType,
      capacity: candidate.capacity,
      hourlyRate: candidate.hourlyRateInr,
      currency: 'INR',
      address: candidate.address,
      lng: candidate.longitude,
      lat: candidate.latitude,
      cityId: city.id,
    });

    const buckets = osmDiscoveryService.buildAssumedHourlyBuckets();
    await analyticsRepository.bulkUpsertHourlyAnalytics(inserted.id, buckets);

    insertedIds.push(inserted.id);
  }

  await query(`UPDATE cities SET osm_synced_at = now() WHERE id = $1`, [city.id]);

  logger.info(`Discovered ${insertedIds.length} parking lot(s) near (${lat}, ${lng}) for city "${city.name}"`);
  return { cityName: city.name, lotsDiscovered: insertedIds.length };
}

module.exports = { discoverAndPersistLots, findOrCreateCity };
