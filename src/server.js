const config = require('./config');
const app = require('./app');

app.listen(config.port, () => {
  console.log(`Virtual Event Management API listening on http://localhost:${config.port}`);
});
