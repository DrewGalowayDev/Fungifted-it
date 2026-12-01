const env = require('./config/env');
const { initDatabase } = require('./config/database');
const app = require('./app');

initDatabase()
  .then(() => {
    app.listen(env.port, () => {
      console.log(`FurahaBox server running at http://localhost:${env.port} (serving frontend + API, MySQL: ${env.db.database})`);
    });
  })
  .catch((err) => {
    console.error(`Failed to initialize MySQL database "${env.db.database}":`, err);
    process.exit(1);
  });
