// ************ Require's ************
const express = require('express');
const router = express.Router();

// ************ Controller Require ************
const mainController = require('../controllers/mainController');
const asyncHandler = require('../middleware/asyncHandler');

router.get('/', asyncHandler(mainController.index)); 
router.get('/search', asyncHandler(mainController.search));
router.get('/session', (req, res) => res.json({
  user: req.session.user || null,
  cartCount: (req.session.cart || []).reduce((total, item) => total + Number(item.quantity || 0), 0),
  favorites: req.session.favorites || []
}));

module.exports = router;