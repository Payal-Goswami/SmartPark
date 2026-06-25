const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const APP_USER_AGENT = 'SmartPark/1.0 (final-year-project; contact via repo issues)';

const MIN_REQUEST_GAP_MS = 1100;
let lastRequestAt = 0;

async function throttle() {
  const now = Date.now();
  const elapsed = now - lastRequestAt;
  if (elapsed < MIN_REQUEST_GAP_MS) {
    await new Promise((resolve) => setTimeout(resolve, MIN_REQUEST_GAP_MS - elapsed));
  }
  lastRequestAt = Date.now();
}

async function searchPlace(queryText, { limit = 5, countryCode } = {}) {
  await throttle();

  const params = new URLSearchParams({
    q: queryText,
    format: 'jsonv2',
    limit: String(limit),
    addressdetails: '1',
  });
  if (countryCode) params.set('countrycodes', countryCode);

  const response = await fetch(`${NOMINATIM_BASE_URL}/search?${params.toString()}`, {
    headers: { 'User-Agent': APP_USER_AGENT, 'Accept-Language': 'en' },
  });

  if (!response.ok) {
    throw new Error(`Nominatim search failed with status ${response.status}`);
  }

  const results = await response.json();

  return results.map((r) => ({
    placeId: r.place_id,
    displayName: r.display_name,
    latitude: parseFloat(r.lat),
    longitude: parseFloat(r.lon),
    type: r.type,
    category: r.class,
    city: r.address?.city || r.address?.town || r.address?.village || null,
    countryCode: r.address?.country_code?.toUpperCase() || null,
    boundingBox: r.boundingbox ? r.boundingbox.map(Number) : null,
  }));
}

async function reverseGeocode(lat, lng) {
  await throttle();

  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    format: 'jsonv2',
    addressdetails: '1',
  });

  const response = await fetch(`${NOMINATIM_BASE_URL}/reverse?${params.toString()}`, {
    headers: { 'User-Agent': APP_USER_AGENT, 'Accept-Language': 'en' },
  });

  if (!response.ok) {
    throw new Error(`Nominatim reverse geocode failed with status ${response.status}`);
  }

  const result = await response.json();

  return {
    displayName: result.display_name,
    city: result.address?.city || result.address?.town || result.address?.village || null,
    countryCode: result.address?.country_code?.toUpperCase() || null,
    state: result.address?.state || null,
  };
}

module.exports = { searchPlace, reverseGeocode };
