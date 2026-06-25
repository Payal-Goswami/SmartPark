const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const APP_USER_AGENT = 'SmartPark/1.0 (final-year-project)';

const TYPE_BY_OSM_TAG = {
  multi_storey: ['multi-storey', 'multi_storey'],
  underground: ['underground'],
  surface: ['surface'],
  street: ['street_side', 'lane'],
};

function mapOsmParkingType(tags) {
  const raw = tags?.parking;
  if (!raw) return 'surface';
  for (const [internal, osmValues] of Object.entries(TYPE_BY_OSM_TAG)) {
    if (osmValues.includes(raw)) return internal;
  }
  return 'surface';
}

function estimateCapacity(tags) {
  const declared = parseInt(tags?.capacity, 10);
  if (!Number.isNaN(declared) && declared > 0) return declared;
  return 60;
}

const RATE_BY_TYPE_INR = {
  multi_storey: 30,
  underground: 40,
  surface: 15,
  street: 10,
};

function estimateHourlyRateInr(parkingType) {
  return RATE_BY_TYPE_INR[parkingType] ?? 20;
}

function buildOverpassQuery(lat, lng, radiusMeters) {
  return `[out:json][timeout:25];nwr["amenity"="parking"](around:${radiusMeters},${lat},${lng});out center tags;`;
}

async function discoverParkingNearPoint(lat, lng, radiusMeters = 5000) {
  const response = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'User-Agent': APP_USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(buildOverpassQuery(lat, lng, radiusMeters))}`,
  });

  if (!response.ok) {
    throw new Error(`Overpass query failed with status ${response.status}`);
  }

  const payload = await response.json();
  const elements = payload.elements || [];

  return elements
    .map((el) => {
      const center = el.center || (el.type === 'node' ? { lat: el.lat, lon: el.lon } : null);
      if (!center) return null;

      const parkingType = mapOsmParkingType(el.tags);
      const capacity = estimateCapacity(el.tags);

      return {
        osmId: el.id,
        name: el.tags?.name || el.tags?.operator || `Parking near ${el.tags?.['addr:street'] || 'this location'}`,
        parkingType,
        capacity,
        hourlyRateInr: estimateHourlyRateInr(parkingType),
        address: [el.tags?.['addr:housenumber'], el.tags?.['addr:street'], el.tags?.['addr:city']]
          .filter(Boolean)
          .join(', ') || null,
        latitude: center.lat,
        longitude: center.lon,
      };
    })
    .filter(Boolean);
}

const TYPICAL_INDIAN_CITY_PROFILE = {
  weekday: {
    7: 25, 8: 45, 9: 65, 10: 70, 11: 68, 12: 72, 13: 75, 14: 70,
    15: 68, 16: 72, 17: 80, 18: 85, 19: 78, 20: 60, 21: 40, 22: 22,
  },
  weekend: {
    9: 30, 10: 50, 11: 65, 12: 75, 13: 80, 14: 78, 15: 75, 16: 80,
    17: 85, 18: 88, 19: 82, 20: 70, 21: 55, 22: 35,
  },
};

function assumedOccupancyForHour(hour, isWeekend) {
  const profile = isWeekend ? TYPICAL_INDIAN_CITY_PROFILE.weekend : TYPICAL_INDIAN_CITY_PROFILE.weekday;
  if (profile[hour] != null) return profile[hour];
  if (hour >= 23 || hour <= 5) return 8;
  return 15;
}

function buildAssumedHourlyBuckets() {
  const buckets = [];
  for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
    const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;
    for (let hour = 0; hour < 24; hour++) {
      const avgOccupancyPct = assumedOccupancyForHour(hour, isWeekend);
      buckets.push({
        dayOfWeek,
        hourOfDay: hour,
        avgOccupancyPct,
        sampleCount: 0,
        isPeak: avgOccupancyPct >= 70,
      });
    }
  }
  return buckets;
}

module.exports = {
  discoverParkingNearPoint,
  buildAssumedHourlyBuckets,
  mapOsmParkingType,
  estimateCapacity,
  estimateHourlyRateInr,
};
