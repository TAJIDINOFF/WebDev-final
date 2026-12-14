const express = require('express');
const { body } = require('express-validator');
const controller = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/auth');
const { fullNameRule, emailRule, passwordRule } = require('../middleware/rules');
const { loginLimiter, registerLimiter } = require('../middleware/rateLimit');

const router = express.Router();

const registerRules = [fullNameRule(), emailRule(), passwordRule('password')];

const loginRules = [
  body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
  body('password').isString().notEmpty().withMessage('Password is required'),
];

router.post('/register', registerLimiter, registerRules, validate, controller.register);
router.post('/login', loginLimiter, loginRules, validate, controller.login);
router.post('/logout', controller.logout);
router.get('/me', authenticate, controller.me);

module.exports = router;
