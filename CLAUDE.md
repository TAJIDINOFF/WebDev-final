# Library Management System — UDE5007CM Web Development coursework

Full-stack web app for managing books, borrowers, loans, returns and fines.
Individual university coursework: it is assessed on the code, a 2,000–2,500-word technical report,
and a live demo + viva where I must explain the code, networking and deployment decisions.

## Working rules for Claude Code
- Work in small, focused steps. One feature per step, then stop so I can review and commit.
- After each change, briefly explain WHAT changed and WHY (I must defend every decision in the viva).
- Suggest a conventional commit message after each step (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
  Commit history is assessed — never squash or rewrite history.
- Never commit secrets. `.env` stays in `.gitignore`; keep `.env.example` updated with every new variable.
- Prefer clear, readable code over clever code. No unnecessary dependencies.

## Mandatory requirements (from the brief)
**Frontend**
- Responsive UI with Bootstrap 5, works on mobile and desktop
- JavaScript interactivity (fetch calls, dynamic updates, search/filter without full reload)
- Client-side validation (HTML5 attributes + JS)
- Multimedia/dynamic content: book cover images in the catalogue

**Backend**
- Node.js + Express, RESTful API under `/api/...`
- Middleware: auth, role check, validation, error handler, logging
- Configuration only through environment variables

**Database**
- PostgreSQL, at least 3 related tables, full CRUD, proper relational design
- Parameterised queries only (`$1, $2` with `pg`) — never string-concatenated SQL

**Security**
- Registration + secure login
- Password hashing with bcrypt (cost 12)
- Authentication with JWT stored in an httpOnly, Secure, SameSite cookie
- Server-side input validation with express-validator
- helmet (security headers), CORS restricted to own origin, `express.json({ limit: '10kb' })`,
  express-rate-limit on auth routes, generic error messages (no stack traces in production)
- Role-based authorisation: `member` vs `librarian`

**Deployment**
- Render (web service + Render PostgreSQL), served over HTTPS
- App must bind to `process.env.PORT`
- DB connection uses SSL in production

## Tech stack
express, pg, bcrypt, jsonwebtoken, cookie-parser, dotenv, helmet, cors,
express-rate-limit, express-validator, ejs, Bootstrap 5 (CDN); dev: nodemon

## Project structure
```
src/
  app.js            # express app, middleware setup
  server.js         # reads PORT, starts server
  db/pool.js        # pg Pool (ssl in production)
  db/schema.sql     # tables
  db/seed.sql       # demo data (librarian account, categories, books)
  routes/           # auth.routes.js, books.routes.js, loans.routes.js, users.routes.js
  controllers/
  middleware/       # auth.js, requireRole.js, validate.js, errorHandler.js
public/             # css, js, images
views/              # ejs pages + partials (navbar, footer)
docs/               # API.md, INSTALL.md, USER_GUIDE.md, er-diagram
tests/
```

## Database schema
```sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'librarian')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) UNIQUE NOT NULL
);

CREATE TABLE books (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  author VARCHAR(150) NOT NULL,
  isbn VARCHAR(20) UNIQUE,
  category_id INT REFERENCES categories(id) ON DELETE SET NULL,
  total_copies INT NOT NULL DEFAULT 1 CHECK (total_copies >= 0),
  available_copies INT NOT NULL DEFAULT 1 CHECK (available_copies >= 0),
  cover_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE loans (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id INT NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
  borrowed_at DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL,
  returned_at DATE,
  fine NUMERIC(8,2) DEFAULT 0
);
```
Business rules:
- Loan period: 14 days (`LOAN_DAYS` env var). Fine per overdue day: `FINE_PER_DAY` env var.
- Borrowing decrements `available_copies`; returning increments it — both inside a transaction.
- A member cannot borrow if no copies are available or if they have unpaid overdue loans.
- Fine is calculated on return: `max(0, returned_at - due_date) * FINE_PER_DAY`.

## Features
- **Member:** register, login/logout, browse/search/filter catalogue, borrow, return,
  view own borrowing history and fines, edit profile
- **Librarian:** dashboard (counts, overdue loans, recent activity), CRUD books and categories,
  view all users and loans, mark returns

## Environment variables (`.env.example`)
```
PORT=3000
NODE_ENV=development
DATABASE_URL=postgres://user:password@localhost:5432/library
JWT_SECRET=change_me
JWT_EXPIRES_IN=1h
CORS_ORIGIN=http://localhost:3000
LOAN_DAYS=14
FINE_PER_DAY=0.50
```

## Scripts
- `npm run dev` → nodemon src/server.js
- `npm start` → node src/server.js
- `npm test` → tests

## Build order
1. Setup: package.json, structure, .gitignore, .env.example, pool.js, schema.sql, seed.sql
2. Auth: register, login, logout, auth middleware, role middleware
3. Books + categories CRUD (API + librarian views)
4. Loans: borrow, return, fine calculation, history
5. Frontend pages: catalogue, book details, my loans, librarian dashboard
6. Security hardening: helmet, CORS, rate limit, body limit, error handler
7. Deploy to Render (render.yaml or documented dashboard settings)
8. Tests: functional, validation and security tests (e.g. Jest + Supertest)
9. Docs: docs/API.md, docs/INSTALL.md, docs/USER_GUIDE.md, ER diagram, README

## Evidence needed for the report (keep this in mind while building)
- Section 2 (networking): at least two endpoints with method, URI, headers, body, and success +
  failure status codes — make API responses use correct status codes (200/201/204/400/401/403/404/409/500).
- Section 3 (server config): keep config files readable (render.yaml, app.js middleware setup)
  because they will be shown in the report.
- Section 7 (testing): tests should cover functional, validation and security cases
  (e.g. SQL injection attempt, missing token, wrong role, rate limit).
