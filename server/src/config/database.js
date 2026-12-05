const mysql = require('mysql2/promise');
const env = require('./env');
const { slugify } = require('../utils/format');

let pool = null;

async function initDatabase() {
  const baseConfig = {
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    allowPublicKeyRetrieval: env.db.allowPublicKeyRetrieval,
    ...(env.db.ssl ? { ssl: { rejectUnauthorized: false } } : {})
  };

  pool = mysql.createPool({
    ...baseConfig,
    database: env.db.database,
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_POOL_LIMIT) || 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000
  });

  console.log(`[db] Connecting pool to ${env.db.host}:${env.db.port}/${env.db.database} (ssl=${env.db.ssl})`);

  try {
    await pool.query('SELECT 1');
    console.log('[db] Initial connection test OK');
  } catch (err) {
    console.warn(`[db] Initial query failed (${err.code || err.message})`);
    if (err.code !== 'ER_BAD_DB_ERROR') throw err;
    console.log(`[db] Attempting CREATE DATABASE IF NOT EXISTS ${env.db.database}`);
    await pool.end().catch(() => { });
    const bootstrapConn = await mysql.createConnection(baseConfig);
    await bootstrapConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${env.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await bootstrapConn.end();

    pool = mysql.createPool({
      ...baseConfig,
      database: env.db.database,
      waitForConnections: true,
      connectionLimit: Number(process.env.DB_POOL_LIMIT) || 10,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000
    });
    await pool.query('SELECT 1');
    console.log('[db] Bootstrap database created and pool connected');
  }

  await createTables();
  await ensureColumnMigrations();
  await seedVendorsIfEmpty();
  await seedProductsIfEmpty();
  await seedVirtualProductsIfMissing();
  await pool.query(
    "UPDATE products SET price = price * 100, old_price = CASE WHEN old_price IS NOT NULL THEN old_price * 100 ELSE NULL END WHERE sku LIKE 'GF-10%' AND price < 500"
  );
  await seedReviewsIfEmpty();
  await seedVouchersIfEmpty();
  await seedCorporateIfEmpty();
  const [[counts]] = await pool.query(
    'SELECT (SELECT COUNT(*) FROM products) AS products, (SELECT COUNT(*) FROM vendors) AS vendors, (SELECT COUNT(*) FROM virtual_vouchers) AS vouchers, (SELECT COUNT(*) FROM orders) AS orders'
  );
  console.log('[db] Schema & seed ready:', JSON.stringify(counts));
  return pool;
}

async function ensureColumnMigrations() {
  const migrations = [
    ['products', 'gift_type', "VARCHAR(30) NOT NULL DEFAULT 'physical'"],
    ['products', 'source_type', "VARCHAR(30) NOT NULL DEFAULT 'curated'"],
    ['products', 'vendor_id', 'INT NULL'],
    ['orders', 'gift_mode', "VARCHAR(40) NOT NULL DEFAULT 'standard'"],
    ['orders', 'recipient_json', 'TEXT NULL']
  ];
  for (const [table, col, def] of migrations) {
    const [exists] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [env.db.database, table, col]
    );
    if (exists[0].cnt === 0) {
      await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${col}\` ${def}`);
    }
  }
}

async function createTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id INT AUTO_INCREMENT PRIMARY KEY,
      slug VARCHAR(255) NOT NULL UNIQUE,
      title VARCHAR(255) NOT NULL,
      sku VARCHAR(100) NOT NULL,
      category VARCHAR(120) NOT NULL,
      brand VARCHAR(120) NOT NULL DEFAULT 'FunGift',
      price DECIMAL(10, 2) NOT NULL,
      old_price DECIMAL(10, 2) NULL,
      badge VARCHAR(40) NOT NULL DEFAULT '',
      badge_label VARCHAR(80) NOT NULL DEFAULT '',
      rating DECIMAL(3, 1) NOT NULL DEFAULT 4.5,
      review_count INT NOT NULL DEFAULT 4,
      stock INT NOT NULL DEFAULT 20,
      description TEXT NOT NULL,
      image_url VARCHAR(500) NOT NULL,
      gallery_json TEXT NOT NULL,
      sizes_json TEXT NOT NULL,
      colors_json TEXT NOT NULL,
      tags_json TEXT NOT NULL,
      sections_json TEXT NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      order_number VARCHAR(64) NOT NULL UNIQUE,
      customer_name VARCHAR(200) NOT NULL,
      customer_email VARCHAR(200) NOT NULL,
      customer_phone VARCHAR(80) NOT NULL DEFAULT '',
      shipping_json TEXT NOT NULL,
      payment_method VARCHAR(80) NOT NULL DEFAULT 'Card',
      items_json LONGTEXT NOT NULL,
      subtotal DECIMAL(10, 2) NOT NULL,
      discount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
      shipping_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
      tax DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
      total DECIMAL(10, 2) NOT NULL,
      status VARCHAR(40) NOT NULL DEFAULT 'Pending',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS subscribers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(255) NOT NULL UNIQUE,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS messages (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(200) NOT NULL,
      email VARCHAR(200) NOT NULL,
      subject VARCHAR(255) NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cart_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      session_id VARCHAR(120) NOT NULL,
      product_id INT NOT NULL,
      quantity INT NOT NULL DEFAULT 1,
      size VARCHAR(60) NOT NULL DEFAULT 'Standard',
      color VARCHAR(60) NOT NULL DEFAULT 'Default',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_cart_session (session_id),
      CONSTRAINT fk_cart_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cart_sessions (
      session_id VARCHAR(120) PRIMARY KEY,
      coupon_code VARCHAR(40) NOT NULL DEFAULT '',
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS wishlist_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      session_id VARCHAR(120) NOT NULL,
      product_id INT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_wish_session_prod (session_id, product_id),
      CONSTRAINT fk_wish_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS reviews (
      id INT AUTO_INCREMENT PRIMARY KEY,
      product_id INT NOT NULL,
      author_name VARCHAR(200) NOT NULL,
      author_email VARCHAR(200) NOT NULL DEFAULT '',
      subject VARCHAR(255) NOT NULL DEFAULT '',
      rating INT NOT NULL DEFAULT 5,
      comment TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_review_product (product_id),
      CONSTRAINT fk_review_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS vendors (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(180) NOT NULL,
      slug VARCHAR(200) NOT NULL UNIQUE,
      category VARCHAR(120) NOT NULL DEFAULT 'Retail Partner',
      contact_email VARCHAR(200) NOT NULL DEFAULT '',
      phone VARCHAR(80) NOT NULL DEFAULT '',
      location VARCHAR(180) NOT NULL DEFAULT 'Nairobi, Kenya',
      store_type VARCHAR(40) NOT NULL DEFAULT 'both',
      status VARCHAR(30) NOT NULL DEFAULT 'approved',
      commission_rate DECIMAL(5, 2) NOT NULL DEFAULT 10.00,
      description TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS virtual_vouchers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(40) NOT NULL UNIQUE,
      title VARCHAR(200) NOT NULL,
      amount DECIMAL(10, 2) NOT NULL,
      recipient_name VARCHAR(180) NOT NULL,
      recipient_email VARCHAR(200) NOT NULL,
      sender_name VARCHAR(180) NOT NULL,
      message TEXT NOT NULL,
      partner_store VARCHAR(180) NOT NULL DEFAULT 'Any Listed Partner Store',
      status VARCHAR(30) NOT NULL DEFAULT 'active',
      redeemed_store VARCHAR(180) NULL,
      redeemed_at DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS corporate_requests (
      id INT AUTO_INCREMENT PRIMARY KEY,
      company_name VARCHAR(200) NOT NULL,
      contact_person VARCHAR(180) NOT NULL,
      email VARCHAR(200) NOT NULL,
      phone VARCHAR(80) NOT NULL DEFAULT '',
      gift_side VARCHAR(40) NOT NULL DEFAULT 'both',
      recipient_count INT NOT NULL DEFAULT 25,
      budget_ksh DECIMAL(12, 2) NOT NULL DEFAULT 50000.00,
      notes TEXT NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'new',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(180) NOT NULL,
      email VARCHAR(200) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      phone VARCHAR(80) NOT NULL DEFAULT '',
      address VARCHAR(255) NOT NULL DEFAULT '',
      city VARCHAR(100) NOT NULL DEFAULT 'Nairobi',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const [uCols] = await pool.query('SHOW COLUMNS FROM users');
  const existingCols = new Set(uCols.map(c => c.Field));
  if (!existingCols.has('address')) {
    await pool.query("ALTER TABLE users ADD COLUMN address VARCHAR(255) NOT NULL DEFAULT '' AFTER phone");
  }
  if (!existingCols.has('city')) {
    await pool.query("ALTER TABLE users ADD COLUMN city VARCHAR(100) NOT NULL DEFAULT 'Nairobi' AFTER address");
  }

  const [vCols] = await pool.query('SHOW COLUMNS FROM virtual_vouchers');
  const existingVoucherCols = new Set(vCols.map(c => c.Field));
  if (!existingVoucherCols.has('recipient_phone')) {
    await pool.query("ALTER TABLE virtual_vouchers ADD COLUMN recipient_phone VARCHAR(80) NOT NULL DEFAULT '' AFTER recipient_email");
  }
  if (!existingVoucherCols.has('occasion')) {
    await pool.query("ALTER TABLE virtual_vouchers ADD COLUMN occasion VARCHAR(120) NOT NULL DEFAULT 'Gift' AFTER sender_name");
  }
  if (!existingVoucherCols.has('payment_status')) {
    await pool.query("ALTER TABLE virtual_vouchers ADD COLUMN payment_status VARCHAR(40) NOT NULL DEFAULT 'paid' AFTER status");
  }
  if (!existingVoucherCols.has('payment_reference')) {
    await pool.query("ALTER TABLE virtual_vouchers ADD COLUMN payment_reference VARCHAR(120) NULL DEFAULT NULL AFTER payment_status");
  }

  const [oCols] = await pool.query('SHOW COLUMNS FROM orders');
  const existingOrderCols = new Set(oCols.map(c => c.Field));
  if (!existingOrderCols.has('payment_status')) {
    await pool.query("ALTER TABLE orders ADD COLUMN payment_status VARCHAR(40) NOT NULL DEFAULT 'unpaid' AFTER payment_method");
  }
  if (!existingOrderCols.has('payment_reference')) {
    await pool.query("ALTER TABLE orders ADD COLUMN payment_reference VARCHAR(120) NULL DEFAULT NULL AFTER payment_status");
  }
  if (!existingOrderCols.has('paid_at')) {
    await pool.query('ALTER TABLE orders ADD COLUMN paid_at TIMESTAMP NULL DEFAULT NULL AFTER payment_reference');
  }
}

async function seedProductsIfEmpty() {
  const [rows] = await pool.query('SELECT COUNT(*) AS cnt FROM products');
  if (rows[0].cnt > 0) return;

  const seeds = [
    { title: 'Rose Gold Watch & Bracelet Gift Set', sku: 'GF-1001', category: 'Jewelry & Accessories', brand: 'Novak', price: 25000, old_price: null, badge: 'new', badge_label: 'New', rating: 4.5, review_count: 18, stock: 24, description: 'Curated rose gold timepiece paired with three matching crystal & link bracelets inside a velvet-lined presentation box.', image_url: '/uploads/products/01.png', gallery: ['/uploads/products/01.png', '/uploads/products/02.png', '/uploads/products/03.png'], sections: ['trending', 'popular', 'deal'], tags: ['Watch', 'Jewelry', 'Luxury', 'Gifts'] },
    { title: 'Gilded Panther Cuff Bracelet', sku: 'GF-1002', category: 'Jewelry & Accessories', brand: 'Tovola', price: 25000, old_price: null, badge: 'hot', badge_label: 'Hot', rating: 4.8, review_count: 27, stock: 15, description: 'Sculpted gold-tone statement cuff accented with pavé crystals and emerald-cut eyes for milestone gifting.', image_url: '/uploads/products/02.png', gallery: ['/uploads/products/02.png', '/uploads/products/03.png'], sections: ['trending', 'popular', 'deal'], tags: ['Bracelet', 'Gold', 'Jewelry'] },
    { title: 'Crimson Crystal Drop Necklace', sku: 'GF-1003', category: 'Jewelry & Accessories', brand: 'Casterly', price: 25000, old_price: null, badge: 'out', badge_label: 'Out Of Stock', rating: 4.7, review_count: 14, stock: 0, description: 'Faceted ruby-toned crystal necklace finished with rhodium-plated filigree links in a signature satin gift box.', image_url: '/uploads/products/03.png', gallery: ['/uploads/products/03.png', '/uploads/products/01.png'], sections: ['trending', 'deal'], tags: ['Necklace', 'Evening', 'Gifts'] },
    { title: 'Bohemian Leather Wrap Watch', sku: 'GF-1004', category: 'Occasion Gifts', brand: 'Sundoy', price: 19000, old_price: 25000, badge: 'discount', badge_label: '24% Off', rating: 4.9, review_count: 32, stock: 19, description: 'Hand-braided cognac leather wrap strap timepiece with turquoise charm drops and brass dial.', image_url: '/uploads/products/04.png', gallery: ['/uploads/products/04.png', '/uploads/products/05.png'], sections: ['trending', 'popular', 'deal'], tags: ['Watch', 'Leather', 'Boho'] },
    { title: 'Carved Keepsake Pearl Box', sku: 'GF-1005', category: 'Gifts Box', brand: 'Sahoo Gifts', price: 22000, old_price: null, badge: 'new', badge_label: 'New', rating: 4.6, review_count: 11, stock: 30, description: 'Handcrafted wooden keepsake chest paired with a freshwater pearl strand for anniversaries and weddings.', image_url: '/uploads/products/05.png', gallery: ['/uploads/products/05.png', '/uploads/products/06.png'], sections: ['trending', 'popular', 'deal'], tags: ['Keepsake', 'Pearl', 'Gifts Box'] },
    { title: 'Midnight Velvet Ring & Pendant Trio', sku: 'GF-1006', category: 'Gifts Box', brand: 'Mainden Gifts', price: 19000, old_price: 25000, badge: 'discount', badge_label: '24% Off', rating: 4.8, review_count: 21, stock: 12, description: 'Deep navy velvet gift coffret featuring matched solitaire ring boxes and satin ribbon presentation.', image_url: '/uploads/products/06.png', gallery: ['/uploads/products/06.png', '/uploads/products/07.png'], sections: ['trending', 'popular', 'deal'], tags: ['Ring Box', 'Velvet', 'Gifts Box'] },
    { title: 'Executive Valet Jewelry Organizer', sku: 'GF-1007', category: 'Home & Living', brand: 'Tovola', price: 14500, old_price: 18000, badge: 'hot', badge_label: 'Hot', rating: 4.7, review_count: 19, stock: 22, description: 'Multi-compartment faux-leather valet tray and watch organizer lined with soft sueded microfiber.', image_url: '/uploads/products/07.png', gallery: ['/uploads/products/07.png', '/uploads/products/14.png'], sections: ['popular'], tags: ['Organizer', 'Home', 'Valet'] },
    { title: 'Sapphire Halo Ring Gift Box', sku: 'GF-1008', category: 'Jewelry & Accessories', brand: 'Casterly', price: 32000, old_price: 39000, badge: 'new', badge_label: 'New', rating: 4.9, review_count: 9, stock: 10, description: 'Brilliant-cut royal blue sapphire center stone surrounded by micro-pavé sterling silver accents.', image_url: '/uploads/products/08.png', gallery: ['/uploads/products/08.png', '/uploads/products/09.png'], sections: ['popular'], tags: ['Ring', 'Sapphire', 'Anniversary'] },
    { title: 'Artisan Scented Candle & Box Set', sku: 'GF-1009', category: 'Home & Living', brand: 'Sundoy', price: 8500, old_price: 11000, badge: 'discount', badge_label: '23% Off', rating: 4.6, review_count: 25, stock: 40, description: 'Soy wax botanical candle trio nestled in a keepsake floral ribbon gift box with brass snuffer.', image_url: '/uploads/products/09.png', gallery: ['/uploads/products/09.png', '/uploads/products/10.png'], sections: ['popular'], tags: ['Candle', 'Home & Living', 'Relaxation'] },
    { title: 'Classic Chronograph Gift Box', sku: 'GF-1010', category: 'Personalised Gifts', brand: 'Novak', price: 27500, old_price: null, badge: 'hot', badge_label: 'Hot', rating: 4.8, review_count: 16, stock: 14, description: 'Engravable stainless steel chronograph watch packaged with matching cufflinks and leather travel pouch.', image_url: '/uploads/products/10.png', gallery: ['/uploads/products/10.png', '/uploads/products/11.png'], sections: ['popular'], tags: ['Personalised', 'Watch', 'Mens Gift'] },
    { title: 'Silk Garment Steamer Care Kit', sku: 'GF-1011', category: 'Garment Care', brand: 'Tovola', price: 11500, old_price: 14000, badge: 'new', badge_label: 'New', rating: 4.5, review_count: 13, stock: 28, description: 'Compact travel garment care set with cedar lint brush, silk mist spray, and linen storage bag.', image_url: '/uploads/products/11.png', gallery: ['/uploads/products/11.png', '/uploads/products/12.png'], sections: ['popular'], tags: ['Garment Care', 'Travel', 'Silk'] },
    { title: 'Monogrammed Desk Stationery Suite', sku: 'GF-1012', category: 'Office & Stationery', brand: 'Mainden Gifts', price: 9500, old_price: null, badge: 'new', badge_label: 'New', rating: 4.7, review_count: 22, stock: 35, description: 'Hardcover linen journal, weighted rollerball pen, and gold-foil note cards in an executive sleeve.', image_url: '/uploads/products/12.png', gallery: ['/uploads/products/12.png', '/uploads/products/13.png'], sections: ['popular'], tags: ['Office', 'Stationery', 'Journal'] },
    { title: 'Festive Celebration Hamper Box', sku: 'GF-1013', category: 'Occasion Gifts', brand: 'Sahoo Gifts', price: 16500, old_price: 20000, badge: 'discount', badge_label: '18% Off', rating: 4.8, review_count: 29, stock: 17, description: 'Ready-to-gift occasion hamper filled with gourmet treats, ribbon card, and celebratory keepsakes.', image_url: '/uploads/products/13.png', gallery: ['/uploads/products/13.png', '/uploads/products/14.png'], sections: ['popular'], tags: ['Hamper', 'Birthday', 'Celebration'] },
    { title: 'Pastel Slim Tech Sleeve Set', sku: 'GF-1014', category: 'Office & Stationery', brand: 'Sundoy', price: 7900, old_price: 9900, badge: 'new', badge_label: 'New', rating: 4.4, review_count: 15, stock: 31, description: 'Color-blocked vegan leather tablet & phone sleeve trio designed for modern work-from-anywhere setups.', image_url: '/uploads/products/14.png', gallery: ['/uploads/products/14.png', '/uploads/products/15.png'], sections: ['popular'], tags: ['Tech', 'Office', 'Sleeve'] },
    { title: 'Studio Wireless Over-Ear Gift Edition', sku: 'GF-1015', category: 'Occasion Gifts', brand: 'Novak', price: 21000, old_price: 26000, badge: 'hot', badge_label: 'Hot', rating: 4.7, review_count: 34, stock: 16, description: 'Acoustic over-ear headphones in cobalt finish with velvet carrying case and personalized gift tag.', image_url: '/uploads/products/15.png', gallery: ['/uploads/products/15.png', '/uploads/products/16.png'], sections: ['popular'], tags: ['Audio', 'Modern', 'Gift'] },
    { title: 'Heritage Stitched Leather Wallet', sku: 'GF-1016', category: 'Personalised Gifts', brand: 'Casterly', price: 8800, old_price: 11000, badge: 'discount', badge_label: '20% Off', rating: 4.8, review_count: 41, stock: 26, description: 'Full-grain patchwork leather bifold wallet with RFID protection and complimentary monogram box.', image_url: '/uploads/products/16.png', gallery: ['/uploads/products/16.png', '/uploads/products/17.png'], sections: ['popular'], tags: ['Wallet', 'Leather', 'Personalised'] },
    { title: 'Botanical Spa & Linen Care Box', sku: 'GF-1017', category: 'Garment Care', brand: 'Sahoo Gifts', price: 13000, old_price: null, badge: 'new', badge_label: 'New', rating: 4.6, review_count: 12, stock: 21, description: 'Lavender linen spray, cashmere comb, and organic cotton garment bags curated for delicate wardrobes.', image_url: '/uploads/products/17.png', gallery: ['/uploads/products/17.png', '/uploads/products/18.png'], sections: ['popular'], tags: ['Garment Care', 'Cashmere', 'Spa'] },
    { title: 'Signature Ribbon Deluxe Gift Box', sku: 'GF-1018', category: 'Gifts Box', brand: 'Mainden Gifts', price: 14900, old_price: 19500, badge: 'discount', badge_label: '24% Off', rating: 4.9, review_count: 45, stock: 33, description: 'Our signature keepsake gift box dressed with satin bow, greeting card, and curated boutique surprises.', image_url: '/uploads/products/18.png', gallery: ['/uploads/products/18.png', '/uploads/products/19.png'], sections: ['popular', 'trending'], tags: ['Signature', 'Gifts Box', 'Bestseller'] },
    { title: 'Ceremonial Tea & Mug Gift Bundle', sku: 'GF-1019', category: 'Home & Living', brand: 'Sundoy', price: 6800, old_price: 8500, badge: 'new', badge_label: 'New', rating: 4.5, review_count: 20, stock: 44, description: 'Stoneware ceramic mug pair with brass infuser and loose-leaf chamomile blend in a pastel gift box.', image_url: '/uploads/products/19.png', gallery: ['/uploads/products/19.png', '/uploads/products/20.png'], sections: ['popular'], tags: ['Home', 'Tea', 'Ceramic'] },
    { title: 'Delicate Cashmere & Wool Care Trio', sku: 'GF-1020', category: 'Garment Care', brand: 'Tovola', price: 11200, old_price: null, badge: 'hot', badge_label: 'Hot', rating: 4.7, review_count: 14, stock: 18, description: 'Cedarwood moth-repellent blocks, gentle wool wash, and de-pilling stone in a presentation box.', image_url: '/uploads/products/20.png', gallery: ['/uploads/products/20.png', '/uploads/products/21.png'], sections: ['popular'], tags: ['Garment Care', 'Cedar', 'Wool'] },
    { title: 'Gilded Desk Clock & Pen Gift Set', sku: 'GF-1021', category: 'Office & Stationery', brand: 'Novak', price: 15800, old_price: 19000, badge: 'discount', badge_label: '17% Off', rating: 4.6, review_count: 17, stock: 25, description: 'Brushed brass minimalist desk clock and matching fountain pen presented in a velvet box.', image_url: '/uploads/products/21.png', gallery: ['/uploads/products/21.png', '/uploads/products/22.png'], sections: ['popular'], tags: ['Office', 'Brass', 'Desk'] },
    { title: 'Personalized Photo Keepsake Box', sku: 'GF-1022', category: 'Personalised Gifts', brand: 'Sahoo Gifts', price: 12500, old_price: null, badge: 'new', badge_label: 'New', rating: 4.8, review_count: 23, stock: 27, description: 'Custom-engraved timber memory box with acid-free photo sleeves and brass clasp.', image_url: '/uploads/products/22.png', gallery: ['/uploads/products/22.png', '/uploads/products/24.png'], sections: ['popular'], tags: ['Memory Box', 'Personalised', 'Wood'] },
    { title: 'Romantic Anniversary Floral Box', sku: 'GF-1024', category: 'Occasion Gifts', brand: 'Mainden Gifts', price: 17500, old_price: 22000, badge: 'hot', badge_label: 'Hot', rating: 4.9, review_count: 38, stock: 20, description: 'Preserved silk blooms paired with scented diffuser and handwritten foil card in a round hatbox.', image_url: '/uploads/products/24.png', gallery: ['/uploads/products/24.png', '/uploads/products/25.png'], sections: ['popular'], tags: ['Anniversary', 'Floral', 'Romantic'] },
    { title: 'Luxe Travel Wardrobe Care Case', sku: 'GF-1025', category: 'Garment Care', brand: 'Casterly', price: 13800, old_price: 16500, badge: 'discount', badge_label: '16% Off', rating: 4.7, review_count: 16, stock: 15, description: 'Zippered travel garment & shoe care kit with horsehair brush, collar stays, and satin pouch.', image_url: '/uploads/products/25.png', gallery: ['/uploads/products/25.png', '/uploads/products/26.png'], sections: ['popular'], tags: ['Garment Care', 'Travel', 'Luxury'] }
  ];

  const sql = `
    INSERT INTO products (
      slug, title, sku, category, brand, price, old_price, badge, badge_label,
      rating, review_count, stock, description, image_url, gallery_json,
      sizes_json, colors_json, tags_json, sections_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  for (let i = 0; i < seeds.length; i++) {
    const p = seeds[i];
    await pool.query(sql, [
      `${slugify(p.title)}-${i + 1}`,
      p.title, p.sku, p.category, p.brand, p.price, p.old_price,
      p.badge, p.badge_label, p.rating, p.review_count, p.stock, p.description, p.image_url,
      JSON.stringify(p.gallery),
      JSON.stringify(['Small', 'Medium', 'Large', 'Extra Large']),
      JSON.stringify(['#606ddd', '#4caf50', '#17a2b8', '#ffc107', '#f44336']),
      JSON.stringify(p.tags),
      JSON.stringify(p.sections)
    ]);
  }
}

async function seedReviewsIfEmpty() {
  const [rows] = await pool.query('SELECT COUNT(*) AS cnt FROM reviews');
  if (rows[0].cnt > 0) return;
  const [prods] = await pool.query('SELECT id FROM products ORDER BY id ASC LIMIT 1');
  if (!prods.length) return;
  const pid = prods[0].id;
  await pool.query(
    'INSERT INTO reviews (product_id, author_name, author_email, subject, rating, comment) VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)',
    [
      pid, 'Sinkler Denola', 'sinkler@example.com', 'Stunning gift box!', 5, 'Arrived beautifully wrapped with satin ribbon and premium presentation. My sister loved it!',
      pid, 'Daniel Wellman', 'daniel@example.com', 'Great quality & fast delivery', 4, 'Excellent craftsmanship and solid gift packaging. Will definitely order again for birthdays.'
    ]
  );
}

async function seedVendorsIfEmpty() {
  const [rows] = await pool.query('SELECT COUNT(*) AS cnt FROM vendors');
  if (rows[0].cnt > 0) return;

  const vendors = [
    ['Artcaffe Bakery & Dining', 'artcaffe-kenya', 'Dining & Treats', 'partners@artcaffe.co.ke', '+254 711 220 110', 'Westlands, Nairobi', 'both', 'approved', 10, 'Artisan pastries, coffee & gourmet dining gift experiences across Nairobi.'],
    ['Carrefour Kenya', 'carrefour-kenya', 'Retail & Lifestyle', 'gifts@carrefour.co.ke', '+254 700 100 200', 'Two Rivers & Sarit, Nairobi', 'virtual_partner', 'approved', 8, 'Redeem FunGift virtual gift vouchers across all Carrefour Kenya hypermarkets.'],
    ['Text Book Centre', 'text-book-centre', 'Office & Stationery', 'orders@textbookcentre.com', '+254 733 440 550', 'Kimathi Street, Nairobi CBD', 'both', 'approved', 12, 'Books, executive stationery, journals and creative desk gifts.'],
    ['Goodlife Pharmacy & Wellness', 'goodlife-kenya', 'Wellness & Care', 'care@goodlife.co.ke', '+254 720 880 990', 'Kilimani & Karen, Nairobi', 'virtual_partner', 'approved', 9, 'Skincare, fragrances, and self-care hampers redeemable in-store.'],
    ['Nairobi Bloom Studio', 'nairobi-bloom', 'Occasion Gifts', 'hello@nairobibloom.co.ke', '+254 718 555 222', 'Lavington, Nairobi', 'physical', 'approved', 15, 'Fresh & preserved floral hatboxes sorted and delivered across Kenya.'],
    ['Savannah Craft Collective', 'savannah-craft', 'Home & Living', 'makers@savannahcraft.co.ke', '+254 790 331 442', 'Karen, Nairobi', 'physical', 'pending', 12, 'Handcrafted Kenyan home decor, ceramic mugs and woven gift baskets.']
  ];

  for (const v of vendors) {
    await pool.query(
      'INSERT INTO vendors (name, slug, category, contact_email, phone, location, store_type, status, commission_rate, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      v
    );
  }
}

async function seedVirtualProductsIfMissing() {
  // Ensure virtual gift seeds always point to digital voucher visuals (never physical items)
  await pool.query("UPDATE products SET title = 'Montys Confectionery & Beverages E-Voucher', brand = 'Montys Kenya', price = 1000, old_price = NULL, image_url = '/uploads/products/virtual-montys.jpg', gallery_json = '[\"/uploads/products/virtual-montys.jpg\"]', description = 'Instant KSh 1,000 digital gift voucher redeemable for confectionery & beverages at Montys and partner outlets.' WHERE sku = 'FG-V1001' AND image_url LIKE '%/18.png'");
  await pool.query("UPDATE products SET title = 'Goodlife Pharmacy & Wellness E-Voucher', brand = 'Goodlife Kenya', price = 3000, old_price = NULL, image_url = '/uploads/products/virtual-goodlife.jpg', gallery_json = '[\"/uploads/products/virtual-goodlife.jpg\"]', description = 'Flexible KSh 3,000 digital wellness & pharmacy voucher redeemable across Goodlife Kenya stores.' WHERE sku = 'FG-V1002' AND image_url LIKE '%/19.png'");
  await pool.query("UPDATE products SET title = 'Beauty Click Kenya Digital Gift Voucher', brand = 'Beauty Click', price = 1000, old_price = NULL, image_url = '/uploads/products/virtual-beautyclick.webp', gallery_json = '[\"/uploads/products/virtual-beautyclick.webp\"]', description = 'Instant KSh 1,000 virtual beauty & self-care gift voucher redeemable online or in partner stores.' WHERE sku = 'FG-V1003' AND image_url LIKE '%/17.png'");

  const [rows] = await pool.query("SELECT COUNT(*) AS cnt FROM products WHERE gift_type = 'virtual'");
  if (rows[0].cnt > 0) return;

  // Also distribute existing seeded physical items across curated, admin, and vendor sources
  await pool.query("UPDATE products SET source_type = 'admin' WHERE id IN (2, 5, 8, 12) AND source_type = 'curated'");
  await pool.query("UPDATE products SET source_type = 'vendor', vendor_id = 1 WHERE id IN (3, 7, 13, 19) AND source_type = 'curated'");

  const virtuals = [
    {
      title: 'Montys Confectionery & Beverages E-Voucher', sku: 'FG-V1001', category: 'Occasion Gifts', brand: 'Montys Kenya',
      price: 1000, old_price: null, badge: 'new', badge_label: 'Virtual Gift', rating: 5.0, review_count: 19, stock: 999,
      description: 'Instant KSh 1,000 digital gift voucher redeemable for confectionery & beverages at Montys and partner outlets.',
      image_url: '/uploads/products/virtual-montys.jpg', sections: ['trending', 'popular'], tags: ['Virtual Gift', 'Redeem Anywhere', 'E-Voucher']
    },
    {
      title: 'Goodlife Pharmacy & Wellness E-Voucher', sku: 'FG-V1002', category: 'Garment Care', brand: 'Goodlife Kenya',
      price: 3000, old_price: null, badge: 'hot', badge_label: 'E-Gift', rating: 4.9, review_count: 24, stock: 999,
      description: 'Flexible KSh 3,000 digital wellness & pharmacy voucher redeemable across Goodlife Kenya stores.',
      image_url: '/uploads/products/virtual-goodlife.jpg', sections: ['popular', 'deal'], tags: ['Virtual Gift', 'Wellness', 'Instant']
    },
    {
      title: 'Beauty Click Kenya Digital Gift Voucher', sku: 'FG-V1003', category: 'Gifts Box', brand: 'Beauty Click',
      price: 1000, old_price: null, badge: 'new', badge_label: 'Virtual', rating: 4.8, review_count: 14, stock: 999,
      description: 'Instant KSh 1,000 virtual beauty & self-care gift voucher redeemable online or in partner stores.',
      image_url: '/uploads/products/virtual-beautyclick.webp', sections: ['popular'], tags: ['Virtual Gift', 'Beauty', 'Store Credit']
    }
  ];

  for (let i = 0; i < virtuals.length; i++) {
    const p = virtuals[i];
    await pool.query(`
      INSERT INTO products (
        slug, title, sku, category, brand, price, old_price, badge, badge_label,
        rating, review_count, stock, description, image_url, gallery_json,
        sizes_json, colors_json, tags_json, sections_json, gift_type, source_type
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'virtual', 'curated')
    `, [
      `${slugify(p.title)}-v${i + 1}`,
      p.title, p.sku, p.category, p.brand, p.price, p.old_price,
      p.badge, p.badge_label, p.rating, p.review_count, p.stock, p.description, p.image_url,
      JSON.stringify([p.image_url]),
      JSON.stringify(['Standard']),
      JSON.stringify(['#F82BA9', '#8C52FF']),
      JSON.stringify(p.tags),
      JSON.stringify(p.sections)
    ]);
  }
}

async function seedVouchersIfEmpty() {
  const [rows] = await pool.query('SELECT COUNT(*) AS cnt FROM virtual_vouchers');
  if (rows[0].cnt > 0) return;
  await pool.query(
    'INSERT INTO virtual_vouchers (code, title, amount, recipient_name, recipient_email, sender_name, message, partner_store, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      'FG-DEMO2026', 'FunGift Any-Store Virtual Gift Pass', 5000, 'Amina Wanjiku', 'amina@example.co.ke', 'David Kamau', 'Happy Birthday! Redeem at any partner store you love.', 'Any Listed Partner Store', 'active',
      'FG-ART8812', 'Coffee & Brunch Partner E-Gift Card', 3500, 'Brian Otieno', 'brian@example.co.ke', 'Nadia Hassan', 'Enjoy brunch on me!', 'Artcaffe Bakery & Dining', 'redeemed'
    ]
  );
}

async function seedCorporateIfEmpty() {
  const [rows] = await pool.query('SELECT COUNT(*) AS cnt FROM corporate_requests');
  if (rows[0].cnt > 0) return;
  await pool.query(
    'INSERT INTO corporate_requests (company_name, contact_person, email, phone, gift_side, recipient_count, budget_ksh, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ['Savannah Tech Ltd', 'Grace Mutua', 'hr@savannahtech.co.ke', '+254 722 111 333', 'both', 120, 480000, 'End-of-year employee appreciation: 60 curated physical hampers + 60 virtual store vouchers.', 'quoted']
  );
}

function getPool() {
  if (!pool) throw new Error('Database not initialized yet.');
  return pool;
}

module.exports = { initDatabase, getPool };
