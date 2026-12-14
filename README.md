# Library Management System

UDE5007CM Web Development coursework: a full-stack web application for managing books, members, loans,
returns and fines.

**Live demo:** https://library-system-77wm.onrender.com (Render free tier: the first request after
15 minutes idle can take about a minute while the service wakes up.)

## Features
- **Members:** register, log in/out, search and filter the catalogue (no page reload), borrow and return
  books, see their loan history and fines, edit their profile.
- **Librarians:** dashboard (counts, overdue loans, recent activity), create/edit/delete books and
  categories, list members and all loans, mark returns.
- Book cover images, responsive Bootstrap 5 layout, light and dark mode (follows the device, remembers the choice),
  client-side and server-side validation.

## Tech stack
Node.js 22 / Express 5, PostgreSQL (`pg`), EJS views, Bootstrap 5 (CDN, with SRI hashes), vanilla JavaScript
`fetch`. Security: bcrypt (cost 12), JWT in an httpOnly cookie, helmet (CSP, HSTS), CORS restricted to one
origin, express-rate-limit, express-validator, 10 KB body limit, parameterised SQL only.
Tests: Jest + Supertest. Hosting: Render (web service + PostgreSQL).

## Quick start
```bash
git clone https://github.com/TAJIDINOFF/WebDev-final.git && cd WebDev-final
npm install
createdb library && createdb library_test
cp .env.example .env        # then edit DATABASE_URL, JWT_SECRET, ...
npm run db:init             # tables, demo books, librarian account
npm run dev                 # http://localhost:3000
npm test                    # 113 tests
```
Full steps and the environment-variable table: [docs/INSTALL.md](docs/INSTALL.md).

## Scripts
| Command | Does |
|---|---|
| `npm run dev` | start with nodemon |
| `npm start` | start with node (production) |
| `npm run db:init` | create tables and seed data if the database is empty (idempotent) |
| `npm run db:reset` | wipe and rebuild a development database (refused in production) |
| `npm test` / `npm run test:coverage` | run the tests / with coverage |

## Project structure
```
src/
  app.js, server.js, config.js
  db/            pool.js, transaction.js, init.js, schema.sql, seed.sql
  routes/        auth, books, categories, loans, users, dashboard, pages
  controllers/   one per route file
  middleware/    auth, requireRole, validate, rules, security, rateLimit, requestLogger, pageAuth, errorHandler
  utils/         sql.js, token.js
views/           EJS pages and partials (librarian/ for staff pages)
public/          css, js, images
tests/           7 Jest + Supertest suites
docs/            API, INSTALL, DEPLOY, TESTING, USER_GUIDE, ER diagram, VIVA_NOTES
render.yaml      Render Blueprint
```

## Database
Four related tables: `users`, `categories`, `books`, `loans`.

![ER diagram](docs/er-diagram.png)

Borrowing and returning run in a transaction with a row lock on the book, so the last copy cannot be
borrowed twice. Fine = overdue days x `FINE_PER_DAY`, calculated in SQL on return.

## Documentation
| File | Contents |
|---|---|
| [docs/API.md](docs/API.md) | every endpoint with method, URI, body, success and failure status codes |
| [docs/INSTALL.md](docs/INSTALL.md) | local set-up and environment variables |
| [docs/DEPLOY.md](docs/DEPLOY.md) | deploying to Render |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | how to use the system (members and librarians) |
| [docs/TESTING.md](docs/TESTING.md) | test plan, results, defects found |
| [docs/er-diagram.png](docs/er-diagram.png) | ER diagram (Mermaid source: `docs/er-diagram.mmd`) |

## Security summary
- Passwords hashed with bcrypt (cost 12); login errors never reveal whether an e-mail exists.
- JWT in an `HttpOnly; SameSite=Strict` cookie (`Secure` in production); role comes from the token, never the request body.
- Role-based authorisation (`member` / `librarian`) enforced in the API, not only in the UI.
- Server-side validation on every input; SQL is always parameterised.
- Strict Content-Security-Policy (no inline scripts or styles), HSTS, CORS limited to `CORS_ORIGIN`.
- Rate limiting on failed logins and sign-ups; production hides internal error details.
- No secrets in the repository; configuration only through environment variables.

## Known limitations
- Rate-limit counters live in memory (one instance); a multi-instance deployment would need Redis.
- A role change takes effect only when the user's token (1 hour) expires.
- No automated browser (end-to-end) tests and no CI pipeline; browser checks were done by script and by hand.
- The Render free database expires 30 days after creation.
