// Loans: borrowing rules, transactions, concurrency, fines and history.
const request = require('supertest');
const app = require('../src/app');
const { resetDb, createUser, loginAgent, query, pool, LIBRARIAN } = require('./helpers');

const agents = {};
const copies = async (id) => (await query('SELECT available_copies FROM books WHERE id = $1', [id]))[0].available_copies;

beforeAll(async () => {
  await resetDb();
  for (const n of [1, 2, 3, 4, 5, 6]) {
    await createUser(`User ${n}`, `u${n}@test.com`);
    agents[n] = await loginAgent(app, `u${n}@test.com`);
  }
  agents.lib = await loginAgent(app, LIBRARIAN.email, LIBRARIAN.password);
});
afterAll(() => pool.end());

describe('borrowing', () => {
  test('requires login (401)', async () => {
    expect((await request(app).post('/api/loans').send({ book_id: 1 })).status).toBe(401);
  });

  test.each([['text', 'x'], ['zero', 0], ['missing', undefined]])('validation: book_id %s -> 400', async (_n, v) => {
    expect((await agents[1].post('/api/loans').send({ book_id: v })).status).toBe(400);
  });

  test('unknown book -> 404', async () => {
    expect((await agents[1].post('/api/loans').send({ book_id: 9999 })).status).toBe(404);
  });

  test('success: 201, due date is LOAN_DAYS (14) ahead, available copies drop by one', async () => {
    const before = await copies(1);
    const res = await agents[1].post('/api/loans').send({ book_id: 1 });
    expect(res.status).toBe(201);
    const [{ days }] = await query('SELECT (due_date - borrowed_at) AS days FROM loans WHERE id = $1', [res.body.loan.id]);
    expect(days).toBe(14);
    expect(await copies(1)).toBe(before - 1);
  });

  test('the same member cannot borrow the same book twice (409)', async () => {
    expect((await agents[1].post('/api/loans').send({ book_id: 1 })).status).toBe(409);
  });

  test('a member with an overdue loan cannot borrow again (409) until it is returned', async () => {
    await agents[2].post('/api/loans').send({ book_id: 2 }).expect(201);
    await pool.query(
      "UPDATE loans SET borrowed_at = CURRENT_DATE - 20, due_date = CURRENT_DATE - 6 WHERE book_id = 2 AND returned_at IS NULL");
    const blocked = await agents[2].post('/api/loans').send({ book_id: 3 });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error).toMatch(/overdue/i);

    const [loan] = await query('SELECT id FROM loans WHERE book_id = 2 AND returned_at IS NULL');
    await agents[2].post(`/api/loans/${loan.id}/return`).expect(200);
    expect((await agents[2].post('/api/loans').send({ book_id: 3 })).status).toBe(201);
  });
});

describe('CONCURRENCY: SELECT ... FOR UPDATE prevents overselling the last copy', () => {
  test('5 members borrow the only copy of book 5 at the same instant -> exactly one 201, four 409', async () => {
    expect(await copies(5)).toBe(1);
    const results = await Promise.all([1, 3, 4, 5, 6].map((n) => agents[n].post('/api/loans').send({ book_id: 5 })));
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    expect(await copies(5)).toBe(0);
    expect((await query('SELECT COUNT(*)::int AS n FROM loans WHERE book_id = 5 AND returned_at IS NULL'))[0].n).toBe(1);
  });

  test('STRESS: 30 members race for the last copy of a new book -> exactly one 201, the rest 409, never a 500', async () => {
    const { rows } = await pool.query(
      "INSERT INTO books (title, author, total_copies, available_copies) VALUES ('Race', 'Tester', 1, 1) RETURNING id");
    const bookId = rows[0].id;
    const racers = [];
    for (let n = 1; n <= 30; n += 1) {
      await createUser(`Racer ${n}`, `racer${n}@test.com`);
      racers.push(await loginAgent(app, `racer${n}@test.com`));
    }
    const results = await Promise.all(racers.map((a) => a.post('/api/loans').send({ book_id: bookId })));
    const count = (code) => results.filter((r) => r.status === code).length;
    expect(count(201)).toBe(1);
    expect(count(409)).toBe(29);                     // anything else (e.g. a 500 from the CHECK constraint) = the lock is missing
    expect(await copies(bookId)).toBe(0);
  });

  test('a book with no copies left cannot be borrowed (409)', async () => {
    expect((await agents[2].post('/api/loans').send({ book_id: 5 })).status).toBe(409);
  });
});

describe('returning and fines', () => {
  test('on-time return: fine 0.00, copy comes back', async () => {
    const borrowed = await agents[3].post('/api/loans').send({ book_id: 4 });
    const before = await copies(4);
    const res = await agents[3].post(`/api/loans/${borrowed.body.loan.id}/return`);
    expect(res.status).toBe(200);
    expect(res.body.loan.fine).toBe('0.00');
    expect(await copies(4)).toBe(before + 1);
  });

  test('FINE: 10 days overdue x 0.50 = 5.00', async () => {
    const borrowed = await agents[4].post('/api/loans').send({ book_id: 3 });
    const id = borrowed.body.loan.id;
    await pool.query('UPDATE loans SET borrowed_at = CURRENT_DATE - 24, due_date = CURRENT_DATE - 10 WHERE id = $1', [id]);

    const mine = await agents[4].get('/api/loans/mine');                 // fine accrued so far, before returning
    expect(mine.body.loans.find((l) => l.id === id)).toMatchObject({ overdue: true, current_fine: '5.00' });
    expect(mine.body.outstanding_fines).toBe('5.00');

    const res = await agents[4].post(`/api/loans/${id}/return`);
    expect(res.body.loan.fine).toBe('5.00');
  });

  test('returning twice -> 409', async () => {
    const [loan] = await query(
      "SELECT l.id FROM loans l JOIN users u ON u.id = l.user_id WHERE u.email = 'u3@test.com' AND l.returned_at IS NOT NULL");
    expect((await agents[3].post(`/api/loans/${loan.id}/return`)).status).toBe(409);
  });

  test('SECURITY: a member cannot return somebody else\'s loan (403) but a librarian can', async () => {
    const borrowed = await agents[6].post('/api/loans').send({ book_id: 4 });
    const id = borrowed.body.loan.id;
    expect((await agents[1].post(`/api/loans/${id}/return`)).status).toBe(403);
    expect((await agents.lib.post(`/api/loans/${id}/return`)).status).toBe(200);
  });

  test('unknown loan -> 404, bad id -> 400, anonymous -> 401', async () => {
    expect((await agents[1].post('/api/loans/9999/return')).status).toBe(404);
    expect((await agents[1].post('/api/loans/abc/return')).status).toBe(400);
    expect((await request(app).post('/api/loans/1/return')).status).toBe(401);
  });
});

describe('history and the librarian view', () => {
  test('GET /api/loans/mine shows only my own loans', async () => {
    const res = await agents[1].get('/api/loans/mine');
    expect(res.status).toBe(200);
    expect(res.body.loans.every((l) => l.email === 'u1@test.com')).toBe(true);
  });

  test('GET /api/loans: anonymous 401, member 403, librarian 200', async () => {
    expect((await request(app).get('/api/loans')).status).toBe(401);
    expect((await agents[1].get('/api/loans')).status).toBe(403);
    const res = await agents.lib.get('/api/loans?limit=100');
    expect(res.status).toBe(200);
    expect(res.body.total).toBeGreaterThan(3);
  });

  test('status filters (active / overdue / returned) and validation', async () => {
    const returned = await agents.lib.get('/api/loans?status=returned');
    expect(returned.body.loans.every((l) => l.returned_at)).toBe(true);
    const active = await agents.lib.get('/api/loans?status=active');
    expect(active.body.loans.every((l) => !l.returned_at)).toBe(true);
    expect((await agents.lib.get('/api/loans?status=nonsense')).status).toBe(400);
    expect((await agents.lib.get('/api/loans?status=overdue')).status).toBe(200);
  });

  test('INVARIANT: copies out = active loans (borrow/return never leave the two tables inconsistent)', async () => {
    const [row] = await query(`SELECT (SELECT SUM(total_copies - available_copies) FROM books)::int AS out,
                                      (SELECT COUNT(*) FROM loans WHERE returned_at IS NULL)::int AS active`);
    expect(row.out).toBe(row.active);
  });
});
