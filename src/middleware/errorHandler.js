// Central error handler: always the LAST middleware.
// In production we never leak stack traces or internal messages for 5xx errors.
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  const status = err.status || 500;
  if (status >= 500) console.error(err);

  const isProduction = process.env.NODE_ENV === 'production';
  const message = status >= 500 && isProduction ? 'Internal server error' : err.message;

  res.status(status).json({ error: message });
}

module.exports = errorHandler;
