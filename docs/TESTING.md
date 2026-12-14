# Testing (report section 7)

## How to run
```bash
createdb library_test                      # a SEPARATE database: the tests wipe it
# in .env:  TEST_DATABASE_URL=postgres://user:password@localhost:5432/library_test
npm test                                   # all tests, one file after another
npm run test:coverage                      # plus a coverage table
```
Safety: `tests/setup.js` refuses to run unless `TEST_DATABASE_URL` is set and the database name contains `test`,
so the tests cannot wipe the development or production database.

Tools: **Jest** (test runner) and **Supertest** (sends real HTTP requests to the Express app without opening a port).
Each test file rebuilds the schema and demo data first, so tests do not depend on each other's leftovers.

## Test plan

| Type | What is checked | File | Tests |
|---|---|---|---|
| Functional | register, login, logout, profile edit, password change | `auth`, `users` | 27 + 13 |
| Functional | catalogue search/filter/paging, book and category CRUD | `books` | 27 |
| Functional | borrow, return, fine = overdue days x 0.50, history, dashboard | `loans`, `users` | 20 |
| Validation | bad e-mail / short or weak password / too-long fields / bad ids / bad query values / javascript: cover URL -> 400 with field list | all | (inside the files above) |
| Security: injection | SQL in login, search, registration name and member search is treated as text, tables survive | `auth`, `books`, `users` | |
| Security: authentication | no cookie, garbage, expired, wrong-secret, unsigned (`alg:none`) and edited-role tokens -> 401 | `auth` | |
| Security: authorisation | anonymous 401 / member 403 / librarian 200 on every librarian endpoint and page; cannot return another member's loan; IDOR and role in body ignored | `books`, `loans`, `users`, `security` | |
| Security: passwords/cookies | bcrypt cost 12 hash, no hash in responses, httpOnly + SameSite=Strict (+ Secure in production), same error for unknown e-mail and wrong password | `auth` | |
| Security: server hardening | CSP without `unsafe-inline`, nosniff, frame deny, HSTS, no X-Powered-By, CORS never names a foreign origin, 10 KB body limit (413), malformed JSON (400), production hides internal errors | `security` | 16 |
| Security: rate limiting | 3 failed logins allowed then 429 + Retry-After; successful logins not counted | `ratelimit` | 2 |
| Configuration | production refuses to start with a missing/short/placeholder secret or missing CORS origin | `config` | 7 |
| Concurrency | 5 and then 30 members race for the last copy: exactly one 201, the rest 409, never a 500; copies out = active loans | `loans` | |

## Results
Last run: **7 test suites, 113 tests, all passing** (about 8 seconds).

| File | Tests |
|---|---|
| `auth.test.js` | 27 |
| `books.test.js` | 27 |
| `loans.test.js` | 20 |
| `users.test.js` | 13 |
| `security.test.js` | 16 |
| `ratelimit.test.js` | 2 |
| `config.test.js` | 7 |
| **Total** | **112** |

Coverage (`npm run test:coverage`, before `config.test.js` was added): statements 90.9 %, branches 75.4 %, functions 91.5 %, lines 92.3 %.
Not covered by automated tests: the browser JavaScript in `public/js` (checked by hand and with scripted browser runs, see below),
and the production start-up script `src/db/init.js` (checked by running it against an empty database).

## Do the tests really catch bugs? (mutation check)
A test that can never fail proves nothing, so three bugs were put into the code on purpose:

| Bug introduced | Result |
|---|---|
| `available=true` filter ignored again (the Express 5 bug) | the regression test failed |
| role check removed from `POST /api/books` | 2 tests failed |
| `FOR UPDATE` lock removed from borrowing | the first version of the concurrency test (5 requests) did **not** notice it; the 30-request stress test failed 4 out of 4 runs, and passes with the lock |

Lesson: a concurrency test must create real contention. The race test was strengthened after the mutation check showed it was too weak.

## Defects found and how they were resolved

| # | Found by | Defect | Fix |
|---|---|---|---|
| 1 | manual test against real data | `?available=true` was ignored: Express 5 makes `req.query` read-only, so `toBoolean()/toInt()` had no effect; page/limit were strings | read validated values with `matchedData(req)`; regression test added |
| 2 | scripted browser run | `type="url"` accepted `javascript:` cover URLs on the client | `pattern="https?://.+"`; server already rejected it (400) |
| 3 | manual test | fine shown as `0.0` instead of `0.00` | `ROUND(..., 2)` in SQL |
| 4 | reviewing the deploy step | librarian e-mail stored un-normalised, but login normalises it (`First.Last@Gmail.com` could never log in) | `db:init` normalises with the same function |
| 5 | scripted browser run | inline `onsubmit` and `style=""` would be blocked by the strict CSP | moved to JavaScript / CSS classes; test asserts no inline code remains |
| 6 | mutation check | concurrency test too weak | 30-request stress test |
| 7 | scripted browser run | Edit/Delete buttons off-screen on phones | Category column hidden on small screens |

## Manual / browser testing
Scripted browser runs (Playwright) covered: catalogue search and filters, registration with client-side validation, login with a wrong
password, `?next=` redirect (and the `//evil.com` open-redirect attempt), borrow and return, the librarian dashboard,
book and category management in the modal forms, loan filters, member search, profile and password change, access control
(member sees 403), phone width (375 px) without horizontal page scroll, and that the strict CSP produces no console errors.
The deployed site on Render was checked by hand: registration, login, borrowing, returning, librarian pages and HTTPS.
