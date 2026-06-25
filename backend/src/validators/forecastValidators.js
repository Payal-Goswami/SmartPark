const Joi = require('joi');

const lotIdParamSchema = Joi.object({
  id: Joi.string().uuid().required(),
});

/**
 * GET /api/parking-lots/:id/forecast?horizon=1|6|24
 */
const forecastQuerySchema = Joi.object({
  horizon: Joi.number().valid(1, 6, 24).default(1),
});

/**
 * POST /api/parking-lots/:id/forecast/time-travel
 * body: { targetDateTime: ISO 8601 string }
 * Used by the "Time Travel Query" feature — user picks an arbitrary
 * future (or past, for validation/demo) date+time and the model
 * predicts expected occupancy for that exact moment.
 */
const timeTravelBodySchema = Joi.object({
  targetDateTime: Joi.date().iso().required(),
});

module.exports = { lotIdParamSchema, forecastQuerySchema, timeTravelBodySchema };
