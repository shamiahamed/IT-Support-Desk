const jwt = require('jsonwebtoken');

// Creates a signed JWT containing the user's id and role.
// The token is opaque to the client - they just store and resend it.
// Anything we need to identify "who is this request from" goes in the payload.
const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

module.exports = generateToken;
