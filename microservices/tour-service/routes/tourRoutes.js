const express = require('express');
const router = express.Router();
const tourController = require('../controllers/tourController');
const vehicleController = require('../controllers/vehicleController');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const { cloudinaryUploadMiddleware } = require('../../shared-cloudinary');

// === CẤU HÌNH MULTER ĐỂ LƯU ẢNH UPLOAD ===
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '../../shared-uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// 1. CÁC ROUTE KHÁCH HÀNG (PUBLIC API & AI DATA COLLECTOR)
router.get('/', tourController.getAllTours);
router.post('/preferences', tourController.saveCustomerPreferences);
router.post('/behavior-log', tourController.logCustomerBehavior);

// 2. CÁC ROUTE QUẢN LÝ VẬN HÀNH (Chỉ Staff, Manager, Admin)
router.post('/design', protect, restrictTo(1, 3, 4), upload.any(), cloudinaryUploadMiddleware('travelvn/tours'), tourController.saveFixedTourDesign);

// --- STAFF ROUTES (RBAC Protected) ---
router.get('/staff/tours', protect, restrictTo(1, 3, 4), tourController.getAllFixedTours);
router.post('/staff/tours', protect, restrictTo(1, 3, 4), upload.any(), cloudinaryUploadMiddleware('travelvn/tours'), tourController.saveFixedTourDesign);
router.put('/staff/tours/:id', protect, restrictTo(1, 3, 4), upload.any(), cloudinaryUploadMiddleware('travelvn/tours'), tourController.saveFixedTourDesign);
router.put('/staff/tours/:id/status', protect, restrictTo(1, 3), tourController.updateTourStatus);
router.get('/staff/tours/:id', protect, restrictTo(1, 3, 4), tourController.getFixedTourById);
router.get('/staff/destination-resources', protect, restrictTo(1, 3, 4), tourController.getDestinationResources);

// Lấy chi tiết lịch trình vận hành
router.get('/admin/guide-schedule', protect, restrictTo(1, 3), tourController.getGuideSchedule);
router.get('/admin/vehicles', protect, restrictTo(1, 3), tourController.getVehicles);
router.get('/admin/:id', protect, restrictTo(1, 3), tourController.getTourOperationalDetail);
router.post('/admin/save', protect, restrictTo(1, 3), upload.single('image'), cloudinaryUploadMiddleware('travelvn/tours'), tourController.saveTourOperationalSchedule);

if (tourController.createTour) {
    router.post('/', protect, restrictTo(1, 3, 4), upload.single('image'), cloudinaryUploadMiddleware('travelvn/tours'), tourController.createTour);
}
if (tourController.updateTour) {
    router.put('/:id', protect, restrictTo(1, 3, 4), upload.single('image'), cloudinaryUploadMiddleware('travelvn/tours'), tourController.updateTour);
}

router.delete('/:id', protect, restrictTo(1, 3), tourController.deleteTour);

// === QUẢN LÝ SỰ CỐ TOUR (Dành cho Quản lý Tour & Admin) ===
router.get('/incidents/all', protect, restrictTo(1, 3), tourController.getAllIncidents);
router.put('/incidents/:id/status', protect, restrictTo(1, 3), tourController.updateIncidentStatus);
router.put('/admin/status/:id', protect, restrictTo(1, 3), tourController.updateTourStatus);
router.put('/admin/price/:id', protect, restrictTo(1, 3), tourController.updateTourPrice);

router.get('/operations/departures', protect, restrictTo(1, 3, 4), tourController.getOperationalDepartures);
router.post('/operations/departures/:id/decision', protect, restrictTo(1, 3), tourController.makeOperationalDecision);

// === HỆ THỐNG QUẢN LÝ ĐỘI XE & ĐIỀU XE TOUR ===
router.get('/fleet/public-vehicles', vehicleController.getAllVehicles);
router.get('/fleet/vehicles', protect, vehicleController.getAllVehicles);
router.post('/fleet/vehicles', protect, restrictTo(1, 3), upload.single('image'), cloudinaryUploadMiddleware('travelvn/vehicles'), vehicleController.createVehicle);
router.put('/fleet/vehicles/:id', protect, restrictTo(1, 3), upload.single('image'), cloudinaryUploadMiddleware('travelvn/vehicles'), vehicleController.updateVehicle);
router.delete('/fleet/vehicles/:id', protect, restrictTo(1, 3), vehicleController.deleteVehicle);

router.get('/fleet/available-vehicles', protect, vehicleController.getAvailableVehicles);
router.post('/fleet/dispatch', protect, restrictTo(1, 3), vehicleController.dispatchVehicle);
router.post('/fleet/maintenance', protect, restrictTo(1, 3), vehicleController.createMaintenance);
router.get('/fleet/driver-assigned', protect, vehicleController.getDriverAssignedTours);


// ==========================================
// OFFICE STAFF VEHICLE FUNCTIONS
// ==========================================
router.put('/fleet/staff/vehicles/:id/status', protect, restrictTo(1, 3, 4), vehicleController.updateVehicleStatusStaff);
router.get('/fleet/staff/incidents', protect, restrictTo(1, 3, 4), vehicleController.getDriverIncidentsStaff);
router.put('/fleet/staff/incidents/:id', protect, restrictTo(1, 3, 4), vehicleController.updateDriverIncidentStaff);
router.get('/fleet/staff/vehicles/:id/history', protect, restrictTo(1, 3, 4), vehicleController.getVehicleHistoryStaff);



// ==========================================
// HỆ THỐNG ĐÁNH GIÁ TOUR (TOUR REVIEWS & RATINGS)
// ==========================================
const reviewController = require('../controllers/reviewController');

const reviewUpload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // Giới hạn 5MB (Luồng 5.1)
    fileFilter: function (req, file, cb) {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];
        if (!allowedTypes.includes(file.mimetype)) {
            const err = new Error('INVALID_IMAGE_FORMAT');
            err.code = 'INVALID_IMAGE_FORMAT';
            return cb(err, false);
        }
        cb(null, true);
    }
});

const handleReviewUpload = (req, res, next) => {
    reviewUpload.array('images', 5)(req, res, function (err) {
        if (err) {
            if (err.code === 'LIMIT_FILE_SIZE' || err.code === 'INVALID_IMAGE_FORMAT') {
                return res.status(400).json({
                    success: false,
                    message: 'Ảnh đính kèm có dung lượng quá lớn (> 5MB) hoặc không đúng định dạng ảnh.'
                });
            }
            return res.status(400).json({
                success: false,
                message: 'Lỗi tải ảnh: ' + err.message
            });
        }
        next();
    });
};

router.get('/:id/reviews', reviewController.getTourReviews);
router.get('/:id/my-review', protect, reviewController.getMyReviewForTour);
router.post('/:id/reviews', protect, handleReviewUpload, cloudinaryUploadMiddleware('travelvn/reviews'), reviewController.submitTourReview);

router.get('/:id', tourController.getTourById);

module.exports = router;