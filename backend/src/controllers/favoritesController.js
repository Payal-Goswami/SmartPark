const favoritesService = require('../services/favoritesService');

async function getSavedPlaces(req, res) {
  const places = await favoritesService.getSavedPlaces(req.userId);
  res.status(200).json({ places });
}

async function putSavedPlace(req, res) {
  const place = await favoritesService.setSavedPlace(req.userId, req.body);
  res.status(200).json(place);
}

async function deleteSavedPlace(req, res) {
  await favoritesService.removeSavedPlace(req.userId, req.params.label);
  res.status(204).send();
}

async function getSavedLots(req, res) {
  const lots = await favoritesService.getSavedLots(req.userId);
  res.status(200).json({ lots });
}

async function putSavedLot(req, res) {
  await favoritesService.saveLot(req.userId, req.params.lotId);
  res.status(204).send();
}

async function deleteSavedLot(req, res) {
  await favoritesService.unsaveLot(req.userId, req.params.lotId);
  res.status(204).send();
}

module.exports = { getSavedPlaces, putSavedPlace, deleteSavedPlace, getSavedLots, putSavedLot, deleteSavedLot };
