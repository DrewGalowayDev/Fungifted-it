const productService = require('../services/productService');
const { isAdminRequest } = require('../middleware/auth');

async function list(req, res) {
  const allowInactive = req.query.includeInactive === '1' && isAdminRequest(req);
  const result = await productService.listProducts(req.query, allowInactive);
  res.json(result);
}

async function getOne(req, res) {
  const detail = await productService.getProductDetail(req.params.idOrSlug);
  if (!detail) return res.status(404).json({ error: 'Product not found.' });
  res.json(detail);
}

async function create(req, res) {
  const title = String(req.body?.title || '').trim();
  const price = Number(req.body?.price);
  if (!title) return res.status(400).json({ error: 'Product title is required.' });
  if (Number.isNaN(price) || price < 0) return res.status(400).json({ error: 'Valid price is required.' });

  const product = await productService.createProduct(req.body, req.files);
  res.status(201).json({ product });
}

async function update(req, res) {
  const product = await productService.updateProduct(Number(req.params.id), req.body || {}, req.files);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  res.json({ product });
}

async function remove(req, res) {
  const id = Number(req.params.id);
  const deleted = await productService.deleteProduct(id);
  if (!deleted) return res.status(404).json({ error: 'Product not found.' });
  res.json({ deleted: true, id });
}

async function addReview(req, res) {
  const { name, comment } = req.body || {};
  if (!name || !comment) return res.status(400).json({ error: 'Name and review comment are required.' });
  const result = await productService.addReview(Number(req.params.id), req.body);
  if (!result) return res.status(404).json({ error: 'Product not found.' });
  res.status(201).json(result);
}

module.exports = { list, getOne, create, update, remove, addReview };
