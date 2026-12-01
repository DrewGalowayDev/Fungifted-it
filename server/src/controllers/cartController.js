const cartService = require('../services/cartService');
const { getOrCreateSessionId } = require('../utils/session');

async function getCart(req, res) {
  const sid = getOrCreateSessionId(req, res);
  res.json(await cartService.getCart(sid));
}

async function addItem(req, res) {
  const sid = getOrCreateSessionId(req, res);
  const cart = await cartService.addItem(sid, req.body || {});
  res.status(201).json(cart);
}

async function updateQuantity(req, res) {
  const sid = getOrCreateSessionId(req, res);
  const cart = await cartService.updateItemQuantity(sid, Number(req.params.itemId), req.body?.quantity);
  res.json(cart);
}

async function removeItem(req, res) {
  const sid = getOrCreateSessionId(req, res);
  const cart = await cartService.removeItem(sid, Number(req.params.itemId));
  res.json(cart);
}

async function applyCoupon(req, res) {
  const sid = getOrCreateSessionId(req, res);
  const cart = await cartService.applyCoupon(sid, req.body?.code);
  res.json(cart);
}

module.exports = { getCart, addItem, updateQuantity, removeItem, applyCoupon };
