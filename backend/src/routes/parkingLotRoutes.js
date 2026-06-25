const express = require('express');
const parkingLotController = require('../controllers/parkingLotController');
const analyticsController = require('../controllers/analyticsController');
const forecastController = require('../controllers/forecastController');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const { nearbyQuerySchema, lotIdParamSchema } = require('../validators/parkingLotValidators');
const { lotIdParamSchema: analyticsLotIdSchema } = require('../validators/analyticsValidators');
const {
  lotIdParamSchema: forecastLotIdSchema,
  forecastQuerySchema,
  timeTravelBodySchema,
} = require('../validators/forecastValidators');

const router = express.Router();

// Discovery
router.get('/nearby', validate(nearbyQuerySchema, 'query'), asyncHandler(parkingLotController.getNearbyLots));
router.get('/', asyncHandler(parkingLotController.listLots));
router.get(
  '/:id',
  validate(lotIdParamSchema, 'params'),
  asyncHandler(parkingLotController.getLotById)
);

// Peak hour analytics
router.get(
  '/:id/analytics/peak-hours',
  validate(analyticsLotIdSchema, 'params'),
  asyncHandler(analyticsController.getPeakHours)
);

// Occupancy forecast (1h / 6h / 24h horizon)
router.get(
  '/:id/forecast',
  validate(forecastLotIdSchema, 'params'),
  validate(forecastQuerySchema, 'query'),
  asyncHandler(forecastController.getForecast)
);

// Time travel query (arbitrary date+time)
router.post(
  '/:id/forecast/time-travel',
  validate(forecastLotIdSchema, 'params'),
  validate(timeTravelBodySchema, 'body'),
  asyncHandler(forecastController.getTimeTravelForecast)
);

module.exports = router;
