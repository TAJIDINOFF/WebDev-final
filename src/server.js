// Entry point: validates the configuration, reads PORT from the environment and starts the app.
require('dotenv').config();
const { assertConfig } = require('./config');
assertConfig();
const app = require('./app');

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
