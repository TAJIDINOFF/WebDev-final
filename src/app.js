// Express app setup. Middleware is added step by step in later build steps.
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const authRoutes = require('./routes/auth.routes');
const booksRoutes = require('./routes/books.routes');
const categoriesRoutes = require('./routes/categories.routes');
const loansRoutes = require('./routes/loans.routes');
const pagesRoutes = require('./routes/pages.routes');
const { attachUser } = require('./middleware/pageAuth');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));

app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', (req, res) => res.status(200).json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/books', booksRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/loans', loansRoutes);

// Unknown API route -> 404 JSON (not an HTML page)
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Pages (HTML). attachUser exposes the logged-in user to the views.
app.use(attachUser);
app.use('/', pagesRoutes);
app.use((req, res) => res.status(404).render('404', { title: 'Page not found' }));

app.use(errorHandler);   // must be last

module.exports = app;
