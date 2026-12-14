// Database set-up:  npm run db:init   (safe, idempotent)   |   npm run db:reset   (development only)
//
//  - empty database  -> create the tables, load demo categories/books, create the librarian account
//  - already set up  -> do nothing (so it can run on EVERY start without touching real data)
//  - --reset         -> drop everything first; refused when NODE_ENV=production
//
// The librarian password comes from the environment (LIBRARIAN_PASSWORD), never from the repository.
require('dotenv').config({ quiet: true });   // quiet: no start-up banner in the logs
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const validator = require('validator');
const pool = require('./pool');
const withTransaction = require('./transaction');

const isProduction = process.env.NODE_ENV === 'production';
const reset = process.argv.includes('--reset');
const read = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8');

function fail(message) {
  console.error(`db:init - ${message}`);
  process.exit(1);
}

async function main() {
  if (!process.env.DATABASE_URL) fail('DATABASE_URL is not set');
  if (reset && isProduction) fail('--reset is not allowed in production (it would delete all data)');

  // The login form normalises e-mails (lower case; Gmail dots and +tags removed), so the stored address must be
  // normalised the same way, otherwise the librarian could never log in.
  const rawEmail = (process.env.LIBRARIAN_EMAIL || 'librarian@library.test').trim();
  if (!validator.isEmail(rawEmail)) fail('LIBRARIAN_EMAIL is not a valid e-mail address');
  const email = validator.normalizeEmail(rawEmail);
  let password = process.env.LIBRARIAN_PASSWORD;
  if (!password) {
    // A known default password is acceptable on a developer machine, never in production.
    if (isProduction) fail('LIBRARIAN_PASSWORD must be set in production');
    password = 'Librarian123';
  }
  if (isProduction && !(password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password))) {
    fail('LIBRARIAN_PASSWORD must be at least 8 characters with a letter and a number');
  }

  if (reset) {
    await pool.query('DROP TABLE IF EXISTS loans, books, categories, users CASCADE');
    console.log('db:init - dropped existing tables');
  }

  const { rows } = await pool.query("SELECT to_regclass('public.users') IS NOT NULL AS exists");
  if (rows[0].exists) {
    console.log('db:init - database already initialised, nothing to do');
    return;
  }

  const hash = await bcrypt.hash(password, 12);
  await withTransaction(async (client) => {
    await client.query(read('schema.sql'));
    await client.query(read('seed.sql'));
    await client.query(
      "INSERT INTO users (full_name, email, password_hash, role) VALUES ('Librarian', $1, $2, 'librarian')",
      [email, hash]
    );
  });
  console.log(`db:init - tables created, demo books loaded, librarian account created (${email})`);
}

main()
  .catch((err) => fail(err.message))
  .finally(() => pool.end());
