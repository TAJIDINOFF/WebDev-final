// Runs before every test file (Jest "setupFiles").
require('dotenv').config({ quiet: true });

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  throw new Error('Set TEST_DATABASE_URL in .env (a separate database for tests, e.g. .../library_test)');
}
// Safety net: the tests DROP and recreate every table, so they must never run against a real database.
const dbName = new URL(testUrl).pathname.slice(1);
if (!/test/i.test(dbName)) {
  throw new Error(`Refusing to run tests: database name "${dbName}" does not contain "test"`);
}

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = testUrl;
process.env.JWT_SECRET = 'test-secret-used-only-by-the-automated-tests';
process.env.JWT_EXPIRES_IN = '1h';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.LOAN_DAYS = '14';
process.env.FINE_PER_DAY = '0.50';
// High limits so ordinary tests are never throttled; tests/security.test.js lowers them on purpose.
process.env.AUTH_RATE_LIMIT_MAX = '1000';
process.env.API_RATE_LIMIT_MAX = '100000';
