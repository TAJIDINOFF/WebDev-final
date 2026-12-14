// Authentication: functional, validation and security tests.
const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { resetDb, createUser, loginAgent, query, pool, PASSWORD, LIBRARIAN } = require('./helpers');

beforeAll(resetDb);
afterAll(() => pool.end());

const good = { full_name: 'Ali Valiyev', email: 'Ali@Test.com', password: 'Password1' };

describe('POST /api/auth/register', () => {
  test('creates a member (201) and never returns the password hash', async () => {
    const res = await request(app).post('/api/auth/register').send(good);
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ full_name: 'Ali Valiyev', email: 'ali@test.com', role: 'member' });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  test('stores a bcrypt hash with cost 12, not the plain password', async () => {
    const [row] = await query("SELECT password_hash FROM users WHERE email = 'ali@test.com'");
    expect(row.password_hash).toMatch(/^\$2[aby]\$12\$/);
    expect(row.password_hash).not.toContain('Password1');
  });

  test('duplicate e-mail (any capitalisation) -> 409', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...good, email: 'ALI@test.com' });
    expect(res.status).toBe(409);
  });

  test.each([
    ['name too short', { ...good, email: 'a1@test.com', full_name: 'A' }],
    ['invalid e-mail', { ...good, email: 'not-an-email' }],
    ['password too short', { ...good, email: 'a2@test.com', password: 'Ab1' }],
    ['password without a number', { ...good, email: 'a3@test.com', password: 'OnlyLetters' }],
    ['password without a letter', { ...good, email: 'a4@test.com', password: '12345678' }],
    ['password longer than 72 chars (bcrypt limit)', { ...good, email: 'a5@test.com', password: 'a1'.repeat(40) }],
    ['missing fields', {}],
  ])('validation: %s -> 400 with details', async (_name, body) => {
    const res = await request(app).post('/api/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.details.length).toBeGreaterThan(0);
  });

  test('SECURITY: "role":"librarian" in the body is ignored (privilege escalation)', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ full_name: 'Eve Hacker', email: 'eve@test.com', password: 'Password1', role: 'librarian' });
    expect(res.status).toBe(201);
    const [row] = await query("SELECT role FROM users WHERE email = 'eve@test.com'");
    expect(row.role).toBe('member');
  });

  test('SECURITY: SQL in a field is stored as plain text and the tables survive', async () => {
    const evil = "Robert'); DROP TABLE users;--";
    const res = await request(app).post('/api/auth/register')
      .send({ full_name: evil, email: 'bobby@test.com', password: 'Password1' });
    expect(res.status).toBe(201);
    const [row] = await query("SELECT full_name FROM users WHERE email = 'bobby@test.com'");
    expect(row.full_name).toBe(evil);                       // stored literally: parameterised query
    expect((await query('SELECT COUNT(*)::int AS n FROM users'))[0].n).toBeGreaterThan(3);
  });
});

describe('POST /api/auth/login', () => {
  test('correct credentials -> 200 and an httpOnly SameSite=Strict cookie, token not in the body', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'ali@test.com', password: 'Password1' });
    expect(res.status).toBe(200);
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(JSON.stringify(res.body)).not.toMatch(/eyJ/);   // a JWT starts with "eyJ"
  });

  test('the cookie is Secure in production', async () => {
    const before = process.env.NODE_ENV;
    const quiet = jest.spyOn(console, 'log').mockImplementation(() => {});   // the logger is active outside "test" mode
    process.env.NODE_ENV = 'production';                     // cookieOptions() reads it on every call
    try {
      const res = await request(app).post('/api/auth/login').send({ email: 'ali@test.com', password: 'Password1' });
      expect(res.headers['set-cookie'][0]).toMatch(/; Secure/i);
    } finally {
      process.env.NODE_ENV = before;
      quiet.mockRestore();
    }
  });

  test('SECURITY: wrong password and unknown e-mail give the SAME 401 message (no user enumeration)', async () => {
    const wrongPw = await request(app).post('/api/auth/login').send({ email: 'ali@test.com', password: 'Wrong1234' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@test.com', password: 'Wrong1234' });
    expect(wrongPw.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(unknown.body).toEqual(wrongPw.body);
  });

  test("SECURITY: SQL injection in the e-mail field is rejected by validation (400)", async () => {
    const res = await request(app).post('/api/auth/login').send({ email: "' OR 1=1 --", password: 'x' });
    expect(res.status).toBe(400);
  });

  test("SECURITY: SQL injection in the password field does not log anyone in", async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'ali@test.com', password: "' OR '1'='1" });
    expect(res.status).toBe(401);
  });

  test('missing fields -> 400', async () => {
    expect((await request(app).post('/api/auth/login').send({})).status).toBe(400);
  });
});

describe('sessions: GET /api/auth/me, logout and token forgery', () => {
  const secret = () => process.env.JWT_SECRET;
  const asCookie = (token) => ['token=' + token];

  test('no cookie -> 401', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });

  test('a logged-in agent gets its own profile', async () => {
    const agent = await loginAgent(app, 'ali@test.com');
    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('ali@test.com');
  });

  test('logout -> 204 and the cookie no longer authenticates', async () => {
    const agent = await loginAgent(app, 'ali@test.com');
    expect((await agent.post('/api/auth/logout')).status).toBe(204);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  test('SECURITY: garbage token -> 401', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', asCookie('abc.def.ghi'));
    expect(res.status).toBe(401);
  });

  test('SECURITY: expired token -> 401', async () => {
    const token = jwt.sign({ id: 1, role: 'librarian' }, secret(), { expiresIn: -10 });
    expect((await request(app).get('/api/auth/me').set('Cookie', asCookie(token))).status).toBe(401);
  });

  test('SECURITY: token signed with another secret -> 401', async () => {
    const token = jwt.sign({ id: 1, role: 'librarian' }, 'some-other-secret');
    expect((await request(app).get('/api/dashboard').set('Cookie', asCookie(token))).status).toBe(401);
  });

  test('SECURITY: unsigned token (alg "none") -> 401', async () => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ id: 1, role: 'librarian' })}.`;
    expect((await request(app).get('/api/dashboard').set('Cookie', asCookie(token))).status).toBe(401);
  });

  test('SECURITY: editing the role inside a real token breaks the signature -> 401', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'ali@test.com', password: 'Password1' });
    const real = login.headers['set-cookie'][0].split(';')[0].replace('token=', '');   // the real JWT
    const [h, , s] = real.split('.');
    const forgedPayload = Buffer.from(JSON.stringify({ id: 1, role: 'librarian' })).toString('base64url');
    const res = await request(app).get('/api/dashboard').set('Cookie', asCookie(`${h}.${forgedPayload}.${s}`));
    expect(res.status).toBe(401);
  });

  test('the seeded librarian can log in (checks the test fixtures too)', async () => {
    const agent = await loginAgent(app, LIBRARIAN.email, LIBRARIAN.password);
    expect((await agent.get('/api/dashboard')).status).toBe(200);
  });
});
