const { getPool } = require('../config/database');
const { getCart } = require('./cartService');
const { broadcastEvent } = require('../utils/sse');

async function createOrder(sessionId, { customer, shipping, paymentMethod, paymentStatus = null, paymentReference = null, clearCart = true, items: postedItems, couponCode, giftMode = 'standard', recipient = null, directGift = false }) {
  const pool = getPool();
  const usePosted = Boolean(directGift) && Array.isArray(postedItems) && postedItems.length > 0;
  const dbCart = usePosted ? { items: [], coupon: '' } : await getCart(sessionId);
  const sourceItems = usePosted ? postedItems : (dbCart.items.length ? dbCart.items : (Array.isArray(postedItems) ? postedItems : []));
  if (!sourceItems.length) {
    throw new Error('Your cart is empty.');
  }

  let subtotal = 0;
  const resolvedItems = [];
  for (const item of sourceItems) {
    const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
    const [prodRows] = await pool.query('SELECT * FROM products WHERE id = ?', [Number(item.id)]);
    const prod = prodRows[0];
    const unitPrice = prod ? Number(prod.price) : Number(item.price || 0);
    const title = prod ? prod.title : String(item.title || 'Gift Item');
    const imageUrl = prod ? prod.image_url : String(item.image_url || '/uploads/products/01.png');
    subtotal += unitPrice * qty;
    resolvedItems.push({
      id: prod ? prod.id : item.id,
      title,
      price: unitPrice,
      quantity: qty,
      image_url: imageUrl,
      size: item.size || 'Standard',
      color: item.color || 'Default'
    });

    if (prod) {
      const nextStock = Math.max(0, Number(prod.stock) - qty);
      if (nextStock === 0) {
        await pool.query("UPDATE products SET stock = 0, badge = 'out', badge_label = 'Out Of Stock' WHERE id = ?", [prod.id]);
      } else {
        await pool.query('UPDATE products SET stock = ? WHERE id = ?', [nextStock, prod.id]);
      }
    }
  }

  const activeCoupon = String(couponCode || dbCart.coupon || '').trim().toUpperCase();
  let discount = 0;
  if (activeCoupon === 'FURAHA10' || activeCoupon === 'GIFOY10') discount = Number((subtotal * 0.1).toFixed(2));
  else if ((activeCoupon === 'FURAHA20' || activeCoupon === 'GIFOY20') && subtotal >= 30000) discount = Number((subtotal * 0.2).toFixed(2));

  const shippingFee = 0;
  const tax = Number(((subtotal - discount) * 0.05).toFixed(2));
  const total = Number(Math.max(0, subtotal - discount + shippingFee + tax).toFixed(2));
  const orderNumber = `GF${Date.now().toString(36).toUpperCase()}`;

  const resolvedPaymentStatus = paymentStatus || (String(paymentMethod || '').toLowerCase().includes('cash') ? 'unpaid' : 'pending');

  await pool.query(`
    INSERT INTO orders (
      order_number, customer_name, customer_email, customer_phone,
      shipping_json, payment_method, payment_status, payment_reference, items_json,
      subtotal, discount, shipping_fee, tax, total, gift_mode, recipient_json, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
  `, [
    orderNumber,
    String(customer.name).trim(),
    String(customer.email).trim(),
    String(customer.phone || '').trim(),
    JSON.stringify(shipping || {}),
    String(paymentMethod || 'Paystack'),
    resolvedPaymentStatus,
    paymentReference ? String(paymentReference).trim() : null,
    JSON.stringify(resolvedItems),
    subtotal, discount, shippingFee, tax, total,
    String(giftMode || 'standard'),
    JSON.stringify(recipient || {})
  ]);

  const shouldClearCart = !usePosted && clearCart !== false;
  if (shouldClearCart) {
    await pool.query('DELETE FROM cart_items WHERE session_id = ?', [sessionId]);
    await pool.query('DELETE FROM cart_sessions WHERE session_id = ?', [sessionId]);
  }

  broadcastEvent('orders:changed', { orderNumber });
  broadcastEvent('products:changed', { action: 'stock' });
  if (shouldClearCart) broadcastEvent('cart:changed', { sessionId });

  return {
    order_number: orderNumber,
    customer_name: customer.name,
    customer_email: customer.email,
    shipping: shipping || {},
    payment_method: String(paymentMethod || 'Paystack'),
    payment_status: resolvedPaymentStatus,
    payment_reference: paymentReference ? String(paymentReference).trim() : null,
    paid_at: null,
    items: resolvedItems,
    subtotal,
    discount,
    shipping_fee: shippingFee,
    tax,
    total,
    status: 'Pending'
  };
}

async function getOrderByNumber(orderNumber) {
  const [rows] = await getPool().query('SELECT * FROM orders WHERE order_number = ?', [orderNumber]);
  if (!rows.length) return null;
  const row = rows[0];
  return {
    ...row,
    shipping: JSON.parse(row.shipping_json || '{}'),
    items: JSON.parse(row.items_json || '[]'),
    recipient: JSON.parse(row.recipient_json || '{}')
  };
}

async function listOrders() {
  const [rows] = await getPool().query('SELECT * FROM orders ORDER BY id DESC LIMIT 100');
  return rows.map(r => ({
    ...r,
    shipping: JSON.parse(r.shipping_json || '{}'),
    items: JSON.parse(r.items_json || '[]'),
    recipient: JSON.parse(r.recipient_json || '{}')
  }));
}

async function updateOrderStatus(id, status) {
  const allowed = new Set(['Pending', 'Sorting', 'Out for Delivery', 'Processing', 'Shipped', 'Delivered', 'Cancelled']);
  if (!allowed.has(status)) {
    throw new Error('Invalid status.');
  }
  const pool = getPool();
  await pool.query('UPDATE orders SET status = ? WHERE id = ?', [status, id]);
  const [rows] = await pool.query('SELECT order_number FROM orders WHERE id = ?', [id]);
  broadcastEvent('orders:changed', { orderNumber: rows[0]?.order_number, status });
  return { updated: true, status };
}

module.exports = { createOrder, getOrderByNumber, listOrders, updateOrderStatus };
