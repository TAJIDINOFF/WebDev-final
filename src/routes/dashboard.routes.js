const express = require('express');
const controller = require('../controllers/dashboard.controller');
const authenticate = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');

const router = express.Router();

router.get('/', authenticate, requireRole('librarian'), controller.summary);

module.exports = router;
