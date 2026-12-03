const express = require('express');
const router = express.Router();
const serviceController = require('../controllers/serviceController');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const upload = require("../middleware/upload");

router.get('/', serviceController.getAllServices);
router.get('/partners', serviceController.getAllPartners);
router.post(
    "/",
    protect,
    restrictTo(1, 3),
    upload.single("image"),
    serviceController.createService
);

router.put(
    "/:id",
    protect,
    restrictTo(1, 3),
    upload.single("image"),
    serviceController.updateService
);
router.delete('/:id', protect, restrictTo(1, 3), serviceController.deleteService);

module.exports = router;