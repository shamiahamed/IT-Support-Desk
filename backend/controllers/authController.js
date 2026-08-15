const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const { AppError } = require('../middleware/errorHandler');

// @route   POST /api/auth/register
// @access  Public
const register = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return next(new AppError('Name, email and password are required', 400));
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return next(new AppError('An account with this email already exists', 400));
    }

    // NOTE: we restrict public self-registration to 'employee' or 'engineer'
    // only - no way for a random visitor to give themselves a privileged role.
    // Engineers create additional engineers/employees via the Users page.
    const safeRole = ['employee', 'engineer'].includes(role) ? role : 'employee';

    let user = await User.create({ name, email, password, role: safeRole });

    // HEAD_ENGINEER_EMAIL: auto-promote the owner to head engineer on
    // registration (no shell needed - free hosting tiers block shell access).
    if (
      process.env.HEAD_ENGINEER_EMAIL &&
      String(email).trim().toLowerCase() === String(process.env.HEAD_ENGINEER_EMAIL).trim().toLowerCase()
    ) {
      user = User.promoteByEmail(email) || user;
    }

    const token = generateToken(user);

    res.status(201).json({
      success: true,
      token,
      user: { id: user._id, _id: user._id, name: user.name, email: user.email, role: user.role, isHead: user.isHead },
    });
  } catch (err) {
    next(err);
  }
};

// @route   POST /api/auth/login
// @access  Public
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return next(new AppError('Email and password are required', 400));
    }

    // findByEmailWithPassword returns the user row including the hashed
    // password plus a comparePassword() helper attached to the object.
    const user = User.findByEmailWithPassword(email);

    if (!user || !(await user.comparePassword(password))) {
      // Deliberately vague message - never reveal whether the email
      // or the password was the wrong part. That's an information leak.
      return next(new AppError('Invalid email or password', 401));
    }

    const token = generateToken(user);

    res.status(200).json({
      success: true,
      token,
      user: { id: user._id, _id: user._id, name: user.name, email: user.email, role: user.role, isHead: user.isHead },
    });
  } catch (err) {
    next(err);
  }
};

// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res, next) => {
  // req.user was attached by the "protect" middleware
  res.status(200).json({ success: true, user: req.user });
};

// Logout is stateless with JWT - there's nothing to invalidate server-side
// unless we maintain a token blocklist. We document that honestly rather
// than pretending there's server logic here: the client just deletes the
// stored token. This endpoint exists mainly for a consistent API shape.
const logout = async (req, res, next) => {
  res.status(200).json({ success: true, message: 'Logged out. Please discard your token client-side.' });
};

module.exports = { register, login, getMe, logout };
