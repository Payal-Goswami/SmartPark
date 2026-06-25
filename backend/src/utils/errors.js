/**
 * Base class for errors we throw deliberately (as opposed to bugs).
 * Carries an HTTP status code so the global error handler knows how
 * to respond without re-inspecting the error message.
 */
class AppError extends Error {
  constructor(message, statusCode = 500, details = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true; // distinguishes "expected" errors from bugs
    Error.captureStackTrace(this, this.constructor);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404);
  }
}

class ValidationError extends AppError {
  constructor(message = 'Validation failed', details = null) {
    super(message, 400, details);
  }
}

class BadRequestError extends AppError {
  constructor(message = 'Bad request') {
    super(message, 400);
  }
}

class InternalError extends AppError {
  constructor(message = 'Something went wrong') {
    super(message, 500);
  }
}

module.exports = { AppError, NotFoundError, ValidationError, BadRequestError, InternalError };
