const Comment = require('../models/Comment');
const Ticket = require('../models/Ticket');
const { AppError } = require('../middleware/errorHandler');

// @route   POST /api/tickets/:ticketId/comments
// @access  Private
const addComment = async (req, res, next) => {
  try {
    const { message } = req.body;
    if (!message) return next(new AppError('Comment message is required', 400));

    const ticket = Ticket.findById(req.params.ticketId);
    if (!ticket) return next(new AppError('Ticket not found', 404));

    const comment = Comment.create({
      ticket: ticket._id,
      author: req.user._id,
      message,
    });

    res.status(201).json({ success: true, comment });
  } catch (err) {
    next(err);
  }
};

// @route   GET /api/tickets/:ticketId/comments
// @access  Private
const getComments = async (req, res, next) => {
  try {
    const comments = Comment.findByTicket(req.params.ticketId);
    res.status(200).json({ success: true, count: comments.length, comments });
  } catch (err) {
    next(err);
  }
};

module.exports = { addComment, getComments };
