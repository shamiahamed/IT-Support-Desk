const express = require('express');
// mergeParams: true lets this router access :ticketId from the parent
// router it gets mounted under (see ticketRoutes.js) - otherwise
// req.params.ticketId would be undefined here.
const router = express.Router({ mergeParams: true });
const { addComment, getComments } = require('../controllers/commentController');
const { protect } = require('../middleware/auth');

router.route('/').post(protect, addComment).get(protect, getComments);

module.exports = router;
