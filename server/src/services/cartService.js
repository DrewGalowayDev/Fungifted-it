const { getPool } = require('../config/database');
const { broadcastEvent } = require('../utils/sse');

async function getCart(sessionId) {
  const pool = getPool();
  const [rows] = await pool.query(`
    SELECT c.id AS item_id, c.product_id, c.quantity, c.size, c.color,
           p.title, p.price, p.old_price, p.image_url, p.category, p.brand, p.stock, p.sku
    FROM cart_items c
    JOIN products p ON p.id = c.product_id
    WHERE c.session_id = ?
    ORDER BY c.id DESC
  `, [sessionId]);

  const [sessRows] = await pool.query('SELECT coupon_code FROM cart_sessions WHERE session_id = ?', [sessionId]);
  const coupon = sessRows[0] ? sessRows[0].coupon_code : '';

  const items = rows.map(r => ({
    item_id: r.item_id,
    id: r.product_id,
    title: r.title,
    price: Number(r.price),
    old_price: r.old_price !== null ? Number(r.old_price) : null,
    image_url: r.image_url,
    category: r.category,
    brand: r.brand,
    stock: Number(r.stock),
    sku: r.sku,
    quantity: Number(r.quantity),
    size: r.size,
    color: r.color,
    line_total: Number((Number(r.price) * Number(r.quantity)).toFixed(2))
  }));

  const count = items.reduce((s, i) => s + i.quantity, 0);
  const subtotal = Number(items.reduce((s, i) => s + i.line_total, 0).toFixed(2));
  let discount = 0;
  if (coupon === 'FURAHA10' || coupon === 'GIFOY10') discount = Number((subtotal * 0.1).toFixed(2));
  else if ((coupon === 'FURAHA20' || coupon === 'GIFOY20') && subtotal >= 30000) discount = Number((subtotal * 0.2).toFixed(2));
  const shipping = 0;
  const tax = Number(((subtotal - discount) * 0.05).toFixed(2));
  const total = Number(Math.max(0, subtotal - discount + shipping + tax).toFixed(2));

  return { sessionId, items, count, coupon, subtotal, discount, shipping, tax, total };
}

async function addItem(sessionId, { productId, quantity = 1, size = 'Standard', color = 'Default' }) {
  const pool = getPool();
  const [prodRows] = await pool.query('SELECT * FROM products WHERE id = ? AND is_active = 1', [Number(productId)]);
  if (!prodRows.length) {
    const err = new Error('Product not found.');
    err.statusCode = 404;
    throw err;
  }
  const prod = prodRows[0];
  if (prod.stock <= 0) {
    throw new Error(`${prod.title} is currently out of stock.`);
  }

  const qty = Math.max(1, parseInt(quantity, 10) || 1);
  const cleanSize = String(size || 'Standard').trim();
  const cleanColor = String(color || 'Default').trim();

  const [existingRows] = await pool.query(
    'SELECT * FROM cart_items WHERE session_id = ? AND product_id = ? AND size = ? AND color = ?',
    [sessionId, prod.id, cleanSize, cleanColor]
  );

  if (existingRows.length) {
    const nextQty = Math.min(prod.stock, existingRows[0].quantity + qty);
    await pool.query('UPDATE cart_items SET quantity = ? WHERE id = ?', [nextQty, existingRows[0].id]);
  } else {
    await pool.query(
      'INSERT INTO cart_items (session_id, product_id, quantity, size, color) VALUES (?, ?, ?, ?, ?)',
      [sessionId, prod.id, Math.min(prod.stock, qty), cleanSize, cleanColor]
    );
  }

  const cart = await getCart(sessionId);
  broadcastEvent('cart:changed', { sessionId });
  return cart;
}

async function updateItemQuantity(sessionId, itemId, quantity) {
  const pool = getPool();
  const [rows] = await pool.query('SELECT * FROM cart_items WHERE id = ? AND session_id = ?', [itemId, sessionId]);
  if (!rows.length) {
    const err = new Error('Cart item not found.');
    err.statusCode = 404;
    throw err;
  }
  const [prodRows] = await pool.query('SELECT stock FROM products WHERE id = ?', [rows[0].product_id]);
  const maxStock = prodRows.length ? Math.max(1, prodRows[0].stock) : 99;
  const qty = Math.min(maxStock, Math.max(1, parseInt(quantity, 10) || 1));

  await pool.query('UPDATE cart_items SET quantity = ? WHERE id = ?', [qty, itemId]);
  const cart = await getCart(sessionId);
  broadcastEvent('cart:changed', { sessionId });
  return cart;
}

async function removeItem(sessionId, itemId) {
  await getPool().query('DELETE FROM cart_items WHERE id = ? AND session_id = ?', [itemId, sessionId]);
  const cart = await getCart(sessionId);
  broadcastEvent('cart:changed', { sessionId });
  return cart;
}

async function applyCoupon(sessionId, rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  const allowed = new Set(['', 'FURAHA10', 'FURAHA20', 'GIFOY10', 'GIFOY20']);
  if (!allowed.has(clean)) {
    throw new Error('Invalid coupon. Use FURAHA10 (10% off) or FURAHA20 (20% off KSh 30,000+).');
  }
  await getPool().query(`
    INSERT INTO cart_sessions (session_id, coupon_code) VALUES (?, ?)
    ON DUPLICATE KEY UPDATE coupon_code = VALUES(coupon_code)
  `, [sessionId, code]);

  const cart = await getCart(sessionId);
  broadcastEvent('cart:changed', { sessionId });
  return cart;
}

module.exports = { getCart, addItem, updateItemQuantity, removeItem, applyCoupon };
