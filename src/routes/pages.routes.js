// Server-rendered pages. They only deliver the HTML shell; data is loaded by
// client-side JavaScript (fetch) from the REST API, so the page never reloads.
const express = require('express');
const { requireLogin } = require('../middleware/pageAuth');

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

module.exports = router;
