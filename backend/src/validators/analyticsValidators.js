const Joi = require('joi');

const lotIdParamSchema = Joi.object({
  id: Joi.string().uuid().required(),
});

module.exports = { lotIdParamSchema };
