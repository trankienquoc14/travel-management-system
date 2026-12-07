const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Đảm bảo thư mục uploads tồn tại
const uploadDir = path.join(__dirname, '..', '..', 'shared-uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname) || '';
        const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
        cb(null, filename);
    }
});

const fileFilter = (req, file, cb) => {
    // Chỉ chấp nhận ảnh an toàn (chặn SVG để tránh Stored XSS)
    const isSvg = (file.mimetype || '').toLowerCase() === 'image/svg+xml' || /\.svg$/i.test(file.originalname || '');
    if (file.mimetype && file.mimetype.startsWith('image/') && !isSvg) {
        cb(null, true);
    } else {
        cb(new Error('Chỉ cho phép tải lên file ảnh hợp lệ (JPG, PNG, WEBP, GIF)'), false);
    }
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 15 * 1024 * 1024 // 15MB
    }
});

module.exports = upload;

