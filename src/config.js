// Fail fast at start-up if the environment is not configured safely,
// instead of failing later in the middle of a request.
function assertConfig() {
  const problems = [];
  if (!process.env.DATABASE_URL) problems.push('DATABASE_URL is not set');
  if (!process.env.JWT_SECRET) problems.push('JWT_SECRET is not set');

  if (process.env.NODE_ENV === 'production') {
    const secret = process.env.JWT_SECRET || '';
    if (secret.length < 32 || /change_me|secret|password/i.test(secret)) {
      problems.push('JWT_SECRET must be a random string of at least 32 characters in production');
    }
    if (!process.env.CORS_ORIGIN) problems.push('CORS_ORIGIN is not set');
  }

  if (problems.length) {
    console.error('Configuration error:\n - ' + problems.join('\n - '));
    process.exit(1);
  }
}

module.exports = { assertConfig };
