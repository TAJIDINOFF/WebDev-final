const express = require('express');
const { body, param, query } = require('express-validator');
const controller = require('../controllers/loans.controller');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

const router = express.Router();

// Every loan route needs a logged-in user.
router.use(authenticate);

router.post('/',
  body('book_id').isInt({ min: 1 }).withMessage('book_id must be a positive integer').toInt(),
  validate, controller.borrow);

router.get('/mine', controller.mine);

router.get('/',
  requireRole('librarian'),
  query('status').optional().isIn(['active', 'overdue', 'returned']).withMessage('status must be active, overdue or returned'),
  query('page').optional().isInt({ min: 1 }).withMessage('Invalid page').toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1-100').toInt(),
  validate, controller.listAll);

router.post('/:id/return',
  param('id').isInt({ min: 1 }).withMessage('Invalid id').toInt(),
  validate, controller.giveBack);

module.exports = router;
