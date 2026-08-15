const Ticket = require('../models/Ticket');
const Comment = require('../models/Comment');
const User = require('../models/User');
const { AppError } = require('../middleware/errorHandler');
const { notifyUsers } = require('./notificationController');
const { sendEmail } = require('../utils/email');

const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// Defines which status transitions are legal. This enforces the workflow:
// Open -> Assigned -> In Progress -> Resolved -> Closed
// (with a couple of realistic exceptions, e.g. reopening from resolved).
const ALLOWED_TRANSITIONS = {
  open: ['assigned'],
  assigned: ['in_progress', 'open'],
  in_progress: ['resolved', 'assigned'],
  resolved: ['closed', 'in_progress'], // reopen if the fix didn't work
  closed: [], // terminal state
};

// @route   POST /api/tickets
// @access  Private (any authenticated user can raise a ticket)
const createTicket = async (req, res, next) => {
  try {
    const { title, description, category, priority } = req.body;

    if (!title || !description) {
      return next(new AppError('Title and description are required', 400));
    }

    const ticket = Ticket.create({
      title,
      description,
      category,
      priority,
      createdBy: req.user._id, // taken from the authenticated user, never from the client body
    });

    // Notify the IT support engineer team that a new ticket arrived
    // so they can pick it up. This is the "raise a ticket -> engineers get alerted" flow.
    const supportTeam = User.findEngineers();
    const alertMessage = `A new "${ticket.priority}" priority "${ticket.category}" ticket was raised by ${req.user.name}: "${ticket.title}".`;

    notifyUsers({
      users: supportTeam,
      type: 'ticket_created',
      title: 'New ticket raised',
      message: alertMessage,
      ticket: ticket._id,
    });

    // Email the whole support team so they get alerted even when not in the app
    Promise.all(
      supportTeam.map((member) =>
        sendEmail({
          to: member.email,
          subject: `[IT Support] New ticket: ${ticket.title}`,
          text: `${alertMessage}\n\nRaised by: ${req.user.name} (${req.user.email})\nCategory: ${ticket.category}\nPriority: ${ticket.priority}\n\nLogin to the support desk to view and pick up this ticket: ${CLIENT_ORIGIN}/tickets/${ticket._id}`,
        })
      )
    );

    res.status(201).json({ success: true, ticket });
  } catch (err) {
    next(err);
  }
};

// @route   GET /api/tickets
// @access  Private
// Supports: ?status=open&priority=high&category=network&assignedTo=<id>&search=printer&page=1&limit=10
const getTickets = async (req, res, next) => {
  try {
    const { status, priority, category, assignedTo, search, page = 1, limit = 10 } = req.query;

    // Role-based visibility: employees only see their own tickets,
    // engineers see everything. This is authorization applied
    // at the QUERY level, not just at the route level.
    const createdBy = req.user.role === 'employee' ? req.user._id : undefined;

    const { total, tickets } = Ticket.findAll({
      status,
      priority,
      category,
      assignedTo,
      search,
      createdBy,
      page,
      limit,
    });

    res.status(200).json({
      success: true,
      count: tickets.length,
      total,
      page: Number(page),
      totalPages: Math.ceil(total / Number(limit)),
      tickets,
    });
  } catch (err) {
    next(err);
  }
};

// @route   GET /api/tickets/:id
// @access  Private
const getTicketById = async (req, res, next) => {
  try {
    const ticket = Ticket.findByIdPopulated(req.params.id);

    if (!ticket) {
      return next(new AppError('Ticket not found', 404));
    }

    // Employees can only view their own ticket, not everyone else's.
    if (
      req.user.role === 'employee' &&
      ticket.createdBy._id.toString() !== req.user._id.toString()
    ) {
      return next(new AppError('Not authorized to view this ticket', 403));
    }

    const comments = Comment.findByTicket(ticket._id);

    res.status(200).json({ success: true, ticket, comments });
  } catch (err) {
    next(err);
  }
};

// @route   PUT /api/tickets/:id
// @access  Private (creator can edit title/description while still open;
//          engineer can edit anything)
const updateTicket = async (req, res, next) => {
  try {
    const ticket = Ticket.findById(req.params.id);
    if (!ticket) return next(new AppError('Ticket not found', 404));

    const isOwner = ticket.createdBy.toString() === req.user._id.toString();
    const isStaff = req.user.role === 'engineer';

    if (!isOwner && !isStaff) {
      return next(new AppError('Not authorized to edit this ticket', 403));
    }

    const { title, description, category, priority } = req.body;
    // Only staff can change priority - an employee shouldn't be able to
    // self-escalate their own ticket to "critical".
    const fields = { title, description, category };
    if (priority && isStaff) fields.priority = priority;

    const updated = Ticket.update(req.params.id, fields);
    res.status(200).json({ success: true, ticket: updated });
  } catch (err) {
    next(err);
  }
};

// @route   PATCH /api/tickets/:id/assign
// @access  Private (engineer)
const assignTicket = async (req, res, next) => {
  try {
    const { engineerId } = req.body;
    const ticket = Ticket.findById(req.params.id);
    if (!ticket) return next(new AppError('Ticket not found', 404));

    const wasOpen = ticket.status === 'open';
    // Assigning a ticket also moves its status forward, but only if it's
    // still in 'open' - re-assigning an in-progress ticket shouldn't reset
    // its workflow state.
    const updated = Ticket.update(req.params.id, {
      assignedTo: engineerId,
      ...(wasOpen && { status: 'assigned' }),
    });

    // Notify the engineer who was assigned (in-app only - no email, so the
    // recipient inbox isn't spammed; the assignee sees it in the bell).
    const engineer = User.findById(engineerId);
    if (engineer) {
      notifyUsers({
        users: engineer,
        type: 'ticket_assigned',
        title: 'Ticket assigned to you',
        message: `Ticket "${ticket.title}" (${ticket.priority} priority) has been assigned to you.`,
        ticket: ticket._id,
      });
    }

    res.status(200).json({ success: true, ticket: updated });
  } catch (err) {
    next(err);
  }
};

// @route   PATCH /api/tickets/:id/status
// @access  Private (engineer)
const updateStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const ticket = Ticket.findById(req.params.id);
    if (!ticket) return next(new AppError('Ticket not found', 404));

    const allowedNext = ALLOWED_TRANSITIONS[ticket.status] || [];
    if (!allowedNext.includes(status)) {
      return next(
        new AppError(
          `Cannot move ticket from '${ticket.status}' to '${status}'. Allowed: ${allowedNext.join(', ') || 'none (terminal state)'}`,
          400
        )
      );
    }

    const updated = Ticket.update(req.params.id, { status });

    // Notify the ticket creator about meaningful status changes.
    const creator = User.findById(ticket.createdBy);

    if (creator && status === 'in_progress') {
      notifyUsers({
        users: creator,
        type: 'ticket_in_progress',
        title: 'Your ticket is being worked on',
        message: `An engineer has started working on your ticket "${ticket.title}".`,
        ticket: ticket._id,
      });
    }

    if (creator && status === 'resolved') {
      notifyUsers({
        users: creator,
        type: 'ticket_resolved',
        title: 'Your ticket has been resolved',
        message: `Your ticket "${ticket.title}" has been resolved by ${req.user.name}. If the issue persists you can reopen it.`,
        ticket: ticket._id,
      });
      // The "ticket solved -> email the user" requirement
      sendEmail({
        to: creator.email,
        subject: `[IT Support] Your ticket has been resolved: ${ticket.title}`,
        text: `Hi ${creator.name},\n\nGood news! Your ticket "${ticket.title}" (${ticket.category}, ${ticket.priority} priority) has been marked as RESOLVED by ${req.user.name}.\n\nIf the issue is still not fixed, add a comment on the ticket and the team will reopen it.\n\nTrack your ticket here: ${CLIENT_ORIGIN}/tickets/${ticket._id}`,
      });
    }

    if (creator && status === 'closed') {
      notifyUsers({
        users: creator,
        type: 'ticket_closed',
        title: 'Your ticket has been closed',
        message: `Your ticket "${ticket.title}" has been closed.`,
        ticket: ticket._id,
      });
      // The ticket creator gets an email for closed status too
      sendEmail({
        to: creator.email,
        subject: `[IT Support] Your ticket has been closed: ${ticket.title}`,
        text: `Hi ${creator.name},\n\nYour ticket "${ticket.title}" (${ticket.category}, ${ticket.priority} priority) has been marked as CLOSED.\n\nIf you need further help, please raise a new ticket.\n\nTrack your tickets here: ${CLIENT_ORIGIN}/tickets`,
      });
    }

    res.status(200).json({ success: true, ticket: updated });
  } catch (err) {
    next(err);
  }
};

// @route   DELETE /api/tickets/:id
// @access  Private (engineer only)
const deleteTicket = async (req, res, next) => {
  try {
    const ticket = Ticket.findById(req.params.id);
    if (!ticket) return next(new AppError('Ticket not found', 404));

    Comment.deleteByTicket(ticket._id); // clean up related comments
    Ticket.delete(ticket._id);

    res.status(200).json({ success: true, message: 'Ticket deleted' });
  } catch (err) {
    next(err);
  }
};

// @route   GET /api/tickets/stats/dashboard
// @access  Private
const getDashboardStats = async (req, res, next) => {
  try {
    const baseFilter = req.user.role === 'employee' ? req.user._id : undefined;

    const statusCounts = Ticket.countByStatus(baseFilter);
    const highPriorityCount = Ticket.countHighPriority(baseFilter);
    const total = Ticket.countAll(baseFilter);

    let engineerWorkload = [];
    if (req.user.role !== 'employee') {
      engineerWorkload = Ticket.engineerWorkload();
    }

    const toMap = (arr) => arr.reduce((acc, item) => ({ ...acc, [item._id]: item.count }), {});

    res.status(200).json({
      success: true,
      stats: {
        total,
        byStatus: toMap(statusCounts),
        highPriorityCount,
        engineerWorkload,
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createTicket,
  getTickets,
  getTicketById,
  updateTicket,
  assignTicket,
  updateStatus,
  deleteTicket,
  getDashboardStats,
};
