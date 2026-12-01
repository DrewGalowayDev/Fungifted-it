const express = require('express');
const productController = require('../controllers/productController');
const { requireAdmin } = require('../middleware/auth');
const { uploadProductImages } = require('../middleware/upload');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/', asyncHandler(productController.list));
router.get('/:idOrSlug', asyncHandler(productController.getOne));
router.post('/:id/reviews', asyncHandler(productController.addReview));
router.post('/', requireAdmin, uploadProductImages, asyncHandler(productController.create));
router.put('/:id', requireAdmin, uploadProductImages, asyncHandler(productController.update));
router.delete('/:id', requireAdmin, asyncHandler(productController.remove));

module.exports = router;
