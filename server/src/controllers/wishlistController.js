const wishlistService = require('../services/wishlistService');
const { getOrCreateSessionId } = require('../utils/session');

async function getWishlist(req, res) {
  const sid = getOrCreateSessionId(req, res);
  res.json(await wishlistService.getWishlist(sid));
}

async function toggle(req, res) {
  const sid = getOrCreateSessionId(req, res);
  const payload = await wishlistService.toggleWishlist(sid, Number(req.body?.productId));
  res.json(payload);
}

async function remove(req, res) {
  const sid = getOrCreateSessionId(req, res);
  const payload = await wishlistService.removeWishlistItem(sid, Number(req.params.productId));
  res.json(payload);
}

module.exports = { getWishlist, toggle, remove };
