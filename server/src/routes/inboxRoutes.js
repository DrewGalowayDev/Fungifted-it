const express = require('express');
const inboxController = require('../controllers/inboxController');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.post('/newsletter', asyncHandler(inboxController.subscribe));
router.post('/contact', asyncHandler(inboxController.contact));

module.exports = router;
