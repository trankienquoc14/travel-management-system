const express = require('express');
const router = express.Router();
const multer = require('multer');

const upload = multer({ dest: 'uploads/' });

const staffController = require('../controllers/staffController');
const guideController = require('../controllers/guideController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

// 1. Lấy danh sách tour của nhân viên
router.get('/tours', protect, restrictTo(1, 2, 3, 4), staffController.getAllFixedTours);

// 3. Nhân viên xem chi tiết 1 tour để sửa
router.get('/tours/:id', protect, restrictTo(1, 2, 3, 4), staffController.getFixedTourById);

// 4. Route lấy kho địa điểm
router.get('/destination-resources', protect, restrictTo(1, 2, 3, 4), staffController.getDestinationResources);
router.get('/destinations', staffController.getAllDestinations);

// 5. Giải quyết sự cố từ phía Quản lý / Staff
router.put('/incidents/:id', protect, restrictTo(1, 3, 4), guideController.updateIncidentStatus);

module.exports = router;