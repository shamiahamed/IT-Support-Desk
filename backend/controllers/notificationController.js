const Notification = require('../models/Notification');
const { AppError } = require('../middleware/errorHandler');

// Creates an in-app notification row for each recipient.
// Accepts either a single user id/object or an array.
const notifyUsers = async ({ users, type, title, message, ticket = null }) => {
  const recipients = Array.isArray(users) ? users : [users];
  if (recipients.length === 0) return;

  const docs = recipients
    .filter((u) => u && u._id)
    .map((u) => ({
      user: u._id,
      type,
      title,
      message,
      ticket,
    }));

  Notification.createMany(docs);
};

// @route   GET /api/notifications
// @access  Private
const getMyNotifications = async (req, res, next) => {
  try {
    const notifications = Notification.findByUser(req.user._id);
    res.status(200).json({ success: true, count: notifications.length, notifications });
  } catch (err) {
    next(err);
  }
};

// @route   GET /api/notifications/unread-count
// @access  Private
const getUnreadCount = async (req, res, next) => {
  try {
    const count = Notification.countUnread(req.user._id);
    res.status(200).json({ success: true, count });
  } catch (err) {
    next(err);
  }
};

// @route   PATCH /api/notifications/:id/read
// @access  Private
const markAsRead = async (req, res, next) => {
  try {
    const notification = Notification.findById(req.params.id);
    if (!notification) {
      return next(new AppError('Notification not found', 404));
    }
    if (notification.user.toString() !== req.user._id.toString()) {
      return next(new AppError('Not authorized', 403));
    }

    const updated = Notification.markRead(notification._id);
    res.status(200).json({ success: true, notification: updated });
  } catch (err) {
    next(err);
  }
};

// @route   PATCH /api/notifications/read-all
// @access  Private
const markAllAsRead = async (req, res, next) => {
  try {
    Notification.markAllRead(req.user._id);
    res.status(200).json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
};

module.exports = { notifyUsers, getMyNotifications, getUnreadCount, markAsRead, markAllAsRead };
