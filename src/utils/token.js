// JWT + cookie helpers shared by login and profile update (which re-issues the token).
const jwt = require('jsonwebtoken');

const cookieOptions = () => ({
  httpOnly: true,                                   // not readable by browser JS
  secure: process.env.NODE_ENV === 'production',    // HTTPS only in production
  sameSite: 'strict',                               // not sent on cross-site requests (CSRF)
});

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role, name: user.full_name }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
  });
}

module.exports = { cookieOptions, signToken };
