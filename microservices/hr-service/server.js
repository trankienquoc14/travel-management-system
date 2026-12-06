const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = express();

app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ limit: '15mb', extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const sequelize = require('./config/database');
const hrRoutes = require('./routes/hrRoutes');
const staffRoutes = require('./routes/staffRoutes');
const guideRoutes = require('./routes/guideRoutes');
const partnerRoutes = require('./routes/partnerRoutes');
const partnerServiceRoutes = require('./routes/partnerServiceRoutes');
const serviceRoutes = require('./routes/serviceRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const driverRoutes = require('./routes/driverRoutes');

// Cấu hình routes
app.use('/api/hr', hrRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/staff/schedule', scheduleRoutes);
app.use('/api/guide', guideRoutes);
app.use('/api/driver', driverRoutes);
app.use('/api/partners', partnerRoutes);
app.use('/api/partner-services', partnerServiceRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Global error handler (trả về JSON rõ ràng cho lỗi Multer / middleware)
app.use((err, req, res, next) => {
  console.error('❌ [HR Service] Middleware Error:', err.message);
  const statusCode = err.code === 'LIMIT_FILE_SIZE' ? 400 : (err.status || 500);
  const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Kích thước ảnh vượt quá giới hạn 15MB!' : (err.message || 'Lỗi máy chủ HR Service');
  res.status(statusCode).json({ success: false, message: msg });
});

const PORT = process.env.HR_SERVICE_PORT || 5004;

sequelize.authenticate()
  .then(() => {
    console.log('✅ HR Service đã kết nối MySQL Database thành công!');
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 HR Service đang chạy tại http://localhost:${PORT}`);
    });
  })
  .catch(err => {
    console.error('❌ [HR Service] Lỗi kết nối Database:', err.message);
    app.listen(PORT, '0.0.0.0', () => {
      console.warn(`⚠️ [HR Service] Đang chạy cổng ${PORT} (chờ kết nối Database)...`);
    });
  });
