// Security headers (helmet) and CORS. Kept in one readable file because it is shown in the report.
const helmet = require('helmet');
const cors = require('cors');

const isProduction = process.env.NODE_ENV === 'production';

// Content-Security-Policy: the browser may only load resources from these places.
// Even if an attacker managed to inject HTML, inline <script> would not run.
const csp = {
  useDefaults: false,
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],   // our JS + Bootstrap bundle (also pinned with SRI hashes)
    styleSrc: ["'self'", 'https://cdn.jsdelivr.net'],    // our CSS + Bootstrap CSS; no inline styles
    // Librarians paste cover URLs from any site, so images may come from any https host.
    imgSrc: ["'self'", 'data:', 'https:'],
    connectSrc: ["'self'"],                              // fetch() only to our own API
    formAction: ["'self'"],
    frameAncestors: ["'none'"],                          // nobody may embed the site in a frame (clickjacking)
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    // Only in production: on plain http://localhost this directive would break local development.
    ...(isProduction ? { upgradeInsecureRequests: [] } : {}),
  },
};

const securityHeaders = helmet({
  contentSecurityPolicy: csp,
  // HSTS: tell browsers to use HTTPS only (ignored over plain http, so safe in development).
  strictTransportSecurity: { maxAge: 15552000, includeSubDomains: true },
  frameguard: { action: 'deny' },   // older browsers: same rule as frame-ancestors 'none'
  // helmet also sets X-Content-Type-Options: nosniff, Referrer-Policy, X-Frame-Options,
  // Cross-Origin-* policies and removes X-Powered-By.
});

// CORS: only our own origin (CORS_ORIGIN) may call the API from a browser.
// Requests from other sites get no Access-Control-Allow-Origin header, so the browser blocks them.
// Our pages call the API from the same origin, so they are not affected.
const corsPolicy = cors({
  origin: process.env.CORS_ORIGIN,
  credentials: true,                          // allow the httpOnly cookie on allowed-origin requests
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
});

module.exports = { securityHeaders, corsPolicy };
