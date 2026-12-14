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
- TODO (step 6): helmet, CORS, rate limit, body limit — explain each header/limit.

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

## 6. Deployment / server config (report section 3) — TODO (step 7)
- Render web service + Render PostgreSQL; build `npm install`, start `npm start`;
  env vars in the dashboard (never in git); bind `process.env.PORT`; DB SSL in production.
- Must also explain the Nginx + PM2 + Let's Encrypt + firewall alternative and why I chose Render.

## 7. Justification of choices (report section 6) — framework: Express vs …; DB: PostgreSQL vs MongoDB;
auth: JWT cookie vs sessions; hosting: Render vs Azure/self-managed. Prepare 1 rejected alternative + reason each.
TODO: fill with references once the report is written.

## 8. Testing — TODO (step 8)
Plan: functional, validation, security (SQL injection attempt, missing token, wrong role, rate limit),
plus the concurrency test above, plus a regression test for the `available=true` filter (Express 5 query bug).

## 9. Things to be honest about (critical evaluation)
- JWT not revocable; no refresh tokens; no CSRF token (relies on SameSite=Strict).
- No payments for fines; no email notifications; no password reset.
- Demo librarian credentials are in `seed.sql` (change on the deployed DB).
- Rate limiting is in-memory (resets on restart / not shared across instances). (TODO step 6)

## 10. AI acknowledgement (report section 8)
Claude Code was used as a coding assistant. I must declare this in the report and be able to explain
every part of the code myself. Keep the commit history and this notes file as evidence of my process.

## 11. Quick demo script (10–15 min) — TODO refine after frontend
1. Show live HTTPS URL (padlock). 2. Register → login (show cookie flags in DevTools).
3. Member: search/filter, borrow, my loans. 4. Librarian: add/edit/delete book, dashboard, mark return.
5. DevTools: show one request/response. 6. Show code: auth middleware, loans transaction, pool.js. 7. Commit history.
