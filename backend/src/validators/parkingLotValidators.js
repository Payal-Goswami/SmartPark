const Joi = require('joi');

const nearbyQuerySchema = Joi.object({
  lat: Joi.number().min(-90).max(90).required(),
  lng: Joi.number().min(-180).max(180).required(),
  radius: Joi.number().integer().min(100).max(20000).default(3000),
  sortBy: Joi.string().valid('best', 'cheapest', 'closest', 'availability').default('best'),
  mode: Joi.string().valid('standard', 'accessibility').default('standard'),
});

const lotIdParamSchema = Joi.object({
  id: Joi.string().uuid().required(),
});

module.exports = { nearbyQuerySchema, lotIdParamSchema };
