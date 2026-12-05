const path = require('path');
const fs = require('fs');
const express = require('express');
const env = require('./config/env');
const apiRoutes = require('./routes');
const { errorHandler } = require('./middleware/errorHandler');

const app = express();

// Trust Hostinger / reverse-proxy headers (X-Forwarded-Proto, X-Forwarded-For)
app.set('trust proxy', 1);

// HTTP access, latency & failure debug logger
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    const isAsset = req.path.startsWith('/assets/') || req.path.startsWith('/uploads/');
    if (!isAsset || res.statusCode >= 400 || ms > 1000) {
      console.log(`[http] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms}ms) host=${req.get('host') || '-'} proto=${req.protocol}`);
    }
  });
  next();
});

// Allow cross-origin requests if opened from an external preview port, while serving frontend directly on PORT
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Session-Id, x-paystack-signature');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({
  limit: '2mb',
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true }));

// Ensure DB pool/schema initialization finishes before handling API endpoints
app.use('/api', async (_req, _res, next) => {
  try {
    const dbReady = app.get('dbReadyPromise');
    if (dbReady) await dbReady;
    next();
  } catch (err) {
    next(err);
  }
});

// API Routes
app.use('/api', apiRoutes);

// Uploaded Media (cache 30 days at Hostinger hCDN edge + browser)
app.use('/uploads', express.static(env.paths.uploadsDir, {
  maxAge: '30d',
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'public, max-age=2592000');
  }
}));

// Retained HTML & Bootstrap Frontend served on the same port
// Cache CSS/JS/fonts/images for 7 days at Hostinger hCDN edge; keep HTML uncached
app.use(express.static(env.paths.frontendDir, {
  index: 'index.html',
  extensions: ['html'],
  maxAge: '7d',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=604800');
    }
  }
}));

// Explicit root & page fallback so reverse-proxied requests to "/" never fall through to "Cannot GET /"
app.get('/', (_req, res) => {
  const indexFile = path.join(env.paths.frontendDir, 'index.html');
  if (fs.existsSync(indexFile)) {
    return res.sendFile(indexFile);
  }
  return res.status(500).send(
    `Frontend files not found at "${env.paths.frontendDir}". In Hostinger, set Application Root Directory to "/" (not "/server").`
  );
});

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
    return next();
  }
  const cleanRel = req.path.replace(/^\/+/, '').replace(/\/+$/, '');
  const baseDir = path.resolve(env.paths.frontendDir);
  const htmlCandidate = cleanRel
    ? path.resolve(baseDir, cleanRel.endsWith('.html') ? cleanRel : `${cleanRel}.html`)
    : path.resolve(baseDir, 'index.html');
  if (!htmlCandidate.startsWith(baseDir + path.sep) && htmlCandidate !== path.join(baseDir, 'index.html')) {
    return next();
  }
  if (fs.existsSync(htmlCandidate) && fs.statSync(htmlCandidate).isFile()) {
    return res.sendFile(htmlCandidate);
  }
  return next();
});

// Global Error Handler
app.use(errorHandler);

module.exports = app;
