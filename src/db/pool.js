// PostgreSQL connection pool.
// Configuration comes only from environment variables (never hard-coded).
require('dotenv').config();
const { Pool } = require('pg');

const isProduction = process.env.NODE_ENV === 'production';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Render's managed PostgreSQL requires TLS; locally we connect without it.
  ssl: isProduction ? { rejectUnauthorized: false } : false,
});

module.exports = pool;
