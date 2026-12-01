const crypto = require('crypto');
const { getPool } = require('../config/database');
const { slugify } = require('../utils/format');
const { broadcastEvent } = require('../utils/sse');

// Vendors & Retail Partners
async function listVendors(includeAll = false) {
  const where = includeAll ? '' : "WHERE status = 'approved'";
  const [rows] = await getPool().query(`SELECT * FROM vendors ${where} ORDER BY id DESC`);
  return rows;
}

async function createVendor(data) {
  const name = String(data.name || '').trim();
  if (!name) throw new Error('Vendor or partner store name is required.');
  const slug = `${slugify(name)}-${Date.now().toString(36)}`;
  const storeType = ['physical', 'virtual_partner', 'both'].includes(data.store_type) ? data.store_type : 'both';
  const status = ['pending', 'approved', 'suspended'].includes(data.status) ? data.status : 'approved';
  const commission = Number(data.commission_rate) || 10;

  const [res] = await getPool().query(
    'INSERT INTO vendors (name, slug, category, contact_email, phone, location, store_type, status, commission_rate, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      name,
      slug,
      String(data.category || 'Retail Partner').trim(),
      String(data.contact_email || '').trim(),
      String(data.phone || '').trim(),
      String(data.location || 'Nairobi, Kenya').trim(),
      storeType,
      status,
      commission,
      String(data.description || '').trim()
    ]
  );
  const [rows] = await getPool().query('SELECT * FROM vendors WHERE id = ?', [res.insertId]);
  broadcastEvent('vendors:changed', { id: res.insertId });
  return rows[0];
}

async function updateVendor(id, data) {
  const pool = getPool();
  const [ex] = await pool.query('SELECT * FROM vendors WHERE id = ?', [id]);
  if (!ex.length) return null;
  const cur = ex[0];
  const status = ['pending', 'approved', 'suspended'].includes(data.status) ? data.status : cur.status;
  const storeType = ['physical', 'virtual_partner', 'both'].includes(data.store_type) ? data.store_type : cur.store_type;
  await pool.query(
    'UPDATE vendors SET name = ?, category = ?, location = ?, store_type = ?, status = ?, commission_rate = ? WHERE id = ?',
    [
      data.name !== undefined ? String(data.name).trim() : cur.name,
      data.category !== undefined ? String(data.category).trim() : cur.category,
      data.location !== undefined ? String(data.location).trim() : cur.location,
      storeType,
      status,
      data.commission_rate !== undefined ? Number(data.commission_rate) : cur.commission_rate,
      id
    ]
  );
  const [rows] = await pool.query('SELECT * FROM vendors WHERE id = ?', [id]);
  broadcastEvent('vendors:changed', { id });
  return rows[0];
}

// Virtual Gift Vouchers
async function listVouchers() {
  const [rows] = await getPool().query('SELECT * FROM virtual_vouchers ORDER BY id DESC LIMIT 100');
  return rows;
}

async function getVoucherByCode(code) {
  const clean = String(code || '').trim().toUpperCase();
  const [rows] = await getPool().query('SELECT * FROM virtual_vouchers WHERE code = ?', [clean]);
  return rows[0] || null;
}

async function createVoucher(data) {
  const amount = Number(data.amount);
  if (Number.isNaN(amount) || amount < 100) throw new Error('Voucher amount must be at least KSh 100.');
  const recipientName = String(data.recipient_name || '').trim();
  const recipientEmail = String(data.recipient_email || '').trim();
  const senderName = String(data.sender_name || '').trim();
  if (!recipientName || !recipientEmail || !senderName) {
    throw new Error('Sender name, recipient name, and recipient email are required.');
  }

  const code = `FG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const voucherStatus = data.status === 'pending_payment' ? 'pending_payment' : 'active';
  const paymentStatus = data.payment_status || (voucherStatus === 'pending_payment' ? 'pending' : 'paid');
  const paymentRef = data.payment_reference ? String(data.payment_reference).trim() : null;
  const [res] = await getPool().query(
    'INSERT INTO virtual_vouchers (code, title, amount, recipient_name, recipient_email, recipient_phone, sender_name, occasion, message, partner_store, status, payment_status, payment_reference) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      code,
      String(data.title || 'FurahaBox Virtual Gift Card').trim(),
      amount,
      recipientName,
      recipientEmail,
      String(data.recipient_phone || '').trim(),
      senderName,
      String(data.occasion || 'Gift').trim(),
      String(data.message || 'Enjoy your virtual gift at any FurahaBox partner store!').trim(),
      String(data.partner_store || 'Any Listed Partner Store').trim(),
      voucherStatus,
      paymentStatus,
      paymentRef
    ]
  );
  const [rows] = await getPool().query('SELECT * FROM virtual_vouchers WHERE id = ?', [res.insertId]);
  broadcastEvent('vouchers:changed', { code });
  return rows[0];
}

async function redeemVoucher(code, storeName) {
  const pool = getPool();
  const clean = String(code || '').trim().toUpperCase();
  const [rows] = await pool.query('SELECT * FROM virtual_vouchers WHERE code = ?', [clean]);
  if (!rows.length) {
    const err = new Error('Voucher code not found.');
    err.statusCode = 404;
    throw err;
  }
  const v = rows[0];
  if (v.status !== 'active') {
    throw new Error(`Voucher ${clean} is already ${v.status}${v.redeemed_store ? ` at ${v.redeemed_store}` : ''}.`);
  }
  const store = String(storeName || v.partner_store || 'Listed Partner Store').trim();
  await pool.query(
    "UPDATE virtual_vouchers SET status = 'redeemed', redeemed_store = ?, redeemed_at = NOW() WHERE id = ?",
    [store, v.id]
  );
  const [updated] = await pool.query('SELECT * FROM virtual_vouchers WHERE id = ?', [v.id]);
  broadcastEvent('vouchers:changed', { code: clean, status: 'redeemed' });
  return updated[0];
}

// Corporate Gifting Requests
async function listCorporateRequests() {
  const [rows] = await getPool().query('SELECT * FROM corporate_requests ORDER BY id DESC LIMIT 100');
  return rows;
}

async function createCorporateRequest(data) {
  const company = String(data.company_name || '').trim();
  const contact = String(data.contact_person || '').trim();
  const email = String(data.email || '').trim();
  if (!company || !contact || !email) {
    throw new Error('Company name, contact person, and email are required.');
  }
  const side = ['physical', 'virtual', 'both'].includes(data.gift_side) ? data.gift_side : 'both';
  const [res] = await getPool().query(
    'INSERT INTO corporate_requests (company_name, contact_person, email, phone, gift_side, recipient_count, budget_ksh, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      company,
      contact,
      email,
      String(data.phone || '').trim(),
      side,
      Math.max(1, parseInt(data.recipient_count, 10) || 25),
      Math.max(0, Number(data.budget_ksh) || 50000),
      String(data.notes || '').trim(),
      'new'
    ]
  );
  const [rows] = await getPool().query('SELECT * FROM corporate_requests WHERE id = ?', [res.insertId]);
  broadcastEvent('corporate:changed', { id: res.insertId });
  return rows[0];
}

async function updateCorporateStatus(id, status) {
  const allowed = new Set(['new', 'quoted', 'active', 'completed']);
  if (!allowed.has(status)) throw new Error('Invalid corporate status.');
  await getPool().query('UPDATE corporate_requests SET status = ? WHERE id = ?', [status, id]);
  broadcastEvent('corporate:changed', { id, status });
  return { updated: true, status };
}

module.exports = {
  listVendors,
  createVendor,
  updateVendor,
  listVouchers,
  getVoucherByCode,
  createVoucher,
  redeemVoucher,
  listCorporateRequests,
  createCorporateRequest,
  updateCorporateStatus
};
