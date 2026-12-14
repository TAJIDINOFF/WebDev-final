// Server-rendered pages. They only deliver the HTML shell; data is loaded by
// client-side JavaScript (fetch) from the REST API, so the page never reloads.
const express = require('express');
const { requireLogin, requireLibrarianPage } = require('../middleware/pageAuth');

const router = express.Router();

router.get('/', (req, res) => res.render('index', { title: 'Catalogue' }));

router.get('/books/:id', (req, res, next) => {
  if (!/^\d+$/.test(req.params.id)) return next();   // not a number -> falls through to the 404 page
  res.render('book', { title: 'Book details', bookId: req.params.id });
});

router.get('/login', (req, res) => {
  if (res.locals.user) return res.redirect('/');
  res.render('login', { title: 'Log in' });
});

router.get('/register', (req, res) => {
  if (res.locals.user) return res.redirect('/');
  res.render('register', { title: 'Create account' });
});

router.get('/my-loans', requireLogin, (req, res) => res.render('my-loans', { title: 'My loans' }));

router.get('/profile', requireLogin, (req, res) => res.render('profile', { title: 'My profile' }));

// Librarian area. The page guard is a convenience; the API enforces the role again (requireRole).
router.get('/librarian', requireLibrarianPage, (req, res) =>
  res.render('librarian/dashboard', { title: 'Dashboard', active: 'dashboard' }));
router.get('/librarian/books', requireLibrarianPage, (req, res) =>
  res.render('librarian/books', { title: 'Manage books', active: 'books' }));
router.get('/librarian/categories', requireLibrarianPage, (req, res) =>
  res.render('librarian/categories', { title: 'Manage categories', active: 'categories' }));
router.get('/librarian/loans', requireLibrarianPage, (req, res) =>
  res.render('librarian/loans', { title: 'All loans', active: 'loans' }));
router.get('/librarian/users', requireLibrarianPage, (req, res) =>
  res.render('librarian/users', { title: 'Members', active: 'users' }));

module.exports = router;
