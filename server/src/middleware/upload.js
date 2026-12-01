const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const env = require('../config/env');

fs.mkdirSync(env.paths.productUploadsDir, { recursive: true });

const ALLOWED_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.paths.productUploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXT.has(ext) ? ext : '.png';
    const base = path.basename(file.originalname || 'product', ext)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 40) || 'product';
    const unique = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    cb(null, `${unique}-${base}${safeExt}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: env.maxUploadBytes },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXT.has(ext) || !String(file.mimetype || '').startsWith('image/')) {
      return cb(new Error('Only PNG, JPG, JPEG, WEBP, or GIF image files are allowed.'));
    }
    cb(null, true);
  }
});

const uploadProductImages = upload.fields([
  { name: 'image', maxCount: 1 },
  { name: 'gallery', maxCount: 6 }
]);

module.exports = { upload, uploadProductImages };
