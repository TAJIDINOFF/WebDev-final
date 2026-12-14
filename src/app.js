// Express app: the order of the middleware below matters (top to bottom = order a request passes through).
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const { securityHeaders, corsPolicy } = require('./middleware/security');
const { apiLimiter } = require('./middleware/rateLimit');
const requestLogger = require('./middleware/requestLogger');
const authRoutes = require('./routes/auth.routes');
const booksRoutes = require('./routes/books.routes');
const categoriesRoutes = require('./routes/categories.routes');
const loansRoutes = require('./routes/loans.routes');
const usersRoutes = require('./routes/users.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const pagesRoutes = require('./routes/pages.routes');
const { attachUser } = require('./middleware/pageAuth');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));

// On Render the app sits behind ONE reverse proxy that terminates TLS. Trusting it makes req.ip the real
// client address (needed for rate limiting) and req.protocol 'https' (needed for Secure cookies).
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);

app.use(securityHeaders);                                           // 1. security headers on every response
app.use(express.static(path.join(__dirname, '..', 'public')));      // 2. css / js / images
app.use(requestLogger);                                             // 3. one log line per request
app.use(express.json({ limit: '10kb' }));                           // 4. JSON bodies only, max 10 KB
app.use(cookieParser());                                            // 5. read the auth cookie

// ---- REST API (/api/...)
app.use('/api', corsPolicy, apiLimiter);
app.get('/api/health', (req, res) => res.status(200).json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/books', booksRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/loans', loansRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));   // unknown API route -> JSON 404

// ---- HTML pages. attachUser exposes the logged-in user to the views.
app.use(attachUser);
app.use('/', pagesRoutes);
app.use((req, res) => res.status(404).render('404', { title: 'Page not found' }));

app.use(errorHandler);   // must be last

module.exports = app;
