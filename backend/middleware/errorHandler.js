// Custom error class so controllers can throw errors with a specific
// HTTP status code attached, instead of always defaulting to 500.
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true; // distinguishes "expected" errors from bugs
  }
}

// Called when a request hits a route that doesn't exist.
const notFound = (req, res, next) => {
  const error = new AppError(`Route not found - ${req.originalUrl}`, 404);
  next(error); // pass to the error handler below
};

// Express recognizes this as an error handler because it takes 4 arguments.
// Every controller in this app wraps its logic in try/catch and calls
// next(err) on failure - it all funnels through here, so we get consistent
// JSON error responses everywhere instead of repeating res.status(...) logic
// in every controller.
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Server Error';

  // SQLite UNIQUE constraint (e.g. registering an email that already exists).
  // Controllers pre-check this, but it's a safety net for any missed case.
  if (err.code && err.code.startsWith('SQLITE_CONSTRAINT') && /UNIQUE/i.test(err.message)) {
    statusCode = 400;
    message = 'That value is already in use';
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token';
  }
  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Authentication token expired, please log in again';
  }

  res.status(statusCode).json({
    success: false,
    message,
    // Only expose the stack trace in development - never in production.
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });
};

module.exports = { AppError, notFound, errorHandler };
