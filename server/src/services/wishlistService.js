const { getPool } = require('../config/database');
const { hydrateProduct } = require('../utils/format');
const { broadcastEvent } = require('../utils/sse');

async function getWishlist(sessionId) {
  const [rows] = await getPool().query(`
    SELECT p.* FROM wishlist_items w
    JOIN products p ON p.id = w.product_id
    WHERE w.session_id = ? AND p.is_active = 1
    ORDER BY w.id DESC
  `, [sessionId]);
  return { sessionId, items: rows.map(hydrateProduct), count: rows.length };
}

async function toggleWishlist(sessionId, productId) {
  const pool = getPool();
  const [prodRows] = await pool.query('SELECT id, title FROM products WHERE id = ? AND is_active = 1', [productId]);
  if (!prodRows.length) {
    const err = new Error('Product not found.');
    err.statusCode = 404;
    throw err;
  }

  const [existing] = await pool.query('SELECT id FROM wishlist_items WHERE session_id = ? AND product_id = ?', [sessionId, productId]);
  let added = false;
  if (existing.length) {
    await pool.query('DELETE FROM wishlist_items WHERE id = ?', [existing[0].id]);
  } else {
    await pool.query('INSERT INTO wishlist_items (session_id, product_id) VALUES (?, ?)', [sessionId, productId]);
    added = true;
  }

  const payload = await getWishlist(sessionId);
  broadcastEvent('wishlist:changed', { sessionId });
  return { ...payload, added, title: prodRows[0].title };
}

async function removeWishlistItem(sessionId, productId) {
  await getPool().query('DELETE FROM wishlist_items WHERE session_id = ? AND product_id = ?', [sessionId, productId]);
  const payload = await getWishlist(sessionId);
  broadcastEvent('wishlist:changed', { sessionId });
  return payload;
}

module.exports = { getWishlist, toggleWishlist, removeWishlistItem };
