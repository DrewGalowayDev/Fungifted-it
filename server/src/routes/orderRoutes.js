const express = require('express');
const orderController = require('../controllers/orderController');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.post('/', asyncHandler(orderController.create));
router.get('/:orderNumber', asyncHandler(orderController.getByNumber));

module.exports = router;
