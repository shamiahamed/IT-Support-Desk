const express = require('express');
const router = express.Router();
const {
  getUsers,
  createUser,
  updateUser,
  deleteUser,
  getEngineers,
} = require('../controllers/userController');
const { protect, authorize, requireHead } = require('../middleware/auth');

// IMPORTANT: the /engineers route must be declared before '/:id' so Express
// doesn't try to match "engineers" as a user id.
router.get('/engineers', protect, getEngineers);

// Only the HEAD engineer manages users: they can create other engineers
// (the IT team grows via the lead) and employees. Regular engineers have
// no access to user management.
router.route('/')
  .get(protect, requireHead, getUsers)
  .post(protect, requireHead, createUser);

router.route('/:id')
  .patch(protect, requireHead, updateUser)
  .delete(protect, requireHead, deleteUser);

module.exports = router;
