// Minimal request logger: one line per request after the response is sent.
// It never logs bodies, cookies or query strings (passwords/tokens must not end up in logs).
function requestLogger(req, res, next) {
  if (process.env.NODE_ENV === 'test' || req.path === '/api/health') return next();

  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const url = req.originalUrl.split('?')[0];   // path only: query strings are not logged
    const who = res.locals.user ? `user=${res.locals.user.id}` : (req.user ? `user=${req.user.id}` : 'anon');
    console.log(`${new Date().toISOString()} ${req.method} ${url} ${res.statusCode} ${ms.toFixed(1)}ms ${who} ip=${req.ip}`);
  });
  next();
}

module.exports = requestLogger;
