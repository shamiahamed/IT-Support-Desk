const express = require('express');
const router = express.Router();
const {
  createTicket,
  getTickets,
  getTicketById,
  updateTicket,
  assignTicket,
  updateStatus,
  deleteTicket,
  getDashboardStats,
} = require('../controllers/ticketController');
const { protect, authorize } = require('../middleware/auth');
const commentRoutes = require('./commentRoutes');

// Nested route: /api/tickets/:ticketId/comments delegates to commentRoutes
router.use('/:ticketId/comments', commentRoutes);

// IMPORTANT: this specific route must be declared BEFORE '/:id' below,
// otherwise Express would match "stats" as if it were a ticket id.
router.get('/stats/dashboard', protect, getDashboardStats);

router.route('/')
  .post(protect, authorize('employee'), createTicket) // only employees file complaints
  .get(protect, getTickets);

router.route('/:id')
  .get(protect, getTicketById)
  .put(protect, updateTicket)
  .delete(protect, authorize('engineer'), deleteTicket);

router.patch('/:id/assign', protect, authorize('engineer'), assignTicket);
router.patch('/:id/status', protect, authorize('engineer'), updateStatus);

module.exports = router;
