const express = require('express');
const router = express.Router();
const guideController = require('../controllers/guideController');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const multer = require('multer');
const path = require('path');

// Cấu hình lưu trữ tệp tin ảnh sự cố vào thư mục chia sẻ shared-uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, '../../shared-uploads'));
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'incident-' + uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });

// Tất cả các tuyến đường của Hướng dẫn viên đều cần có JWT Token & phân quyền nội bộ
router.get('/all-guides', protect, restrictTo(1, 2, 3, 4, 5), guideController.getAllGuidesList);
router.get('/work', protect, restrictTo(1, 2, 3, 4, 5), guideController.getAssignedWork);
router.get('/departures/:departureId/passengers', protect, restrictTo(1, 2, 3, 4, 5), guideController.getDeparturePassengers);
router.post('/passengers/:passengerId/checkin', protect, restrictTo(1, 3, 5), guideController.checkinPassenger);
router.post('/passengers/qr-checkin', protect, restrictTo(1, 3, 5), guideController.qrCheckinPassenger);
router.put('/departures/:departureId/status', protect, restrictTo(1, 3, 5), guideController.updateDepartureStatus);

// Hỗ trợ upload ảnh báo cáo sự cố
router.post('/incidents', protect, restrictTo(1, 3, 5), upload.single('image'), guideController.reportIncident);

router.get('/departures/:departureId/incidents', protect, restrictTo(1, 2, 3, 4, 5), guideController.getDepartureIncidents);
router.get('/tours/:tourId/itinerary', protect, restrictTo(1, 2, 3, 4, 5), guideController.getTourItinerary);
router.get('/profile', protect, restrictTo(1, 2, 3, 4, 5), guideController.getGuideProfile);

// Hỗ trợ cập nhật hành trình liên tục (Live Trip Updates)
router.get('/departures/:departureId/updates', protect, restrictTo(1, 2, 3, 4, 5), guideController.getDepartureUpdates);
router.post('/departures/:departureId/updates', protect, restrictTo(1, 3, 5), upload.single('image'), guideController.createDepartureUpdate);

// Hỗ trợ cập nhật giải quyết sự cố
router.put('/incidents/:id', protect, restrictTo(1, 3), guideController.updateIncidentStatus);

// Hỗ trợ Báo cáo tổng kết chuyến đi (Trip Execution Reports)
router.post('/departures/:departureId/reports', protect, restrictTo(1, 3, 5), guideController.submitTripReport);
router.get('/departures/:departureId/report-detail', protect, restrictTo(1, 2, 3, 4, 5), guideController.getTripReportDetail);
router.get('/all-reports', protect, restrictTo(1, 2, 3, 4, 5), guideController.getAllTripReports);
router.put('/reports/:reportId/approve', protect, restrictTo(1, 3), guideController.approveTripReport);

module.exports = router;

