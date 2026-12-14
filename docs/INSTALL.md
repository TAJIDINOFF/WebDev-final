# Installation (local development)

## Prerequisites
| Tool | Version | Check |
|---|---|---|
| Node.js | 20 or newer | `node -v` |
| npm | comes with Node | `npm -v` |
| PostgreSQL | 14 or newer (16 used in development) | `psql --version` |

## 1. Get the code
```bash
git clone https://github.com/TAJIDINOFF/WebDev-final.git
cd WebDev-final
npm install
```

## 2. Create the databases
One database for the app and a **separate** one for the tests (the tests wipe it).
```bash
createdb library
createdb library_test
```
If your PostgreSQL user needs a password, create the user first, e.g. in `psql`:
```sql
CREATE USER lib WITH PASSWORD 'choose_a_password';
CREATE DATABASE library OWNER lib;
CREATE DATABASE library_test OWNER lib;
```

## 3. Configure the environment
```bash
cp .env.example .env
```
Edit `.env`. `.env` is in `.gitignore` and must never be committed.

| Variable | Meaning | Example |
|---|---|---|
| `PORT` | Port the server listens on (Render sets it itself) | `3000` |
| `NODE_ENV` | `development` or `production` | `development` |
| `DATABASE_URL` | PostgreSQL connection string | `postgres://lib:choose_a_password@localhost:5432/library` |
| `JWT_SECRET` | Secret that signs login tokens. Use 32+ random characters | `openssl rand -hex 32` |
| `JWT_EXPIRES_IN` | Token lifetime | `1h` |
| `CORS_ORIGIN` | The one origin allowed to call the API from a browser | `http://localhost:3000` |
| `LOAN_DAYS` | Loan period in days | `14` |
| `FINE_PER_DAY` | Fine per overdue day | `0.50` |
| `AUTH_RATE_LIMIT_MAX` | Failed logins / sign-ups per IP per 15 min | `10` |
| `API_RATE_LIMIT_MAX` | API requests per IP per 15 min | `300` |
| `LIBRARIAN_EMAIL` | Login of the librarian account created by `db:init` | `librarian@library.test` |
| `LIBRARIAN_PASSWORD` | Its password (8+ characters, a letter and a number). Required in production | choose your own |
| `TEST_DATABASE_URL` | Database used only by `npm test`. Its name must contain `test` | `postgres://lib:choose_a_password@localhost:5432/library_test` |

## 4. Create the tables and demo data
```bash
npm run db:init
```
This creates the four tables, 5 categories, 5 books and the librarian account. It is safe to run again: it
does nothing on a database that is already set up. To wipe and rebuild a **development** database use
`npm run db:reset` (refused when `NODE_ENV=production`).

## 5. Run
```bash
npm run dev      # nodemon, restarts on file changes
npm start        # plain node, what Render runs
```
Open http://localhost:3000. Health check: http://localhost:3000/api/health returns `{"status":"ok"}`.

Log in as the librarian with `LIBRARIAN_EMAIL` and `LIBRARIAN_PASSWORD`, or register a normal member on `/register`.

## 6. Run the tests
```bash
npm test                 # 112 tests, about 8 seconds
npm run test:coverage    # plus a coverage table
```
See [TESTING.md](TESTING.md) for what is covered.

## Troubleshooting
| Symptom | Likely cause |
|---|---|
| `ECONNREFUSED 127.0.0.1:5432` | PostgreSQL is not running |
| `password authentication failed` | wrong user or password in `DATABASE_URL` |
| `database "library" does not exist` | run `createdb library` |
| Server exits with a `JWT_SECRET` or `CORS_ORIGIN` message | you are in `NODE_ENV=production` with a weak or missing value |
| Tests refuse to start | `TEST_DATABASE_URL` is missing or its database name does not contain `test` |
| `429 Too Many Requests` while testing logins | rate limit; wait 15 minutes or raise `AUTH_RATE_LIMIT_MAX` in `.env` |

Deploying to Render is described in [DEPLOY.md](DEPLOY.md).
