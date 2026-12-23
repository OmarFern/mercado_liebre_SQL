const express = require('express');
const controller = require('../controllers/accountController');
const { requireAuth } = require('../middleware/session');
const asyncHandler = require('../middleware/asyncHandler');

const router = express.Router();

router.post('/register', asyncHandler(controller.register));
router.get('/profile', requireAuth, asyncHandler(controller.profile));
router.put('/profile', requireAuth, asyncHandler(controller.updateProfile));
router.post('/login', asyncHandler(controller.login));
router.post('/logout', controller.logout);
router.post('/forgot-password', asyncHandler(controller.forgot));
router.post('/reset', asyncHandler(controller.reset));

module.exports = router;
