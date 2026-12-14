// PostgreSQL connection pool.
// Configuration comes only from environment variables (never hard-coded).
require('dotenv').config({ quiet: true });   // quiet: no start-up banner in the logs
const { Pool, types } = require('pg');

// Return SQL DATE columns as plain 'YYYY-MM-DD' strings. By default node-pg
// converts them to JS Date objects, which can shift the day across time zones.
types.setTypeParser(types.builtins.DATE, (value) => value);

const isProduction = process.env.NODE_ENV === 'production';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Render's managed PostgreSQL requires TLS; locally we connect without it.
  ssl: isProduction ? { rejectUnauthorized: false } : false,
});

module.exports = pool;
