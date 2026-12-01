const env = require('./config/env');
const { initDatabase } = require('./config/database');
const app = require('./app');

let dbInitError = null;
const dbReadyPromise = initDatabase()
  .then((pool) => {
    console.log(`MySQL ready (${env.db.database})`);
    return pool;
  })
  .catch((err) => {
    dbInitError = err;
    console.error(`Failed to initialize MySQL database "${env.db.database}":`, err);
    throw err;
  });

app.set('dbReadyPromise', dbReadyPromise);
app.set('getDbInitError', () => dbInitError);

function onListen() {
  const target = typeof env.port === 'string'
    ? env.port
    : `http://${env.host}:${env.port}`;
  console.log(`FurahaBox server running at ${target} (serving frontend + API, MySQL: ${env.db.database})`);
}

// Listen synchronously so Hostinger / LiteSpeed / Passenger health probes succeed immediately
if (typeof env.port === 'string') {
  app.listen(env.port, onListen);
} else {
  app.listen(env.port, env.host, onListen);
}

module.exports = app;
