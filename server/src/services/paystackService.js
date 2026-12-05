const crypto = require('crypto');
const env = require('../config/env');
const { getPool } = require('../config/database');
const { createOrder, getOrderByNumber } = require('./orderService');
const { createVoucher } = require('./platformService');
const { broadcastEvent } = require('../utils/sse');

const PAYSTACK_BASE_URL = 'https://api.paystack.co';

function getPaystackConfig() {
  const publicKey = String(env.paystack?.publicKey || '').trim();
  const secretKey = String(env.paystack?.secretKey || '').trim();
  return {
    configured: Boolean(publicKey && secretKey),
    publicKey,
    currency: String(env.paystack?.currency || 'KES').toUpperCase(),
    channels: ['card', 'mobile_money']
  };
}

function requirePaystackKeys() {
  const publicKey = String(env.paystack?.publicKey || '').trim();
  const secretKey = String(env.paystack?.secretKey || '').trim();
  if (!publicKey || !secretKey) {
    const err = new Error('Paystack credentials (PAYSTACK_PUBLIC_KEY and PAYSTACK_SECRET_KEY) are not configured in server/.env.');
    err.statusCode = 503;
    throw err;
  }
  return {
    publicKey,
    secretKey,
    currency: String(env.paystack?.currency || 'KES').toUpperCase()
  };
}

async function paystackRequest(path, { method = 'GET', body = null, secretKey }) {
  const res = await fetch(`${PAYSTACK_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.status) {
    const err = new Error(payload.message || `Paystack API request failed (${res.status}).`);
    err.statusCode = res.status >= 400 && res.status < 500 ? 400 : 502;
    throw err;
  }
  return payload.data;
}

function generateReference(prefix = 'FBX') {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function initializeTransaction(sessionId, payload = {}) {
  const { publicKey, secretKey, currency } = requirePaystackKeys();
  const pool = getPool();
  const type = payload.type === 'voucher' ? 'voucher' : 'order';
  const reference = generateReference(type === 'voucher' ? 'FBXV' : 'FBX');

  let email = '';
  let amount = 0;
  let order = null;
  let voucher = null;
  const baseAppUrl = String(env.appUrl || 'https://app.furahabox.com').replace(/\/+$/, '');
  const defaultCallback = type === 'voucher'
    ? `${baseAppUrl}/virtual-gifts.html`
    : `${baseAppUrl}/shop-checkout-complete.html`;
  const callbackUrl = payload.callbackUrl ? String(payload.callbackUrl).trim() : defaultCallback;

  if (type === 'voucher') {
    const vInput = payload.voucher || payload;
    voucher = await createVoucher({
      ...vInput,
      status: 'pending_payment',
      payment_status: 'pending',
      payment_reference: reference
    });
    amount = Number(voucher.amount);
    email = String(payload.email || vInput.sender_email || voucher.recipient_email || '').trim();
    if (!email) {
      const err = new Error('A valid payer or recipient email address is required for Paystack.');
      err.statusCode = 400;
      throw err;
    }
  } else {
    if (!payload.customer?.name || !payload.customer?.email) {
      const err = new Error('Customer name and email are required.');
      err.statusCode = 400;
      throw err;
    }
    order = await createOrder(sessionId, {
      customer: payload.customer,
      shipping: payload.shipping,
      paymentMethod: 'Paystack',
      paymentStatus: 'pending',
      paymentReference: reference,
      clearCart: false,
      items: payload.items,
      couponCode: payload.couponCode,
      giftMode: payload.giftMode || 'standard',
      recipient: payload.recipient || null,
      directGift: Boolean(payload.directGift)
    });
    amount = Number(order.total);
    email = String(order.customer_email).trim();
  }

  const amountMinor = Math.round(amount * 100);
  if (amountMinor < 100) {
    const err = new Error('Paystack transaction amount must be at least 1.00 KES.');
    err.statusCode = 400;
    throw err;
  }

  let initData;
  try {
    initData = await paystackRequest('/transaction/initialize', {
      method: 'POST',
      secretKey,
      body: {
        email,
        amount: amountMinor,
        currency,
        reference,
        ...(callbackUrl ? { callback_url: callbackUrl } : {}),
        channels: ['card', 'mobile_money'],
        metadata: {
          type,
          session_id: sessionId,
          order_number: order ? order.order_number : undefined,
          voucher_code: voucher ? voucher.code : undefined
        }
      }
    });
  } catch (err) {
    if (order) {
      await pool.query("DELETE FROM orders WHERE order_number = ? AND payment_status = 'pending'", [order.order_number]);
    }
    if (voucher) {
      await pool.query("DELETE FROM virtual_vouchers WHERE code = ? AND payment_status = 'pending'", [voucher.code]);
    }
    throw err;
  }

  return {
    configured: true,
    type,
    reference,
    publicKey,
    email,
    amount,
    amountMinor,
    currency,
    authorizationUrl: initData.authorization_url,
    accessCode: initData.access_code,
    order,
    voucher
  };
}

async function finalizeVerifiedTransaction(reference, txData, sessionIdHint = null) {
  const cleanRef = String(reference || txData?.reference || '').trim();
  if (!cleanRef) {
    const err = new Error('Payment reference is required.');
    err.statusCode = 400;
    throw err;
  }
  if (!txData || txData.status !== 'success') {
    const err = new Error(`Paystack transaction ${cleanRef} is not successful (status: ${txData?.status || 'unknown'}).`);
    err.statusCode = 400;
    throw err;
  }

  const expectedCurrency = String(env.paystack?.currency || 'KES').toUpperCase();
  const actualCurrency = String(txData.currency || '').toUpperCase();
  if (actualCurrency && actualCurrency !== expectedCurrency) {
    const err = new Error(`Currency mismatch: expected ${expectedCurrency}, received ${actualCurrency}.`);
    err.statusCode = 400;
    throw err;
  }

  const pool = getPool();
  const [orderRows] = await pool.query('SELECT * FROM orders WHERE payment_reference = ? LIMIT 1', [cleanRef]);
  let orderRow = orderRows[0] || null;
  if (!orderRow && txData.metadata?.order_number) {
    const [byNum] = await pool.query('SELECT * FROM orders WHERE order_number = ? LIMIT 1', [txData.metadata.order_number]);
    orderRow = byNum[0] || null;
  }

  const [voucherRows] = await pool.query('SELECT * FROM virtual_vouchers WHERE payment_reference = ? LIMIT 1', [cleanRef]);
  let voucherRow = voucherRows[0] || null;
  if (!voucherRow && txData.metadata?.voucher_code) {
    const [byCode] = await pool.query('SELECT * FROM virtual_vouchers WHERE code = ? LIMIT 1', [txData.metadata.voucher_code]);
    voucherRow = byCode[0] || null;
  }

  if (!orderRow && !voucherRow) {
    const err = new Error(`No order or voucher found for payment reference ${cleanRef}.`);
    err.statusCode = 404;
    throw err;
  }

  const expectedMajor = Number(orderRow ? orderRow.total : voucherRow.amount);
  const expectedMinor = Math.round(expectedMajor * 100);
  const paidMinor = Number(txData.amount || 0);
  if (paidMinor < expectedMinor) {
    const err = new Error(`Paid amount (${(paidMinor / 100).toFixed(2)}) is less than expected (${expectedMajor.toFixed(2)}).`);
    err.statusCode = 400;
    throw err;
  }

  let updatedOrder = null;
  let updatedVoucher = null;

  if (orderRow) {
    if (orderRow.payment_status !== 'paid') {
      await pool.query(
        "UPDATE orders SET payment_status = 'paid', payment_reference = COALESCE(payment_reference, ?), paid_at = COALESCE(paid_at, NOW()), status = CASE WHEN status = 'Pending' THEN 'Processing' ELSE status END WHERE id = ?",
        [cleanRef, orderRow.id]
      );
      const cartSession = sessionIdHint || txData.metadata?.session_id || null;
      if (cartSession) {
        await pool.query('DELETE FROM cart_items WHERE session_id = ?', [cartSession]);
        await pool.query('DELETE FROM cart_sessions WHERE session_id = ?', [cartSession]);
        broadcastEvent('cart:changed', { sessionId: cartSession });
      }
      broadcastEvent('orders:changed', { orderNumber: orderRow.order_number, paymentStatus: 'paid' });
    }
    updatedOrder = await getOrderByNumber(orderRow.order_number);
  }

  if (voucherRow) {
    if (voucherRow.payment_status !== 'paid' || voucherRow.status === 'pending_payment') {
      await pool.query(
        "UPDATE virtual_vouchers SET payment_status = 'paid', payment_reference = COALESCE(payment_reference, ?), status = CASE WHEN status = 'pending_payment' THEN 'active' ELSE status END WHERE id = ?",
        [cleanRef, voucherRow.id]
      );
      broadcastEvent('vouchers:changed', { code: voucherRow.code, paymentStatus: 'paid' });
    }
    const [vFresh] = await pool.query('SELECT * FROM virtual_vouchers WHERE id = ?', [voucherRow.id]);
    updatedVoucher = vFresh[0] || null;
  }

  return {
    verified: true,
    reference: cleanRef,
    type: orderRow ? 'order' : 'voucher',
    order: updatedOrder,
    voucher: updatedVoucher,
    transaction: {
      status: txData.status,
      currency: actualCurrency || expectedCurrency,
      amount: Number((paidMinor / 100).toFixed(2)),
      channel: txData.channel || 'paystack',
      paid_at: txData.paid_at || new Date().toISOString()
    }
  };
}

async function verifyTransaction(reference, sessionIdHint = null) {
  const { secretKey } = requirePaystackKeys();
  const cleanRef = String(reference || '').trim();
  if (!cleanRef) {
    const err = new Error('Payment reference is required.');
    err.statusCode = 400;
    throw err;
  }
  const txData = await paystackRequest(`/transaction/verify/${encodeURIComponent(cleanRef)}`, {
    method: 'GET',
    secretKey
  });
  return finalizeVerifiedTransaction(cleanRef, txData, sessionIdHint);
}

async function handleWebhook(rawBody, signature) {
  const signingSecret = String(env.paystack?.webhookSecret || env.paystack?.secretKey || '').trim();
  if (!signingSecret) {
    const err = new Error('Paystack webhook signing secret is not configured in server/.env.');
    err.statusCode = 503;
    throw err;
  }
  if (!signature || !rawBody) {
    const err = new Error('Missing Paystack webhook signature.');
    err.statusCode = 401;
    throw err;
  }

  const expectedHex = crypto.createHmac('sha512', signingSecret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const receivedBuf = Buffer.from(String(signature).trim(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length || !crypto.timingSafeEqual(expectedBuf, receivedBuf)) {
    const err = new Error('Invalid Paystack webhook signature.');
    err.statusCode = 401;
    throw err;
  }

  const event = JSON.parse(rawBody.toString('utf8'));
  if (event?.event === 'charge.success' && event?.data?.reference) {
    const result = await finalizeVerifiedTransaction(
      event.data.reference,
      event.data,
      event.data.metadata?.session_id || null
    );
    return { received: true, processed: true, event: event.event, ...result };
  }

  return { received: true, processed: false, event: event?.event || 'ignored' };
}

module.exports = {
  getPaystackConfig,
  initializeTransaction,
  verifyTransaction,
  finalizeVerifiedTransaction,
  handleWebhook
};
