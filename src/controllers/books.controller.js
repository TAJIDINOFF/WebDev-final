const { matchedData } = require('express-validator');
const pool = require('../db/pool');
const { escapeLike } = require('../utils/sql');

const COLUMNS = `b.id, b.title, b.author, b.isbn, b.category_id, c.name AS category,
                 b.total_copies, b.available_copies, b.cover_url`;


// GET /api/books?search=&category_id=&available=true&page=1&limit=12
async function list(req, res, next) {
  try {
    // matchedData returns the VALIDATED and SANITISED values (numbers/booleans). In Express 5
    // req.query is read-only, so the sanitisers (toInt/toBoolean) cannot change it in place.
    const { search, category_id, available, page = 1, limit = 12 } = matchedData(req, { locations: ['query'] });

    // Build the WHERE clause dynamically, but ONLY the placeholders ($n) are
    // concatenated; user values always go in the params array (no SQL injection).
    const where = [];
    const params = [];
    if (search) {
      params.push(`%${escapeLike(search)}%`);
      where.push(`(b.title ILIKE $${params.length} OR b.author ILIKE $${params.length})`);
    }
    if (category_id) {
      params.push(category_id);
      where.push(`b.category_id = $${params.length}`);
    }
    if (available === true) where.push('b.available_copies > 0');

    params.push(limit, (page - 1) * limit);
    const { rows } = await pool.query(
      `SELECT ${COLUMNS}, COUNT(*) OVER() AS total
       FROM books b LEFT JOIN categories c ON c.id = b.category_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY b.title
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const total = rows.length ? Number(rows[0].total) : 0;
    res.status(200).json({
      books: rows.map(({ total: _t, ...book }) => book),
      page, limit, total,
    });
  } catch (err) { next(err); }
}

async function getOne(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT ${COLUMNS} FROM books b LEFT JOIN categories c ON c.id = b.category_id WHERE b.id = $1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Book not found' });
    res.status(200).json({ book: rows[0] });
  } catch (err) { next(err); }
}

// Maps common PostgreSQL errors to friendly HTTP responses.
function dbError(err, res, next) {
  if (err.code === '23505') return res.status(409).json({ error: 'A book with this ISBN already exists' });
  if (err.code === '23503') return res.status(400).json({ error: 'Category does not exist' });
  if (err.code === '23514') return res.status(409).json({ error: 'Total copies cannot be lower than the number of copies currently on loan' });
  return next(err);
}

async function create(req, res, next) {
  try {
    const { title, author, isbn, category_id, total_copies, cover_url } = req.body;
    const copies = total_copies ?? 1;
    const { rows } = await pool.query(
      `INSERT INTO books (title, author, isbn, category_id, total_copies, available_copies, cover_url)
       VALUES ($1, $2, $3, $4, $5, $5, $6) RETURNING id`,
      [title, author, isbn || null, category_id || null, copies, cover_url || null]
    );
    const created = await pool.query(
      `SELECT ${COLUMNS} FROM books b LEFT JOIN categories c ON c.id = b.category_id WHERE b.id = $1`,
      [rows[0].id]
    );
    res.status(201).json({ book: created.rows[0] });
  } catch (err) { dbError(err, res, next); }
}

// Changing total_copies shifts available_copies by the same amount, so copies
// already on loan stay on loan. The CHECK (available_copies >= 0) rejects a
// reduction below the number currently borrowed (-> 409).
async function update(req, res, next) {
  try {
    const { title, author, isbn, category_id, total_copies, cover_url } = req.body;
    const { rows } = await pool.query(
      `UPDATE books
         SET title = $1, author = $2, isbn = $3, category_id = $4,
             available_copies = available_copies + ($5::int - total_copies),
             total_copies = $5::int, cover_url = $6
       WHERE id = $7 RETURNING id`,
      [title, author, isbn || null, category_id || null, total_copies ?? 1, cover_url || null, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Book not found' });
    const updated = await pool.query(
      `SELECT ${COLUMNS} FROM books b LEFT JOIN categories c ON c.id = b.category_id WHERE b.id = $1`,
      [rows[0].id]
    );
    res.status(200).json({ book: updated.rows[0] });
  } catch (err) { dbError(err, res, next); }
}

// loans.book_id is ON DELETE RESTRICT: a book with loan history cannot be deleted.
async function remove(req, res, next) {
  try {
    const { rowCount } = await pool.query('DELETE FROM books WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Book not found' });
    res.status(204).end();
  } catch (err) {
    if (err.code === '23503') return res.status(409).json({ error: 'This book has loan records and cannot be deleted' });
    next(err);
  }
}

module.exports = { list, getOne, create, update, remove };
