const { ValidationError } = require('../utils/errors');

/**
 * Returns an Express middleware that validates req[source] (query,
 * body, or params) against the given Joi schema. On failure, throws a
 * ValidationError with all field-level messages attached so the client
 * gets one clean 400 instead of a stack trace.
 */
function validate(schema, source = 'query') {
  return function validationMiddleware(req, res, next) {
    const { error, value } = schema.validate(req[source], {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const details = error.details.map((d) => ({
        field: d.path.join('.'),
        message: d.message,
      }));
      return next(new ValidationError('Request validation failed', details));
    }

    req[source] = value;
    return next();
  };
}

module.exports = validate;
