const express = require('express');
const { body, param, query } = require('express-validator');
const controller = require('../controllers/books.controller');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

const router = express.Router();

const idRule = param('id').isInt({ min: 1 }).withMessage('Invalid id').toInt();

const listRules = [
  query('search').optional().trim().isLength({ max: 100 }).withMessage('Search text is too long'),
  query('category_id').optional().isInt({ min: 1 }).withMessage('Invalid category').toInt(),
  query('available').optional().isBoolean().withMessage('available must be true or false').toBoolean(),
  query('page').optional().isInt({ min: 1 }).withMessage('Invalid page').toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('limit must be 1-50').toInt(),
];

const bookRules = [
  body('title').trim().isLength({ min: 1, max: 200 }).withMessage('Title is required (max 200 characters)'),
  body('author').trim().isLength({ min: 1, max: 150 }).withMessage('Author is required (max 150 characters)'),
  body('isbn').optional({ values: 'falsy' }).trim().isLength({ max: 20 }).withMessage('ISBN is too long'),
  body('category_id').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('Invalid category').toInt(),
  body('total_copies').optional().isInt({ min: 0, max: 1000 }).withMessage('Copies must be 0-1000').toInt(),
  body('cover_url').optional({ values: 'falsy' }).trim()
    .isURL({ protocols: ['http', 'https'], require_protocol: true }).withMessage('Cover must be a valid http(s) URL')
    .isLength({ max: 500 }).withMessage('Cover URL is too long'),
];

// Reading is public; changes are librarian-only.
router.get('/', listRules, validate, controller.list);
router.get('/:id', idRule, validate, controller.getOne);
router.post('/', authenticate, requireRole('librarian'), bookRules, validate, controller.create);
router.put('/:id', authenticate, requireRole('librarian'), idRule, bookRules, validate, controller.update);
router.delete('/:id', authenticate, requireRole('librarian'), idRule, validate, controller.remove);

module.exports = router;
