const express = require('express');
const router = express.Router();
const placeController = require('../controllers/placeController');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const { cloudinaryUploadMiddleware } = require('../../shared-cloudinary');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '../../shared-uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDir); // Lưu vào thư mục shared-uploads chung
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + '-' + file.originalname);
    }
});
const upload = multer({ storage: storage });
// Get all places (admin/manager view with partner info)
router.get('/all', placeController.getAllPlaces);

// Get places by destination (for tour designers)
router.get('/', placeController.getPlacesByDestination);

// Create place
router.post('/', protect, restrictTo(1, 3), upload.single('image'), cloudinaryUploadMiddleware('travelvn/places'), placeController.createPlace);

// Update place
router.put('/:id', protect, restrictTo(1, 3), upload.single('image'), cloudinaryUploadMiddleware('travelvn/places'), placeController.updatePlace);

// Delete place
router.delete('/:id', protect, restrictTo(1, 3), placeController.deletePlace);

module.exports = router;
