import apiClient from './apiClient';

export async function searchPlaces(queryText, { countryCode, limit = 5 } = {}) {
  const { data } = await apiClient.get('/places/search', {
    params: { q: queryText, countryCode, limit },
  });
  return data;
}
