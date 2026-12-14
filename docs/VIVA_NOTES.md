# Viva notes (live notepad)

Private study notes for the 10–15 min demo + ~5 min questioning.
The brief says questioning is used to confirm the work is my own, so every answer
below must be something I can explain in my own words and point to in the code.
Sections for later build steps are marked TODO and filled in as they are built.

> Tip: for every answer, (1) say WHAT, (2) say WHY, (3) show WHERE in the code.

---

## 0. 30-second project summary
Library Management System. Members browse the catalogue, borrow and return books and see
their fines. Librarians manage books/categories and see all loans. Node.js + Express REST API,
PostgreSQL (4 related tables), JWT in an httpOnly cookie, bcrypt, deployed on Render over HTTPS.

## 1. Architecture and request flow (report section 2 + 5)
- Browser (EJS pages + Bootstrap + fetch) → HTTPS → Render (TLS terminated at the platform's
  reverse proxy) → Express on `process.env.PORT` → `pg` pool → Render PostgreSQL (SSL).
- Request path inside Express: `express.json` → `cookieParser` → router → `authenticate`
  → `requireRole` → validation chain → `validate` → controller → `errorHandler`.
- Where does each part run? HTML/CSS/JS in the browser; routing, auth, validation, SQL on the server.
- **Q: Why REST?** Resources as nouns (`/api/books`), HTTP verbs for actions, status codes for
  results; stateless so the server can scale and be tested with plain HTTP tools.
- **Q: Server-side vs client-side validation?** Client-side = convenience (fast feedback).
  Server-side = the real protection, because anyone can bypass the browser and call the API directly.

## 2. Authentication and security (src/controllers/auth.controller.js, src/middleware/)
- **bcrypt cost 12:** deliberately slow + salted per password, so stolen hashes are expensive to crack.
  Cost 12 ≈ a few hundred ms per hash: negligible for a login, painful for an attacker.
  bcrypt only uses the first 72 bytes, so the password max length is 72.
- **JWT in httpOnly cookie** (not localStorage): JS cannot read the cookie, so an XSS bug cannot
  steal the token. `SameSite=Strict` stops the cookie being sent on cross-site requests (CSRF defence).
  `Secure` (production) = HTTPS only.
- **Statelessness:** HTTP keeps no memory between requests; the JWT cookie carries identity
  (`id`, `role`) and is verified with `JWT_SECRET` on every request. No server-side session store.
- **JWT trade-off (be honest):** a JWT cannot be revoked before it expires; mitigated by a short
  expiry (`JWT_EXPIRES_IN=1h`). Logout only clears the cookie. Alternative = server sessions
  (easy revocation but needs a store such as Redis/DB).
- **Role is never read from the request body.** Register always inserts `member`. Test: register
  with `"role":"librarian"` → stored as `member`.
- **Generic login error + dummy hash compare:** same message and similar timing for "unknown email"
  and "wrong password" → prevents user enumeration.
- **401 vs 403:** 401 = not authenticated (no/invalid token); 403 = authenticated but not allowed (wrong role).
- **SQL injection:** parameterised queries (`$1, $2`) only. The driver sends SQL and values separately,
  so input is never executed as SQL. Dynamic WHERE (book search) concatenates only `$n` placeholders;
  values stay in the params array. Demo: search `' OR 1=1 --` returns 0 rows.
- **Input validation:** express-validator on every route; `validate` returns 400 + field list.
  Cover URL limited to http/https (blocks `javascript:` URLs → XSS).
- **XSS:** see section 2b (textContent + EJS escaping). `<%- include() %>` is only used for partials, never for user data.

### 2d. Server hardening (src/middleware/security.js, rateLimit.js, errorHandler.js, config.js) (report section 3)
- **helmet** sets security headers. Be able to explain each one:
  - `Content-Security-Policy`: whitelist of where scripts/styles/images/fetch may come from (`default-src 'self'`; scripts
    and styles also from cdn.jsdelivr.net for Bootstrap; `connect-src 'self'`; `frame-ancestors 'none'`; `object-src 'none'`).
    No inline scripts or styles anywhere in my views, so I did NOT need `'unsafe-inline'`. Demo: injecting
    `<script>` via DevTools does not run, and `fetch('https://evil.example')` is blocked.
  - `Strict-Transport-Security` (HSTS): browser must use HTTPS for this site for 180 days (ignored over http, so safe locally).
  - `X-Content-Type-Options: nosniff`: browser must not guess MIME types.
  - `X-Frame-Options: DENY` + `frame-ancestors 'none'`: cannot be put in an iframe (clickjacking).
  - `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy`; `X-Powered-By` removed (does not advertise Express).
  - `upgrade-insecure-requests` only in production (it would break plain-http localhost).
  - `img-src https:`: trade-off. Librarians paste cover URLs from any site, so images may come from any https host.
    A stricter alternative is to allow only covers.openlibrary.org, or to upload and host the images myself.
- **CORS:** `origin: CORS_ORIGIN`, `credentials: true`. The `cors` package always answers with MY origin; a page on another
  site is blocked by the BROWSER because the header does not match its origin. CORS is not authentication: curl/Postman ignore it.
  My pages use same-origin requests, so CORS does not affect them.
- **CSRF:** `SameSite=Strict` cookie + the API only accepts `application/json` (no urlencoded parser), and a cross-site page
  cannot send JSON with cookies without a CORS preflight that my policy rejects. No CSRF token needed; mention as a trade-off.
- **Rate limiting (express-rate-limit):** login and password change count only FAILED requests (10 per 15 min per IP), sign-up counts
  all requests, whole API 300 per 15 min. Returns `429` + `Retry-After` / `RateLimit` headers. Limits are env variables
  (`AUTH_RATE_LIMIT_MAX`, `API_RATE_LIMIT_MAX`). Limitations: in-memory store, so it resets on restart and is not shared between
  instances (production fix: Redis store); validation errors (400) also count as failed attempts.
- **trust proxy = 1 in production:** Render's reverse proxy terminates TLS and forwards to my app over http. Without
  trusting it, `req.ip` would be the proxy for every user (one shared rate limit) and `Secure` cookies would not work.
  Tested: with `X-Forwarded-For` the log shows the client IP. Only trust ONE hop; trusting more lets clients spoof their IP.
- **Body limit 10 KB** -> 413 `Request body is too large`; malformed JSON -> 400 `Invalid JSON` (not the parser's raw message).
- **Error handler:** 5xx in production returns only `Internal server error` (no stack trace/SQL message); in development the
  real message helps debugging. API errors are JSON, page errors render `error.ejs`.
- **Logging:** one line per request (method, path, status, ms, user id, IP). Never logs bodies, cookies or query strings.
- **Fail-fast config (`assertConfig`):** the app refuses to start in production if `JWT_SECRET` is missing, shorter than 32 chars or
  looks like a placeholder, or `CORS_ORIGIN`/`DATABASE_URL` are missing. Better than discovering it on the first login.
- **Defence in depth summary:** validation (express-validator) + parameterised SQL + output encoding (textContent) + CSP +
  httpOnly cookie + role checks on the server + rate limiting. Any single layer can fail; the others still protect.

## 2b. Frontend (report section 5) (views/, public/js/)
- **Split of responsibility:** the server renders the page shell with EJS (navbar adapts to the logged-in
  user, protected pages redirect to /login); the browser then loads data with `fetch` from the REST API
  and updates the DOM, so search/filter/borrow/return never reload the page.
- **Why EJS + fetch instead of React?** Fewer dependencies and no build step; every line is explainable.
  Trade-off: more manual DOM code, no component reuse like a SPA framework.
- **XSS defence:** all dynamic text is inserted with `textContent` (via the `el()` helper), never `innerHTML`;
  EJS `<%= %>` escapes output. Test: searching `<img src=x onerror=alert(1)>` is shown/handled as plain text.
- **Open-redirect defence:** `?next=` after login is only followed if it starts with `/` and not `//`
  (`safeNext()` in auth.js). Test: `?next=//evil.com` ends on `/`.
- **Client-side validation:** HTML5 attributes (`required`, `type=email`, `minlength`, `pattern`) + Bootstrap
  `was-validated` + JS check that the confirm-password matches. Server re-validates anyway (never trust the client).
- **Search UX:** 300 ms debounce (fewer requests while typing); a request counter ignores slow responses that
  arrive out of order (otherwise old results could overwrite newer ones).
- **Responsive:** Bootstrap grid `row-cols-2 / md-3 / lg-4`, collapsing navbar, `table-responsive`. Checked at 375 px and 1280 px.
- **Multimedia:** book covers (`cover_url`), fixed 2:3 aspect ratio, lazy loading, placeholder SVG on load error.
- **Bootstrap from CDN with SRI** (`integrity` hash): the browser refuses the file if the CDN content were tampered with.
- Navbar name comes from the JWT payload (`name`), so no extra DB query per page.

## 2c. Authorisation, librarian area and profile
- **Defence in depth:** librarian pages are guarded twice. `requireLibrarianPage` (not logged in -> login,
  member -> 403 page) is only a convenience; the real protection is the API (`authenticate` + `requireRole('librarian')`).
  Test: a member calling `GET /api/dashboard` directly gets 403, even if they type the URL.
  Hiding a menu item is NOT security. Say this in the viva.
- **Profile editing uses `req.user.id` from the verified token**, never an id from the URL/body, so a user can only
  edit their own record (prevents IDOR: Insecure Direct Object Reference). Test: sending `role` or `id` in the body is ignored.
- **Password change re-checks the current password** (protects an unlocked, logged-in computer) and re-hashes with bcrypt cost 12.
- **JWT re-issued after a rename** because the token carries `name` for the navbar. Downside: token data can go stale until
  re-issue (that is why it holds only non-sensitive data). The role is also in the token: if a librarian is demoted,
  the old token stays valid until it expires (max 1 h). Mention as a trade-off of stateless JWTs.
- **Dashboard:** one request, three queries run in parallel (`Promise.all`); counts done with SQL subqueries (not loading rows into JS).
- **Bug I found and fixed (good story for "how did you find and resolve defects"):** in Express 5 `req.query` is read-only, so
  express-validator's `toInt()/toBoolean()` did not change it. Result: `?available=true` was silently ignored (a book with 0 copies
  still appeared) and `limit/page` stayed strings. Found by testing against real data, fixed with `matchedData(req)`.
  Lesson: a test that only checked "200 OK" would not have caught it; assert on the DATA. Add a regression test in step 8.
- **Modal forms:** PUT replaces the whole record, so the edit form always sends every field. Server errors (duplicate ISBN,
  copies below on-loan) are shown inside the modal. Client cover-URL `pattern="https?://.+"` mirrors the server rule
  (`type=url` alone accepts `javascript:` URLs).
- Mobile: Category column hidden below `md`, author shown under the title, so the Edit/Delete buttons stay on screen.
  Loans/members tables scroll horizontally inside `.table-responsive` on phones (known limitation).

## 3. Database (schema.sql) (report section 4)
- Tables: `users`, `categories`, `books`, `loans`. Relations: category 1—N books; user 1—N loans;
  book 1—N loans (a user↔book many-to-many resolved by `loans`).
- Normalisation: no repeated groups; category name stored once (3NF); loans reference ids.
- Constraints worth naming: `UNIQUE(email)`, `UNIQUE(isbn)`, `CHECK(role IN (...))`,
  `CHECK(available_copies >= 0)`, FKs.
- **ON DELETE choices (they ask!):**
  - `books.category_id … SET NULL` → deleting a category keeps the books.
  - `loans.user_id … CASCADE` → deleting a user removes their loans.
  - `loans.book_id … RESTRICT` → a book with loan history cannot be deleted (audit trail) → API returns 409.
- Indexes on `books.category_id`, `loans.user_id`, `loans.book_id` for joins/history lookups.
- DATE columns returned as strings (`types.setTypeParser`) to avoid time-zone day shifts.
- NUMERIC (money) comes back as a string to avoid floating-point errors; `ROUND(...,2)` for display.
- **Q: Why PostgreSQL over MongoDB?** Data is relational with integrity rules (FKs, CHECKs, transactions);
  a document DB would push that logic into app code.
- **Q: Why raw `pg` instead of an ORM?** Fewer dependencies, SQL is visible and defensible, still safe
  because of parameterisation. Trade-off: more boilerplate, no migrations tooling. (Could mention Prisma/Sequelize.)

## 4. Transactions and concurrency (src/controllers/loans.controller.js, src/db/transaction.js)
- Borrow = INSERT loan + decrement `available_copies`. Return = UPDATE loan + increment.
  Both are **one transaction** (`BEGIN … COMMIT`, `ROLLBACK` on error) → atomic: no loan without
  a decrement, no decrement without a loan.
- **`SELECT … FOR UPDATE`** locks the book row so concurrent borrowers are serialised.
  Tested: 5 users borrow the last copy simultaneously → exactly one `201`, four `409`.
  Without the lock, two requests could both read `available_copies = 1` (race condition → overselling).
- Rules enforced server-side: no copies → 409; overdue unreturned loan → 409; already borrowing the same book → 409.
- Fine: `GREATEST(0, CURRENT_DATE - due_date) * FINE_PER_DAY` computed **in SQL on return**;
  while a loan is still out, `current_fine` shows the fine accrued so far. Rates from env vars.
  Example: 10 days overdue × 0.50 = 5.00.
- Return permission: borrower or librarian; someone else's loan → 403.
- Known limitation: there is no "paid" flag — "unpaid overdue" is interpreted as "overdue and not yet
  returned". Fine is settled when the book is returned. (Mention as future work: payments table.)

## 5. Networking (report section 2) — evidence to capture from the DEPLOYED app
Pick two endpoints and be ready to show them in DevTools → Network:
1. `POST /api/auth/login` — 200 (sets cookie), 401 (wrong password), 400 (invalid body).
   Headers: `Content-Type: application/json`; response `Set-Cookie: token=…; HttpOnly; Secure; SameSite=Strict`.
2. `POST /api/loans` — 201 (created), 401 (no cookie), 404 (no such book), 409 (no copies/overdue).
- Be able to say: DNS resolves the Render hostname to an IP; browser connects on port 443 (HTTPS),
  Render forwards to my app's `PORT`; origin = scheme + host + port; TLS gives confidentiality,
  integrity and server authentication (certificate); HSTS tells browsers to use HTTPS.
- CORS: browsers block cross-origin reads unless the server allows it; my app serves its own pages,
  so I allow only my own origin (`CORS_ORIGIN`). CORS is a browser protection — it does not stop curl.
- Status codes I use: 200, 201, 204, 400, 401, 403, 404, 409, 500.

## 6. Deployment / server config (report section 3) (render.yaml, docs/DEPLOY.md)
- **Platform:** Render web service + Render PostgreSQL, created from one Blueprint file (`render.yaml`, infrastructure as code:
  reviewable in git and repeatable).
- **Build / start:** build `npm install`; start `npm run db:init && npm start`; health check `GET /api/health` (Render sends traffic to a
  new deploy only after it answers 2xx, so a broken release does not replace a working one).
- **Secrets stay out of git:** `JWT_SECRET` is generated by Render (`generateValue`), `DATABASE_URL` comes from the database
  (`fromDatabase`), and `CORS_ORIGIN` / `LIBRARIAN_PASSWORD` are typed in the dashboard (`sync: false`). `.env` is in `.gitignore`.
- **No password in the repo:** the demo librarian is NOT in `seed.sql`; `db:init` creates it from `LIBRARIAN_PASSWORD` (bcrypt cost 12).
  In production it refuses to run without a strong password.
- **`db:init` is idempotent and safe:** on an empty DB it creates tables + data; on later restarts it does nothing; `--reset` is refused in
  production. Needed because the free plan has no shell and no pre-deploy command, so the database is prepared at start-up.
- **Port binding:** `process.env.PORT` (Render injects it). **TLS termination** happens at Render's edge/reverse proxy; the app receives
  plain http from the proxy, hence `trust proxy = 1` (real client IP, `req.protocol = https`, Secure cookies).
- **DB SSL in production:** `pool.js` uses `ssl: { rejectUnauthorized: false }`. Honest trade-off: traffic is encrypted but the server
  certificate is not verified. Stricter: supply Render's CA and set `rejectUnauthorized: true` (or use the internal URL inside Render's private network).
- **Self-managed comparison (report asks for it):** on a VPS I would (1) harden the OS: non-root user, SSH keys only, firewall (ufw) allowing
  22/80/443; (2) install Node + a process manager (PM2 or a systemd unit) to restart on crash/boot; (3) Nginx as a reverse proxy on 80/443 ->
  `localhost:PORT`, with `proxy_set_header X-Forwarded-For/Proto`; (4) TLS certificate from Let's Encrypt (certbot) with auto-renewal and an
  http->https redirect; (5) PostgreSQL on the same host or managed, listening only on localhost, with backups; (6) log rotation, OS updates, monitoring.
  Why Render for this project: no server administration (TLS, patching, restarts are the platform's job), deploys from git, free tier for a
  coursework, quick to reproduce. Cost: less control, free-tier limits (sleep after 15 min idle, database expires after 30 days), vendor lock-in is
  small because the app is plain Node + Postgres (portable to Nginx/PM2 or Docker).
- **Free plan facts to know:** sleeps after 15 min without traffic (~1 min to wake: open the site BEFORE the live demo); free DB expires 30 days after
  creation (14-day grace, then deleted) -> mind the demo date, keep a `pg_dump` backup. Source: render.com/docs/free.
- **Verify on first deploy (not checked against live docs):** plan names, region, `postgresMajorVersion`, `ipAllowList: []`.

## 7. Justification of choices (report section 6) — framework: Express vs …; DB: PostgreSQL vs MongoDB;
auth: JWT cookie vs sessions; hosting: Render vs Azure/self-managed. Prepare 1 rejected alternative + reason each.
TODO: fill with references once the report is written.

## 8. Testing (report section 7) (tests/, docs/TESTING.md)
- **Tools:** Jest (runner) + Supertest (real HTTP requests against the Express app, no open port). 112 tests, 7 files, ~8 s.
  Coverage about 91 % statements / 92 % lines. Not covered: browser JS (checked with scripted Playwright runs and by hand).
- **Isolation:** a SEPARATE test database (`TEST_DATABASE_URL`); `tests/setup.js` refuses to run unless its name contains "test", so
  tests can never wipe real data. Every file rebuilds schema + demo data, so tests do not depend on each other.
- **Test types (be able to name them):** functional, validation (400s), security (injection, forged/expired/unsigned tokens, 401 vs 403,
  IDOR, headers, CORS, body limit, rate limit), configuration (refuses weak production secret), concurrency.
- **"Does a test actually catch bugs?"  Mutation check:** I deliberately broke the code three ways. The filter regression test and the
  role-check tests failed as they should. Removing `FOR UPDATE` was NOT detected by my first 5-request race test, so I wrote a 30-request
  stress test that fails 4/4 without the lock and passes with it. Lesson: a concurrency test must create real contention; a green test
  suite is only as good as what it can detect.
- **Defects found and fixed (7, listed in docs/TESTING.md):** best stories: (1) Express 5 read-only `req.query` made `available=true`
  silently do nothing; (2) librarian e-mail normalisation mismatch would have locked me out of the deployed site; (3) too-weak race test.
- **Rate-limit test is in its own file** because the limiter's counter lives in memory per process; a fresh file = fresh counter.
- **Why cost-4 bcrypt hashes in test fixtures?** Only to keep tests fast; the auth tests assert the real API stores cost-12 hashes.
- **Known gaps (say so):** no automated browser (end-to-end) tests in the repo, no load/performance test, no CI pipeline yet
  (could add GitHub Actions running `npm test` against a Postgres service container).

## 9. Things to be honest about (critical evaluation)
- JWT not revocable; no refresh tokens; no CSRF token (relies on SameSite=Strict).
- No payments for fines; no email notifications; no password reset.
- Demo librarian credentials are in `seed.sql` (change on the deployed DB).
- Rate limiting is in-memory (resets on restart / not shared across instances); `img-src https:` is broad; no audit log table.

## 10. AI acknowledgement (report section 8)
Claude Code was used as a coding assistant. I must declare this in the report and be able to explain
every part of the code myself. Keep the commit history and this notes file as evidence of my process.

## 11. Quick demo script (10–15 min) — TODO refine after frontend
1. Show live HTTPS URL (padlock). 2. Register → login (show cookie flags in DevTools).
3. Member: search/filter, borrow, my loans. 4. Librarian: add/edit/delete book, dashboard, mark return.
5. DevTools: show one request/response. 6. Show code: auth middleware, loans transaction, pool.js. 7. Commit history.
