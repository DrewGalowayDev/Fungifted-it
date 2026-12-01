const express = require('express');
const adminController = require('../controllers/adminController');
const { requireAdmin } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.post('/login', adminController.login);
router.post('/logout', adminController.logout);
router.get('/me', requireAdmin, adminController.me);
router.get('/dashboard', requireAdmin, asyncHandler(adminController.dashboard));
router.get('/orders', requireAdmin, asyncHandler(adminController.orders));
router.patch('/orders/:id', requireAdmin, asyncHandler(adminController.updateOrderStatus));
router.get('/messages', requireAdmin, asyncHandler(adminController.messages));

module.exports = router;
