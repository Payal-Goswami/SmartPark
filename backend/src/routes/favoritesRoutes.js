const express = require('express');
const favoritesController = require('../controllers/favoritesController');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const resolveDevice = require('../middleware/resolveDevice');
const { savedPlaceBodySchema, labelParamSchema, lotIdParamSchema } = require('../validators/favoritesValidators');

const router = express.Router();

router.use(asyncHandler(resolveDevice));

router.get('/places', asyncHandler(favoritesController.getSavedPlaces));
router.put('/places', validate(savedPlaceBodySchema, 'body'), asyncHandler(favoritesController.putSavedPlace));
router.delete(
  '/places/:label',
  validate(labelParamSchema, 'params'),
  asyncHandler(favoritesController.deleteSavedPlace)
);

router.get('/lots', asyncHandler(favoritesController.getSavedLots));
router.put('/lots/:lotId', validate(lotIdParamSchema, 'params'), asyncHandler(favoritesController.putSavedLot));
router.delete('/lots/:lotId', validate(lotIdParamSchema, 'params'), asyncHandler(favoritesController.deleteSavedLot));

module.exports = router;
