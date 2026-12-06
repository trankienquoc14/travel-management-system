const express = require('express');
const router = express.Router();

const partnerController = require('../controllers/partnerController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

// Lấy danh sách đối tác (chỉ tài khoản đã đăng nhập nội bộ / đối tác)
router.get('/', protect, restrictTo(1, 2, 3, 4, 7), partnerController.getAllPartners);

// Thêm đối tác
router.post('/', protect, restrictTo(1, 3), partnerController.createPartner);

// Cập nhật đối tác
router.put('/:id', protect, restrictTo(1, 3), partnerController.updatePartner);

// Xóa đối tác
router.delete('/:id', protect, restrictTo(1, 3), partnerController.deletePartner);

module.exports = router;