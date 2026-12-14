// Start-up configuration check: the app must refuse to start with an unsafe production configuration.
const { assertConfig } = require('../src/config');

const KEYS = ['NODE_ENV', 'DATABASE_URL', 'JWT_SECRET', 'CORS_ORIGIN'];
const saved = {};
let exitSpy; let errorSpy;

beforeEach(() => {
  KEYS.forEach((k) => { saved[k] = process.env[k]; });
  exitSpy = jest.spyOn(process, 'exit').mockImplementation((code) => { throw new Error(`exit ${code}`); });
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  KEYS.forEach((k) => { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; });
  exitSpy.mockRestore();
  errorSpy.mockRestore();
});

const strong = 'a'.repeat(16) + 'B'.repeat(16) + '1234';

test('a complete, strong production configuration is accepted', () => {
  Object.assign(process.env, { NODE_ENV: 'production', DATABASE_URL: 'postgres://x', JWT_SECRET: strong, CORS_ORIGIN: 'https://a.b' });
  expect(() => assertConfig()).not.toThrow();
});

test.each([
  ['a missing JWT_SECRET', { JWT_SECRET: undefined }, /JWT_SECRET is not set/],
  ['a missing DATABASE_URL', { DATABASE_URL: undefined }, /DATABASE_URL is not set/],
  ['a short JWT_SECRET in production', { JWT_SECRET: 'short' }, /at least 32 characters/],
  ['a placeholder JWT_SECRET in production', { JWT_SECRET: 'change_me'.padEnd(40, 'x') }, /at least 32 characters/],
  ['a missing CORS_ORIGIN in production', { CORS_ORIGIN: undefined }, /CORS_ORIGIN is not set/],
])('refuses to start with %s (exit code 1)', (_name, override, message) => {
  Object.assign(process.env, { NODE_ENV: 'production', DATABASE_URL: 'postgres://x', JWT_SECRET: strong, CORS_ORIGIN: 'https://a.b' });
  Object.entries(override).forEach(([k, v]) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; });
  expect(() => assertConfig()).toThrow('exit 1');
  expect(errorSpy.mock.calls.join(' ')).toMatch(message);
});

test('development is more relaxed: a short secret is allowed, but the secret must exist', () => {
  Object.assign(process.env, { NODE_ENV: 'development', DATABASE_URL: 'postgres://x', JWT_SECRET: 'dev' });
  delete process.env.CORS_ORIGIN;
  expect(() => assertConfig()).not.toThrow();
});
