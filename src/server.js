// Entry point: reads PORT from the environment and starts the app (step 2+ adds app.js middleware).
require('dotenv').config();
const app = require('./app');

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
