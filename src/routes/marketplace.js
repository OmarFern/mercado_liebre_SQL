const express = require('express');
const controller = require('../controllers/marketplaceController');
const { requireAuth, requireRole } = require('../middleware/session');
const asyncHandler = require('../middleware/asyncHandler');

const router = express.Router();

router.get('/offers', asyncHandler(controller.offers));
router.get('/official-stores', asyncHandler(controller.stores));
router.get('/help', controller.help);
router.get('/location', asyncHandler(controller.location));
router.get('/favorites', asyncHandler(controller.favorites));
router.post('/favorites/:id', asyncHandler(controller.toggleFavorite));
router.get('/cart', asyncHandler(controller.cart));
router.post('/cart/items/:id', asyncHandler(controller.addCartItem));
router.post('/cart/items/:id/update', asyncHandler(controller.updateCartItem));
router.post('/cart/items/:id/remove', asyncHandler(controller.removeCartItem));
router.post('/cart/checkout', requireAuth, asyncHandler(controller.checkout));
router.post('/products/:id/buy', asyncHandler(controller.addCartItem));
router.get('/purchases', requireAuth, asyncHandler(controller.purchases));
router.get('/purchases/:id/receipt.pdf', requireAuth, asyncHandler(controller.downloadReceipt));
router.get('/inventory', requireRole('seller'), asyncHandler(controller.inventory));
router.post('/inventory/:id', requireRole('supervisor'), asyncHandler(controller.updateStock));

module.exports = router;
