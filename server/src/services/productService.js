const { getPool } = require('../config/database');
const { hydrateProduct, parseListField, slugify } = require('../utils/format');
const { broadcastEvent } = require('../utils/sse');

async function listProducts(query = {}, includeInactiveAllowed = false) {
  const pool = getPool();
  const {
    category, brand, search, section, giftType, sourceType, vendorId,
    minPrice, maxPrice, inStock, onSale, minRating, size, color,
    sort = 'latest', page = '1', limit = '50'
  } = query;

  const where = [];
  const params = [];

  if (!includeInactiveAllowed) where.push('p.is_active = 1');

  if (giftType && giftType !== 'all') {
    where.push('LOWER(p.gift_type) = LOWER(?)');
    params.push(String(giftType).trim());
  }
  if (sourceType && sourceType !== 'all') {
    where.push('LOWER(p.source_type) = LOWER(?)');
    params.push(String(sourceType).trim());
  }
  if (vendorId && !Number.isNaN(Number(vendorId))) {
    where.push('p.vendor_id = ?');
    params.push(Number(vendorId));
  }
  if (category && category !== 'all') {
    const cats = String(category).split(',').map(s => s.trim()).filter(Boolean);
    if (cats.length) {
      where.push(`LOWER(p.category) IN (${cats.map(() => 'LOWER(?)').join(',')})`);
      params.push(...cats);
    }
  }
  if (brand && brand !== 'all') {
    const brands = String(brand).split(',').map(s => s.trim()).filter(Boolean);
    if (brands.length) {
      where.push(`LOWER(p.brand) IN (${brands.map(() => 'LOWER(?)').join(',')})`);
      params.push(...brands);
    }
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    where.push('(LOWER(p.title) LIKE ? OR LOWER(p.category) LIKE ? OR LOWER(p.brand) LIKE ? OR LOWER(p.sku) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(p.tags_json) LIKE ?)');
    params.push(q, q, q, q, q, q);
  }
  if (section && String(section).trim()) {
    where.push('LOWER(p.sections_json) LIKE ?');
    params.push(`%"${String(section).trim().toLowerCase()}"%`);
  }
  if (size && String(size).trim()) {
    where.push('LOWER(p.sizes_json) LIKE ?');
    params.push(`%"${String(size).trim().toLowerCase()}"%`);
  }
  if (color && String(color).trim()) {
    where.push('LOWER(p.colors_json) LIKE ?');
    params.push(`%"${String(color).trim().toLowerCase()}"%`);
  }
  if (minPrice !== undefined && minPrice !== '' && !Number.isNaN(Number(minPrice))) {
    where.push('p.price >= ?');
    params.push(Number(minPrice));
  }
  if (maxPrice !== undefined && maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
    where.push('p.price <= ?');
    params.push(Number(maxPrice));
  }
  if (inStock === '1' || inStock === 'true') where.push('p.stock > 0');
  if (onSale === '1' || onSale === 'true') where.push('(p.old_price IS NOT NULL AND p.old_price > p.price)');
  if (minRating !== undefined && minRating !== '' && !Number.isNaN(Number(minRating))) {
    where.push('p.rating >= ?');
    params.push(Number(minRating));
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const orderMap = {
    latest: 'p.id DESC',
    oldest: 'p.id ASC',
    price_asc: 'p.price ASC, p.id DESC',
    price_desc: 'p.price DESC, p.id DESC',
    rating: 'p.rating DESC, p.review_count DESC',
    popular: 'p.review_count DESC, p.id DESC'
  };
  const orderSql = orderMap[sort] || orderMap.latest;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const offset = (pageNum - 1) * limitNum;

  const [countRows] = await pool.query(`SELECT COUNT(*) AS cnt FROM products p ${whereSql}`, params);
  const total = countRows[0].cnt;

  const [rows] = await pool.query(
    `SELECT p.*, v.name AS vendor_name FROM products p LEFT JOIN vendors v ON v.id = p.vendor_id ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`,
    [...params, limitNum, offset]
  );

  const [catFacets] = await pool.query('SELECT category, COUNT(*) AS count FROM products WHERE is_active = 1 GROUP BY category ORDER BY category ASC');
  const [brandFacets] = await pool.query('SELECT brand, COUNT(*) AS count FROM products WHERE is_active = 1 GROUP BY brand ORDER BY brand ASC');
  const [sourceFacets] = await pool.query('SELECT source_type, COUNT(*) AS count FROM products WHERE is_active = 1 GROUP BY source_type');
  const [typeFacets] = await pool.query('SELECT gift_type, COUNT(*) AS count FROM products WHERE is_active = 1 GROUP BY gift_type');

  return {
    products: rows.map(hydrateProduct),
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.max(1, Math.ceil(total / limitNum)),
    facets: { categories: catFacets, brands: brandFacets, sources: sourceFacets, giftTypes: typeFacets }
  };
}

async function getProductDetail(idOrSlug) {
  const pool = getPool();
  const [rows] = /^\d+$/.test(idOrSlug)
    ? await pool.query('SELECT * FROM products WHERE id = ?', [Number(idOrSlug)])
    : await pool.query('SELECT * FROM products WHERE slug = ?', [idOrSlug]);

  if (!rows.length) return null;

  const product = hydrateProduct(rows[0]);
  const [relatedRows] = await pool.query(
    'SELECT * FROM products WHERE is_active = 1 AND id != ? AND category = ? ORDER BY id DESC LIMIT 4',
    [product.id, product.category]
  );
  const [reviews] = await pool.query('SELECT * FROM reviews WHERE product_id = ? ORDER BY id DESC', [product.id]);

  return { product, related: relatedRows.map(hydrateProduct), reviews };
}

async function addReview(productId, { name, email, subject, rating, comment }) {
  const pool = getPool();
  const [prodRows] = await pool.query('SELECT id FROM products WHERE id = ?', [productId]);
  if (!prodRows.length) return null;

  const stars = Math.min(5, Math.max(1, parseInt(rating, 10) || 5));
  await pool.query(
    'INSERT INTO reviews (product_id, author_name, author_email, subject, rating, comment) VALUES (?, ?, ?, ?, ?, ?)',
    [productId, String(name).trim(), String(email || '').trim(), String(subject || '').trim(), stars, String(comment).trim()]
  );

  const [statRows] = await pool.query('SELECT COUNT(*) AS cnt, AVG(rating) AS avg_rating FROM reviews WHERE product_id = ?', [productId]);
  const newAvg = Number(Number(statRows[0].avg_rating || stars).toFixed(1));
  const newCount = Number(statRows[0].cnt || 1);
  await pool.query('UPDATE products SET rating = ?, review_count = ? WHERE id = ?', [newAvg, newCount, productId]);

  const [reviews] = await pool.query('SELECT * FROM reviews WHERE product_id = ? ORDER BY id DESC', [productId]);
  broadcastEvent('reviews:changed', { productId });
  broadcastEvent('products:changed', { action: 'review', id: productId });
  return { reviews, rating: newAvg, review_count: newCount };
}

async function createProduct(body, files) {
  const pool = getPool();
  const title = String(body.title || '').trim();
  const category = String(body.category || 'Gifts Box').trim();
  const brand = String(body.brand || 'FurahaBox').trim();
  const price = Number(body.price);

  const oldPrice = body.old_price !== undefined && body.old_price !== '' && !Number.isNaN(Number(body.old_price))
    ? Number(body.old_price) : null;
  const stock = Math.max(0, parseInt(body.stock, 10) || 0);
  const rating = Math.min(5, Math.max(1, Number(body.rating) || 4.5));
  const reviewCount = Math.max(0, parseInt(body.review_count, 10) || 1);
  const sku = String(body.sku || `GF-${Date.now().toString().slice(-6)}`).trim().toUpperCase();
  const description = String(body.description || 'Curated premium gift packaged in our signature presentation box.').trim();

  const mainFile = files?.image?.[0];
  const galleryFiles = files?.gallery || [];

  const imageUrl = mainFile
    ? `/uploads/products/${mainFile.filename}`
    : (String(body.image_url || '').trim() || '/uploads/products/01.png');

  let gallery = [];
  if (mainFile) gallery.push(imageUrl);
  for (const gf of galleryFiles) gallery.push(`/uploads/products/${gf.filename}`);
  if (!gallery.length) gallery = [imageUrl];

  let badge = String(body.badge || '').trim().toLowerCase();
  let badgeLabel = String(body.badge_label || '').trim();
  if (stock === 0 && !badge) {
    badge = 'out';
    badgeLabel = 'Out Of Stock';
  } else if (badge === 'discount' && !badgeLabel && oldPrice && oldPrice > price) {
    badgeLabel = `${Math.round(((oldPrice - price) / oldPrice) * 100)}% Off`;
  } else if (badge && !badgeLabel) {
    badgeLabel = badge.charAt(0).toUpperCase() + badge.slice(1);
  }

  const sections = parseListField(body.sections, ['trending', 'popular']);
  const sizes = parseListField(body.sizes, ['Small', 'Medium', 'Large']);
  const colors = parseListField(body.colors, ['#F82BA9', '#8C52FF', '#160E4B']);
  const tags = parseListField(body.tags, ['Gifts', category]);
  const giftType = ['physical', 'virtual'].includes(String(body.gift_type || '').toLowerCase()) ? String(body.gift_type).toLowerCase() : 'physical';
  const sourceType = ['curated', 'admin', 'vendor'].includes(String(body.source_type || '').toLowerCase()) ? String(body.source_type).toLowerCase() : 'admin';
  const vendorId = body.vendor_id && !Number.isNaN(Number(body.vendor_id)) ? Number(body.vendor_id) : null;
  const uniqueSlug = `${slugify(title)}-${Date.now().toString(36)}`;

  const [result] = await pool.query(`
    INSERT INTO products (
      slug, title, sku, category, brand, price, old_price, badge, badge_label,
      rating, review_count, stock, description, image_url, gallery_json,
      sizes_json, colors_json, tags_json, sections_json, gift_type, source_type, vendor_id, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `, [
    uniqueSlug, title, sku, category, brand, price, oldPrice, badge, badgeLabel,
    rating, reviewCount, stock, description, imageUrl, JSON.stringify(gallery),
    JSON.stringify(sizes), JSON.stringify(colors), JSON.stringify(tags), JSON.stringify(sections),
    giftType, sourceType, vendorId
  ]);

  const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [result.insertId]);
  const created = hydrateProduct(rows[0]);
  broadcastEvent('products:changed', { action: 'create', id: created.id });
  return created;
}

async function updateProduct(id, body, files) {
  const pool = getPool();
  const [exRows] = await pool.query('SELECT * FROM products WHERE id = ?', [id]);
  if (!exRows.length) return null;
  const existing = exRows[0];

  const title = body.title !== undefined ? String(body.title).trim() : existing.title;
  const sku = body.sku !== undefined ? String(body.sku).trim().toUpperCase() : existing.sku;
  const category = body.category !== undefined ? String(body.category).trim() : existing.category;
  const brand = body.brand !== undefined ? String(body.brand).trim() : existing.brand;
  const price = body.price !== undefined && body.price !== '' ? Number(body.price) : Number(existing.price);
  const oldPrice = body.old_price === '' ? null : (body.old_price !== undefined ? Number(body.old_price) : existing.old_price);
  const stock = body.stock !== undefined && body.stock !== '' ? Math.max(0, parseInt(body.stock, 10) || 0) : existing.stock;
  const rating = body.rating !== undefined && body.rating !== '' ? Math.min(5, Math.max(1, Number(body.rating))) : Number(existing.rating);
  const description = body.description !== undefined ? String(body.description).trim() : existing.description;
  const badge = body.badge !== undefined ? String(body.badge).trim().toLowerCase() : existing.badge;

  let badgeLabel = body.badge_label !== undefined ? String(body.badge_label).trim() : existing.badge_label;
  if (badge === 'discount' && !badgeLabel && oldPrice && oldPrice > price) {
    badgeLabel = `${Math.round(((oldPrice - price) / oldPrice) * 100)}% Off`;
  } else if (badge && !badgeLabel) {
    badgeLabel = badge.charAt(0).toUpperCase() + badge.slice(1);
  } else if (!badge) {
    badgeLabel = '';
  }

  const mainFile = files?.image?.[0];
  const galleryFiles = files?.gallery || [];
  const imageUrl = mainFile
    ? `/uploads/products/${mainFile.filename}`
    : (body.image_url ? String(body.image_url).trim() : existing.image_url);

  let gallery = JSON.parse(existing.gallery_json || '[]');
  if (mainFile || galleryFiles.length) {
    gallery = [imageUrl, ...galleryFiles.map(f => `/uploads/products/${f.filename}`)];
  } else if (gallery.length && gallery[0] !== imageUrl) {
    gallery[0] = imageUrl;
  }

  const sections = body.sections !== undefined ? parseListField(body.sections) : JSON.parse(existing.sections_json || '[]');
  const tags = body.tags !== undefined ? parseListField(body.tags) : JSON.parse(existing.tags_json || '[]');
  const sizes = body.sizes !== undefined ? parseListField(body.sizes) : JSON.parse(existing.sizes_json || '[]');
  const colors = body.colors !== undefined ? parseListField(body.colors) : JSON.parse(existing.colors_json || '[]');
  const giftType = body.gift_type && ['physical', 'virtual'].includes(String(body.gift_type).toLowerCase()) ? String(body.gift_type).toLowerCase() : (existing.gift_type || 'physical');
  const sourceType = body.source_type && ['curated', 'admin', 'vendor'].includes(String(body.source_type).toLowerCase()) ? String(body.source_type).toLowerCase() : (existing.source_type || 'curated');
  const vendorId = body.vendor_id !== undefined ? (body.vendor_id === '' ? null : Number(body.vendor_id)) : existing.vendor_id;
  const isActive = body.is_active !== undefined ? (body.is_active === '0' || body.is_active === false ? 0 : 1) : existing.is_active;

  await pool.query(`
    UPDATE products SET
      title = ?, sku = ?, category = ?, brand = ?, price = ?, old_price = ?,
      badge = ?, badge_label = ?, rating = ?, stock = ?, description = ?,
      image_url = ?, gallery_json = ?, sizes_json = ?, colors_json = ?,
      tags_json = ?, sections_json = ?, gift_type = ?, source_type = ?, vendor_id = ?, is_active = ?
    WHERE id = ?
  `, [
    title, sku, category, brand, price, oldPrice,
    badge, badgeLabel, rating, stock, description,
    imageUrl, JSON.stringify(gallery), JSON.stringify(sizes), JSON.stringify(colors),
    JSON.stringify(tags), JSON.stringify(sections), giftType, sourceType, vendorId, isActive, id
  ]);

  const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [id]);
  const updated = hydrateProduct(rows[0]);
  broadcastEvent('products:changed', { action: 'update', id });
  broadcastEvent('cart:changed', {});
  return updated;
}

async function deleteProduct(id) {
  const pool = getPool();
  const [rows] = await pool.query('SELECT id FROM products WHERE id = ?', [id]);
  if (!rows.length) return false;
  await pool.query('DELETE FROM products WHERE id = ?', [id]);
  broadcastEvent('products:changed', { action: 'delete', id });
  broadcastEvent('cart:changed', {});
  broadcastEvent('wishlist:changed', {});
  return true;
}

module.exports = {
  listProducts,
  getProductDetail,
  addReview,
  createProduct,
  updateProduct,
  deleteProduct
};
