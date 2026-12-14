// Reusable express-validator rules (registration and profile editing share them).
const { body } = require('express-validator');

const fullNameRule = () =>
  body('full_name').trim().isLength({ min: 2, max: 100 }).withMessage('Full name must be 2-100 characters');

const emailRule = () =>
  body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail();

const passwordRule = (field = 'password') =>
  body(field)
    .isLength({ min: 8, max: 72 }).withMessage('Password must be 8-72 characters')   // bcrypt ignores bytes after 72
    .matches(/[A-Za-z]/).withMessage('Password must contain a letter')
    .matches(/\d/).withMessage('Password must contain a number');

module.exports = { fullNameRule, emailRule, passwordRule };
