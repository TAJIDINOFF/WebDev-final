// Express app setup. Middleware is added step by step in later build steps.
const express = require('express');

const app = express();
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', (req, res) => res.status(200).json({ status: 'ok' }));

module.exports = app;
