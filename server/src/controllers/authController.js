const authService = require('../services/authService');
const { verifyToken } = require('../middleware/auth');
const { parseCookies, getOrCreateSessionId } = require('../utils/session');

function extractCustomer(req) {
  const auth = req.headers.authorization || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  const cookieTok = parseCookies(req).fungift_user_token || null;
  const data = verifyToken(bearer || cookieTok);
  if (!data || data.role !== 'customer') return null;
  return data;
}

function setCustomerCookie(res, token) {
  res.setHeader('Set-Cookie', `fungift_user_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=1209600`);
}

function setAdminCookie(res, token) {
  res.setHeader('Set-Cookie', `gifoy_admin_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`);
}

async function register(req, res) {
  const { role, user, token } = await authService.registerUser(req.body || {});
  setCustomerCookie(res, token);
  res.status(201).json({ role, user, token });
}

async function login(req, res) {
  const result = await authService.loginUser(req.body || {});
  if (result.role === 'admin') {
    setAdminCookie(res, result.token);
    return res.json(result);
  }
  setCustomerCookie(res, result.token);
  res.json(result);
}

function logout(_req, res) {
  res.setHeader('Set-Cookie', [
    'fungift_user_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
    'gifoy_admin_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'
  ]);
  res.json({ ok: true });
}

async function me(req, res) {
  const customer = extractCustomer(req);
  if (!customer) return res.status(401).json({ error: 'Not signed in.' });
  const user = await authService.getUserProfile(customer.sub);
  if (!user) return res.status(401).json({ error: 'Account no longer exists.' });
  res.json({ user });
}

async function updateProfile(req, res) {
  const customer = extractCustomer(req);
  if (!customer) return res.status(401).json({ error: 'Please sign in first.' });
  const { user, token } = await authService.updateUserProfile(customer.sub, req.body || {});
  setCustomerCookie(res, token);
  res.json({ user, token });
}

async function changePassword(req, res) {
  const customer = extractCustomer(req);
  if (!customer) return res.status(401).json({ error: 'Please sign in first.' });
  const result = await authService.changeUserPassword(customer.sub, req.body || {});
  res.json(result);
}

async function dashboard(req, res) {
  const customer = extractCustomer(req);
  if (!customer) return res.status(401).json({ error: 'Please sign in to view your dashboard.' });
  const sid = getOrCreateSessionId(req, res);
  const data = await authService.getUserDashboard(customer.sub, sid);
  if (!data) return res.status(401).json({ error: 'Account not found.' });
  res.json(data);
}

async function orders(req, res) {
  const customer = extractCustomer(req);
  if (!customer) return res.status(401).json({ error: 'Please sign in to view your orders.' });
  const list = await authService.getUserOrders(customer.email);
  res.json({ orders: list });
}

async function orderDetail(req, res) {
  const customer = extractCustomer(req);
  if (!customer) return res.status(401).json({ error: 'Please sign in to view order details.' });
  const order = await authService.getUserOrderDetail(customer.email, req.params.orderNumber);
  if (!order) return res.status(404).json({ error: 'Order not found for your account.' });
  res.json({ order });
}

module.exports = { register, login, logout, me, updateProfile, changePassword, dashboard, orders, orderDetail };
