const favoritesRepository = require('../repositories/favoritesRepository');

function formatSavedPlace(row) {
  return {
    label: row.label,
    name: row.name,
    location: { latitude: Number(row.latitude), longitude: Number(row.longitude) },
    createdAt: row.created_at,
  };
}

function formatSavedLot(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    parkingType: row.parking_type,
    capacity: row.capacity,
    hourlyRate: Number(row.hourly_rate),
    currency: row.currency,
    address: row.address,
    location: { latitude: Number(row.latitude), longitude: Number(row.longitude) },
    savedAt: row.saved_at,
  };
}

async function getSavedPlaces(userId) {
  const rows = await favoritesRepository.listSavedPlaces(userId);
  return rows.map(formatSavedPlace);
}

async function setSavedPlace(userId, { label, name, lat, lng }) {
  const row = await favoritesRepository.upsertSavedPlace({ userId, label, name, lat, lng });
  return formatSavedPlace(row);
}

async function removeSavedPlace(userId, label) {
  await favoritesRepository.deleteSavedPlace(userId, label);
}

async function getSavedLots(userId) {
  const rows = await favoritesRepository.listSavedLots(userId);
  return rows.map(formatSavedLot);
}

async function saveLot(userId, lotId) {
  await favoritesRepository.addSavedLot(userId, lotId);
}

async function unsaveLot(userId, lotId) {
  await favoritesRepository.removeSavedLot(userId, lotId);
}

module.exports = { getSavedPlaces, setSavedPlace, removeSavedPlace, getSavedLots, saveLot, unsaveLot };
