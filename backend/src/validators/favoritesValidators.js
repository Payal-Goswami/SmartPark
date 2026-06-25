const Joi = require('joi');

const savedPlaceBodySchema = Joi.object({
  label: Joi.string().valid('home', 'office', 'college', 'other').required(),
  name: Joi.string().min(1).max(150).required(),
  lat: Joi.number().min(-90).max(90).required(),
  lng: Joi.number().min(-180).max(180).required(),
});

const labelParamSchema = Joi.object({
  label: Joi.string().valid('home', 'office', 'college', 'other').required(),
});

const lotIdParamSchema = Joi.object({
  lotId: Joi.string().uuid().required(),
});

module.exports = { savedPlaceBodySchema, labelParamSchema, lotIdParamSchema };
