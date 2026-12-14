# API documentation

REST API of the Library Management System. All endpoints live under `/api` and exchange **JSON**.

- **Live base URL:** `https://library-system-77wm.onrender.com/api`
- **Local base URL:** `http://localhost:3000/api`
- The examples below are real requests and responses captured from the running application (the JWT is shortened).

## Conventions

| Topic | Rule |
|---|---|
| Request body | `Content-Type: application/json`, at most **10 KB** (larger -> `413`). Form-encoded bodies are not accepted. |
| Authentication | After login the server sets an **httpOnly cookie** named `token` (a JWT, valid 1 hour). The browser sends it automatically. Cookie flags: `HttpOnly; SameSite=Strict`, plus `Secure` in production. |
| Roles | `member` (default for everyone who registers) and `librarian`. The role is never taken from a request body. |
| Success | `200 OK`, `201 Created` (new resource), `204 No Content` (nothing to return). |
| Errors | JSON `{ "error": "message" }`. Validation errors add `"details": [{ "field": "...", "message": "..." }]`. |
| Rate limit | Responses carry `RateLimit` headers. Exceeding a limit returns `429` with `Retry-After`. |
| CORS | Only the configured origin (`CORS_ORIGIN`) is allowed. |

### Status codes used

| Code | Meaning in this API |
|---|---|
| 200 / 201 / 204 | success / created / success without body |
| 400 | validation failed, malformed JSON, or a value that refers to something that does not exist (e.g. unknown category) |
| 401 | not logged in, or the token is invalid/expired; also wrong e-mail or password at login |
| 403 | logged in, but the role (or ownership) does not allow it |
| 404 | the resource or route does not exist |
| 409 | conflict with the current state: duplicate e-mail/ISBN/category, no copies left, overdue loans, already returned, book has loan history |
| 413 | request body larger than 10 KB |
| 429 | too many requests (rate limit) |
| 500 | unexpected server error (production shows only `Internal server error`) |

## Endpoint overview

Access: **Public** = no login, **User** = any logged-in user, **Librarian** = role `librarian`.

| Method | URI | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | health check (used by Render) |
| POST | `/api/auth/register` | Public | create a member account |
| POST | `/api/auth/login` | Public | log in, sets the cookie |
| POST | `/api/auth/logout` | Public | clears the cookie |
| GET | `/api/auth/me` | User | current user |
| GET | `/api/books` | Public | search / filter / page the catalogue |
| GET | `/api/books/:id` | Public | one book |
| POST | `/api/books` | Librarian | add a book |
| PUT | `/api/books/:id` | Librarian | replace a book's data |
| DELETE | `/api/books/:id` | Librarian | delete a book |
| GET | `/api/categories` | Public | list categories |
| POST | `/api/categories` | Librarian | add a category |
| PUT | `/api/categories/:id` | Librarian | rename a category |
| DELETE | `/api/categories/:id` | Librarian | delete a category |
| POST | `/api/loans` | User | borrow a book |
| POST | `/api/loans/:id/return` | User (own loan) / Librarian (any) | return a book, calculates the fine |
| GET | `/api/loans/mine` | User | my loans and outstanding fines |
| GET | `/api/loans` | Librarian | all loans, filter by status |
| GET | `/api/users` | Librarian | list members |
| PUT | `/api/users/me` | User | edit my name / e-mail |
| PUT | `/api/users/me/password` | User | change my password |
| GET | `/api/dashboard` | Librarian | counts, overdue loans, recent activity |

---

## Authentication

### POST `/api/auth/register`
Creates a member. Rate limited (10 per 15 minutes per IP).

Body: `full_name` (2-100 chars), `email` (valid; stored lower-case/normalised), `password` (8-72 chars, at least one letter and one number).

```http
POST /api/auth/register
Content-Type: application/json

{"full_name":"Aziz Karimov","email":"aziz@example.com","password":"Password1"}
```
```http
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8

{"user":{"id":2,"full_name":"Aziz Karimov","email":"aziz@example.com","role":"member"}}
```

| Status | When |
|---|---|
| 201 | account created |
| 400 | validation failed (example below) |
| 409 | an account with this e-mail already exists |
| 429 | too many sign-ups |

```json
{"error":"Validation failed","details":[
  {"field":"full_name","message":"Full name must be 2-100 characters"},
  {"field":"email","message":"A valid email is required"},
  {"field":"password","message":"Password must be 8-72 characters"},
  {"field":"password","message":"Password must contain a number"}]}
```

### POST `/api/auth/login`
Body: `email`, `password`. Only **failed** attempts count towards the rate limit (10 per 15 minutes per IP).

```http
POST /api/auth/login
Content-Type: application/json

{"email":"aziz@example.com","password":"Password1"}
```
```http
HTTP/1.1 200 OK
Set-Cookie: token=eyJhbGciOi...<jwt>; Path=/; HttpOnly; SameSite=Strict
Content-Type: application/json; charset=utf-8

{"user":{"id":2,"full_name":"Aziz Karimov","email":"aziz@example.com","role":"member"}}
```
The token is only in the cookie, never in the response body.

| Status | When |
|---|---|
| 200 | logged in |
| 400 | missing or malformed fields |
| 401 | `{"error":"Invalid email or password"}` - the same message for an unknown e-mail and a wrong password |
| 429 | too many failed attempts, try again after `Retry-After` seconds |

### POST `/api/auth/logout`
Clears the cookie. Returns `204`.

### GET `/api/auth/me`
Returns `{"user":{...}}` for the logged-in user. `401` without a valid cookie.

---

## Books

A book object:

```json
{"id":1,"title":"1984","author":"George Orwell","isbn":"9780451524935","category_id":1,"category":"Fiction",
 "total_copies":3,"available_copies":3,"cover_url":"https://covers.openlibrary.org/b/isbn/9780451524935-M.jpg"}
```

### GET `/api/books`
Query parameters (all optional):

| Parameter | Meaning |
|---|---|
| `search` | text matched against title **or** author, case-insensitive (max 100 chars) |
| `category_id` | only this category |
| `available` | `true` = only books with at least one free copy |
| `page` | page number, default 1 |
| `limit` | page size 1-50, default 12 |

```http
GET /api/books?search=orwell&limit=1
```
```json
{"books":[{"id":1,"title":"1984","author":"George Orwell","isbn":"9780451524935","category_id":1,"category":"Fiction",
           "total_copies":3,"available_copies":3,"cover_url":"https://covers.openlibrary.org/b/isbn/9780451524935-M.jpg"}],
 "page":1,"limit":1,"total":1}
```
`total` is the number of matching books across all pages. Invalid values (`limit=999`, `available=maybe`, ...) -> `400`.

### GET `/api/books/:id`
`200 {"book":{...}}`, `404` if it does not exist, `400` if `:id` is not a number.

### POST `/api/books` (librarian)
Body: `title` (required, max 200), `author` (required, max 150), `isbn` (optional, unique, max 20), `category_id` (optional), `total_copies` (0-1000, default 1), `cover_url` (optional, must be an `http(s)` URL).
Available copies start equal to `total_copies`.

```http
POST /api/books
Content-Type: application/json
Cookie: token=<librarian jwt>

{"title":"Dune","author":"Frank Herbert","isbn":"9780441013593","category_id":1,"total_copies":3,"cover_url":"https://example.com/dune.jpg"}
```
```json
{"book":{"id":6,"title":"Dune","author":"Frank Herbert","isbn":"9780441013593","category_id":1,"category":"Fiction",
         "total_copies":3,"available_copies":3,"cover_url":"https://example.com/dune.jpg"}}
```

| Status | When |
|---|---|
| 201 | created |
| 400 | validation failed, or `category_id` does not exist |
| 401 / 403 | not logged in / not a librarian |
| 409 | a book with this ISBN already exists |

### PUT `/api/books/:id` (librarian)
**Replaces** the whole record (same body as `POST`), so fields that are left out become empty (`category_id`, `isbn`, `cover_url`) or default (`total_copies` = 1).
Changing `total_copies` moves `available_copies` by the same amount, so copies already on loan stay on loan.
`409` if the new total is lower than the number of copies currently on loan; `404` if the book does not exist.

### DELETE `/api/books/:id` (librarian)
`204` on success, `404` if missing, `409` if the book has loan records (history is kept).

---

## Categories

`GET /api/categories` -> `{"categories":[{"id":1,"name":"Fiction"}, ...]}` (public).

`POST /api/categories` and `PUT /api/categories/:id` (librarian), body `{"name":"Poetry"}` (2-50 chars) -> `201` / `200` with `{"category":{...}}`; `409` if the name exists; `404` (PUT) if missing.

`DELETE /api/categories/:id` (librarian) -> `204`; the books of that category are kept and become uncategorised.

---

## Loans

Rules (configured by environment variables): loan period `LOAN_DAYS` (14), fine per overdue day `FINE_PER_DAY` (0.50).

### POST `/api/loans` - borrow
Body: `{"book_id": <number>}`. Needs login.

```http
POST /api/loans
Content-Type: application/json
Cookie: token=<member jwt>

{"book_id":1}
```
```http
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8

{"loan":{"id":1,"book_id":1,"borrowed_at":"2026-12-14","due_date":"2026-12-28"}}
```

| Status | When |
|---|---|
| 201 | borrowed; one copy is removed from `available_copies` |
| 400 | `book_id` missing or not a positive integer |
| 401 | not logged in |
| 404 | `{"error":"Book not found"}` |
| 409 | `No copies of this book are available` / `You have overdue loans. Please return them before borrowing again` / `You have already borrowed this book` |

Example of a conflict:
```http
HTTP/1.1 409 Conflict

{"error":"You have already borrowed this book"}
```
The check and the update run in **one database transaction** and the book row is locked (`SELECT ... FOR UPDATE`), so two people cannot borrow the last copy at the same time.

### POST `/api/loans/:id/return` - return
No body. Allowed for the borrower or any librarian. The fine is `max(0, return date - due date) x FINE_PER_DAY`.

```http
HTTP/1.1 200 OK

{"loan":{"id":1,"book_id":1,"borrowed_at":"2026-12-14","due_date":"2026-12-28","returned_at":"2026-12-14","fine":"0.00"}}
```
`404` unknown loan, `403` somebody else's loan (member), `409` already returned, `400` bad id.
Money values are strings (`"5.00"`) to avoid floating-point rounding.

### GET `/api/loans/mine`
My loans, newest first, plus the fines accrued on books I still have.

```json
{"loans":[{"id":1,"user_id":2,"full_name":"Aziz Karimov","email":"aziz@example.com","book_id":1,"title":"1984",
           "author":"George Orwell","cover_url":"https://covers.openlibrary.org/b/isbn/9780451524935-M.jpg",
           "borrowed_at":"2026-12-14","due_date":"2026-12-28","returned_at":"2026-12-14",
           "current_fine":"0.00","overdue":false}],
 "outstanding_fines":"0.00"}
```
`current_fine` is the fine so far for a loan still out, or the stored fine for a returned loan.

### GET `/api/loans` (librarian)
Query: `status` = `active` | `overdue` | `returned` (optional), `page`, `limit` (1-100, default 20).
Response: `{"loans":[...],"page":1,"limit":20,"total":7}` (same loan object as above). `400` for another `status`.

---

## Users and profile

### GET `/api/users` (librarian)
Query: `search` (name or e-mail), `page`, `limit` (1-100, default 20). Password hashes are never returned.

```json
{"users":[{"id":2,"full_name":"Aziz Karimov","email":"aziz@example.com","role":"member",
           "created_at":"2026-12-14T13:28:13.154Z","active_loans":0,"overdue_loans":0}],
 "page":1,"limit":20,"total":1}
```

### PUT `/api/users/me`
Body: `full_name`, `email`. Edits **the logged-in user only** (the id comes from the token, never from the request). Returns `{"user":{...}}` and a fresh cookie. `409` if the e-mail belongs to someone else.

### PUT `/api/users/me/password`
Body: `current_password`, `new_password` (same rules as registration). `204` on success, `400` if the current password is wrong or the new one is weak. Failed attempts count towards the login rate limit.

---

## Dashboard

### GET `/api/dashboard` (librarian)
```json
{"counts":{"titles":6,"total_copies":13,"available_copies":13,"members":1,"active_loans":0,"overdue_loans":0,"fines_collected":"0.00"},
 "overdue":[ /* up to 10 loan objects, oldest due date first */ ],
 "recent":[ /* the 10 latest loan events; each has "action": "borrowed" | "returned" */ ]}
```
A member calling it receives:
```http
HTTP/1.1 403 Forbidden

{"error":"You do not have permission to do this"}
```

---

## Pages (HTML, not part of the JSON API)

| URI | Access |
|---|---|
| `/`, `/books/:id`, `/login`, `/register` | public |
| `/my-loans`, `/profile` | logged in (otherwise redirected to `/login?next=...`) |
| `/librarian`, `/librarian/books`, `/librarian/categories`, `/librarian/loans`, `/librarian/users` | librarian (a member sees a 403 page) |

The pages only deliver the HTML shell; the data is loaded from the API above with `fetch`.
