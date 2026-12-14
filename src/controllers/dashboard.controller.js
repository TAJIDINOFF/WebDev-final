const pool = require('../db/pool');
const { LOAN_SELECT, finePerDay } = require('./loans.controller');

// GET /api/dashboard  (librarian) - numbers, overdue loans and recent activity in one request.
async function summary(req, res, next) {
  try {
    const [counts, overdue, recent] = await Promise.all([
      pool.query(`
        SELECT
          (SELECT COUNT(*) FROM books)::int                                            AS titles,
          (SELECT COALESCE(SUM(total_copies), 0) FROM books)::int                      AS total_copies,
          (SELECT COALESCE(SUM(available_copies), 0) FROM books)::int                  AS available_copies,
          (SELECT COUNT(*) FROM users WHERE role = 'member')::int                      AS members,
          (SELECT COUNT(*) FROM loans WHERE returned_at IS NULL)::int                  AS active_loans,
          (SELECT COUNT(*) FROM loans WHERE returned_at IS NULL AND due_date < CURRENT_DATE)::int AS overdue_loans,
          (SELECT COALESCE(SUM(fine), 0) FROM loans WHERE returned_at IS NOT NULL)     AS fines_collected`),
      pool.query(
        `${LOAN_SELECT} WHERE l.returned_at IS NULL AND l.due_date < CURRENT_DATE
         ORDER BY l.due_date ASC, l.id LIMIT 10`,
        [finePerDay()]
      ),
      pool.query(
        `${LOAN_SELECT} ORDER BY COALESCE(l.returned_at, l.borrowed_at) DESC, l.id DESC LIMIT 10`,
        [finePerDay()]
      ),
    ]);

    res.status(200).json({
      counts: counts.rows[0],
      overdue: overdue.rows,
      // an entry is a "return" event if the loan has a return date, otherwise a "borrow" event
      recent: recent.rows.map((l) => ({ ...l, action: l.returned_at ? 'returned' : 'borrowed' })),
    });
  } catch (err) { next(err); }
}

module.exports = { summary };
