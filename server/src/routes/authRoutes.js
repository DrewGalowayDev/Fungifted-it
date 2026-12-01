const express = require('express');
const authController = require('../controllers/authController');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.post('/register', asyncHandler(authController.register));
router.post('/login', asyncHandler(authController.login));
router.post('/logout', authController.logout);
router.get('/me', asyncHandler(authController.me));
router.patch('/profile', asyncHandler(authController.updateProfile));
router.post('/password', asyncHandler(authController.changePassword));
router.get('/dashboard', asyncHandler(authController.dashboard));
router.get('/orders', asyncHandler(authController.orders));
router.get('/orders/:orderNumber', asyncHandler(authController.orderDetail));

module.exports = router;
