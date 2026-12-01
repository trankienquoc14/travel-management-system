const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const parseCloudinaryConfig = () => {
    // Ưu tiên 3 biến môi trường chuẩn của Cloudinary
    let cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
    let apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
    let apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

    // Hỗ trợ định dạng CLOUDINARY_URL=cloudinary://api_key:api_secret@cloud_name
    if ((!cloudName || !apiKey || !apiSecret) && process.env.CLOUDINARY_URL) {
        const match = String(process.env.CLOUDINARY_URL).trim().match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
        if (match) {
            apiKey = apiKey || match[1];
            apiSecret = apiSecret || match[2];
            cloudName = cloudName || match[3];
        }
    }

    return {
        cloudName,
        apiKey,
        apiSecret,
        enabled: Boolean(cloudName && apiKey && apiSecret)
    };
};

const isCloudinaryConfigured = () => parseCloudinaryConfig().enabled;

/**
 * Tải một file từ ổ đĩa tạm lên Cloudinary bằng REST API chính thức (không phụ thuộc SDK ngoài).
 * Trả về secure_url nếu thành công, hoặc null nếu chưa cấu hình / lỗi mạng (để fallback an toàn).
 */
const uploadFileToCloudinary = async (filePath, folder = 'travelvn') => {
    const config = parseCloudinaryConfig();
    if (!config.enabled || !filePath) return null;

    try {
        const fileBuffer = await fs.promises.readFile(filePath);
        const timestamp = Math.floor(Date.now() / 1000);
        const paramsToSign = `folder=${folder}&timestamp=${timestamp}${config.apiSecret}`;
        const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

        const ext = path.extname(filePath).toLowerCase();
        const mimeMap = {
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
            '.webp': 'image/webp',
            '.gif': 'image/gif',
            '.svg': 'image/svg+xml'
        };
        const mimeType = mimeMap[ext] || 'application/octet-stream';
        const blob = new Blob([fileBuffer], { type: mimeType });

        const formData = new FormData();
        formData.append('file', blob, path.basename(filePath));
        formData.append('api_key', config.apiKey);
        formData.append('timestamp', String(timestamp));
        formData.append('folder', folder);
        formData.append('signature', signature);

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 25000);

        const response = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`, {
            method: 'POST',
            body: formData,
            signal: controller.signal
        });
        clearTimeout(timeoutId);

        const data = await response.json();
        if (!response.ok || !data.secure_url) {
            console.warn('⚠️ [Cloudinary] Upload thất bại, giữ fallback local:', data?.error?.message || response.status);
            return null;
        }

        // Xóa file tạm trên server sau khi đã lưu thành công trên Cloudinary
        fs.promises.unlink(filePath).catch(() => {});
        return data.secure_url;
    } catch (error) {
        console.warn('⚠️ [Cloudinary] Lỗi kết nối upload, giữ fallback local:', error.message);
        return null;
    }
};

/**
 * Express middleware chạy ngay sau Multer để tự động đẩy req.file / req.files lên Cloudinary.
 * Gán thêm thuộc tính `file.cloudinaryUrl` nếu upload thành công.
 */
const cloudinaryUploadMiddleware = (folder = 'travelvn') => {
    return async (req, res, next) => {
        if (!isCloudinaryConfigured()) {
            return next();
        }

        try {
            const tasks = [];

            if (req.file && req.file.path) {
                tasks.push(
                    uploadFileToCloudinary(req.file.path, folder).then((url) => {
                        if (url) req.file.cloudinaryUrl = url;
                    })
                );
            }

            if (req.files) {
                const fileList = Array.isArray(req.files)
                    ? req.files
                    : Object.values(req.files).flat();

                for (const file of fileList) {
                    if (file && file.path) {
                        tasks.push(
                            uploadFileToCloudinary(file.path, folder).then((url) => {
                                if (url) file.cloudinaryUrl = url;
                            })
                        );
                    }
                }
            }

            if (tasks.length > 0) {
                await Promise.all(tasks);
            }
        } catch (err) {
            console.warn('⚠️ [Cloudinary Middleware] Error:', err.message);
        }

        return next();
    };
};

const resolveUploadedFileUrl = (file) => {
    if (!file) return '';
    return file.cloudinaryUrl || `/uploads/${file.filename}`;
};

module.exports = {
    isCloudinaryConfigured,
    uploadFileToCloudinary,
    cloudinaryUploadMiddleware,
    resolveUploadedFileUrl
};
