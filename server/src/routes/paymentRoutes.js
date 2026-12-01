const express = require('express');
const ctrl = require('../controllers/paymentController');

const router = express.Router();

router.get('/config', ctrl.getConfig);
router.post('/paystack/initialize', ctrl.initializePaystack);
router.get('/paystack/verify', ctrl.verifyPaystack);
router.post('/paystack/verify', ctrl.verifyPaystack);
router.post('/paystack/webhook', ctrl.paystackWebhook);

module.exports = router;
