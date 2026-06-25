const logger = require('../utils/logger');
const config = require('../config');

/**
 * Express error-handling middleware. Must be registered last, after
 * all routes. Distinguishes "operational" errors we threw on purpose
 * (AppError subclasses, with a sensible status code and message) from
 * unexpected bugs (where we log the full stack but only ever send a
 * generic message to the client).
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const isOperational = err.isOperational === true;

  if (!isOperational) {
    logger.error(`Unhandled error on ${req.method} ${req.originalUrl}: ${err.message}`, { stack: err.stack });
  } else {
    logger.warn(`${req.method} ${req.originalUrl} -> ${statusCode}: ${err.message}`);
  }

  const responseBody = {
    error: {
      message: isOperational ? err.message : 'Internal server error',
      ...(err.details ? { details: err.details } : {}),
    },
  };

  // Stack traces are a debugging convenience, never a production response.
  if (!config.isProduction && err.stack) {
    responseBody.error.stack = err.stack;
  }

  res.status(statusCode).json(responseBody);
}

function notFoundHandler(req, res) {
  res.status(404).json({
    error: { message: `Route not found: ${req.method} ${req.originalUrl}` },
  });
}

module.exports = { errorHandler, notFoundHandler };
