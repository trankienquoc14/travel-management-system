const express = require('express');
const router = express.Router();
const driverController = require('../controllers/driverController');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const multer = require('multer');
const path = require('path');

// Cấu hình lưu trữ ảnh kê khai chi phí & báo cáo sự cố xe vào thư mục chia sẻ
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, '../../shared-uploads'));
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'driver-' + uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 } // Tối đa 5MB theo đặc tả
});

// Lưu ảnh hóa đơn chi phí vào bộ nhớ để chuyển thành Base64 Data URL lưu bền vững trong DB (tránh mất file khi Render restart)
const expenseMemoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

// Middleware xử lý lỗi upload vượt quá 5MB
const handleExpenseUpload = (req, res, next) => {
  expenseMemoryUpload.single('receipt_image')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          error_code: 'FILE_TOO_LARGE',
          message: 'Kích thước ảnh hóa đơn tối đa 5MB'
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || 'Lỗi tải ảnh hóa đơn/chứng từ'
      });
    }
    next();
  });
};

// Tất cả các tuyến đường của Tài xế đều bảo vệ bằng JWT Token & phân quyền nội bộ
router.get('/all-drivers', protect, restrictTo(1, 2, 3, 4, 8), driverController.getAllDriversList);
router.get('/work', protect, restrictTo(1, 2, 3, 4, 8), driverController.getAssignedTrips);
router.get('/departures/:departureId/passengers', protect, restrictTo(1, 2, 3, 4, 8), driverController.getDeparturePassengers);
router.get('/tours/:tourId/itinerary', protect, restrictTo(1, 2, 3, 4, 8), driverController.getTripItinerary);
router.put('/departures/:departureId/status', protect, restrictTo(1, 3, 8), driverController.updateTripStatus);

// Chi phí chuyến đi (xăng dầu, cầu đường, đỗ xe, rửa xe, sửa chữa...)
router.get('/expenses/all', protect, restrictTo(1, 2), driverController.getAllTripExpenses);
router.put('/expenses/:expenseId/status', protect, restrictTo(1, 2), driverController.reviewTripExpense);
router.get('/departures/:departureId/expenses', protect, restrictTo(1, 2, 3, 4, 8), driverController.getTripExpenses);
router.post('/expenses', protect, restrictTo(1, 3, 8), handleExpenseUpload, driverController.createTripExpense);

// Sự cố & bảo dưỡng xe
router.get('/departures/:departureId/incidents', protect, restrictTo(1, 2, 3, 4, 8), driverController.getVehicleIncidents);
router.post('/incidents', protect, restrictTo(1, 3, 8), upload.single('image'), driverController.reportVehicleIncident);

module.exports = router;
