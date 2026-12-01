const express = require('express');
const platformController = require('../controllers/platformController');
const { requireAdmin } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/', asyncHandler(platformController.listVendors));
router.post('/', requireAdmin, asyncHandler(platformController.createVendor));
router.patch('/:id', requireAdmin, asyncHandler(platformController.updateVendor));

module.exports = router;
