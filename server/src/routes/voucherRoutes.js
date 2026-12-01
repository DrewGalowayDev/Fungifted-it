const express = require('express');
const platformController = require('../controllers/platformController');
const { requireAdmin } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/', requireAdmin, asyncHandler(platformController.listVouchers));
router.get('/:code', asyncHandler(platformController.getVoucher));
router.post('/', asyncHandler(platformController.createVoucher));
router.post('/redeem', asyncHandler(platformController.redeemVoucher));

module.exports = router;
