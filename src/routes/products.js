// ************ Require's ************
const express = require('express');
const router = express.Router();
const multer = require("multer");
const path = require("path");

// ************ Controller Require ************
const productsController = require('../controllers/productsController');
const { requireRole } = require('../middleware/session');
const asyncHandler = require('../middleware/asyncHandler');

// ************ Multer ************
const storage = multer.diskStorage({ 
    destination: function (req, file, cb) {
       cb(null, path.join(__dirname, '../../public/images/products'));
    },
    filename: function (req, file, cb) {
       cb(null, `${Date.now()}_img_${path.extname(file.originalname)}`);
    }
})

const upload = multer({storage: storage});

router.get('/', asyncHandler(productsController.index));
router.get('/edit/:id', requireRole('seller'), asyncHandler(productsController.edit));
router.get('/:id', asyncHandler(productsController.detail));
router.post('/', requireRole('seller'), upload.single('image'), asyncHandler(productsController.store));
router.put('/:id', requireRole('seller'), upload.single('image'), asyncHandler(productsController.update));
router.delete('/:id', requireRole('seller'), asyncHandler(productsController.destroy));

module.exports = router;