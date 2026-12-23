const express = require('express');
const adminController = require('../controllers/adminController');
const { requireRole } = require('../middleware/session');
const asyncHandler = require('../middleware/asyncHandler');

const router = express.Router();

router.get('/users', requireRole('admin'), asyncHandler(adminController.listUsers));
router.post('/users/:id', requireRole('admin'), asyncHandler(adminController.updateUser));
router.post('/stores', requireRole('admin'), asyncHandler(adminController.createStore));
router.post('/stores/:id', requireRole('admin'), asyncHandler(adminController.updateStore));

module.exports = router;
