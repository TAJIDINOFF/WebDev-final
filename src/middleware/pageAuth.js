// Helpers for server-rendered pages (the API middleware in auth.js returns JSON instead).
const jwt = require('jsonwebtoken');

// Makes `user` available to every EJS view (null when logged out) so the navbar can adapt.
function attachUser(req, res, next) {
  res.locals.user = null;
  const token = req.cookies && req.cookies.token;
  if (token) {
    try {
      const p = jwt.verify(token, process.env.JWT_SECRET);
      res.locals.user = { id: p.id, role: p.role, name: p.name };
    } catch (err) { /* invalid or expired token: treat as logged out */ }
  }
  next();
}

// Redirects to the login page, remembering where the visitor wanted to go.
function requireLogin(req, res, next) {
  if (res.locals.user) return next();
  return res.redirect('/login?next=' + encodeURIComponent(req.originalUrl));
}

// Librarian-only pages: not logged in -> login; logged in as a member -> 403 page.
function requireLibrarianPage(req, res, next) {
  if (!res.locals.user) return res.redirect('/login?next=' + encodeURIComponent(req.originalUrl));
  if (res.locals.user.role !== 'librarian') return res.status(403).render('403', { title: 'Access denied' });
  return next();
}

module.exports = { attachUser, requireLogin, requireLibrarianPage };
