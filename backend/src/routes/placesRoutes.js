const express = require('express');
const placesController = require('../controllers/placesController');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const { searchPlacesQuerySchema } = require('../validators/placesValidators');

const router = express.Router();

router.get('/search', validate(searchPlacesQuerySchema, 'query'), asyncHandler(placesController.searchPlaces));

module.exports = router;
