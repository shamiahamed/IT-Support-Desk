const User = require('../models/User');
const Ticket = require('../models/Ticket');
const Notification = require('../models/Notification');
const { AppError } = require('../middleware/errorHandler');

// @route   GET /api/users
// @access  Private (engineer only)
const getUsers = async (req, res, next) => {
  try {
    const users = User.findAll();
    res.status(200).json({ success: true, count: users.length, users });
  } catch (err) {
    next(err);
  }
};

// @route   POST /api/users
// @access  Private (engineer only) - lets an engineer create more engineers
//          or employees from the UI (no shell needed).
const createUser = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return next(new AppError('Name, email and password are required', 400));
    }

    const safeRole = ['engineer', 'employee'].includes(role) ? role : 'employee';

    const existing = User.findOne({ email });
    if (existing) {
      return next(new AppError('A user with this email already exists', 400));
    }

    const user = User.create({ name, email, password, role: safeRole });
    res.status(201).json({
      success: true,
      user: { id: user._id, _id: user._id, name: user.name, email: user.email, role: user.role, isHead: user.isHead },
    });
  } catch (err) {
    next(err);
  }
};

// @route   PATCH /api/users/:id
// @access  Private (engineer only) - update name/email/role or reset password.
const updateUser = async (req, res, next) => {
  try {
    const user = User.findById(req.params.id);
    if (!user) return next(new AppError('User not found', 404));

    const { name, email, role, password } = req.body;

    if (password) {
      if (password.length < 6) {
        return next(new AppError('Password must be at least 6 characters', 400));
      }
    }

    // isHead is NEVER read from the request body - only you (set directly in
    // the database) can be the head. This keeps exactly one head engineer.
    const updated = User.update(user._id, { name, email, role, password });
    res.status(200).json({
      success: true,
      user: { id: updated._id, _id: updated._id, name: updated.name, email: updated.email, role: updated.role, isHead: updated.isHead },
    });
  } catch (err) {
    next(err);
  }
};

// @route   DELETE /api/users/:id
// @access  Private (engineer only)
const deleteUser = async (req, res, next) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return next(new AppError('You cannot delete your own account', 400));
    }

    const user = User.findById(req.params.id);
    if (!user) return next(new AppError('User not found', 404));

    // Clean up: unassign tickets the user was working on, remove their
    // notifications, and delete the tickets they created.
    Ticket.unassignUser(user._id);
    Ticket.deleteByCreator(user._id);
    Notification.deleteByUser(user._id);
    User.delete(user._id);

    res.status(200).json({ success: true, message: 'User deleted' });
  } catch (err) {
    next(err);
  }
};

// @route   GET /api/users/engineers
// @access  Private (any authenticated user - needed to populate the
//          "assign to" dropdown when creating/editing a ticket)
const getEngineers = async (req, res, next) => {
  try {
    const engineers = User.findEngineers();
    res.status(200).json({ success: true, engineers });
  } catch (err) {
    next(err);
  }
};

module.exports = { getUsers, createUser, updateUser, deleteUser, getEngineers };
