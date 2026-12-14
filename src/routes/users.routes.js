const express = require('express');
const { body, query } = require('express-validator');
const controller = require('../controllers/users.controller');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { fullNameRule, emailRule, passwordRule } = require('../middleware/rules');
const { loginLimiter } = require('../middleware/rateLimit');

const router = express.Router();
router.use(authenticate);

router.get('/',
  requireRole('librarian'),
  query('search').optional().trim().isLength({ max: 100 }).withMessage('Search text is too long'),
  query('page').optional().isInt({ min: 1 }).withMessage('Invalid page').toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1-100').toInt(),
  validate, controller.list);

router.put('/me', fullNameRule(), emailRule(), validate, controller.updateMe);

router.put('/me/password',
  loginLimiter,
  body('current_password').isString().notEmpty().withMessage('Current password is required'),
  passwordRule('new_password'),
  validate, controller.changePassword);

module.exports = router;
