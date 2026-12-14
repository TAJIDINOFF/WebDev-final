// Rate limiting. Kept in its own file because the limiter's counter lives in memory per process:
// a separate test file starts with a fresh counter, so other tests' requests cannot use up the allowance.
const request = require('supertest');
const app = require('../src/app');
const { resetDb, createUser, pool } = require('./helpers');

beforeAll(async () => {
  await resetDb();
  await createUser('Mina Member', 'mina@test.com');
});
afterAll(() => pool.end());

describe('rate limiting', () => {
  test('failed logins are limited (429 + Retry-After), successful logins are not counted', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '3';

    for (let i = 0; i < 5; i += 1) {   // successful logins do not use up the allowance
      await request(app).post('/api/auth/login').send({ email: 'mina@test.com', password: 'Password1' }).expect(200);
    }
    const statuses = [];
    let last;
    for (let i = 0; i < 5; i += 1) {
      last = await request(app).post('/api/auth/login').send({ email: 'mina@test.com', password: 'WrongPass1' });
      statuses.push(last.status);
    }
    expect(statuses).toEqual([401, 401, 401, 429, 429]);
    expect(last.headers['retry-after']).toBeDefined();
    expect(last.body.error).toMatch(/too many/i);
  });

  test('once limited, even the correct password is refused (so guessing cannot continue)', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'mina@test.com', password: 'Password1' });
    expect(res.status).toBe(429);
  });
});
