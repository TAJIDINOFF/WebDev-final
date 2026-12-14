// Shared test helpers: reset the test database, create users, log in.
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const request = require('supertest');
const pool = require('../src/db/pool');

const PASSWORD = 'Password1';
const LIBRARIAN = { email: 'librarian@library.test', password: 'Librarian123' };

// Cheap hashes (cost 4) for users inserted directly; the auth tests use the real API (cost 12).
const fastHash = (pw) => bcrypt.hashSync(pw, 4);
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'src', 'db', file), 'utf8');

// Empty database -> schema + demo books + one librarian.
async function resetDb() {
  await pool.query('DROP TABLE IF EXISTS loans, books, categories, users CASCADE');
  await pool.query(read('schema.sql'));
  await pool.query(read('seed.sql'));
  await pool.query(
    "INSERT INTO users (full_name, email, password_hash, role) VALUES ('Test Librarian', $1, $2, 'librarian')",
    [LIBRARIAN.email, fastHash(LIBRARIAN.password)]
  );
}

async function createUser(name, email, role = 'member') {
  const { rows } = await pool.query(
    'INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
    [name, email, fastHash(PASSWORD), role]
  );
  return rows[0].id;
}

// An agent remembers cookies, so it behaves like a logged-in browser.
async function loginAgent(app, email, password = PASSWORD) {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password }).expect(200);
  return agent;
}

const query = (text, params) => pool.query(text, params).then((r) => r.rows);

module.exports = { PASSWORD, LIBRARIAN, resetDb, createUser, loginAgent, query, pool };
