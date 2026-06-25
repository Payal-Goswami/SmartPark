import apiClient from './apiClient';

/**
 * Thin wrapper functions over the API client — one function per
 * endpoint, returning unwrapped data. Components/hooks call these
 * instead of touching axios directly, so the request shape only ever
 * needs to change in one place.
 */

export async function fetchNearbyLots({ lat, lng, radius = 3000, sortBy = 'best', mode = 'standard' }) {
  const { data } = await apiClient.get('/parking-lots/nearby', {
    params: { lat, lng, radius, sortBy, mode },
  });
  return data;
}

export async function fetchLotDetail(lotId) {
  const { data } = await apiClient.get(`/parking-lots/${lotId}`);
  return data;
}

export async function fetchAllLots() {
  const { data } = await apiClient.get('/parking-lots');
  return data;
}

export async function fetchPeakHourAnalytics(lotId) {
  const { data } = await apiClient.get(`/parking-lots/${lotId}/analytics/peak-hours`);
  return data;
}

export async function fetchForecast(lotId, horizon = 1) {
  const { data } = await apiClient.get(`/parking-lots/${lotId}/forecast`, {
    params: { horizon },
  });
  return data;
}

export async function fetchTimeTravelForecast(lotId, targetDateTime) {
  const { data } = await apiClient.post(`/parking-lots/${lotId}/forecast/time-travel`, {
    targetDateTime,
  });
  return data;
}
