// Profile editing, member list and dashboard: access control and validation.
const request = require('supertest');
const app = require('../src/app');
const { resetDb, createUser, loginAgent, query, pool, LIBRARIAN, PASSWORD } = require('./helpers');

let alice; let bob; let librarian; let aliceId; let bobId;
beforeAll(async () => {
  await resetDb();
  aliceId = await createUser('Alice A', 'alice@test.com');
  bobId = await createUser('Bob B', 'bob@test.com');
  alice = await loginAgent(app, 'alice@test.com');
  bob = await loginAgent(app, 'bob@test.com');
  librarian = await loginAgent(app, LIBRARIAN.email, LIBRARIAN.password);
});
afterAll(() => pool.end());

describe('PUT /api/users/me (edit own profile)', () => {
  test('requires login', async () => {
    expect((await request(app).put('/api/users/me').send({ full_name: 'X Y', email: 'x@y.com' })).status).toBe(401);
  });

  test('updates name and e-mail (200) and re-issues the cookie with the new name', async () => {
    const res = await alice.put('/api/users/me').send({ full_name: 'Alice Renamed', email: 'alice2@test.com' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ full_name: 'Alice Renamed', email: 'alice2@test.com', role: 'member' });
    expect(res.headers['set-cookie'][0]).toMatch(/^token=/);
    expect((await alice.get('/api/auth/me')).body.user.full_name).toBe('Alice Renamed');
  });

  test('e-mail already used by someone else -> 409', async () => {
    expect((await alice.put('/api/users/me').send({ full_name: 'Alice', email: 'bob@test.com' })).status).toBe(409);
  });

  test('validation -> 400', async () => {
    expect((await alice.put('/api/users/me').send({ full_name: 'A', email: 'nope' })).status).toBe(400);
  });

  test('SECURITY (IDOR): an "id" or "role" in the body cannot touch another user or escalate', async () => {
    const res = await alice.put('/api/users/me').send({ full_name: 'Alice Renamed', email: 'alice2@test.com', id: bobId, role: 'librarian' });
    expect(res.status).toBe(200);
    expect((await query('SELECT role FROM users WHERE id = $1', [aliceId]))[0].role).toBe('member');
    expect((await query('SELECT email FROM users WHERE id = $1', [bobId]))[0].email).toBe('bob@test.com');   // unchanged
  });
});

describe('PUT /api/users/me/password', () => {
  test('wrong current password -> 400, password unchanged', async () => {
    const res = await bob.put('/api/users/me/password').send({ current_password: 'Nope12345', new_password: 'NewPass123' });
    expect(res.status).toBe(400);
    await request(app).post('/api/auth/login').send({ email: 'bob@test.com', password: PASSWORD }).expect(200);
  });

  test('weak new password -> 400', async () => {
    const res = await bob.put('/api/users/me/password').send({ current_password: PASSWORD, new_password: 'short' });
    expect(res.status).toBe(400);
  });

  test('success -> 204; old password stops working, new one works; stored value is a fresh bcrypt hash', async () => {
    expect((await bob.put('/api/users/me/password').send({ current_password: PASSWORD, new_password: 'NewPass123' })).status).toBe(204);
    await request(app).post('/api/auth/login').send({ email: 'bob@test.com', password: PASSWORD }).expect(401);
    await request(app).post('/api/auth/login').send({ email: 'bob@test.com', password: 'NewPass123' }).expect(200);
    expect((await query('SELECT password_hash FROM users WHERE id = $1', [bobId]))[0].password_hash).toMatch(/^\$2[aby]\$12\$/);
  });

  test('requires login', async () => {
    expect((await request(app).put('/api/users/me/password').send({ current_password: 'a', new_password: 'b' })).status).toBe(401);
  });
});

describe('librarian-only endpoints', () => {
  test('GET /api/users: anonymous 401, member 403, librarian 200 with loan counts and no hashes', async () => {
    expect((await request(app).get('/api/users')).status).toBe(401);
    expect((await alice.get('/api/users')).status).toBe(403);
    const res = await librarian.get('/api/users');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.users[0]).toHaveProperty('active_loans');
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  test('member search works and treats SQL text as plain text', async () => {
    expect((await librarian.get('/api/users?search=bob')).body.users.map((u) => u.email)).toEqual(['bob@test.com']);
    const evil = await librarian.get('/api/users').query({ search: "' OR 1=1 --" });
    expect(evil.status).toBe(200);
    expect(evil.body.total).toBe(0);
  });

  test('GET /api/dashboard: anonymous 401, member 403, librarian 200 with counts', async () => {
    expect((await request(app).get('/api/dashboard')).status).toBe(401);
    expect((await bob.get('/api/dashboard')).status).toBe(403);
    const res = await librarian.get('/api/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.counts).toMatchObject({ titles: 5, members: 2, active_loans: 0, overdue_loans: 0 });
    expect(Array.isArray(res.body.overdue)).toBe(true);
    expect(Array.isArray(res.body.recent)).toBe(true);
  });

  test('the dashboard counts an overdue loan and lists it', async () => {
    await pool.query("INSERT INTO loans (user_id, book_id, borrowed_at, due_date) VALUES ($1, 1, CURRENT_DATE - 20, CURRENT_DATE - 6)", [aliceId]);
    await pool.query('UPDATE books SET available_copies = available_copies - 1 WHERE id = 1');
    const res = await librarian.get('/api/dashboard');
    expect(res.body.counts.overdue_loans).toBe(1);
    expect(res.body.overdue[0]).toMatchObject({ title: '1984', current_fine: '3.00' });
  });
});
