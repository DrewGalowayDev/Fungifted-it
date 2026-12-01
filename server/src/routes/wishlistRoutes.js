const express = require('express');
const wishlistController = require('../controllers/wishlistController');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/', asyncHandler(wishlistController.getWishlist));
router.post('/toggle', asyncHandler(wishlistController.toggle));
router.delete('/:productId', asyncHandler(wishlistController.remove));

module.exports = router;
