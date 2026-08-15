const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AppError } = require('./errorHandler');

// "protect" runs before any route that requires a logged-in user.
// It reads the token from the Authorization header, verifies it,
// and attaches the matching user document to req.user so every
// downstream controller knows exactly who is making the request.
const protect = async (req, res, next) => {
  try {
    let token;
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1]; // "Bearer <token>" -> take the token part
    }

    if (!token) {
      return next(new AppError('Not authorized, no token provided', 401));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Fetch the fresh user record (not just trusting the token payload)
    // so a deleted/deactivated user can't keep using an old valid token.
    const user = await User.findById(decoded.id);
    if (!user) {
      return next(new AppError('User belonging to this token no longer exists', 401));
    }

    req.user = user;
    next();
  } catch (err) {
    next(err); // JWT errors get formatted by errorHandler.js
  }
};

// "authorize" is a middleware FACTORY - it takes roles as arguments and
// returns a middleware function. This lets us write:
//   router.delete('/:id', protect, authorize('admin'), deleteTicket)
// and reuse it with any combination of allowed roles per route.
const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Role '${req.user.role}' is not authorized to perform this action`,
          403
        )
      );
    }
    next();
  };
};

// "requireHead" - user management is restricted to a single head engineer.
// Regular engineers can work on tickets but cannot create other engineers.
const requireHead = (req, res, next) => {
  if (req.user.role !== 'engineer' || !req.user.isHead) {
    return next(
      new AppError('Only the head engineer can manage users', 403)
    );
  }
  next();
};

module.exports = { protect, authorize, requireHead };
