// Authentication: the JWT lives in an httpOnly cookie, so JavaScript in the
// browser cannot read it (protects the token from XSS theft).
const jwt = require('jsonwebtoken');

function authenticate(req, res, next) {
  const token = req.cookies && req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.id, role: payload.role, name: payload.name };
    return next();
  } catch (err) {
    // Expired, tampered or malformed token: same generic answer for all.
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

module.exports = authenticate;
