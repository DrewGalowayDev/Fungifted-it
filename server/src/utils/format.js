function slugify(text) {
  return String(text || 'gift-item')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'gift-item';
}

function safeParse(str, fallback) {
  if (Array.isArray(str) || (str && typeof str === 'object')) return str;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function parseListField(val, fallback = []) {
  if (Array.isArray(val)) return val.map(v => String(v).trim()).filter(Boolean);
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return fallback;
    if (trimmed.startsWith('[')) {
      try {
        const arr = JSON.parse(trimmed);
        if (Array.isArray(arr)) return arr.map(v => String(v).trim()).filter(Boolean);
      } catch {}
    }
    return trimmed.split(',').map(v => v.trim()).filter(Boolean);
  }
  return fallback;
}

function hydrateProduct(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    sku: row.sku,
    category: row.category,
    brand: row.brand,
    price: Number(row.price),
    old_price: row.old_price !== null && row.old_price !== undefined ? Number(row.old_price) : null,
    badge: row.badge || '',
    badge_label: row.badge_label || '',
    rating: Number(row.rating),
    review_count: Number(row.review_count),
    stock: Number(row.stock),
    description: row.description,
    image_url: row.image_url,
    gallery: safeParse(row.gallery_json, [row.image_url]),
    sizes: safeParse(row.sizes_json, []),
    colors: safeParse(row.colors_json, []),
    tags: safeParse(row.tags_json, []),
    sections: safeParse(row.sections_json, []),
    gift_type: row.gift_type || 'physical',
    source_type: row.source_type || 'curated',
    vendor_id: row.vendor_id || null,
    vendor_name: row.vendor_name || null,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

module.exports = { slugify, safeParse, parseListField, hydrateProduct };
