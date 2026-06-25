const express = require('express');
const parkingLotRoutes = require('./parkingLotRoutes');
const healthRoutes = require('./healthRoutes');
const placesRoutes = require('./placesRoutes');
const favoritesRoutes = require('./favoritesRoutes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/parking-lots', parkingLotRoutes);
router.use('/places', placesRoutes);
router.use('/favorites', favoritesRoutes);

module.exports = router;
