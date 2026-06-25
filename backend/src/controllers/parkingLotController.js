const parkingLotService = require('../services/parkingLotService');

/**
 * Controller layer: translates HTTP <-> service calls. No business
 * logic lives here — if you're tempted to add an if/else about
 * scoring or filtering in a controller, it belongs in the service.
 */

async function getNearbyLots(req, res) {
  const { lat, lng, radius, sortBy, mode } = req.query;
  const result = await parkingLotService.getNearbyLots({ lat, lng, radius, sortBy, mode });
  res.status(200).json(result);
}

async function getLotById(req, res) {
  const { id } = req.params;
  const lot = await parkingLotService.getLotDetail(id);
  res.status(200).json(lot);
}

async function listLots(req, res) {
  const lots = await parkingLotService.listAllLots();
  res.status(200).json({ lots, count: lots.length });
}

module.exports = { getNearbyLots, getLotById, listLots };
