-- ==========================================================================
-- FurahaBox Kenya - Complete MySQL Schema & Seed Data for Hostinger phpMyAdmin
-- Select your target Hostinger database in phpMyAdmin, then import this file.
-- Generated: 2026-12-01T09:45:49.540Z
-- ==========================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";

-- --------------------------------------------------------
-- Table structure for `vendors`
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `vendors` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Retail Partner',
  `contact_email` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `phone` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `location` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Nairobi, Kenya',
  `store_type` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'both',
  `status` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'approved',
  `commission_rate` decimal(5,2) NOT NULL DEFAULT '10.00',
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for `products`
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `products` (
  `id` int NOT NULL AUTO_INCREMENT,
  `slug` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sku` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `brand` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Gifoy',
  `price` decimal(10,2) NOT NULL,
  `old_price` decimal(10,2) DEFAULT NULL,
  `badge` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `badge_label` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `rating` decimal(3,1) NOT NULL DEFAULT '4.5',
  `review_count` int NOT NULL DEFAULT '4',
  `stock` int NOT NULL DEFAULT '20',
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `image_url` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `gallery_json` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `sizes_json` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `colors_json` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `tags_json` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `sections_json` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `gift_type` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'physical',
  `source_type` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'curated',
  `vendor_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB AUTO_INCREMENT=30 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for `orders`
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `orders` (
  `id` int NOT NULL AUTO_INCREMENT,
  `order_number` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `customer_name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `customer_email` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `customer_phone` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `shipping_json` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `payment_method` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Card',
  `payment_status` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'unpaid',
  `payment_reference` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `paid_at` timestamp NULL DEFAULT NULL,
  `items_json` longtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `subtotal` decimal(10,2) NOT NULL,
  `discount` decimal(10,2) NOT NULL DEFAULT '0.00',
  `shipping_fee` decimal(10,2) NOT NULL DEFAULT '0.00',
  `tax` decimal(10,2) NOT NULL DEFAULT '0.00',
  `total` decimal(10,2) NOT NULL,
  `status` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Pending',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `gift_mode` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'standard',
  `recipient_json` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  UNIQUE KEY `order_number` (`order_number`)
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for `subscribers`
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `subscribers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for `messages`
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `messages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `subject` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for `cart_sessions`
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `cart_sessions` (
  `session_id` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `coupon_code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`session_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for `cart_items`
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `cart_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `session_id` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `product_id` int NOT NULL,
  `quantity` int NOT NULL DEFAULT '1',
  `size` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Standard',
  `color` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Default',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cart_session` (`session_id`),
  KEY `fk_cart_product` (`product_id`),
  CONSTRAINT `fk_cart_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for `wishlist_items`
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `wishlist_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `session_id` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `product_id` int NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_wish_session_prod` (`session_id`,`product_id`),
  KEY `fk_wish_product` (`product_id`),
  CONSTRAINT `fk_wish_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for `reviews`
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `reviews` (
  `id` int NOT NULL AUTO_INCREMENT,
  `product_id` int NOT NULL,
  `author_name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `author_email` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `subject` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `rating` int NOT NULL DEFAULT '5',
  `comment` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_review_product` (`product_id`),
  CONSTRAINT `fk_review_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for `virtual_vouchers`
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `virtual_vouchers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `recipient_name` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `recipient_email` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `recipient_phone` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `sender_name` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `occasion` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Gift',
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `partner_store` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Any Listed Partner Store',
  `status` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `payment_status` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'paid',
  `payment_reference` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `redeemed_store` varchar(180) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `redeemed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for `corporate_requests`
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `corporate_requests` (
  `id` int NOT NULL AUTO_INCREMENT,
  `company_name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `contact_person` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `gift_side` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'both',
  `recipient_count` int NOT NULL DEFAULT '25',
  `budget_ksh` decimal(12,2) NOT NULL DEFAULT '50000.00',
  `notes` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'new',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for `users`
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `address` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `city` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Nairobi',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==========================================================================
-- Seed Data (Vendors, Curated + Virtual Products, Reviews, Vouchers, Corporate)
-- ==========================================================================

INSERT IGNORE INTO `vendors` (`id`, `name`, `slug`, `category`, `contact_email`, `phone`, `location`, `store_type`, `status`, `commission_rate`, `description`, `created_at`) VALUES
(1, 'Artcaffe Bakery & Dining', 'artcaffe-kenya', 'Dining & Treats', 'partners@artcaffe.co.ke', '+254 711 220 110', 'Westlands, Nairobi', 'both', 'approved', '10.00', 'Artisan pastries, coffee & gourmet dining gift experiences across Nairobi.', '2026-11-30 07:16:27'),
(2, 'Carrefour Kenya', 'carrefour-kenya', 'Retail & Lifestyle', 'gifts@carrefour.co.ke', '+254 700 100 200', 'Two Rivers & Sarit, Nairobi', 'virtual_partner', 'approved', '8.00', 'Redeem FunGift virtual gift vouchers across all Carrefour Kenya hypermarkets.', '2026-11-30 07:16:27'),
(3, 'Text Book Centre', 'text-book-centre', 'Office & Stationery', 'orders@textbookcentre.com', '+254 733 440 550', 'Kimathi Street, Nairobi CBD', 'both', 'approved', '12.00', 'Books, executive stationery, journals and creative desk gifts.', '2026-11-30 07:16:27'),
(4, 'Goodlife Pharmacy & Wellness', 'goodlife-kenya', 'Wellness & Care', 'care@goodlife.co.ke', '+254 720 880 990', 'Kilimani & Karen, Nairobi', 'virtual_partner', 'approved', '9.00', 'Skincare, fragrances, and self-care hampers redeemable in-store.', '2026-11-30 07:16:27'),
(5, 'Nairobi Bloom Studio', 'nairobi-bloom', 'Occasion Gifts', 'hello@nairobibloom.co.ke', '+254 718 555 222', 'Lavington, Nairobi', 'physical', 'approved', '15.00', 'Fresh & preserved floral hatboxes sorted and delivered across Kenya.', '2026-11-30 07:16:27'),
(6, 'Savannah Craft Collective', 'savannah-craft', 'Home & Living', 'makers@savannahcraft.co.ke', '+254 790 331 442', 'Karen, Nairobi', 'physical', 'pending', '12.00', 'Handcrafted Kenyan home decor, ceramic mugs and woven gift baskets.', '2026-11-30 07:16:27');

INSERT IGNORE INTO `products` (`id`, `slug`, `title`, `sku`, `category`, `brand`, `price`, `old_price`, `badge`, `badge_label`, `rating`, `review_count`, `stock`, `description`, `image_url`, `gallery_json`, `sizes_json`, `colors_json`, `tags_json`, `sections_json`, `is_active`, `created_at`, `updated_at`, `gift_type`, `source_type`, `vendor_id`) VALUES
(1, 'rose-gold-watch-bracelet-gift-set-1', 'Rose Gold Watch & Bracelet Gift Set', 'GF-1001', 'Jewelry & Accessories', 'Novak', '25000.00', NULL, 'new', 'New', '4.5', 18, 24, 'Curated rose gold timepiece paired with three matching crystal & link bracelets inside a velvet-lined presentation box.', '/uploads/products/01.png', '[\"/uploads/products/01.png\",\"/uploads/products/02.png\",\"/uploads/products/03.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Watch\",\"Jewelry\",\"Luxury\",\"Gifts\"]', '[\"trending\",\"popular\",\"deal\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(2, 'gilded-panther-cuff-bracelet-2', 'Gilded Panther Cuff Bracelet', 'GF-1002', 'Jewelry & Accessories', 'Tovola', '25000.00', NULL, 'hot', 'Hot', '4.8', 27, 15, 'Sculpted gold-tone statement cuff accented with pavé crystals and emerald-cut eyes for milestone gifting.', '/uploads/products/02.png', '[\"/uploads/products/02.png\",\"/uploads/products/03.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Bracelet\",\"Gold\",\"Jewelry\"]', '[\"trending\",\"popular\",\"deal\"]', 1, '2026-11-29 16:34:25', '2026-11-30 07:16:27', 'physical', 'admin', NULL),
(3, 'crimson-crystal-drop-necklace-3', 'Crimson Crystal Drop Necklace', 'GF-1003', 'Jewelry & Accessories', 'Casterly', '25000.00', NULL, 'out', 'Out Of Stock', '4.7', 14, 0, 'Faceted ruby-toned crystal necklace finished with rhodium-plated filigree links in a signature satin gift box.', '/uploads/products/03.png', '[\"/uploads/products/03.png\",\"/uploads/products/01.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Necklace\",\"Evening\",\"Gifts\"]', '[\"trending\",\"deal\"]', 1, '2026-11-29 16:34:25', '2026-11-30 07:16:27', 'physical', 'vendor', 1),
(4, 'bohemian-leather-wrap-watch-4', 'Bohemian Leather Wrap Watch', 'GF-1004', 'Occasion Gifts', 'Sundoy', '19000.00', '25000.00', 'discount', '24% Off', '4.9', 32, 19, 'Hand-braided cognac leather wrap strap timepiece with turquoise charm drops and brass dial.', '/uploads/products/04.png', '[\"/uploads/products/04.png\",\"/uploads/products/05.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Watch\",\"Leather\",\"Boho\"]', '[\"trending\",\"popular\",\"deal\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(5, 'carved-keepsake-pearl-box-5', 'Carved Keepsake Pearl Box', 'GF-1005', 'Gifts Box', 'Sahoo Gifts', '22000.00', NULL, 'new', 'New', '4.6', 11, 30, 'Handcrafted wooden keepsake chest paired with a freshwater pearl strand for anniversaries and weddings.', '/uploads/products/05.png', '[\"/uploads/products/05.png\",\"/uploads/products/06.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Keepsake\",\"Pearl\",\"Gifts Box\"]', '[\"trending\",\"popular\",\"deal\"]', 1, '2026-11-29 16:34:25', '2026-11-30 07:16:27', 'physical', 'admin', NULL),
(6, 'midnight-velvet-ring-pendant-trio-6', 'Midnight Velvet Ring & Pendant Trio', 'GF-1006', 'Gifts Box', 'Mainden Gifts', '19000.00', '25000.00', 'discount', '24% Off', '4.8', 21, 12, 'Deep navy velvet gift coffret featuring matched solitaire ring boxes and satin ribbon presentation.', '/uploads/products/06.png', '[\"/uploads/products/06.png\",\"/uploads/products/07.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Ring Box\",\"Velvet\",\"Gifts Box\"]', '[\"trending\",\"popular\",\"deal\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(7, 'executive-valet-jewelry-organizer-7', 'Executive Valet Jewelry Organizer', 'GF-1007', 'Home & Living', 'Tovola', '14500.00', '18000.00', 'hot', 'Hot', '4.7', 19, 15, 'Multi-compartment faux-leather valet tray and watch organizer lined with soft sueded microfiber.', '/uploads/products/07.png', '[\"/uploads/products/07.png\",\"/uploads/products/14.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Organizer\",\"Home\",\"Valet\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-12-01 08:31:12', 'physical', 'vendor', 1),
(8, 'sapphire-halo-ring-gift-box-8', 'Sapphire Halo Ring Gift Box', 'GF-1008', 'Jewelry & Accessories', 'Casterly', '32000.00', '39000.00', 'new', 'New', '4.9', 9, 10, 'Brilliant-cut royal blue sapphire center stone surrounded by micro-pavé sterling silver accents.', '/uploads/products/08.png', '[\"/uploads/products/08.png\",\"/uploads/products/09.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Ring\",\"Sapphire\",\"Anniversary\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-30 07:16:27', 'physical', 'admin', NULL),
(9, 'artisan-scented-candle-box-set-9', 'Artisan Scented Candle & Box Set', 'GF-1009', 'Home & Living', 'Sundoy', '8500.00', '11000.00', 'discount', '23% Off', '4.6', 25, 40, 'Soy wax botanical candle trio nestled in a keepsake floral ribbon gift box with brass snuffer.', '/uploads/products/09.png', '[\"/uploads/products/09.png\",\"/uploads/products/10.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Candle\",\"Home & Living\",\"Relaxation\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(10, 'classic-chronograph-gift-box-10', 'Classic Chronograph Gift Box', 'GF-1010', 'Personalised Gifts', 'Novak', '27500.00', NULL, 'hot', 'Hot', '4.8', 16, 14, 'Engravable stainless steel chronograph watch packaged with matching cufflinks and leather travel pouch.', '/uploads/products/10.png', '[\"/uploads/products/10.png\",\"/uploads/products/11.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Personalised\",\"Watch\",\"Mens Gift\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(11, 'silk-garment-steamer-care-kit-11', 'Silk Garment Steamer Care Kit', 'GF-1011', 'Garment Care', 'Tovola', '11500.00', '14000.00', 'new', 'New', '4.5', 13, 28, 'Compact travel garment care set with cedar lint brush, silk mist spray, and linen storage bag.', '/uploads/products/11.png', '[\"/uploads/products/11.png\",\"/uploads/products/12.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Garment Care\",\"Travel\",\"Silk\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(12, 'monogrammed-desk-stationery-suite-12', 'Monogrammed Desk Stationery Suite', 'GF-1012', 'Office & Stationery', 'Mainden Gifts', '9500.00', NULL, 'new', 'New', '4.7', 22, 35, 'Hardcover linen journal, weighted rollerball pen, and gold-foil note cards in an executive sleeve.', '/uploads/products/12.png', '[\"/uploads/products/12.png\",\"/uploads/products/13.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Office\",\"Stationery\",\"Journal\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-30 07:16:27', 'physical', 'admin', NULL),
(13, 'festive-celebration-hamper-box-13', 'Festive Celebration Hamper Box', 'GF-1013', 'Occasion Gifts', 'Sahoo Gifts', '16500.00', '20000.00', 'discount', '18% Off', '4.8', 29, 17, 'Ready-to-gift occasion hamper filled with gourmet treats, ribbon card, and celebratory keepsakes.', '/uploads/products/13.png', '[\"/uploads/products/13.png\",\"/uploads/products/14.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Hamper\",\"Birthday\",\"Celebration\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-30 07:16:27', 'physical', 'vendor', 1),
(14, 'pastel-slim-tech-sleeve-set-14', 'Pastel Slim Tech Sleeve Set', 'GF-1014', 'Office & Stationery', 'Sundoy', '7900.00', '9900.00', 'new', 'New', '4.4', 15, 31, 'Color-blocked vegan leather tablet & phone sleeve trio designed for modern work-from-anywhere setups.', '/uploads/products/14.png', '[\"/uploads/products/14.png\",\"/uploads/products/15.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Tech\",\"Office\",\"Sleeve\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(15, 'studio-wireless-over-ear-gift-edition-15', 'Studio Wireless Over-Ear Gift Edition', 'GF-1015', 'Occasion Gifts', 'Novak', '21000.00', '26000.00', 'hot', 'Hot', '4.7', 34, 16, 'Acoustic over-ear headphones in cobalt finish with velvet carrying case and personalized gift tag.', '/uploads/products/15.png', '[\"/uploads/products/15.png\",\"/uploads/products/16.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Audio\",\"Modern\",\"Gift\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(16, 'heritage-stitched-leather-wallet-16', 'Heritage Stitched Leather Wallet', 'GF-1016', 'Personalised Gifts', 'Casterly', '8800.00', '11000.00', 'discount', '20% Off', '4.8', 41, 26, 'Full-grain patchwork leather bifold wallet with RFID protection and complimentary monogram box.', '/uploads/products/16.png', '[\"/uploads/products/16.png\",\"/uploads/products/17.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Wallet\",\"Leather\",\"Personalised\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(17, 'botanical-spa-linen-care-box-17', 'Botanical Spa & Linen Care Box', 'GF-1017', 'Garment Care', 'Sahoo Gifts', '13000.00', NULL, 'new', 'New', '4.6', 12, 21, 'Lavender linen spray, cashmere comb, and organic cotton garment bags curated for delicate wardrobes.', '/uploads/products/17.png', '[\"/uploads/products/17.png\",\"/uploads/products/18.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Garment Care\",\"Cashmere\",\"Spa\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(18, 'signature-ribbon-deluxe-gift-box-18', 'Signature Ribbon Deluxe Gift Box', 'GF-1018', 'Gifts Box', 'Mainden Gifts', '14900.00', '19500.00', 'discount', '24% Off', '4.9', 45, 33, 'Our signature keepsake gift box dressed with satin bow, greeting card, and curated boutique surprises.', '/uploads/products/18.png', '[\"/uploads/products/18.png\",\"/uploads/products/19.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Signature\",\"Gifts Box\",\"Bestseller\"]', '[\"popular\",\"trending\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(19, 'ceremonial-tea-mug-gift-bundle-19', 'Ceremonial Tea & Mug Gift Bundle', 'GF-1019', 'Home & Living', 'Sundoy', '6800.00', '8500.00', 'new', 'New', '4.5', 20, 44, 'Stoneware ceramic mug pair with brass infuser and loose-leaf chamomile blend in a pastel gift box.', '/uploads/products/19.png', '[\"/uploads/products/19.png\",\"/uploads/products/20.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Home\",\"Tea\",\"Ceramic\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-30 07:16:27', 'physical', 'vendor', 1),
(20, 'delicate-cashmere-wool-care-trio-20', 'Delicate Cashmere & Wool Care Trio', 'GF-1020', 'Garment Care', 'Tovola', '11200.00', NULL, 'hot', 'Hot', '4.7', 14, 11, 'Cedarwood moth-repellent blocks, gentle wool wash, and de-pilling stone in a presentation box.', '/uploads/products/20.png', '[\"/uploads/products/20.png\",\"/uploads/products/21.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Garment Care\",\"Cedar\",\"Wool\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-12-01 08:31:12', 'physical', 'curated', NULL),
(21, 'gilded-desk-clock-pen-gift-set-21', 'Gilded Desk Clock & Pen Gift Set', 'GF-1021', 'Office & Stationery', 'Novak', '15800.00', '19000.00', 'discount', '17% Off', '4.6', 17, 25, 'Brushed brass minimalist desk clock and matching fountain pen presented in a velvet box.', '/uploads/products/21.png', '[\"/uploads/products/21.png\",\"/uploads/products/22.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Office\",\"Brass\",\"Desk\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(22, 'personalized-photo-keepsake-box-22', 'Personalized Photo Keepsake Box', 'GF-1022', 'Personalised Gifts', 'Sahoo Gifts', '12500.00', NULL, 'new', 'New', '4.8', 23, 27, 'Custom-engraved timber memory box with acid-free photo sleeves and brass clasp.', '/uploads/products/22.png', '[\"/uploads/products/22.png\",\"/uploads/products/24.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Memory Box\",\"Personalised\",\"Wood\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(23, 'romantic-anniversary-floral-box-23', 'Romantic Anniversary Floral Box', 'GF-1024', 'Occasion Gifts', 'Mainden Gifts', '17500.00', '22000.00', 'hot', 'Hot', '4.9', 38, 20, 'Preserved silk blooms paired with scented diffuser and handwritten foil card in a round hatbox.', '/uploads/products/24.png', '[\"/uploads/products/24.png\",\"/uploads/products/25.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Anniversary\",\"Floral\",\"Romantic\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-11-29 16:42:04', 'physical', 'curated', NULL),
(24, 'luxe-travel-wardrobe-care-case-24', 'Luxe Travel Wardrobe Care Case', 'GF-1025', 'Garment Care', 'Casterly', '13800.00', '16500.00', 'discount', '16% Off', '4.7', 16, 13, 'Zippered travel garment & shoe care kit with horsehair brush, collar stays, and satin pouch.', '/uploads/products/25.png', '[\"/uploads/products/25.png\",\"/uploads/products/26.png\"]', '[\"Small\",\"Medium\",\"Large\",\"Extra Large\"]', '[\"#606ddd\",\"#4caf50\",\"#17a2b8\",\"#ffc107\",\"#f44336\"]', '[\"Garment Care\",\"Travel\",\"Luxury\"]', '[\"popular\"]', 1, '2026-11-29 16:34:25', '2026-12-01 07:20:44', 'physical', 'curated', NULL),
(27, 'fungift-any-store-virtual-gift-pass-v1', 'Montys Confectionery & Beverages E-Voucher', 'FG-V1001', 'Gifts Box', 'Montys Kenya', '1000.00', NULL, 'new', 'Virtual Gift', '5.0', 19, 999, 'Instant KSh 1,000 digital gift voucher redeemable for confectionery & beverages at Montys and partner outlets.', '/uploads/products/virtual-montys.jpg', '[\"/uploads/products/virtual-montys.jpg\"]', '[\"Standard\"]', '[\"#F82BA9\",\"#8C52FF\"]', '[\"Virtual Gift\",\"Redeem Anywhere\",\"E-Voucher\"]', '[\"trending\",\"popular\"]', 1, '2026-11-30 07:16:27', '2026-11-30 09:51:56', 'virtual', 'curated', NULL),
(28, 'coffee-brunch-partner-e-gift-card-v2', 'Goodlife Pharmacy & Wellness E-Voucher', 'FG-V1002', 'Occasion Gifts', 'Goodlife Kenya', '3000.00', NULL, 'hot', 'E-Gift', '4.9', 24, 995, 'Flexible KSh 3,000 digital wellness & pharmacy voucher redeemable across Goodlife Kenya stores.', '/uploads/products/virtual-goodlife.jpg', '[\"/uploads/products/virtual-goodlife.jpg\"]', '[\"Standard\"]', '[\"#F82BA9\",\"#8C52FF\"]', '[\"Virtual Gift\",\"Dining\",\"Instant\"]', '[\"popular\",\"deal\"]', 1, '2026-11-30 07:16:27', '2026-12-01 09:27:14', 'virtual', 'curated', NULL),
(29, 'wellness-beauty-store-virtual-voucher-v3', 'Beauty Click Kenya Digital Gift Voucher', 'FG-V1003', 'Garment Care', 'Beauty Click', '1000.00', NULL, 'new', 'Virtual', '4.8', 14, 994, 'Instant KSh 1,000 virtual beauty & self-care gift voucher redeemable online or in partner stores.', '/uploads/products/virtual-beautyclick.webp', '[\"/uploads/products/virtual-beautyclick.webp\"]', '[\"Standard\"]', '[\"#F82BA9\",\"#8C52FF\"]', '[\"Virtual Gift\",\"Wellness\",\"Store Credit\"]', '[\"popular\"]', 1, '2026-11-30 07:16:27', '2026-12-01 09:27:14', 'virtual', 'curated', NULL);

INSERT IGNORE INTO `reviews` (`id`, `product_id`, `author_name`, `author_email`, `subject`, `rating`, `comment`, `created_at`) VALUES
(1, 1, 'Sinkler Denola', 'sinkler@example.com', 'Stunning gift box!', 5, 'Arrived beautifully wrapped with satin ribbon and premium presentation. My sister loved it!', '2026-11-29 16:34:25'),
(2, 1, 'Daniel Wellman', 'daniel@example.com', 'Great quality & fast delivery', 4, 'Excellent craftsmanship and solid gift packaging. Will definitely order again for birthdays.', '2026-11-29 16:34:25');

INSERT IGNORE INTO `virtual_vouchers` (`id`, `code`, `title`, `amount`, `recipient_name`, `recipient_email`, `recipient_phone`, `sender_name`, `occasion`, `message`, `partner_store`, `status`, `payment_status`, `payment_reference`, `redeemed_store`, `redeemed_at`, `created_at`) VALUES
(1, 'FG-DEMO2026', 'FunGift Any-Store Virtual Gift Pass', '5000.00', 'Amina Wanjiku', 'amina@example.co.ke', '', 'David Kamau', 'Gift', 'Happy Birthday! Redeem at any partner store you love.', 'Any Listed Partner Store', 'active', 'paid', NULL, NULL, NULL, '2026-11-30 07:16:27'),
(2, 'FG-ART8812', 'Coffee & Brunch Partner E-Gift Card', '3500.00', 'Brian Otieno', 'brian@example.co.ke', '', 'Nadia Hassan', 'Gift', 'Enjoy brunch on me!', 'Artcaffe Bakery & Dining', 'redeemed', 'paid', NULL, NULL, NULL, '2026-11-30 07:16:27');

INSERT IGNORE INTO `corporate_requests` (`id`, `company_name`, `contact_person`, `email`, `phone`, `gift_side`, `recipient_count`, `budget_ksh`, `notes`, `status`, `created_at`) VALUES
(1, 'Savannah Tech Ltd', 'Grace Mutua', 'hr@savannahtech.co.ke', '+254 722 111 333', 'both', 120, '480000.00', 'End-of-year employee appreciation: 60 curated physical hampers + 60 virtual store vouchers.', 'quoted', '2026-11-30 07:16:27'),
(2, 'Kenya Tea Dev Co', 'Grace Wanjiku', 'grace@ktdc.co.ke', '+254712000999', 'both', 50, '250000.00', '', 'new', '2026-11-30 09:39:00');

SET FOREIGN_KEY_CHECKS = 1;
