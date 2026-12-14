// Rate limiting (express-rate-limit, in-memory store): slows down password guessing and spam.
// Limits come from the environment so they can be relaxed for automated tests.
const { rateLimit } = require('express-rate-limit');

const WINDOW_MS = 15 * 60 * 1000;                                   // 15 minutes
const authMax = () => Number(process.env.AUTH_RATE_LIMIT_MAX) || 10;
const apiMax = () => Number(process.env.API_RATE_LIMIT_MAX) || 300;

const tooMany = (message) => (req, res) => res.status(429).json({ error: message });

const common = { windowMs: WINDOW_MS, standardHeaders: 'draft-7', legacyHeaders: false };

// Login and password change: only FAILED attempts (status >= 400) count, so normal users are never blocked
// but guessing passwords is capped per IP address.
const loginLimiter = rateLimit({
  ...common,
  limit: authMax,
  skipSuccessfulRequests: true,
  handler: tooMany('Too many failed attempts. Please try again in 15 minutes.'),
});

// Registration: every request counts, to stop automated account creation.
const registerLimiter = rateLimit({
  ...common,
  limit: authMax,
  handler: tooMany('Too many sign-up attempts. Please try again later.'),
});

// General safety net for the whole API.
const apiLimiter = rateLimit({
  ...common,
  limit: apiMax,
  handler: tooMany('Too many requests. Please slow down.'),
});

module.exports = { loginLimiter, registerLimiter, apiLimiter };
