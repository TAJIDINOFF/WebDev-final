# Technical report: working draft

> **How to use this file.** It is a *scaffold*, not the submission. The brief says the report must be your own
> work and, in sections 3 and 6, "evaluative, not descriptive". Sections 1-5 and 7 below are factual drafts
> taken from the project: read each sentence, check it against the code, and **rewrite it in your own words**
> (you will be questioned on all of it in the viva). Section 6 is only an argument outline: you write it.
> `[YOUR TURN]` marks places that need your own judgement, a screenshot or a reference you have actually read.
> Delete this box and all markers before submitting. Declare the AI use in section 8 (template at the end).

## Word budget (limit 2,000-2,500, excluding references and appendices)

| # | Section | Brief | Target | Marks it feeds |
|---|---|---|---|---|
| 1 | Introduction and problem | ~200 | 170 | presentation |
| 2 | Networking and protocols (LO1) | ~400 | 370 | 8 |
| 3 | Server environment and hardening (LO2) | ~450 | 420 | 8 (+12 security) |
| 4 | Database design (LO4) | ~350 | 320 | 13 |
| 5 | Application design (LO3, LO5) | ~400 | 370 | 12 + 15 |
| 6 | Justification and critical evaluation (LO5) | ~500 | 470 | 12 |
| 7 | Testing and results (LO5) | ~250 | 240 | 10 |
| 8 | Conclusion (text only) | - | 90 | - |
| | **Total** | | **2,450** | |

Tables and captions count as words in most marking schemes; keep them short or move big tables to an appendix.

---

## 1. Introduction and problem definition

Small libraries often track loans on paper or in spreadsheets. Staff then cannot see which copies are available,
members cannot check what they owe, and overdue fines are calculated by hand. This project delivers a web
application that replaces that process.

The intended users are two groups. **Members** search the catalogue, borrow and return books, and see their
history and fines. **Librarians** manage books and categories, see all members and loans, and mark returns.
The system is deployed at https://library-system-77wm.onrender.com and the source is public on GitHub.

Scope: registration and login, role-based access, catalogue search with cover images, borrowing and returning
with automatic fines (14-day loans, £0.50 per overdue day, both configurable), a librarian dashboard, and
light and dark display modes. Out of scope: online payment of fines, e-mail notifications, reservations and
ebook lending. `[YOUR TURN: one sentence on why you chose a library; the brief lists several domains.]`

## 2. Networking, web protocols and client-server communication

**Architecture.** The browser runs HTML, CSS and JavaScript (Bootstrap and `fetch`). It talks over HTTPS to
one Node.js/Express process on Render. That process renders page shells with EJS, serves static files and
exposes a REST API under `/api`. Express queries PostgreSQL over a private connection with SSL. Page
logic (search, borrowing, form checks) runs in the browser; rules, validation and authorisation run on the server.

**Request-response, endpoint 1: `POST /api/auth/login`.** The client sends
`Content-Type: application/json` and the body `{"email","password"}`. Success returns `200 OK`, a JSON user
object and `Set-Cookie: token=<JWT>; HttpOnly; Secure; SameSite=Strict`. Failures: `400` for malformed input,
`401` with the same message for an unknown e-mail or a wrong password, `429` after repeated failures
(with `Retry-After`).

**Endpoint 2: `POST /api/loans`.** The browser sends the cookie automatically and the body `{"book_id":1}`.
`201 Created` returns the loan with its due date. Failures: `400` invalid id, `401` not logged in, `404`
unknown book, `409` no copies left, overdue loans, or the book is already borrowed.
`[YOUR TURN: insert your annotated DevTools screenshots for 200, 401, 201 and 409 here.]`

**Statelessness.** HTTP keeps no memory between requests, so identity travels with every request: the JWT
(id, role, name, one-hour expiry) lives in an `HttpOnly` cookie, which JavaScript cannot read, so an XSS bug
cannot steal it. The server verifies the signature on each request and keeps no session store.

**DNS, ports, origins.** The name `library-system-77wm.onrender.com` is resolved by DNS to an address
(in my capture `216.24.57.18`) and the browser connects to port 443, the HTTPS default. An *origin* is
scheme + host + port; the page and the API share one origin.
`[YOUR TURN: confirm the IP and the "Cf-Ray" header from your own screenshot; do not claim more than it shows.]`

**HTTPS/TLS.** TLS encrypts and authenticates traffic, so passwords and cookies cannot be read or altered on
the network. Render terminates TLS at its edge and forwards plain HTTP to the app; the app trusts one proxy
(`trust proxy 1`) so `Secure` cookies and client IPs work. HSTS tells browsers to use HTTPS only.
`[YOUR TURN: state the TLS version and certificate issuer from your own "Connection is secure" screenshot.]`

**CORS.** Browsers block cross-origin reads unless the server allows them. The API allows exactly one origin,
`CORS_ORIGIN`, which is the app itself. CORS is a browser rule, not authentication: `curl` ignores it, so every
endpoint is still protected by the token and role checks.

## 3. Web server environment, configuration and hardening

**Build and runtime.** Render runs `npm install` as the build and `npm run db:init && npm start` to start
(Node.js; `[YOUR TURN: state the version shown in your Render build log]`). `db:init` is idempotent: it creates tables only on an empty database and the librarian account
from `LIBRARIAN_EMAIL`/`LIBRARIAN_PASSWORD`. `render.yaml` (a Blueprint) declares one web service and one
PostgreSQL database, so the environment is reproducible and reviewable in git.

**Secrets and variables.** All configuration comes from environment variables. `.env` is git-ignored and
`.env.example` documents each name. In `render.yaml`, `DATABASE_URL` comes from the database (`fromDatabase`),
`JWT_SECRET` is generated by Render (`generateValue`), and the admin password is entered in the dashboard
(`sync: false`), so no secret is in the repository. In production the server refuses to start with a missing
or weak secret.

**Port and start-up.** The app binds to `process.env.PORT` (Render sets it, 10000 in my logs). Render
health-checks `/api/health` before sending traffic.

**Platform handling.** Render provides the reverse proxy, TLS certificates and routing to the container;
the application only has to trust the proxy and read the forwarded client IP.

**Database connection.** `pg` connects with `ssl: { rejectUnauthorized: false }` in production, to avoid
certificate-verification failures with the platform's database certificate.
`[YOUR TURN: be honest that this encrypts but does not verify the server identity; list it as a limitation.]`

**Server hardening** (`src/app.js`, `src/middleware/`): helmet sets a strict Content-Security-Policy (no
`unsafe-inline`), HSTS, `X-Content-Type-Options` and frame denial; CORS is limited to one origin;
`express.json({ limit: '10kb' })` rejects large bodies (`413`); `express-rate-limit` allows 10 failed logins
per IP per 15 minutes and 300 API requests; production error responses hide internal details.

**Self-managed alternative.** On a VPS I would: install Node and a process manager (systemd or PM2) to keep
and restart the app; install Nginx as a reverse proxy (`proxy_pass` to `localhost:3000`, forwarding
`X-Forwarded-For`/`-Proto`, `client_max_body_size`, optional `limit_req`); obtain a Let's Encrypt
certificate with Certbot and renew it; redirect port 80 to 443; open only ports 22, 80 and 443 in the firewall
(`ufw`); run PostgreSQL privately with its own backups; and apply operating-system updates.
`[YOUR TURN: justify choosing Render, e.g. cost, no patching, TLS and deploy-on-push included, against
loss of control, cold starts and the 30-day free-database limit.]`

*Evidence to attach:* `render.yaml`, the `app.js` middleware block, Render Settings, Environment (values hidden)
and Logs screenshots.

## 4. Database design and implementation

*Insert `docs/er-diagram.png`.* Four tables, in third normal form: `users`, `categories`, `books`, `loans`.
`loans` is the association between users and books: one user has many loans and one book appears in many
loans (resolving a many-to-many relationship). A category has many books.

**Constraints.** Primary keys (`SERIAL`); `UNIQUE` e-mail, category name and ISBN; `NOT NULL` on required
fields; `CHECK (role IN ('member','librarian'))`; `CHECK (total_copies >= 0 AND available_copies >= 0)`.
Foreign keys carry deliberate `ON DELETE` rules: deleting a category sets `books.category_id` to `NULL`
(books survive); deleting a book with loans is `RESTRICT`ed (history is kept, API returns `409`); deleting a user
cascades their loans. Fines and dates are stored as `NUMERIC(8,2)` and `DATE`, never floating point.
`[YOUR TURN: explain why storing only `available_copies` risks drift and how the transaction prevents it.]`

**CRUD.** Each resource has a controller with `INSERT`, `SELECT`, `UPDATE` and `DELETE`: for example books
(`POST`, `GET`, `PUT`, `DELETE /api/books`), categories, users (profile) and loans (borrow = create, return =
update). Borrow and return run in a transaction with `SELECT ... FOR UPDATE` on the book row, so the last copy
cannot be borrowed twice; a test fires 30 concurrent requests and exactly one succeeds.

**SQL injection.** Every query uses parameter placeholders (`$1, $2`) with values passed separately, so input
is data, never SQL. Dynamic search filters build only the *shape* of the `WHERE` clause from fixed strings;
user text goes into the parameter array, and `LIKE` wildcards are escaped. Input is also validated with
express-validator. Tests submit `' OR 1=1 --` and similar payloads to login, search and registration; they are
treated as plain text and the tables remain intact.

## 5. Application design and implementation

**Backend.** Express with layered structure: routes map URLs to controllers, controllers hold SQL and business
rules, and middleware handles cross-cutting concerns in a fixed order (security headers, static files,
logger, body limit, cookie parser, CORS and rate limit, routes, 404, error handler). Authentication middleware
verifies the token; `requireRole` enforces `member`/`librarian` on the API, not only in the UI.
Responses use correct status codes (200, 201, 204, 400, 401, 403, 404, 409, 429, 500).

**Frontend.** EJS provides the page shell and shared partials (navbar, footer). The browser then loads data
with `fetch`, so searching, filtering, paging, borrowing and librarian actions update the page without a
reload. Text from the database is inserted with `textContent`, never `innerHTML`, which prevents stored XSS.

**Division of responsibility.** The client does convenience work: HTML5 validation attributes, JavaScript
checks (password confirmation), debounced search, rendering. The server does everything that must be trusted:
validation, authorisation, fines, availability and transactions. Client checks improve usability only.

**Responsive design.** Bootstrap 5 grid and utilities: the catalogue shows 2, 3 or 4 columns by screen
width, tables scroll horizontally, the navbar collapses on phones. I checked 375 px and 1280 px layouts and
fixed an overflow of action buttons found at 375 px.

**Multimedia and dynamic content.** Book cover images (lazy-loaded, 2:3 ratio so the layout does not jump,
placeholder on failure), live search results, status badges, a dashboard with counts, and a persistent
dark mode that follows the device setting.
`[YOUR TURN: add one screenshot each of desktop, phone and dark mode from the live site.]`

## 6. Justification and critical evaluation (outline only: you write it)

This section is marked as *evaluative*. Structure it as: **criteria -> four decisions with a rejected
alternative each -> critical evaluation**. Every claim needs a source you have read.

**Criteria (pick 4-6 and rank them for this project):** security, maintainability, learning curve, cost,
deployment support, community maturity, performance. `[YOUR TURN: say which matters most and why.]`

| Decision | Chosen | Alternative to argue against | Points to weigh |
|---|---|---|---|
| (a) Framework/runtime | Node.js + Express (brief-mandated or approved alternative) | e.g. Django, Spring Boot, Fastify | non-blocking I/O suits many small DB-bound requests; one language on client and server; Express is minimal so security middleware must be added by hand (helmet, limits); Express 5 changes (read-only `req.query`) caused a real bug |
| (b) Database/access | PostgreSQL with raw parameterised SQL via `pg` | MongoDB; an ORM (Sequelize, Prisma) | relational data with integrity rules and transactions (`FOR UPDATE`, CHECK, FK); raw SQL is transparent and easy to defend but verbose and has no migrations |
| (c) Authentication | Stateless JWT in an `HttpOnly` cookie | Server-side sessions; JWT in `localStorage` | cookie vs XSS theft; no session store to scale; but a role change or revocation is not instant (token valid up to 1 h); CSRF relies on `SameSite=Strict` |
| (d) Hosting | Render free web service + PostgreSQL | VPS with Nginx; Vercel (serverless) or Railway | zero patching, built-in TLS, Blueprint in git; free tier sleeps after 15 min and the free database expires after 30 days; less control; long-lived Express process vs serverless |

**Critical evaluation, honest points available from this project:** what worked (concurrency test, strict
CSP, repeatable deploy); defects found by testing (Express 5 query bug, email normalisation mismatch,
a concurrency test that missed removing the lock until strengthened); limitations (in-memory rate limiter,
token valid after role change, `rejectUnauthorized:false`, no end-to-end browser tests or CI, free-tier
expiry); what you would change (use migrations, Redis for limits, CI with GitHub Actions, ORM or query
builder for maintainability, short-lived access tokens with refresh).

**Sources to read and cite** (verify each URL and your access date yourself): the Express
production-best-practice and security pages; PostgreSQL documentation on transactions and explicit row locking;
OWASP Cheat Sheets for Password Storage, SQL Injection Prevention and Session Management; MDN pages on CORS
and CSP; Render's documentation on free instances and databases. Add at least one academic or benchmark source
for each decision, since the brief asks for it. `[YOUR TURN]`

## 7. Testing and results

**Plan.** Jest with Supertest sends real HTTP requests to the app against a separate test database. 113
automated tests in 7 files pass (about 7 seconds; about 91% statement coverage).

| Type | Example cases | Result |
|---|---|---|
| Functional | register, login, borrow, return, fine = 10 days x £0.50 = £5.00, CRUD, profile | pass |
| Validation | bad e-mail, weak password, oversize fields, invalid ids, `javascript:` cover URL | 400 with field list |
| Security | SQL injection strings, no/expired/forged token (401), member on librarian route (403), role in body ignored, CSP/HSTS headers, 10 KB limit, malformed JSON, 3 failed logins then 429 | pass |
| Concurrency | 30 simultaneous borrows of the last copy | exactly one 201, rest 409 |

**Defects found and fixed.** Seven are logged in `docs/TESTING.md`. Examples: `?available=true` was silently
ignored in Express 5 because validators no longer mutate `req.query` (fixed with `matchedData`, regression
test added); a librarian e-mail stored un-normalised could never log in (fixed in `db:init`); the first
concurrency test did not detect removing the row lock, so a 30-request test was added (it fails 4 of 4 times
without the lock).

**Limits.** Browser tests were scripted and manual, not part of the repository; no load or CI testing.

## 8. Conclusion, references and AI acknowledgement

**Conclusion (draft).** The delivered system solves the stated problem: members and librarians can run the full
borrow-return-fine cycle on a public HTTPS deployment, with validated input, role-based access and a tested,
reproducible configuration. The main remaining risks are the free-tier limits and the lack of automated
end-to-end tests. `[YOUR TURN: add one honest sentence linking back to the introduction.]`

**References.** Use the referencing style the university requires (`[YOUR TURN: check your course guide; the
brief says "required style" without naming it]`). Candidate sources that exist and are relevant; read them
and cite only what you used, with a real access date:
- Fielding, R. (2000) *Architectural Styles and the Design of Network-based Software Architectures* (doctoral dissertation, UC Irvine), chapter 5 on REST.
- IETF RFC 9110 *HTTP Semantics* (status codes, methods).
- IETF RFC 6265 *HTTP State Management Mechanism* (cookies); RFC 6454 *The Web Origin Concept*.
- IETF RFC 7519 *JSON Web Token*; RFC 8446 *TLS 1.3*.
- Provos, N. and Mazieres, D. (1999) 'A Future-Adaptable Password Scheme', USENIX Annual Technical Conference (bcrypt).
- OWASP Cheat Sheet Series: Password Storage, SQL Injection Prevention.
- Express documentation: Production best practices (security), Migrating to Express 5.
- PostgreSQL documentation: Explicit Locking, Transactions.
- MDN Web Docs: CORS, Content-Security-Policy.
- Render documentation: Deploy for free, Blueprint specification.

**AI acknowledgement (template: edit so it is exactly true).**
> I used Claude Code (Anthropic, large language model) as a coding assistant throughout this project. It
> generated first drafts of the source code, database schema, tests and the documentation in `docs/`, and
> helped debug defects. I reviewed, ran and tested the code, chose the architecture and deployment
> settings, deployed the application myself on Render, captured the evidence screenshots, and I can
> explain every part of the system. The full development history is in the GitHub commit log, which
> credits the assistant in each commit it co-authored. `[YOUR TURN: say how you used AI for this report: e.g. "an
> outline and factual draft of sections 1-5 and 7 that I rewrote", and name the tool and date range.]`

---

## Evidence checklist (take these from the live site)

| Section | Screenshot or file | Status |
|---|---|---|
| 2 | `POST /api/auth/login` 200: Request URL, method, request headers and payload, response `Set-Cookie` | `[ ]` |
| 2 | same endpoint 401 (wrong password) with the error body | `[ ]` |
| 2 | `POST /api/loans` 201 and the repeat 409 | `[ ]` |
| 2 | Padlock > connection secure > certificate details (issuer, TLS version, validity) | `[ ]` |
| 2 | Response headers on `/`: CSP, HSTS, `Access-Control-Allow-Origin` | `[ ]` |
| 3 | `render.yaml` and the `app.js` middleware block (code excerpts) | `[ ]` |
| 3 | Render: service Settings (build/start commands, health check), Environment (values hidden), Logs | `[ ]` |
| 4 | `docs/er-diagram.png` | ready |
| 5 | Desktop, phone and dark-mode screenshots of the live catalogue | `[ ]` |
| 7 | `npm test` output (113 passed) and coverage table | `[ ]` |
