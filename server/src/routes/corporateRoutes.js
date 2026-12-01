const express = require('express');
const platformController = require('../controllers/platformController');
const { requireAdmin } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/', requireAdmin, asyncHandler(platformController.listCorporate));
router.post('/', asyncHandler(platformController.createCorporate));
router.patch('/:id', requireAdmin, asyncHandler(platformController.updateCorporate));

module.exports = router;
