const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');

const BCRYPT_COST = 12;

// Used to keep login timing similar when the email does not exist,
// so an attacker cannot tell "unknown email" from "wrong password".
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_COST);

const cookieOptions = () => ({
  httpOnly: true,                                   // not readable by browser JS
  secure: process.env.NODE_ENV === 'production',    // HTTPS only in production
  sameSite: 'strict',                               // not sent on cross-site requests (CSRF)
});

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role, name: user.full_name }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
  });
}

const publicUser = (u) => ({ id: u.id, full_name: u.full_name, email: u.email, role: u.role });

async function register(req, res, next) {
  try {
    const { full_name, email, password } = req.body;
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

    // Role is NEVER taken from the request body: everyone registers as 'member'.
    const { rows } = await pool.query(
      `INSERT INTO users (full_name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, full_name, email, role`,
      [full_name, email, passwordHash]
    );

    res.status(201).json({ user: publicUser(rows[0]) });
  } catch (err) {
    if (err.code === '23505') {                     // unique_violation on email
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = rows[0];

    const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !ok) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    res.cookie('token', signToken(user), cookieOptions());
    res.status(200).json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
}

function logout(req, res) {
  res.clearCookie('token', cookieOptions());
  res.status(204).end();
}

async function me(req, res, next) {
  try {
    const { rows } = await pool.query(
      'SELECT id, full_name, email, role FROM users WHERE id = $1',
      [req.user.id]
    );
    if (!rows[0]) return res.status(401).json({ error: 'Invalid or expired session' });
    res.status(200).json({ user: rows[0] });
  } catch (err) {
    next(err);
  }
}

module.exports = { register, login, logout, me };
