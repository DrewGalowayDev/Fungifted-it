const env = require('./config/env');
const { initDatabase } = require('./config/database');
const app = require('./app');

function onListen() {
  console.log(`FurahaBox server running at http://${process.env.HOST || 'localhost'}:${env.port} (serving frontend + API, MySQL: ${env.db.database})`);
}

initDatabase()
  .then(() => {
    if (process.env.HOST) {
      app.listen(env.port, process.env.HOST, onListen);
    } else {
      app.listen(env.port, onListen);
    }
  })
  .catch((err) => {
    console.error(`Failed to initialize MySQL database "${env.db.database}":`, err);
    process.exit(1);
  });
