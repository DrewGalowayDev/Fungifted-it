const express = require('express');
const env = require('../config/env');
const { getPool } = require('../config/database');
const { sseHandler, getClientCount } = require('../utils/sse');
const { asyncHandler } = require('../middleware/errorHandler');

const productRoutes = require('./productRoutes');
const cartRoutes = require('./cartRoutes');
const wishlistRoutes = require('./wishlistRoutes');
const orderRoutes = require('./orderRoutes');
const adminRoutes = require('./adminRoutes');
const inboxRoutes = require('./inboxRoutes');
const vendorRoutes = require('./vendorRoutes');
const voucherRoutes = require('./voucherRoutes');
const corporateRoutes = require('./corporateRoutes');
const authRoutes = require('./authRoutes');
const paymentRoutes = require('./paymentRoutes');

const router = express.Router();

router.get('/health', asyncHandler(async (_req, res) => {
  const [rows] = await getPool().query('SELECT COUNT(*) AS cnt FROM products');
  res.json({
    status: 'ok',
    database: env.db.database,
    products: rows[0].cnt,
    clients: getClientCount()
  });
}));

router.get('/events', sseHandler);

router.use('/products', productRoutes);
router.use('/cart', cartRoutes);
router.use('/wishlist', wishlistRoutes);
router.use('/orders', orderRoutes);
router.use('/admin', adminRoutes);
router.use('/vendors', vendorRoutes);
router.use('/vouchers', voucherRoutes);
router.use('/corporate', corporateRoutes);
router.use('/auth', authRoutes);
router.use('/payments', paymentRoutes);
router.use('/', inboxRoutes);

module.exports = router;
