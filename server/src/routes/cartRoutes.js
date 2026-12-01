const express = require('express');
const cartController = require('../controllers/cartController');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/', asyncHandler(cartController.getCart));
router.post('/', asyncHandler(cartController.addItem));
router.post('/coupon', asyncHandler(cartController.applyCoupon));
router.patch('/:itemId', asyncHandler(cartController.updateQuantity));
router.delete('/:itemId', asyncHandler(cartController.removeItem));

module.exports = router;
