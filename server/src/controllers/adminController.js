const env = require('../config/env');
const { signToken } = require('../middleware/auth');
const adminService = require('../services/adminService');
const orderService = require('../services/orderService');

function login(req, res) {
  const { username, password } = req.body || {};
  if (username !== env.admin.username || password !== env.admin.password) {
    return res.status(401).json({ error: 'Invalid admin username or password.' });
  }
  const token = signToken({
    sub: env.admin.username,
    role: 'admin',
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000
  });
  res.setHeader('Set-Cookie', `gifoy_admin_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`);
  res.json({ token, username: env.admin.username });
}

function logout(_req, res) {
  res.setHeader('Set-Cookie', 'gifoy_admin_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
}

function me(req, res) {
  res.json({ authenticated: true, username: req.admin.sub });
}

async function dashboard(_req, res) {
  const stats = await adminService.getDashboardStats();
  res.json({ stats });
}

async function orders(_req, res) {
  const list = await orderService.listOrders();
  res.json({ orders: list });
}

async function updateOrderStatus(req, res) {
  const result = await orderService.updateOrderStatus(Number(req.params.id), String(req.body?.status || ''));
  res.json(result);
}

async function messages(_req, res) {
  const data = await adminService.getInbox();
  res.json(data);
}

module.exports = { login, logout, me, dashboard, orders, updateOrderStatus, messages };
