const Joi = require('joi');

const searchPlacesQuerySchema = Joi.object({
  q: Joi.string().min(2).max(200).required(),
  countryCode: Joi.string().length(2).optional(),
  limit: Joi.number().integer().min(1).max(10).default(5),
});

module.exports = { searchPlacesQuerySchema };
