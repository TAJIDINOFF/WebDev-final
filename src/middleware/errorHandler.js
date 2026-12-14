// Central error handler: always the LAST middleware.
// In production we never leak stack traces or internal messages for 5xx errors.
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  let status = err.status || 500;
  let message = err.message;

  // Errors raised by express.json() before our code runs: give short, safe messages.
  if (err.type === 'entity.parse.failed') { status = 400; message = 'Invalid JSON in request body'; }
  if (err.type === 'entity.too.large') { status = 413; message = 'Request body is too large'; }

  if (status >= 500) {
    console.error(err);
    if (process.env.NODE_ENV === 'production') message = 'Internal server error';
  }

  // API clients get JSON; browsers asking for a page get a small HTML error page.
  if (req.path.startsWith('/api')) return res.status(status).json({ error: message });
  return res.status(status).render('error', { title: 'Something went wrong', status, message });
}

module.exports = errorHandler;
