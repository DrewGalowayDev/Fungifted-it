const { getPool } = require('../config/database');
const { broadcastEvent } = require('../utils/sse');

async function getDashboardStats() {
  const pool = getPool();
  const [pCnt] = await pool.query('SELECT COUNT(*) AS cnt FROM products');
  const [inStock] = await pool.query('SELECT COUNT(*) AS cnt FROM products WHERE stock > 0 AND is_active = 1');
  const [physCnt] = await pool.query("SELECT COUNT(*) AS cnt FROM products WHERE gift_type = 'physical' AND is_active = 1");
  const [virtCnt] = await pool.query("SELECT COUNT(*) AS cnt FROM products WHERE gift_type = 'virtual' AND is_active = 1");
  const [ord] = await pool.query('SELECT COUNT(*) AS cnt, COALESCE(SUM(total), 0) AS revenue FROM orders');
  const [vApproved] = await pool.query("SELECT COUNT(*) AS cnt FROM vendors WHERE status = 'approved'");
  const [vPending] = await pool.query("SELECT COUNT(*) AS cnt FROM vendors WHERE status = 'pending'");
  const [vouchers] = await pool.query("SELECT COUNT(*) AS cnt, COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) AS active_cnt FROM virtual_vouchers");
  const [corp] = await pool.query('SELECT COUNT(*) AS cnt FROM corporate_requests');
  const [msg] = await pool.query('SELECT COUNT(*) AS cnt FROM messages');
  const [sub] = await pool.query('SELECT COUNT(*) AS cnt FROM subscribers');

  return {
    products: pCnt[0].cnt,
    inStock: inStock[0].cnt,
    physicalGifts: physCnt[0].cnt,
    virtualGifts: virtCnt[0].cnt,
    orders: ord[0].cnt,
    revenue: Number(ord[0].revenue || 0),
    approvedVendors: vApproved[0].cnt,
    pendingVendors: vPending[0].cnt,
    vouchers: vouchers[0].cnt,
    activeVouchers: Number(vouchers[0].active_cnt || 0),
    corporateRequests: corp[0].cnt,
    messages: msg[0].cnt,
    subscribers: sub[0].cnt
  };
}

async function subscribeNewsletter(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean || !clean.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  await getPool().query('INSERT IGNORE INTO subscribers (email) VALUES (?)', [clean]);
  broadcastEvent('inbox:changed', { type: 'subscriber' });
  return { subscribed: true, email: clean };
}

async function submitContactMessage({ name, email, subject, message }) {
  if (!name || !email || !message) {
    throw new Error('Name, email, and message are required.');
  }
  await getPool().query(
    'INSERT INTO messages (name, email, subject, message) VALUES (?, ?, ?, ?)',
    [String(name).trim(), String(email).trim(), String(subject || '').trim(), String(message).trim()]
  );
  broadcastEvent('inbox:changed', { type: 'message' });
  return { sent: true };
}

async function getInbox() {
  const pool = getPool();
  const [messages] = await pool.query('SELECT * FROM messages ORDER BY id DESC LIMIT 100');
  const [subscribers] = await pool.query('SELECT * FROM subscribers ORDER BY id DESC LIMIT 100');
  return { messages, subscribers };
}

module.exports = { getDashboardStats, subscribeNewsletter, submitContactMessage, getInbox };
