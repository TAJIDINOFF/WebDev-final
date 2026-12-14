const { matchedData } = require('express-validator');
const pool = require('../db/pool');
const withTransaction = require('../db/transaction');

// Business rules come from environment variables (never hard-coded).
const loanDays = () => Number(process.env.LOAN_DAYS) || 14;
const finePerDay = () => Number(process.env.FINE_PER_DAY) || 0.5;

// Small helper to stop a transaction with a specific HTTP error.
const httpError = (status, message) => Object.assign(new Error(message), { status });

// SELECT used by "my loans" and the librarian list.
// current_fine: for a loan that is still out, the fine accrued so far;
// for a returned loan, the fine that was stored when it was returned.
const LOAN_SELECT = `
  SELECT l.id, l.user_id, u.full_name, u.email,
         l.book_id, b.title, b.author, b.cover_url,
         l.borrowed_at, l.due_date, l.returned_at,
         CASE WHEN l.returned_at IS NULL
              THEN ROUND(GREATEST(0, CURRENT_DATE - l.due_date) * $1::numeric, 2)
              ELSE l.fine END AS current_fine,
         (l.returned_at IS NULL AND l.due_date < CURRENT_DATE) AS overdue
  FROM loans l
  JOIN books b ON b.id = l.book_id
  JOIN users u ON u.id = l.user_id`;

// POST /api/loans  { book_id }
async function borrow(req, res, next) {
  try {
    const { book_id } = req.body;
    const userId = req.user.id;

    const loan = await withTransaction(async (client) => {
      // FOR UPDATE locks the book row until COMMIT, so two people borrowing the
      // last copy at the same moment are handled one after the other (no overselling).
      const book = await client.query('SELECT id, available_copies FROM books WHERE id = $1 FOR UPDATE', [book_id]);
      if (!book.rows[0]) throw httpError(404, 'Book not found');
      if (book.rows[0].available_copies < 1) throw httpError(409, 'No copies of this book are available');

      const overdue = await client.query(
        'SELECT 1 FROM loans WHERE user_id = $1 AND returned_at IS NULL AND due_date < CURRENT_DATE LIMIT 1',
        [userId]
      );
      if (overdue.rowCount) throw httpError(409, 'You have overdue loans. Please return them before borrowing again');

      const already = await client.query(
        'SELECT 1 FROM loans WHERE user_id = $1 AND book_id = $2 AND returned_at IS NULL',
        [userId, book_id]
      );
      if (already.rowCount) throw httpError(409, 'You have already borrowed this book');

      const created = await client.query(
        `INSERT INTO loans (user_id, book_id, due_date)
         VALUES ($1, $2, CURRENT_DATE + $3::int)
         RETURNING id, book_id, borrowed_at, due_date`,
        [userId, book_id, loanDays()]
      );
      await client.query('UPDATE books SET available_copies = available_copies - 1 WHERE id = $1', [book_id]);
      return created.rows[0];
    });

    res.status(201).json({ loan });
  } catch (err) { next(err); }
}

// POST /api/loans/:id/return   (the borrower, or any librarian)
async function giveBack(req, res, next) {
  try {
    const loan = await withTransaction(async (client) => {
      const found = await client.query('SELECT * FROM loans WHERE id = $1 FOR UPDATE', [req.params.id]);
      const current = found.rows[0];
      if (!current) throw httpError(404, 'Loan not found');
      if (current.user_id !== req.user.id && req.user.role !== 'librarian') {
        throw httpError(403, 'You do not have permission to do this');
      }
      if (current.returned_at) throw httpError(409, 'This loan has already been returned');

      // fine = overdue days x FINE_PER_DAY (DATE - DATE gives whole days)
      const updated = await client.query(
        `UPDATE loans
            SET returned_at = CURRENT_DATE,
                fine = GREATEST(0, CURRENT_DATE - due_date) * $2::numeric
          WHERE id = $1
          RETURNING id, book_id, borrowed_at, due_date, returned_at, fine`,
        [current.id, finePerDay()]
      );
      await client.query('UPDATE books SET available_copies = available_copies + 1 WHERE id = $1', [current.book_id]);
      return updated.rows[0];
    });

    res.status(200).json({ loan });
  } catch (err) { next(err); }
}

// GET /api/loans/mine
async function mine(req, res, next) {
  try {
    const { rows } = await pool.query(
      `${LOAN_SELECT} WHERE l.user_id = $2 ORDER BY l.borrowed_at DESC, l.id DESC`,
      [finePerDay(), req.user.id]
    );
    const outstanding = rows.filter((l) => !l.returned_at).reduce((sum, l) => sum + Number(l.current_fine), 0);
    res.status(200).json({ loans: rows, outstanding_fines: outstanding.toFixed(2) });
  } catch (err) { next(err); }
}

// GET /api/loans?status=active|overdue|returned&page=&limit=   (librarian)
async function listAll(req, res, next) {
  try {
    const { status, page = 1, limit = 20 } = matchedData(req, { locations: ['query'] });

    const filters = {
      active: 'l.returned_at IS NULL',
      overdue: 'l.returned_at IS NULL AND l.due_date < CURRENT_DATE',
      returned: 'l.returned_at IS NOT NULL',
    };
    // `status` is validated against the keys above, so this is not user text in SQL.
    const where = status ? `WHERE ${filters[status]}` : '';

    const { rows } = await pool.query(
      `${LOAN_SELECT} ${where} ORDER BY l.borrowed_at DESC, l.id DESC LIMIT $2 OFFSET $3`,
      [finePerDay(), limit, (page - 1) * limit]
    );
    const count = await pool.query(`SELECT COUNT(*) FROM loans l ${where}`);
    res.status(200).json({ loans: rows, page, limit, total: Number(count.rows[0].count) });
  } catch (err) { next(err); }
}

module.exports = { borrow, giveBack, mine, listAll, LOAN_SELECT, finePerDay };
