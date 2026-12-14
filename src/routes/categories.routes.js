const express = require('express');
const { body, param } = require('express-validator');
const controller = require('../controllers/categories.controller');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

const router = express.Router();

const idRule = param('id').isInt({ min: 1 }).withMessage('Invalid id').toInt();
const nameRule = body('name').trim().isLength({ min: 2, max: 50 }).withMessage('Name must be 2-50 characters');

// Reading is public (the catalogue filter needs it); changes are librarian-only.
router.get('/', controller.list);
router.post('/', authenticate, requireRole('librarian'), nameRule, validate, controller.create);
router.put('/:id', authenticate, requireRole('librarian'), idRule, nameRule, validate, controller.update);
router.delete('/:id', authenticate, requireRole('librarian'), idRule, validate, controller.remove);

module.exports = router;
