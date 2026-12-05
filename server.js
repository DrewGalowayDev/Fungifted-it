const fs = require('fs');
const path = require('path');
const express = require('express');
const env = require('./server/src/config/env');
const { initDatabase } = require('./server/src/config/database');
const app = require('./server/src/app');

process.on('uncaughtException', (err) => {
  console.error('[fatal] uncaughtException:', err && err.stack ? err.stack : err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[fatal] unhandledRejection:', reason && reason.stack ? reason.stack : reason);
});

function safeEntries(dir) {
  try {
    return fs.readdirSync(dir);
  } catch (err) {
    return [`<err: ${err.code || err.message}>`];
  }
}

console.log('[boot] FurahaBox starting', JSON.stringify({
  time: new Date().toISOString(),
  node: process.version,
  pid: process.pid,
  platform: process.platform,
  cwd: process.cwd(),
  nodeEnv: env.nodeEnv,
  port: env.port,
  rawPortEnv: process.env.PORT || null,
  host: env.host,
  lsnode: Boolean(process.env.LSNODE_ROOT || process.env.LSNODE_STARTUP_FILE),
  appUrl: env.appUrl,
  expressVersion: express ? 'loaded' : 'missing',
  db: {
    host: env.db.host,
    port: env.db.port,
    database: env.db.database,
    user: env.db.user,
    ssl: env.db.ssl,
    allowPublicKeyRetrieval: env.db.allowPublicKeyRetrieval
  },
  paystack: {
    configured: Boolean(env.paystack?.publicKey && env.paystack?.secretKey),
    currency: env.paystack?.currency || 'KES'
  },
  paths: {
    serverRoot: env.paths.serverRoot,
    projectRoot: env.paths.projectRoot,
    frontendDir: env.paths.frontendDir,
    frontendIndexExists: fs.existsSync(path.join(env.paths.frontendDir, 'index.html')),
    uploadsDir: env.paths.uploadsDir,
    uploadsExists: fs.existsSync(env.paths.uploadsDir),
    projectEntries: safeEntries(env.paths.projectRoot),
    serverEntries: safeEntries(env.paths.serverRoot)
  }
}));

let dbInitError = null;
const dbStart = Date.now();
const dbReadyPromise = initDatabase()
  .then((pool) => {
    console.log(`[db] MySQL ready (${env.db.database}) in ${Date.now() - dbStart}ms`);
    return pool;
  })
  .catch((err) => {
    dbInitError = err;
    console.error(`[db] Failed to initialize MySQL database "${env.db.database}" after ${Date.now() - dbStart}ms:`, {
      code: err.code,
      errno: err.errno,
      sqlState: err.sqlState,
      message: err.message
    });
    throw err;
  });

app.set('dbReadyPromise', dbReadyPromise);
app.set('getDbInitError', () => dbInitError);

function onListen() {
  const target = typeof env.port === 'string'
    ? env.port
    : `http://${env.host || 'localhost'}:${env.port}`;
  console.log(`FurahaBox server running at ${target} (serving frontend + API, MySQL: ${env.db.database})`);
}

// Call app.listen(port, cb) without forcing '0.0.0.0' so LiteSpeed lsnode / Passenger fd:0 hooks work properly
const httpServer = (typeof env.port !== 'string' && env.host)
  ? app.listen(env.port, env.host, onListen)
  : app.listen(env.port, onListen);

httpServer.on('error', (err) => {
  console.error('[boot] HTTP server listen error:', {
    code: err.code,
    syscall: err.syscall,
    address: err.address,
    port: err.port,
    message: err.message
  });
});

module.exports = app;
