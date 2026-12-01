const crypto = require('crypto');
const env = require('../config/env');
const { getPool } = require('../config/database');
const { signToken } = require('../middleware/auth');
const { getCart } = require('./cartService');
const { getWishlist } = require('./wishlistService');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return key.length === derived.length && crypto.timingSafeEqual(Buffer.from(key), Buffer.from(derived));
}

function sanitizeUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone || '',
    address: u.address || '',
    city: u.city || 'Nairobi',
    created_at: u.created_at || null,
    role: 'customer'
  };
}

function parseOrderRow(r) {
  return {
    ...r,
    shipping: JSON.parse(r.shipping_json || '{}'),
    items: JSON.parse(r.items_json || '[]'),
    recipient: JSON.parse(r.recipient_json || '{}')
  };
}

async function registerUser({ name, email, password, phone = '', address = '', city = 'Nairobi' }) {
  const pool = getPool();
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Valid full name and email are required.');
  }
  if (!password || String(password).length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  if (cleanEmail === 'admin@furahabox.com' || cleanEmail === 'admin@furahabox.co.ke' || cleanEmail === 'admin@fungift.co.ke' || cleanName.toLowerCase() === env.admin.username.toLowerCase()) {
    throw new Error('Reserved account identifier.');
  }

  const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [cleanEmail]);
  if (existing.length) {
    const err = new Error('An account with this email already exists. Please sign in.');
    err.statusCode = 409;
    throw err;
  }

  const [res] = await pool.query(
    'INSERT INTO users (name, email, password_hash, phone, address, city) VALUES (?, ?, ?, ?, ?, ?)',
    [cleanName, cleanEmail, hashPassword(password), String(phone || '').trim(), String(address || '').trim(), String(city || 'Nairobi').trim()]
  );

  const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [res.insertId]);
  const user = sanitizeUser(rows[0]);
  const token = signToken({ sub: user.id, email: user.email, name: user.name, role: 'customer', exp: Date.now() + 14 * 24 * 60 * 60 * 1000 });
  return { role: 'customer', user, token };
}

async function loginUser({ identifier, email, username, password }) {
  const rawIdent = String(identifier || email || username || '').trim();
  const cleanIdent = rawIdent.toLowerCase();
  const rawPass = String(password || '');

  // Shared login supports FurahaBox admin credentials as well as customer accounts
  const adminMatches =
    cleanIdent === env.admin.username.toLowerCase() ||
    cleanIdent === 'admin@furahabox.com' ||
    cleanIdent === 'admin@furahabox.co.ke' ||
    cleanIdent === 'admin@fungift.co.ke';

  if (adminMatches) {
    if (rawPass !== env.admin.password) {
      const err = new Error('Invalid credentials.');
      err.statusCode = 401;
      throw err;
    }
    const token = signToken({
      sub: env.admin.username,
      role: 'admin',
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000
    });
    return {
      role: 'admin',
      username: env.admin.username,
      user: { id: 0, name: 'FurahaBox Admin', email: 'admin@furahabox.co.ke', role: 'admin' },
      token
    };
  }

  const [rows] = await getPool().query('SELECT * FROM users WHERE email = ?', [cleanIdent]);
  if (!rows.length || !verifyPassword(rawPass, rows[0].password_hash)) {
    const err = new Error('Invalid email/username or password.');
    err.statusCode = 401;
    throw err;
  }
  const user = sanitizeUser(rows[0]);
  const token = signToken({ sub: user.id, email: user.email, name: user.name, role: 'customer', exp: Date.now() + 14 * 24 * 60 * 60 * 1000 });
  return { role: 'customer', user, token };
}

async function getUserProfile(userId) {
  const [rows] = await getPool().query('SELECT * FROM users WHERE id = ?', [Number(userId)]);
  if (!rows.length) return null;
  return sanitizeUser(rows[0]);
}

async function updateUserProfile(userId, { name, phone, address, city }) {
  const pool = getPool();
  const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [Number(userId)]);
  if (!rows.length) {
    const err = new Error('Account not found.');
    err.statusCode = 404;
    throw err;
  }
  const cur = rows[0];
  const nextName = String(name !== undefined ? name : cur.name).trim();
  if (!nextName) throw new Error('Full name cannot be empty.');
  const nextPhone = String(phone !== undefined ? phone : cur.phone).trim();
  const nextAddress = String(address !== undefined ? address : cur.address).trim();
  const nextCity = String(city !== undefined ? city : cur.city).trim() || 'Nairobi';

  await pool.query(
    'UPDATE users SET name = ?, phone = ?, address = ?, city = ? WHERE id = ?',
    [nextName, nextPhone, nextAddress, nextCity, cur.id]
  );
  const [updated] = await pool.query('SELECT * FROM users WHERE id = ?', [cur.id]);
  const user = sanitizeUser(updated[0]);
  const token = signToken({ sub: user.id, email: user.email, name: user.name, role: 'customer', exp: Date.now() + 14 * 24 * 60 * 60 * 1000 });
  return { user, token };
}

async function changeUserPassword(userId, { currentPassword, newPassword }) {
  const pool = getPool();
  const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [Number(userId)]);
  if (!rows.length) {
    const err = new Error('Account not found.');
    err.statusCode = 404;
    throw err;
  }
  if (!verifyPassword(currentPassword || '', rows[0].password_hash)) {
    const err = new Error('Current password is incorrect.');
    err.statusCode = 400;
    throw err;
  }
  if (!newPassword || String(newPassword).length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(newPassword), rows[0].id]);
  return { updated: true };
}

async function getUserOrders(email) {
  const [rows] = await getPool().query(
    'SELECT * FROM orders WHERE LOWER(customer_email) = LOWER(?) ORDER BY id DESC LIMIT 50',
    [email]
  );
  return rows.map(parseOrderRow);
}

async function getUserOrderDetail(email, orderNumber) {
  const [rows] = await getPool().query(
    'SELECT * FROM orders WHERE order_number = ? AND LOWER(customer_email) = LOWER(?)',
    [String(orderNumber || '').trim(), email]
  );
  if (!rows.length) return null;
  return parseOrderRow(rows[0]);
}

async function getUserDashboard(userId, sessionId) {
  const pool = getPool();
  const user = await getUserProfile(userId);
  if (!user) return null;

  const orders = await getUserOrders(user.email);
  const [voucherRows] = await pool.query(
    'SELECT * FROM virtual_vouchers WHERE LOWER(recipient_email) = LOWER(?) OR LOWER(sender_name) = LOWER(?) ORDER BY id DESC LIMIT 50',
    [user.email, user.name]
  );
  const wishlist = await getWishlist(sessionId);
  const cart = await getCart(sessionId);

  const pendingOrders = orders.filter(o => o.status !== 'Delivered' && o.status !== 'Cancelled').length;
  const completedOrders = orders.filter(o => o.status === 'Delivered').length;
  const cancelledOrders = orders.filter(o => o.status === 'Cancelled').length;
  const totalSpent = orders
    .filter(o => o.status !== 'Cancelled')
    .reduce((sum, o) => sum + Number(o.total || 0), 0);
  const activeVouchersCount = voucherRows.filter(v => v.status === 'active').length;

  return {
    user,
    summary: {
      pendingOrders,
      completedOrders,
      cancelledOrders,
      totalOrders: orders.length,
      totalSpent,
      wishlistCount: wishlist.count,
      cartCount: cart.count,
      activeVouchersCount
    },
    orders,
    wishlist: wishlist.items,
    vouchers: voucherRows
  };
}

module.exports = {
  registerUser,
  loginUser,
  getUserProfile,
  updateUserProfile,
  changeUserPassword,
  getUserOrders,
  getUserOrderDetail,
  getUserDashboard
};
