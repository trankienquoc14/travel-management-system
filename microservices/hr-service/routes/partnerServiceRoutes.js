const express = require('express');
const router = express.Router();
const partnerServiceController = require('../controllers/partnerServiceController');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const upload = require('../middleware/upload');

// Route dành riêng cho đối tác lấy kho hàng của mình
router.get('/my-inventory', protect, restrictTo(1, 7), partnerServiceController.getMyInventory);

// Route thêm dịch vụ vào kho (yêu cầu duyệt)
router.post('/', protect, restrictTo(1, 7), upload.single('image'), partnerServiceController.addServiceToInventory);

// Route xóa mềm dịch vụ
router.delete('/:id', protect, restrictTo(1, 7), partnerServiceController.deletePartnerService);
// Route cập nhật dịch vụ
router.put('/:id', protect, restrictTo(1, 7), partnerServiceController.updatePartnerService);
router.get('/', partnerServiceController.getServicesByDestination);

module.exports = router;