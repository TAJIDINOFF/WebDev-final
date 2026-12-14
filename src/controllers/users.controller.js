const bcrypt = require('bcrypt');
const { matchedData } = require('express-validator');
const pool = require('../db/pool');
const { escapeLike } = require('../utils/sql');
const { cookieOptions, signToken } = require('../utils/token');

const BCRYPT_COST = 12;

// GET /api/users?search=&page=&limit=   (librarian)
async function list(req, res, next) {
  try {
    const { search, page = 1, limit = 20 } = matchedData(req, { locations: ['query'] });
    const params = [];
    let where = '';
    if (search) {
      params.push(`%${escapeLike(search)}%`);
      where = `WHERE (u.full_name ILIKE $1 OR u.email ILIKE $1)`;
    }
    params.push(limit, (page - 1) * limit);

    const { rows } = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.created_at,
              (SELECT COUNT(*) FROM loans l WHERE l.user_id = u.id AND l.returned_at IS NULL)::int AS active_loans,
              (SELECT COUNT(*) FROM loans l WHERE l.user_id = u.id AND l.returned_at IS NULL
                                              AND l.due_date < CURRENT_DATE)::int AS overdue_loans,
              COUNT(*) OVER() AS total
       FROM users u ${where}
       ORDER BY u.created_at DESC, u.id DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    res.status(200).json({
      users: rows.map(({ total: _t, ...u }) => u),
      page, limit, total: rows.length ? Number(rows[0].total) : 0,
    });
  } catch (err) { next(err); }
}

// PUT /api/users/me   { full_name, email }
// The id comes from the verified token (req.user.id), never from the URL or body,
// so a user can only ever edit their OWN profile.
async function updateMe(req, res, next) {
  try {
    const { full_name, email } = req.body;
    const { rows } = await pool.query(
      `UPDATE users SET full_name = $1, email = $2 WHERE id = $3
       RETURNING id, full_name, email, role`,
      [full_name, email, req.user.id]
    );
    if (!rows[0]) return res.status(401).json({ error: 'Invalid or expired session' });

    // The token carries the name for the navbar, so issue a fresh one.
    res.cookie('token', signToken(rows[0]), cookieOptions());
    res.status(200).json({ user: rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'An account with this email already exists' });
    next(err);
  }
}

// PUT /api/users/me/password   { current_password, new_password }
async function changePassword(req, res, next) {
  try {
    const { current_password, new_password } = req.body;
    const { rows } = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!rows[0]) return res.status(401).json({ error: 'Invalid or expired session' });

    // Re-checking the current password stops someone on an unlocked computer changing it silently.
    if (!(await bcrypt.compare(current_password, rows[0].password_hash))) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    const hash = await bcrypt.hash(new_password, BCRYPT_COST);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);
    res.status(204).end();
  } catch (err) { next(err); }
}

module.exports = { list, updateMe, changePassword };
