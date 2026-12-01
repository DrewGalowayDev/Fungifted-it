const orderService = require('../services/orderService');
const { getOrCreateSessionId } = require('../utils/session');

async function create(req, res) {
  const sid = getOrCreateSessionId(req, res);
  const { customer } = req.body || {};
  if (!customer?.name || !customer?.email) {
    return res.status(400).json({ error: 'Customer name and email are required.' });
  }
  const order = await orderService.createOrder(sid, req.body);
  res.status(201).json({ order });
}

async function getByNumber(req, res) {
  const order = await orderService.getOrderByNumber(req.params.orderNumber);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  res.json({ order });
}

module.exports = { create, getByNumber };
