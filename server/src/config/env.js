const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const SERVER_ROOT = path.resolve(__dirname, '../..');
const PROJECT_ROOT = path.resolve(SERVER_ROOT, '..');

const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : 'Hackifyoucan254',
    database: process.env.DB_NAME || 'fungift'
  },
  admin: {
    username: process.env.ADMIN_USER || 'admin',
    password: process.env.ADMIN_PASS || 'gifoy2026'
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
    frontendDir: path.join(PROJECT_ROOT, 'frontend'),
    uploadsDir: path.join(SERVER_ROOT, 'uploads'),
    productUploadsDir: path.join(SERVER_ROOT, 'uploads', 'products')
  }
};

module.exports = env;
