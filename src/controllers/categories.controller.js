const pool = require('../db/pool');

async function list(req, res, next) {
  try {
    const { rows } = await pool.query('SELECT id, name FROM categories ORDER BY name');
    res.status(200).json({ categories: rows });
  } catch (err) { next(err); }
}

async function create(req, res, next) {
  try {
    const { rows } = await pool.query(
      'INSERT INTO categories (name) VALUES ($1) RETURNING id, name',
      [req.body.name]
    );
    res.status(201).json({ category: rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'A category with this name already exists' });
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const { rows } = await pool.query(
      'UPDATE categories SET name = $1 WHERE id = $2 RETURNING id, name',
      [req.body.name, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Category not found' });
    res.status(200).json({ category: rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'A category with this name already exists' });
    next(err);
  }
}

// Books in this category are kept (category_id becomes NULL: ON DELETE SET NULL).
async function remove(req, res, next) {
  try {
    const { rowCount } = await pool.query('DELETE FROM categories WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Category not found' });
    res.status(204).end();
  } catch (err) { next(err); }
}

module.exports = { list, create, update, remove };
