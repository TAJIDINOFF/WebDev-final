// Server-level hardening: headers, CORS, body limits, rate limiting, error handling and page access.
const request = require('supertest');
const app = require('../src/app');
const { resetDb, createUser, loginAgent, pool, LIBRARIAN } = require('./helpers');

beforeAll(async () => {
  await resetDb();
  await createUser('Mina Member', 'mina@test.com');
});
afterAll(() => pool.end());

describe('security headers (helmet)', () => {
  let res;
  beforeAll(async () => { res = await request(app).get('/'); });

  test('Content-Security-Policy allows only our own origin plus the Bootstrap CDN, and no inline scripts', () => {
    const csp = res.headers['content-security-policy'];
    expect(csp).toMatch(/default-src 'self'/);
    expect(csp).toMatch(/script-src 'self' https:\/\/cdn\.jsdelivr\.net/);
    expect(csp).toMatch(/frame-ancestors 'none'/);
    expect(csp).toMatch(/object-src 'none'/);
    expect(csp).not.toMatch(/unsafe-inline/);
    expect(csp).not.toMatch(/unsafe-eval/);
  });
  test('other protective headers are present', () => {
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(res.headers['referrer-policy']).toBe('no-referrer');
  });
  test('the server does not advertise Express', () => {
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
  test('the HTML pages contain no inline <script> or style="" (so the strict CSP does not break them)', async () => {
    for (const url of ['/', '/login', '/register']) {
      const html = (await request(app).get(url)).text;
      expect(html).not.toMatch(/<script(?![^>]*\bsrc=)/i);
      expect(html).not.toMatch(/\sstyle="/i);
      expect(html).not.toMatch(/\son[a-z]+="/i);
    }
  });

  test('dark mode is an external script (allowed by CSP): pages link it and it is served as JavaScript', async () => {
    const html = (await request(app).get('/')).text;
    expect(html).toContain('<script src="/js/theme.js"></script>');
    expect(html).toContain('id="themeToggle"');
    const js = await request(app).get('/js/theme.js');
    expect(js.status).toBe(200);
    expect(js.headers['content-type']).toMatch(/javascript/);
  });
});

describe('CORS', () => {
  test('the API only ever names OUR origin, never a foreign one', async () => {
    const res = await request(app).get('/api/books').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBe(process.env.CORS_ORIGIN);
    expect(res.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });
  test('preflight from a foreign origin does not grant that origin', async () => {
    const res = await request(app).options('/api/loans')
      .set('Origin', 'https://evil.example').set('Access-Control-Request-Method', 'POST');
    expect(res.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });
});

describe('request handling', () => {
  test('body larger than 10 KB -> 413 with a safe message', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ full_name: 'a'.repeat(12000), email: 'big@test.com', password: 'Password1' });
    expect(res.status).toBe(413);
    expect(res.body.error).toBe('Request body is too large');
  });
  test('malformed JSON -> 400 JSON error, no parser internals leaked', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email": oops');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Invalid JSON in request body' });
  });
  test('form-encoded bodies are not parsed (JSON API only), so there is nothing for a cross-site form to submit', async () => {
    const res = await request(app).post('/api/auth/login').type('form').send({ email: LIBRARIAN.email, password: LIBRARIAN.password });
    expect(res.status).toBe(400);
  });
  test('unknown API route -> JSON 404; unknown page -> HTML 404', async () => {
    const api = await request(app).get('/api/nope');
    expect(api.status).toBe(404);
    expect(api.body).toEqual({ error: 'Not found' });
    const page = await request(app).get('/nope');
    expect(page.status).toBe(404);
    expect(page.headers['content-type']).toMatch(/html/);
  });
  test('a non-numeric book page id -> 404 page', async () => {
    expect((await request(app).get('/books/abc')).status).toBe(404);
  });
  test('health check', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('error handler hides internals in production', () => {
  test('a database failure gives a generic message in production but the real one in development', async () => {
    const realQuery = pool.query;
    const noisy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const quiet = jest.spyOn(console, 'log').mockImplementation(() => {});
    pool.query = () => Promise.reject(new Error('relation "secret_table" does not exist'));
    const before = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      const prod = await request(app).get('/api/books');
      expect(prod.status).toBe(500);
      expect(prod.body).toEqual({ error: 'Internal server error' });
      expect(JSON.stringify(prod.body)).not.toMatch(/secret_table/);

      process.env.NODE_ENV = 'development';
      const dev = await request(app).get('/api/books');
      expect(dev.status).toBe(500);
      expect(dev.body.error).toMatch(/secret_table/);
    } finally {
      process.env.NODE_ENV = before;
      pool.query = realQuery;
      noisy.mockRestore();
      quiet.mockRestore();
    }
  });
});

describe('page access control', () => {
  test('logged-out visitors are redirected to /login and the address is remembered in ?next=', async () => {
    for (const url of ['/my-loans', '/profile', '/librarian', '/librarian/books']) {
      const res = await request(app).get(url);
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/login?next=' + encodeURIComponent(url));
    }
  });
  test('a member gets the 403 page for librarian pages; a librarian gets the page', async () => {
    const member = await loginAgent(app, 'mina@test.com');
    const denied = await member.get('/librarian');
    expect(denied.status).toBe(403);
    expect(denied.text).toMatch(/do not have permission/i);
    expect((await member.get('/my-loans')).status).toBe(200);

    const lib = await loginAgent(app, LIBRARIAN.email, LIBRARIAN.password);
    expect((await lib.get('/librarian')).status).toBe(200);
  });
  test('the navbar shows the Librarian menu only to librarians', async () => {
    const member = await loginAgent(app, 'mina@test.com');
    const lib = await loginAgent(app, LIBRARIAN.email, LIBRARIAN.password);
    expect((await member.get('/')).text).not.toMatch(/Librarian<\/a>/);
    expect((await lib.get('/')).text).toMatch(/Librarian<\/a>/);
  });
});
