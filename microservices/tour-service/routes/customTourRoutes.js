const express = require('express');
const router = express.Router();
const customTourController = require('../controllers/customTourController');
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
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({ storage: storage });

// Route dành cho Khách hàng
router.post('/request', protect, customTourController.createCustomRequest);
router.get('/requests/pending/staff', protect, restrictTo(1, 2, 3, 4), customTourController.getStaffPendingTours);
router.put('/requests/:id/customer-action', protect, customTourController.updateCustomerAction);
router.put('/requests/:id/accept', protect, (req, res, next) => {
  req.body.action = 'Accept';
  return customTourController.updateCustomerAction(req, res, next);
});
router.post('/quotes/:quoteId/respond', protect, customTourController.updateCustomerAction);
router.post('/quotes/:quoteId/book', protect, customTourController.bookCustomTourQuote);
router.get('/my-quotes', protect, customTourController.getAllRequests);

// Alias route cho Quotation creation từ test/API
router.post('/quote', protect, restrictTo(1, 2, 3, 4), (req, res, next) => {
  req.params.id = req.body.request_id;
  req.body.quoted_price = req.body.total_amount;
  req.body.staff_note = req.body.quote_details;
  return customTourController.quoteRequest(req, res, next);
});

// Route dành cho Nhân viên/Quản lý
router.get('/requests', protect, restrictTo(1, 2, 3, 4), customTourController.getAllRequests);
router.put('/requests/:id/quote', protect, restrictTo(1, 2, 3, 4), customTourController.quoteRequest);
router.put('/requests/:id/approve', protect, restrictTo(1, 2, 3, 4), customTourController.approveRequest);
router.put('/requests/:id/reject', protect, restrictTo(1, 2, 3, 4), customTourController.rejectRequest);
router.post('/requests/:id/send-notification', protect, restrictTo(1, 2, 3, 4), customTourController.sendNotification);
router.get('/services/:destination', customTourController.getDestinationExtraServices);
router.get('/requests/customer/:customerId', protect, customTourController.getCustomerRequests);

// --- NEW WORKFLOW ROUTES ---
router.post('/requests/:id/initial-quote', protect, restrictTo(1, 2, 3, 4), customTourController.sendInitialQuote);
router.post('/requests/:id/quote-draft', protect, restrictTo(1, 2, 3, 4), (req, res, next) => {
  req.body.is_draft = true;
  return customTourController.sendInitialQuote(req, res, next);
});
router.post('/requests/:id/submit-manager-quote', protect, restrictTo(1, 2, 3, 4), (req, res, next) => {
  req.body.send_to_manager = true;
  return customTourController.sendInitialQuote(req, res, next);
});
router.put('/requests/:id/start-design', protect, restrictTo(1, 2, 3, 4), customTourController.startDesigning);
router.post('/requests/:id/submit-manager', protect, restrictTo(1, 2, 3, 4), upload.any(), cloudinaryUploadMiddleware('travelvn/custom-tours'), customTourController.submitToManager);
router.post('/quotes/:quoteId/manager-review', protect, restrictTo(1, 2, 3), customTourController.managerReview);
router.post('/quotes/:quoteId/send-to-customer', protect, restrictTo(1, 2, 3, 4), customTourController.sendToCustomer);

module.exports = router;
