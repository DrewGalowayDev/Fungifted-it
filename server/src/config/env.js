const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const dotenv = require('dotenv');

const SERVER_ROOT = path.resolve(__dirname, '../..');
const PROJECT_ROOT = path.resolve(SERVER_ROOT, '..');

function resolveExistingDir(candidates, requiredFile = null) {
  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    if (!requiredFile || fs.existsSync(path.join(dir, requiredFile))) {
      return dir;
    }
  }
  return candidates[0];
}

const resolvedFrontendDir = resolveExistingDir([
  path.join(PROJECT_ROOT, 'frontend'),
  path.resolve(process.cwd(), 'frontend'),
  path.resolve(process.cwd(), '../frontend'),
  path.join(SERVER_ROOT, 'frontend'),
  path.join(PROJECT_ROOT, 'public')
], 'index.html');

const resolvedUploadsDir = resolveExistingDir([
  path.join(SERVER_ROOT, 'uploads'),
  path.resolve(process.cwd(), 'server', 'uploads'),
  path.resolve(process.cwd(), 'uploads')
]);

// Load server/.env first, then project root .env as fallback; hPanel / host env vars always win
dotenv.config({ path: path.join(SERVER_ROOT, '.env') });
dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const adminUser = process.env.ADMIN_USER || 'admin';
const adminPass = process.env.ADMIN_PASS || (nodeEnv === 'production' ? '' : 'gifoy2026');
const rawPort = process.env.PORT ? String(process.env.PORT).trim() : '';
const resolvedPort = rawPort && Number.isNaN(Number(rawPort)) ? rawPort : (Number(rawPort) || 3000);

const env = {
  port: resolvedPort,
  host: process.env.HOST ? String(process.env.HOST).trim() : null,
  nodeEnv,
  appUrl: String(process.env.APP_URL || 'https://app.furahabox.com').trim().replace(/\/+$/, ''),
  db: {
    host: process.env.DB_HOST || process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || process.env.MYSQL_PORT) || 3306,
    user: process.env.DB_USER || process.env.MYSQL_USER || 'root',
    password: process.env.DB_PASSWORD !== undefined
      ? process.env.DB_PASSWORD
      : (process.env.MYSQL_PASSWORD !== undefined ? process.env.MYSQL_PASSWORD : ''),
    database: process.env.DB_NAME || process.env.MYSQL_DATABASE || 'fungift',
    ssl: String(process.env.DB_SSL || '').toLowerCase() === 'true',
    allowPublicKeyRetrieval: String(process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL || 'true').toLowerCase() !== 'false'
  },
  admin: {
    username: adminUser,
    password: adminPass
  },
  sessionSecret: process.env.SESSION_SECRET || crypto
    .createHash('sha256')
    .update(`fungift:${process.env.ADMIN_USER || 'admin'}:${process.env.ADMIN_PASS || 'gifoy2026'}`)
    .digest('hex'),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES) || 5 * 1024 * 1024,
  paystack: {
    publicKey: String(process.env.PAYSTACK_PUBLIC_KEY || '').trim(),
    secretKey: String(process.env.PAYSTACK_SECRET_KEY || '').trim(),
    webhookSecret: String(process.env.PAYSTACK_WEBHOOK_SECRET || process.env.PAYSTACK_SECRET_KEY || '').trim(),
    currency: String(process.env.PAYSTACK_CURRENCY || 'KES').trim().toUpperCase()
  },
  paths: {
    serverRoot: SERVER_ROOT,
    projectRoot: PROJECT_ROOT,
    frontendDir: resolvedFrontendDir,
    uploadsDir: resolvedUploadsDir,
    productUploadsDir: path.join(resolvedUploadsDir, 'products')
  }
};

module.exports = env;
