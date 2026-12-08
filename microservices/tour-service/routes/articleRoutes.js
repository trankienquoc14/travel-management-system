const express = require('express');
const router = express.Router();
const articleController = require('../controllers/articleController');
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
const upload = multer({ storage });

router.get('/', articleController.getArticles);
router.get('/:slug', articleController.getArticleBySlug);

router.post(
  '/',
  protect,
  restrictTo(1, 4),
  upload.single('image'),
  cloudinaryUploadMiddleware('travelvn/articles'),
  articleController.createArticle
);

router.put(
  '/:id',
  protect,
  restrictTo(1, 4),
  upload.single('image'),
  cloudinaryUploadMiddleware('travelvn/articles'),
  articleController.updateArticle
);

router.delete('/:id', protect, restrictTo(1, 4), articleController.deleteArticle);

module.exports = router;
