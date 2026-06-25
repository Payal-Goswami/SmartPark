import apiClient from './apiClient';

export async function fetchSavedPlaces() {
  const { data } = await apiClient.get('/favorites/places');
  return data.places;
}

export async function saveSavedPlace({ label, name, lat, lng }) {
  const { data } = await apiClient.put('/favorites/places', { label, name, lat, lng });
  return data;
}

export async function deleteSavedPlace(label) {
  await apiClient.delete(`/favorites/places/${label}`);
}

export async function fetchSavedLots() {
  const { data } = await apiClient.get('/favorites/lots');
  return data.lots;
}

export async function saveLot(lotId) {
  await apiClient.put(`/favorites/lots/${lotId}`);
}

export async function unsaveLot(lotId) {
  await apiClient.delete(`/favorites/lots/${lotId}`);
}
