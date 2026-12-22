const sequelize = require('../config/database');
const bcrypt = require('bcryptjs');
const { broadcastRealtime } = require('../../shared/realtimeNotifier');

const notifyHRChange = (type, data = {}) => {
  broadcastRealtime('realtime:dashboard', { type, ...data });
  broadcastRealtime('realtime:notification', { type, ...data });
};

// Tọa độ Trụ sở công ty (Tòa nhà VietTravel Tower, 190 Pasteur, Phường Võ Thị Sáu / Phường 6, Quận 3, TP. Hồ Chí Minh)
const COMPANY_OFFICE_COORDS = { lat: 10.784507, lng: 106.690842 };
const MAX_OFFICE_RADIUS_METERS = 500; // Bán kính 500m (đã cộng sai số GPS điện thoại/máy tính)

// Công thức Haversine tính khoảng cách giữa 2 tọa độ GPS (mét)
function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

// Tự động kiểm tra và nâng cấp CSDL cho Sinh trắc học FaceID vĩnh viễn & Tách vị trí Check-out
let schemaChecked = false;
const ensureBiometricAndAttendanceSchema = async () => {
  if (schemaChecked) return;
  try {
    // 1. Cột face_descriptor trong bảng users
    const [userCols] = await sequelize.query(`SHOW COLUMNS FROM users LIKE 'face_descriptor'`);
    if (userCols.length === 0) {
      await sequelize.query(`ALTER TABLE users ADD COLUMN face_descriptor TEXT NULL`);
      console.log('✅ Đã thêm cột face_descriptor vào bảng users');
    }
    // Nâng cấp cột avatar lên LONGTEXT để lưu cả ảnh Base64 vĩnh viễn
    try {
      await sequelize.query(`ALTER TABLE users MODIFY COLUMN avatar LONGTEXT NULL`);
    } catch (e) {}

    // 2. Cột checkout trong bảng timekeeping
    const [tCols] = await sequelize.query(`SHOW COLUMNS FROM timekeeping LIKE 'checkout_latitude'`);
    if (tCols.length === 0) {
      await sequelize.query(`
        ALTER TABLE timekeeping 
        ADD COLUMN checkout_latitude DECIMAL(10,8) NULL,
        ADD COLUMN checkout_longitude DECIMAL(11,8) NULL,
        ADD COLUMN checkout_location_address VARCHAR(255) NULL,
        ADD COLUMN checkout_face_image_url LONGTEXT NULL,
        ADD COLUMN checkout_match_confidence DECIMAL(5,2) NULL
      `);
      console.log('✅ Đã thêm các cột checkout location vào bảng timekeeping');
    }

    // Nâng cấp cột face_image_url & checkout_face_image_url lên LONGTEXT để lưu ảnh Base64 vĩnh viễn (tránh mất ảnh khi Render redeploy)
    try {
      await sequelize.query(`ALTER TABLE timekeeping MODIFY COLUMN face_image_url LONGTEXT NULL`);
      await sequelize.query(`ALTER TABLE timekeeping MODIFY COLUMN checkout_face_image_url LONGTEXT NULL`);
    } catch (e) {}

    // 3. Bảng company_settings lưu cấu hình vị trí văn phòng & bán kính
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS company_settings (
        setting_key VARCHAR(100) PRIMARY KEY,
        setting_value TEXT,
        description VARCHAR(255),
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    // Khởi tạo các giá trị mặc định nếu chưa có
    await sequelize.query(`
      INSERT IGNORE INTO company_settings (setting_key, setting_value, description) VALUES
      ('office_address', '190 Pasteur, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh', 'Địa chỉ trụ sở văn phòng'),
      ('office_latitude', '10.784507', 'Vĩ độ GPS trụ sở'),
      ('office_longitude', '106.690842', 'Kinh độ GPS trụ sở'),
      ('office_radius', '500', 'Bán kính chấm công tối đa (mét)')
    `);

    schemaChecked = true;
  } catch (err) {
    console.warn('Lỗi kiểm tra schema sinh trắc học & settings:', err.message);
  }
};
// Kích hoạt kiểm tra CSDL
ensureBiometricAndAttendanceSchema();

// Hàm lấy thông tin cấu hình trụ sở văn phòng từ CSDL
async function getOfficeSettingsHelper() {
  try {
    const [rows] = await sequelize.query(`
      SELECT setting_key, setting_value FROM company_settings 
      WHERE setting_key IN (
        'office_address', 'office_latitude', 'office_longitude', 'office_radius',
        'work_start_time', 'late_grace_minutes', 'work_end_time', 'earliest_checkin_time', 'working_days'
      )
    `);
    const map = {};
    if (rows && rows.length > 0) {
      rows.forEach(r => { map[r.setting_key] = r.setting_value; });
    }
    return {
      address: map.office_address || '190 Pasteur, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh',
      latitude: map.office_latitude ? parseFloat(map.office_latitude) : 10.784507,
      longitude: map.office_longitude ? parseFloat(map.office_longitude) : 106.690842,
      radius: map.office_radius ? parseInt(map.office_radius, 10) : 500,
      work_start_time: map.work_start_time || '08:00:00',
      late_grace_minutes: map.late_grace_minutes !== undefined ? parseInt(map.late_grace_minutes, 10) : 15,
      work_end_time: map.work_end_time || '17:00:00',
      earliest_checkin_time: map.earliest_checkin_time || '06:30:00',
      working_days: map.working_days || '1,2,3,4,5,6'
    };
  } catch (err) {
    return {
      address: '190 Pasteur, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh',
      latitude: 10.784507,
      longitude: 106.690842,
      radius: 500,
      work_start_time: '08:00:00',
      late_grace_minutes: 15,
      work_end_time: '17:00:00',
      earliest_checkin_time: '06:30:00',
      working_days: '1,2,3,4,5,6'
    };
  }
}

// 1. Lấy danh sách nhân viên
exports.getAllEmployees = async (req, res) => {
  try {
    const [employees] = await sequelize.query(`
      SELECT u.user_id, u.role_id, u.full_name, u.email, u.phone, u.avatar, u.gender, u.date_of_birth, u.status, u.created_at, r.role_name,
        CASE WHEN u.face_descriptor IS NOT NULL AND u.face_descriptor != '' THEN 1 ELSE 0 END AS has_face_id
      FROM users u 
      JOIN roles r ON u.role_id = r.role_id 
      WHERE u.role_id NOT IN (6, 7) 
      ORDER BY u.user_id DESC
    `);

    res.status(200).json({
      success: true,
      data: employees
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Helper kiểm tra dữ liệu đầu vào khi thêm/cập nhật nhân sự
const validateEmployeePayload = ({ full_name, email, password, phone, date_of_birth, status, isUpdate = false }) => {
  const cleanName = String(full_name || '').trim();
  if (!cleanName || cleanName.length < 2) {
    return 'Họ và tên phải có ít nhất 2 ký tự!';
  }
  if (cleanName.length > 100) {
    return 'Họ và tên không được vượt quá 100 ký tự!';
  }
  if (/^\d+$/.test(cleanName)) {
    return 'Họ và tên không hợp lệ (không thể chỉ chứa chữ số)!';
  }

  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return 'Email không đúng định dạng!';
  }

  if (!isUpdate) {
    if (!password || String(password).length < 6) {
      return 'Mật khẩu phải có ít nhất 6 ký tự!';
    }
  } else if (password && String(password).length < 6) {
    return 'Mật khẩu mới phải có ít nhất 6 ký tự!';
  }

  const cleanPhone = String(phone || '').trim();
  if (!isUpdate && !cleanPhone) {
    return 'Vui lòng nhập số điện thoại nhân viên!';
  }
  if (cleanPhone && !/^0(3|5|7|8|9)\d{8}$/.test(cleanPhone)) {
    return 'Số điện thoại phải gồm 10 chữ số hợp lệ tại Việt Nam (bắt đầu bằng 03, 05, 07, 08, 09)!';
  }

  if (date_of_birth) {
    const dob = new Date(date_of_birth);
    const today = new Date();
    if (isNaN(dob.getTime())) {
      return 'Ngày sinh không hợp lệ!';
    }
    if (dob > today) {
      return 'Ngày sinh không được lớn hơn ngày hiện tại!';
    }
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
      age--;
    }
    if (age < 18) {
      return 'Nhân viên phải đủ 18 tuổi trở lên!';
    }
    if (age > 100) {
      return 'Ngày sinh không hợp lệ (tuổi vượt quá 100)!';
    }
  }

  if (status && !['Active', 'Inactive', 'Blocked'].includes(status)) {
    return 'Trạng thái tài khoản không hợp lệ!';
  }

  return null;
};

// 2. Thêm nhân viên mới
exports.createEmployee = async (req, res) => {
  try {
    const {
      role_id,
      full_name,
      email,
      password,
      phone,
      gender,
      date_of_birth,
      status = 'Active'
    } = req.body;

    const validationError = validateEmployeePayload({
      full_name,
      email,
      password,
      phone,
      date_of_birth,
      status,
      isUpdate: false
    });
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const cleanName = String(full_name).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPhone = String(phone || '').trim();

    // Kiểm tra email tồn tại
    const [existing] = await sequelize.query(
      'SELECT user_id FROM users WHERE LOWER(email) = ?',
      { replacements: [cleanEmail] }
    );

    if (existing.length > 0) {
      return res.status(400).json({ success: false, message: 'Email đã tồn tại trên hệ thống!' });
    }

    // Kiểm tra số điện thoại trùng lặp
    if (cleanPhone) {
      const [existingPhone] = await sequelize.query(
        'SELECT user_id FROM users WHERE phone = ?',
        { replacements: [cleanPhone] }
      );
      if (existingPhone.length > 0) {
        return res.status(400).json({ success: false, message: 'Số điện thoại đã được sử dụng bởi tài khoản khác!' });
      }
    }

    // Mã hóa mật khẩu
    const password_hash = await bcrypt.hash(password, 10);

    // Mặc định role_id = 4 (Office Staff) nếu HR không chọn/không có role_id (không cho phép tạo Customer tại đây)
    const targetRoleId = role_id && Number(role_id) !== 6 ? Number(role_id) : 4;
    const actorRoleId = Number(req.user?.role_id || req.user?.role || 0);
    if (actorRoleId !== 1 && targetRoleId === 1) {
      return res.status(403).json({ success: false, message: 'Chỉ Administrator mới có quyền tạo tài khoản Admin!' });
    }

    const [insUser] = await sequelize.query(`
      INSERT INTO users (role_id, full_name, email, password_hash, phone, gender, date_of_birth, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    `, {
      replacements: [targetRoleId, cleanName, cleanEmail, password_hash, cleanPhone || null, gender || null, date_of_birth || null, status]
    });

    if (targetRoleId === 5 && insUser) {
      await sequelize.query(
        `INSERT INTO guides (user_id, license_number, experience_years)
         SELECT ?, ?, 1 FROM DUAL
         WHERE NOT EXISTS (SELECT 1 FROM guides WHERE user_id = ?)`,
        { replacements: [insUser, `HDV-${String(insUser).padStart(3, '0')}`, insUser] }
      );
    }

    notifyHRChange('hr_employee_created');
    res.status(201).json({
      success: true,
      message: 'Thêm nhân viên thành công!'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 3. Cập nhật thông tin nhân viên (Bảo lưu role_id cũ nếu không truyền role_id mới)
exports.updateEmployee = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      role_id,
      full_name,
      email,
      password,
      phone,
      gender,
      date_of_birth,
      status
    } = req.body;

    const validationError = validateEmployeePayload({
      full_name,
      email,
      password,
      phone,
      date_of_birth,
      status,
      isUpdate: true
    });
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const cleanName = String(full_name).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPhone = String(phone || '').trim();

    // Kiểm tra quyền HR Manager không được sửa tài khoản Admin hoặc nâng cấp lên Admin
    const actorRoleId = Number(req.user?.role_id || req.user?.role || 0);
    const [targetUserRows] = await sequelize.query('SELECT role_id FROM users WHERE user_id = ? LIMIT 1', { replacements: [id] });
    if (targetUserRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên!' });
    }
    if (actorRoleId !== 1 && (Number(targetUserRows[0].role_id) === 1 || Number(role_id) === 1)) {
      return res.status(403).json({ success: false, message: 'Chỉ Administrator mới có quyền chỉnh sửa tài khoản Admin!' });
    }

    // Kiểm tra email trùng lặp với người khác
    const [existing] = await sequelize.query(
      'SELECT user_id, role_id FROM users WHERE LOWER(email) = ? AND user_id != ?',
      { replacements: [cleanEmail, id] }
    );

    if (existing.length > 0) {
      return res.status(400).json({ success: false, message: 'Email đã được sử dụng bởi người dùng khác!' });
    }

    // Kiểm tra SĐT trùng lặp với người khác
    if (cleanPhone) {
      const [existingPhone] = await sequelize.query(
        'SELECT user_id FROM users WHERE phone = ? AND user_id != ?',
        { replacements: [cleanPhone, id] }
      );
      if (existingPhone.length > 0) {
        return res.status(400).json({ success: false, message: 'Số điện thoại đã được sử dụng bởi người dùng khác!' });
      }
    }

    if (password) {
      // Có cập nhật mật khẩu
      const password_hash = await bcrypt.hash(password, 10);
      await sequelize.query(`
        UPDATE users 
        SET role_id = COALESCE(?, role_id), full_name = ?, email = ?, password_hash = ?, phone = ?, gender = ?, date_of_birth = ?, status = ?, updated_at = NOW()
        WHERE user_id = ?
      `, {
        replacements: [role_id || null, cleanName, cleanEmail, password_hash, cleanPhone || null, gender || null, date_of_birth || null, status, id]
      });
    } else {
      // Không cập nhật mật khẩu
      await sequelize.query(`
        UPDATE users 
        SET role_id = COALESCE(?, role_id), full_name = ?, email = ?, phone = ?, gender = ?, date_of_birth = ?, status = ?, updated_at = NOW()
        WHERE user_id = ?
      `, {
        replacements: [role_id || null, cleanName, cleanEmail, cleanPhone || null, gender || null, date_of_birth || null, status, id]
      });
    }

    if (Number(role_id) === 5) {
      await sequelize.query(
        `INSERT INTO guides (user_id, license_number, experience_years)
         SELECT ?, ?, 1 FROM DUAL
         WHERE NOT EXISTS (SELECT 1 FROM guides WHERE user_id = ?)`,
        { replacements: [id, `HDV-${String(id).padStart(3, '0')}`, id] }
      );
    }

    notifyHRChange('hr_employee_updated', { employeeId: id });
    res.status(200).json({
      success: true,
      message: 'Cập nhật nhân viên thành công!'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 4. Xóa nhân viên
exports.deleteEmployee = async (req, res) => {
  try {
    const { id } = req.params;

    // Kiểm tra nếu xóa chính mình
    if (Number(id) === Number(req.user.user_id)) {
      return res.status(400).json({ success: false, message: 'Bạn không thể tự xóa tài khoản của chính mình!' });
    }

    const actorRoleId = Number(req.user?.role_id || req.user?.role || 0);
    const [targetUserRows] = await sequelize.query('SELECT role_id FROM users WHERE user_id = ? LIMIT 1', { replacements: [id] });
    if (targetUserRows.length > 0 && actorRoleId !== 1 && Number(targetUserRows[0].role_id) === 1) {
      return res.status(403).json({ success: false, message: 'Chỉ Administrator mới có quyền xóa tài khoản Admin!' });
    }

    await sequelize.query('DELETE FROM users WHERE user_id = ?', {
      replacements: [id]
    });

    notifyHRChange('hr_employee_deleted', { employeeId: id });
    res.status(200).json({
      success: true,
      message: 'Xóa nhân viên thành công!'
    });
  } catch (error) {
    // Xử lý lỗi khóa ngoại
    if (error.original && error.original.errno === 1451) {
      return res.status(400).json({
        success: false,
        message: 'Không thể xóa nhân viên này vì đang liên kết với các dữ liệu khác (như điều hành tour, đánh giá, yêu cầu dịch vụ...). Hãy chuyển trạng thái sang Blocked hoặc Inactive.'
      });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

// 5. Lấy danh sách đánh giá hiệu suất nhân viên
exports.getAllPerformanceReviews = async (req, res) => {
  try {
    const [reviews] = await sequelize.query(`
      SELECT pr.*, u.full_name as employee_name, r.role_name as employee_role, u2.full_name as reviewer_name 
      FROM performance_reviews pr 
      LEFT JOIN users u ON pr.employee_id = u.user_id 
      LEFT JOIN roles r ON u.role_id = r.role_id 
      LEFT JOIN users u2 ON pr.reviewer_id = u2.user_id 
      ORDER BY pr.performance_id DESC
    `);

    res.status(200).json({
      success: true,
      data: reviews
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 6. Thêm đánh giá hiệu suất nhân viên
exports.createPerformanceReview = async (req, res) => {
  try {
    const {
      employee_id,
      score,
      comment,
      review_date
    } = req.body;

    const reviewer_id = req.user.user_id;

    await sequelize.query(`
      INSERT INTO performance_reviews (employee_id, reviewer_id, score, comment, review_date)
      VALUES (?, ?, ?, ?, ?)
    `, {
      replacements: [employee_id, reviewer_id, score, comment, review_date || new Date().toISOString().slice(0, 10)]
    });

    notifyHRChange('hr_performance_created');
    res.status(201).json({
      success: true,
      message: 'Thêm đánh giá nhân sự thành công!'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 7. Lấy danh sách khách hàng (role_id = 6)
exports.getAllCustomers = async (req, res) => {
  try {
    const [customers] = await sequelize.query(`
      SELECT u.user_id, u.role_id, u.full_name, u.email, u.phone, u.avatar, u.gender, u.date_of_birth, u.status, u.created_at, r.role_name 
      FROM users u 
      JOIN roles r ON u.role_id = r.role_id 
      WHERE u.role_id = 6 
      ORDER BY u.user_id DESC
    `);

    res.status(200).json({
      success: true,
      data: customers
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 8. Thêm khách hàng mới
exports.createCustomer = async (req, res) => {
  try {
    const {
      full_name,
      email,
      password,
      phone,
      gender,
      date_of_birth,
      status = 'Active'
    } = req.body;

    const [existing] = await sequelize.query(
      'SELECT user_id FROM users WHERE email = ?',
      { replacements: [email] }
    );

    if (existing.length > 0) {
      return res.status(400).json({ success: false, message: 'Email đã tồn tại trên hệ thống!' });
    }

    const password_hash = await bcrypt.hash(password || '123456', 10);

    await sequelize.query(`
      INSERT INTO users (role_id, full_name, email, password_hash, phone, gender, date_of_birth, status, created_at, updated_at)
      VALUES (6, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    `, {
      replacements: [full_name, email, password_hash, phone || null, gender || null, date_of_birth || null, status]
    });

    notifyHRChange('hr_customer_created');
    res.status(201).json({
      success: true,
      message: 'Thêm khách hàng thành công!'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 9. Cập nhật thông tin khách hàng
exports.updateCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      full_name,
      email,
      password,
      phone,
      gender,
      date_of_birth,
      status
    } = req.body;

    const [existing] = await sequelize.query(
      'SELECT user_id FROM users WHERE email = ? AND user_id != ?',
      { replacements: [email, id] }
    );

    if (existing.length > 0) {
      return res.status(400).json({ success: false, message: 'Email đã được sử dụng bởi người dùng khác!' });
    }

    if (password) {
      const password_hash = await bcrypt.hash(password, 10);
      await sequelize.query(`
        UPDATE users 
        SET full_name = ?, email = ?, password_hash = ?, phone = ?, gender = ?, date_of_birth = ?, status = ?, updated_at = NOW()
        WHERE user_id = ? AND role_id = 6
      `, {
        replacements: [full_name, email, password_hash, phone || null, gender || null, date_of_birth || null, status, id]
      });
    } else {
      await sequelize.query(`
        UPDATE users 
        SET full_name = ?, email = ?, phone = ?, gender = ?, date_of_birth = ?, status = ?, updated_at = NOW()
        WHERE user_id = ? AND role_id = 6
      `, {
        replacements: [full_name, email, phone || null, gender || null, date_of_birth || null, status, id]
      });
    }

    notifyHRChange('hr_customer_updated', { customerId: id });
    res.status(200).json({
      success: true,
      message: 'Cập nhật khách hàng thành công!'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 10. Xóa khách hàng
exports.deleteCustomer = async (req, res) => {
  try {
    const { id } = req.params;

    await sequelize.query('DELETE FROM users WHERE user_id = ? AND role_id = 6', {
      replacements: [id]
    });

    notifyHRChange('hr_customer_deleted', { customerId: id });
    res.status(200).json({
      success: true,
      message: 'Xóa khách hàng thành công!'
    });
  } catch (error) {
    if (error.original && error.original.errno === 1451) {
      return res.status(400).json({
        success: false,
        message: 'Không thể xóa khách hàng này vì đang liên kết với dữ liệu đặt tour, hóa đơn thanh toán... Hãy chuyển trạng thái tài khoản sang Blocked hoặc Inactive.'
      });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

// 11. Lấy thống kê hiệu suất dẫn đoàn của nhân viên (Dành cho Hướng dẫn viên)
exports.getEmployeeTourStats = async (req, res) => {
  try {
    const { id } = req.params; // user_id của nhân viên

    // 1. Kiểm tra vai trò của người dùng
    const [user] = await sequelize.query('SELECT role_id FROM users WHERE user_id = ?', {
      replacements: [id]
    });

    if (user.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng!' });
    }

    const roleId = user[0].role_id;
    if (roleId !== 5) {
      // Không phải Hướng dẫn viên
      return res.status(200).json({
        success: true,
        isGuide: false,
        message: 'Nhân sự này không thuộc vai trò Hướng dẫn viên, không có dữ liệu điều hành tour.'
      });
    }

    // 2. Lấy số lượng tour đã dẫn
    const [toursLed] = await sequelize.query(`
      SELECT COUNT(DISTINCT ga.departure_id) as count 
      FROM guide_assignments ga 
      JOIN guides g ON ga.guide_id = g.guide_id 
      WHERE g.user_id = ?
    `, { replacements: [id] });

    // 3. Lấy tổng số hành khách đã dẫn dắt (Confirmed bookings)
    const [passengersGuided] = await sequelize.query(`
      SELECT COALESCE(SUM(b.num_people), 0) as count 
      FROM guide_assignments ga 
      JOIN guides g ON ga.guide_id = g.guide_id 
      JOIN bookings b ON ga.departure_id = b.departure_id 
      WHERE g.user_id = ? AND b.booking_status = 'Confirmed'
    `, { replacements: [id] });

    // 4. Lấy điểm đánh giá trung bình từ khách hàng cho các tour mà HDV này từng dẫn
    const [avgRating] = await sequelize.query(`
      SELECT AVG(r.rating) as avg 
      FROM reviews r
      WHERE r.tour_id IN (
        SELECT DISTINCT d.tour_id 
        FROM guide_assignments ga 
        JOIN guides g ON ga.guide_id = g.guide_id 
        JOIN departures d ON ga.departure_id = d.departure_id 
        WHERE g.user_id = ?
      )
    `, { replacements: [id] });

    // 5. Lấy tổng số sự cố đã báo cáo
    const [incidentsCount] = await sequelize.query(`
      SELECT COUNT(*) as count 
      FROM incident_reports ir 
      JOIN guides g ON ir.guide_id = g.guide_id 
      WHERE g.user_id = ?
    `, { replacements: [id] });

    // 6. Lấy danh sách các chuyến đi thực tế của HDV này
    const [departuresList] = await sequelize.query(`
      SELECT 
        d.departure_id, d.departure_date, d.status, t.tour_name, t.tour_id,
        (SELECT COALESCE(SUM(b.num_people), 0) FROM bookings b WHERE b.departure_id = d.departure_id AND b.booking_status = 'Confirmed') as passenger_count,
        (SELECT COUNT(*) FROM incident_reports ir WHERE ir.departure_id = d.departure_id) as incident_count
      FROM guide_assignments ga
      JOIN guides g ON ga.guide_id = g.guide_id
      JOIN departures d ON ga.departure_id = d.departure_id
      JOIN tours t ON d.tour_id = t.tour_id
      WHERE g.user_id = ?
      ORDER BY d.departure_date DESC
    `, { replacements: [id] });

    res.status(200).json({
      success: true,
      isGuide: true,
      data: {
        toursCount: toursLed[0].count || 0,
        passengersCount: passengersGuided[0].count || 0,
        averageRating: avgRating[0].avg ? parseFloat(avgRating[0].avg).toFixed(1) : '—',
        incidentsCount: incidentsCount[0].count || 0,
        departures: departuresList
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 12. Lấy danh sách chấm công của nhân viên theo ngày
exports.getAttendance = async (req, res) => {
  try {
    const { date } = req.query;
    if (!date) return res.status(400).json({ success: false, message: 'Thiếu ngày chấm công!' });

    try {
      const [attendance] = await sequelize.query(`
        SELECT 
          u.user_id, u.full_name, u.email, r.role_name,
          t.timekeeping_id, t.status, t.check_in, t.check_out, t.notes,
          t.latitude, t.longitude, t.location_address, t.device_info,
          t.face_image_url, t.face_verified, t.match_confidence,
          t.checkout_latitude, t.checkout_longitude, t.checkout_location_address,
          t.checkout_face_image_url, t.checkout_match_confidence
        FROM users u
        JOIN roles r ON u.role_id = r.role_id
        LEFT JOIN timekeeping t ON u.user_id = t.employee_id AND t.work_date = ?
          AND NOT (COALESCE(t.notes, '') LIKE 'Tự động chốt công ngày đi tour%' AND COALESCE(t.face_verified, 0) = 0)
        WHERE u.role_id IN (2, 3, 4, 5, 8) AND u.status = 'Active'
        ORDER BY u.user_id ASC
      `, { replacements: [date] });

      res.status(200).json({
        success: true,
        needs_db_migration: false,
        data: attendance
      });
    } catch (innerError) {
      // Nếu chưa có bảng timekeeping trong CSDL, trả về danh sách nhân sự trống kèm flag cảnh báo
      if (innerError.original && (innerError.original.errno === 1146 || innerError.original.code === 'ER_NO_SUCH_TABLE')) {
        const [employees] = await sequelize.query(`
          SELECT 
            u.user_id, u.full_name, u.email, r.role_name,
            NULL as timekeeping_id, NULL as status, NULL as check_in, NULL as check_out, NULL as notes
          FROM users u
          JOIN roles r ON u.role_id = r.role_id
          WHERE u.role_id IN (2, 3, 4, 5, 8) AND u.status = 'Active'
          ORDER BY u.user_id ASC
        `);
        return res.status(200).json({
          success: true,
          needs_db_migration: true,
          data: employees
        });
      }
      throw innerError;
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getTodayVN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

// Helper: Đồng bộ lại số ngày công thực tế vào bảng lương Nháp (Draft) khi có check-in/out, duyệt đơn hoặc HR cập nhật công
const syncEmployeeDraftPayrollDays = async (employeeId, yearMonth) => {
  if (!employeeId || !yearMonth) return;
  try {
    const todayVN = getTodayVN();
    const [empRows] = await sequelize.query(
      `SELECT role_id FROM users WHERE user_id = ? LIMIT 1`,
      { replacements: [employeeId] }
    );
    if (!empRows.length) return;
    const roleId = Number(empRows[0].role_id);
    if (roleId === 5 || roleId === 8) return; // HDV và Tài xế tính công theo tour/chuyến

    const [calcRows] = await sequelize.query(`
      SELECT LEAST(26.0, COALESCE(SUM(day_credit), 0)) AS calculated_days
      FROM (
        SELECT
          DATE(work_date) AS work_day,
          MAX(
            CASE
              WHEN status IN ('Present', 'Late')
                AND DATE(work_date) <= ?
                AND check_in IS NOT NULL AND check_in != ''
                AND check_out IS NOT NULL AND check_out != ''
              THEN 1.0
              WHEN status IN ('Present', 'Late')
                AND DATE(work_date) <= ?
                AND check_in IS NOT NULL AND check_in != ''
              THEN 0.5
              WHEN status = 'Leave' THEN 0.5
              ELSE 0.0
            END
          ) AS day_credit
        FROM timekeeping
        WHERE employee_id = ?
          AND DATE_FORMAT(work_date, '%Y-%m') = ?
          AND (DATE(work_date) <= ? OR status = 'Leave')
          AND NOT (COALESCE(notes, '') LIKE 'Tự động chốt công ngày đi tour%' AND COALESCE(face_verified, 0) = 0)
        GROUP BY DATE(work_date)
      ) daily_work
    `, { replacements: [todayVN, todayVN, employeeId, yearMonth, todayVN] });

    const calculatedDays = parseFloat(calcRows[0]?.calculated_days || 0);
    await sequelize.query(`
      UPDATE payroll
      SET working_days = ?,
          net_salary = GREATEST(0, ROUND((COALESCE(base_salary, 0) / 26.0) * ? + COALESCE(allowance, 0) + COALESCE(bonus, 0) - COALESCE(deductions, 0)))
      WHERE employee_id = ? AND salary_month = ? AND status != 'Paid'
    `, { replacements: [calculatedDays, calculatedDays, employeeId, yearMonth] });
  } catch (err) {
    console.warn('Lưu ý syncEmployeeDraftPayrollDays:', err.message);
  }
};

// 13. Cập nhật hoặc thêm mới chấm công cho nhân viên
exports.updateAttendance = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const work_date = req.body.work_date || req.body.date;
    if (!work_date) {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: 'Thiếu ngày chấm công!' });
    }

    let attendance = req.body.attendance;
    if (!attendance && (req.body.user_id || req.body.employee_id)) {
      attendance = [{
        employee_id: req.body.user_id || req.body.employee_id,
        status: req.body.status,
        check_in: req.body.check_in,
        check_out: req.body.check_out,
        notes: req.body.notes
      }];
    }

    if (!attendance || !Array.isArray(attendance)) {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: 'Dữ liệu chấm công không hợp lệ!' });
    }

    try {
      for (const item of attendance) {
        const { employee_id, status, check_in, check_out, notes } = item;
        
        await sequelize.query(`
          INSERT INTO timekeeping (employee_id, work_date, status, check_in, check_out, notes)
          VALUES (?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            status = VALUES(status),
            check_in = VALUES(check_in),
            check_out = VALUES(check_out),
            notes = VALUES(notes)
        `, {
          replacements: [
            employee_id, 
            work_date, 
            status || 'Present', 
            check_in || null, 
            check_out || null, 
            notes || null
          ],
          transaction
        });
      }

      await transaction.commit();
      const targetYearMonth = String(work_date).slice(0, 7);
      for (const item of attendance) {
        if (item.employee_id) {
          await syncEmployeeDraftPayrollDays(item.employee_id, targetYearMonth);
        }
      }
      notifyHRChange('hr_attendance_updated');
      res.status(200).json({
        success: true,
        message: 'Lưu thông tin chấm công nhân viên thành công!'
      });
    } catch (innerError) {
      await transaction.rollback();
      if (innerError.original && (innerError.original.errno === 1146 || innerError.original.code === 'ER_NO_SUCH_TABLE')) {
        return res.status(400).json({
          success: false,
          needs_db_migration: true,
          message: 'Bảng timekeeping chưa tồn tại trong cơ sở dữ liệu. Vui lòng tạo bảng trước khi chấm công!'
        });
      }
      throw innerError;
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 14. Lấy bảng lương nhân viên theo tháng (YYYY-MM)
exports.getPayroll = async (req, res) => {
  try {
    const { month } = req.query; // Định dạng YYYY-MM
    const syncAttendance = req.query.sync_attendance === 'true';
    if (!month) return res.status(400).json({ success: false, message: 'Thiếu tháng tính lương!' });

    try {
      // 1. Lấy danh sách nhân viên đang hoạt động (Tất cả các role trừ Admin(1), Customer(6), Partner(7))
      const [employees] = await sequelize.query(`
        SELECT u.user_id, u.full_name, u.email, r.role_name, r.role_id
        FROM users u
        JOIN roles r ON u.role_id = r.role_id
        WHERE u.role_id IN (2, 3, 4, 5, 8) AND u.status = 'Active'
        ORDER BY 
          CASE u.role_id
            WHEN 2 THEN 1
            WHEN 3 THEN 2
            WHEN 4 THEN 3
            WHEN 5 THEN 4
            WHEN 8 THEN 5
            ELSE 6
          END,
          u.user_id ASC
      `);

      // 2. Lấy số ngày công thực tế tính từ bảng timekeeping của tháng này (nếu có)
      let workDaysMap = {};
      try {
        const todayVN = getTodayVN();
        const [timekeepingDays] = await sequelize.query(`
          SELECT 
            employee_id,
            LEAST(26.0, SUM(day_credit)) AS calculated_days
          FROM (
            SELECT
              employee_id,
              DATE(work_date) AS work_day,
              MAX(
                CASE
                  WHEN status IN ('Present', 'Late')
                    AND DATE(work_date) <= ?
                    AND check_in IS NOT NULL AND check_in != ''
                    AND check_out IS NOT NULL AND check_out != ''
                  THEN 1.0
                  WHEN status IN ('Present', 'Late')
                    AND DATE(work_date) <= ?
                    AND check_in IS NOT NULL AND check_in != ''
                  THEN 0.5
                  WHEN status = 'Leave' THEN 0.5
                  ELSE 0.0
                END
              ) AS day_credit
            FROM timekeeping
            WHERE DATE_FORMAT(work_date, '%Y-%m') = ?
              AND (DATE(work_date) <= ? OR status = 'Leave')
              AND NOT (COALESCE(notes, '') LIKE 'Tự động chốt công ngày đi tour%' AND COALESCE(face_verified, 0) = 0)
            GROUP BY employee_id, DATE(work_date)
          ) daily_work
          GROUP BY employee_id
        `, { replacements: [todayVN, todayVN, month, todayVN] });

        timekeepingDays.forEach(row => {
          workDaysMap[row.employee_id] = parseFloat(row.calculated_days || 0);
        });
      } catch (err) {
        console.warn('Lưu ý: Bảng timekeeping chưa tồn tại hoặc bị lỗi:', err.message);
      }

      // 3. Lấy dữ liệu tour được phân công của Hướng dẫn viên trong tháng
      let guideToursMap = {};
      try {
        const [guideTours] = await sequelize.query(`
          SELECT 
            d.departure_id, d.tour_id, t.tour_name, d.departure_date, d.return_date,
            t.duration_days, t.design_data,
            u.user_id
          FROM departures d
          JOIN tours t ON d.tour_id = t.tour_id
          JOIN users u ON (
            d.guide_id = u.user_id 
            OR d.guide_id IN (SELECT guide_id FROM guides WHERE user_id = u.user_id) 
            OR d.departure_id IN (SELECT ga.departure_id FROM guide_assignments ga JOIN guides g ON ga.guide_id = g.guide_id WHERE g.user_id = u.user_id)
          )
          WHERE u.role_id = 5 
            AND DATE_FORMAT(d.departure_date, '%Y-%m') = ?
            AND d.status = 'Completed'
          ORDER BY d.departure_date ASC
        `, { replacements: [month] });

        guideTours.forEach(gt => {
          let design = gt.design_data;
          if (typeof design === 'string') {
            try { design = JSON.parse(design); } catch(e) {}
          }
          const guideRate = Number(design?.costConfig?.fixed?.guidePerDay) || 500000;
          let days = Number(gt.duration_days);
          if (!days || days <= 0) {
            if (gt.departure_date && gt.return_date) {
              const d1 = new Date(String(gt.departure_date).split('T')[0] + 'T00:00:00');
              const d2 = new Date(String(gt.return_date).split('T')[0] + 'T00:00:00');
              const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1;
              if (!Number.isNaN(diff) && diff > 0) days = diff;
            }
          }
          days = days > 0 ? days : 1;
          const tourPay = days * guideRate;
          const overnightNights = Math.max(0, days - 1);
          const tourAllowance = (overnightNights * 150000) + 50000; // 150k/đêm lưu trú + 50k/tour liên lạc

          if (!guideToursMap[gt.user_id]) guideToursMap[gt.user_id] = [];
          guideToursMap[gt.user_id].push({
            departure_id: gt.departure_id,
            tour_name: gt.tour_name,
            departure_date: gt.departure_date,
            return_date: gt.return_date,
            duration_days: days,
            guide_rate: guideRate,
            tour_pay: tourPay,
            guide_allowance: tourAllowance
          });
        });
      } catch (err) {
        console.warn('Lỗi lấy danh sách tour HDV:', err.message);
      }

      // 4. Lấy dữ liệu chuyến xe được phân công của Tài xế trong tháng
      let driverTripsMap = {};
      try {
        const [driverTrips] = await sequelize.query(`
          SELECT 
            d.departure_id, d.tour_id, t.tour_name, d.departure_date, d.return_date,
            t.duration_days, d.vehicle_number,
            u.user_id
          FROM departures d
          JOIN tours t ON d.tour_id = t.tour_id
          JOIN users u ON (
            d.driver_id = u.user_id 
            OR d.departure_id IN (SELECT tva.departure_id FROM tour_vehicle_assignments tva WHERE tva.driver_id = u.user_id)
          )
          WHERE u.role_id = 8 
            AND DATE_FORMAT(d.departure_date, '%Y-%m') = ?
            AND (d.operational_status IN ('Confirmed', 'Completed') OR d.status = 'Completed')
            AND (d.operational_status IS NULL OR d.operational_status != 'Cancelled')
            AND (d.status IS NULL OR d.status != 'Cancelled')
            AND EXISTS (
              SELECT 1 FROM timekeeping tk
              WHERE tk.employee_id = u.user_id
                AND tk.status IN ('Present', 'Late')
                AND tk.face_verified = 1
                AND tk.check_in IS NOT NULL AND tk.check_in != ''
                AND DATE(tk.work_date) BETWEEN DATE(d.departure_date) AND DATE(COALESCE(d.return_date, d.departure_date))
            )
          ORDER BY d.departure_date ASC
        `, { replacements: [month] });

        driverTrips.forEach(dt => {
          let days = Number(dt.duration_days);
          if (!days || days <= 0) {
            if (dt.departure_date && dt.return_date) {
              const d1 = new Date(String(dt.departure_date).split('T')[0] + 'T00:00:00');
              const d2 = new Date(String(dt.return_date).split('T')[0] + 'T00:00:00');
              const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1;
              if (!Number.isNaN(diff) && diff > 0) days = diff;
            }
          }
          days = days > 0 ? days : 1;
          const dailyRate = 400000; // Đề xuất chuẩn ERP: 400.000 ₫/ngày chạy tour
          const tripPay = days * dailyRate;

          if (!driverTripsMap[dt.user_id]) driverTripsMap[dt.user_id] = [];
          driverTripsMap[dt.user_id].push({
            departure_id: dt.departure_id,
            tour_name: dt.tour_name,
            departure_date: dt.departure_date,
            return_date: dt.return_date,
            duration_days: days,
            vehicle_number: dt.vehicle_number || 'Xe du lịch',
            daily_rate: dailyRate,
            trip_pay: tripPay
          });
        });
      } catch (err) {
        console.warn('Lỗi lấy danh sách chuyến xe tài xế:', err.message);
      }

      // 5. Lấy dữ liệu bảng lương đã lưu (nếu có)
      let payrollMap = {};
      let needsMigration = false;
      try {
        const [savedPayroll] = await sequelize.query(`
          SELECT * FROM payroll WHERE salary_month = ?
        `, { replacements: [month] });

        savedPayroll.forEach(row => {
          payrollMap[row.employee_id] = row;
        });
      } catch (err) {
        if (err.original && (err.original.errno === 1146 || err.original.code === 'ER_NO_SUCH_TABLE')) {
          needsMigration = true;
        } else {
          throw err;
        }
      }

      // Nếu bấm "Nạp dữ liệu ngày công" (sync_attendance=true), đồng bộ thẳng vào các dòng Nháp (Draft) trong bảng payroll để không bị mất khi reload
      if (syncAttendance && !needsMigration) {
        for (const emp of employees) {
          const saved = payrollMap[emp.user_id];
          if (!saved || saved.status === 'Paid') continue;
          const isGuide = emp.role_id === 5 || emp.role_name === 'Tour Guide';
          const isDriver = emp.role_id === 8 || emp.role_name === 'Driver';
          if (isGuide) {
            const myTours = guideToursMap[emp.user_id] || [];
            const gDays = myTours.reduce((acc, t) => acc + t.duration_days, 0);
            const gPay = myTours.reduce((acc, t) => acc + t.tour_pay, 0);
            const gAllow = myTours.reduce((acc, t) => acc + (t.guide_allowance || 0), 0);
            const gNet = Math.max(0, Math.round(gPay + gAllow + parseFloat(saved.bonus || 0) - parseFloat(saved.deductions || 0)));
            await sequelize.query(`
              UPDATE payroll SET base_salary = ?, working_days = ?, allowance = ?, net_salary = ?
              WHERE payroll_id = ? AND status != 'Paid'
            `, { replacements: [gPay, gDays, gAllow, gNet, saved.payroll_id] });
          } else if (!isDriver) {
            const wDays = Math.min(26, parseFloat(workDaysMap[emp.user_id] || 0));
            const baseSal = parseFloat(saved.base_salary || 0);
            const oNet = Math.max(0, Math.round((baseSal / 26.0) * wDays + parseFloat(saved.allowance || 0) + parseFloat(saved.bonus || 0) - parseFloat(saved.deductions || 0)));
            await sequelize.query(`
              UPDATE payroll SET working_days = ?, net_salary = ?
              WHERE payroll_id = ? AND status != 'Paid'
            `, { replacements: [wDays, oNet, saved.payroll_id] });
          }
        }
      }

      // 6. Tổ hợp dữ liệu lương trả về cho frontend
      const payrollData = employees.map(emp => {
        const saved = payrollMap[emp.user_id] || {};
        const isGuide = emp.role_id === 5 || emp.role_name === 'Tour Guide';
        const isDriver = emp.role_id === 8 || emp.role_name === 'Driver';

        const myGuideTours = guideToursMap[emp.user_id] || [];
        const myDriverTrips = driverTripsMap[emp.user_id] || [];

        const totalGuideDays = myGuideTours.reduce((acc, t) => acc + t.duration_days, 0);
        const totalGuidePay = myGuideTours.reduce((acc, t) => acc + t.tour_pay, 0);
        const totalGuideAllowance = myGuideTours.reduce((acc, t) => acc + (t.guide_allowance || 0), 0);

        const totalDriverDays = myDriverTrips.reduce((acc, t) => acc + t.duration_days, 0);
        const totalDriverTripPay = myDriverTrips.reduce((acc, t) => acc + t.trip_pay, 0);

        let defaultBase = 8000000.00;
        let defaultDays = workDaysMap[emp.user_id] !== undefined ? workDaysMap[emp.user_id] : 0.0;
        let defaultAllowance = 0.00;
        let defaultNet = 0;
        let defaultNotes = '';
        let salaryType = 'office'; // 'office' | 'guide' | 'driver'

        if (isGuide) {
          salaryType = 'guide';
          // Hướng dẫn viên: Cộng tổng tiền định phí của tất cả tour đã hoàn thành + Phụ cấp lưu đêm & liên lạc
          defaultBase = totalGuidePay;
          defaultDays = totalGuideDays;
          defaultAllowance = totalGuideAllowance;
          defaultNet = totalGuidePay + totalGuideAllowance;
          defaultNotes = myGuideTours.length > 0
            ? `Hoàn thành ${myGuideTours.length} tour (${totalGuideDays} ngày) + Phụ cấp lưu đêm & liên lạc`
            : 'Chưa có tour hoàn thành trong tháng';
        } else if (isDriver) {
          salaryType = 'driver';
          // Đối với Tài xế: Đề xuất Lương cứng 5.000.000 ₫ + Công tác phí chạy tour 400.000 ₫/ngày tour
          defaultBase = 5000000.00;
          defaultDays = totalDriverDays;
          defaultAllowance = totalDriverTripPay;
          defaultNet = defaultBase + totalDriverTripPay;
          defaultNotes = totalDriverDays > 0 
            ? `Lương cứng 5tr + công tác phí ${totalDriverDays} ngày tour (400k/ngày)` 
            : 'Lương cứng hỗ trợ trực xe';
        } else {
          // Khối văn phòng
          salaryType = 'office';
          if (emp.role_name === 'HR Manager') defaultBase = 12000000.00;
          else if (emp.role_name === 'Tour Manager') defaultBase = 10000000.00;
          else if (emp.role_name === 'Office Staff') defaultBase = 8000000.00;
          defaultNet = Math.round((defaultBase / 26.0) * defaultDays);
        }

        const canSync = syncAttendance && saved.status !== 'Paid';
        const shouldSyncOfficeDays = canSync && !isGuide && !isDriver;
        const shouldSyncGuideData = canSync && isGuide;

        const base_salary = shouldSyncGuideData
          ? defaultBase
          : (saved.base_salary !== undefined ? parseFloat(saved.base_salary) : defaultBase);
        const working_days = shouldSyncOfficeDays
          ? Math.min(26, parseFloat(defaultDays || 0))
          : (shouldSyncGuideData
              ? defaultDays
              : (saved.working_days !== undefined ? parseFloat(saved.working_days) : defaultDays));
        const allowance = shouldSyncGuideData
          ? defaultAllowance
          : (saved.allowance !== undefined ? parseFloat(saved.allowance) : defaultAllowance);
        const bonus = saved.bonus !== undefined ? parseFloat(saved.bonus) : 0.00;
        const deductions = saved.deductions !== undefined ? parseFloat(saved.deductions) : 0.00;

        let net_salary = 0;
        if (!shouldSyncOfficeDays && !shouldSyncGuideData && saved.net_salary !== undefined) {
          net_salary = Math.max(0, parseFloat(saved.net_salary));
        } else if (isGuide) {
          net_salary = Math.max(0, Math.round(base_salary + allowance + bonus - deductions));
        } else if (isDriver) {
          net_salary = Math.max(0, Math.round(base_salary + allowance + bonus - deductions));
        } else {
          net_salary = Math.max(0, Math.round((base_salary / 26.0) * working_days + allowance + bonus - deductions));
        }

        return {
          employee_id: emp.user_id,
          full_name: emp.full_name,
          email: emp.email,
          role_name: emp.role_name,
          role_id: emp.role_id,
          salary_type: salaryType,
          payroll_id: saved.payroll_id || null,
          base_salary,
          working_days,
          allowance,
          bonus,
          deductions,
          net_salary,
          status: saved.status || 'Draft',
          is_locked: saved.status === 'Paid',
          notes: saved.notes || defaultNotes,
          tours_detail: myGuideTours,
          trips_detail: myDriverTrips
        };
      });

      res.status(200).json({
        success: true,
        needs_db_migration: needsMigration,
        data: payrollData
      });

    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 15. Lưu hoặc cập nhật bảng lương nhân viên
exports.savePayroll = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { salary_month, payroll } = req.body;
    const cleanMonth = String(salary_month || '').trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(cleanMonth)) {
      try { await transaction.rollback(); } catch {}
      return res.status(400).json({ success: false, message: 'Tháng tính lương không hợp lệ (định dạng YYYY-MM)!' });
    }
    if (!payroll || !Array.isArray(payroll) || payroll.length === 0) {
      try { await transaction.rollback(); } catch {}
      return res.status(400).json({ success: false, message: 'Dữ liệu bảng lương không hợp lệ!' });
    }

    try {
      // Lấy trạng thái đã chốt (Paid) và role_id để bảo vệ dòng đã trả & tính lại thực lĩnh phía server
      const [[existingRows], [userRoleRows]] = await Promise.all([
        sequelize.query('SELECT employee_id, status FROM payroll WHERE salary_month = ?', {
          replacements: [cleanMonth],
          transaction
        }),
        sequelize.query('SELECT user_id, role_id FROM users', { transaction })
      ]);

      const lockedEmployeeIds = new Set(
        existingRows.filter(r => r.status === 'Paid').map(r => Number(r.employee_id))
      );
      const roleMap = new Map();
      userRoleRows.forEach(u => roleMap.set(Number(u.user_id), Number(u.role_id)));

      for (const item of payroll) {
        const empId = Number(item.employee_id);
        if (!Number.isFinite(empId) || empId <= 0) {
          try { await transaction.rollback(); } catch {}
          return res.status(400).json({ success: false, message: 'Mã nhân viên không hợp lệ!' });
        }

        // Không cho phép ghi đè bảng lương đã chốt trạng thái Đã trả (Paid)
        if (lockedEmployeeIds.has(empId)) {
          continue;
        }

        const baseVal = Number(item.base_salary ?? 0);
        const daysVal = Number(item.working_days ?? 0);
        const allowanceVal = Number(item.allowance ?? 0);
        const bonusVal = Number(item.bonus ?? 0);
        const deductionsVal = Number(item.deductions ?? 0);
        const statusVal = item.status || 'Draft';

        if (
          !Number.isFinite(baseVal) || baseVal < 0 ||
          !Number.isFinite(daysVal) || daysVal < 0 || daysVal > 31 ||
          !Number.isFinite(allowanceVal) || allowanceVal < 0 ||
          !Number.isFinite(bonusVal) || bonusVal < 0 ||
          !Number.isFinite(deductionsVal) || deductionsVal < 0
        ) {
          try { await transaction.rollback(); } catch {}
          return res.status(400).json({
            success: false,
            message: 'Dữ liệu lương/ngày công không hợp lệ (không được âm và ngày công tối đa 31 ngày)!'
          });
        }

        if (!['Draft', 'Paid'].includes(statusVal)) {
          try { await transaction.rollback(); } catch {}
          return res.status(400).json({ success: false, message: 'Trạng thái bảng lương không hợp lệ!' });
        }

        const empRoleId = roleMap.get(empId);
        const computedNet = (empRoleId === 5 || empRoleId === 8)
          ? Math.max(0, Math.round(baseVal + allowanceVal + bonusVal - deductionsVal))
          : Math.max(0, Math.round((baseVal / 26.0) * daysVal + allowanceVal + bonusVal - deductionsVal));

        await sequelize.query(`
          INSERT INTO payroll (employee_id, salary_month, base_salary, working_days, allowance, bonus, deductions, net_salary, status, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            base_salary = VALUES(base_salary),
            working_days = VALUES(working_days),
            allowance = VALUES(allowance),
            bonus = VALUES(bonus),
            deductions = VALUES(deductions),
            net_salary = VALUES(net_salary),
            status = VALUES(status),
            notes = VALUES(notes)
        `, {
          replacements: [
            empId,
            cleanMonth,
            baseVal,
            daysVal,
            allowanceVal,
            bonusVal,
            deductionsVal,
            computedNet,
            statusVal,
            item.notes || null
          ],
          transaction
        });
      }

      await transaction.commit();
      notifyHRChange('hr_payroll_saved');
      res.status(200).json({
        success: true,
        message: 'Lưu bảng lương tháng thành công!'
      });
    } catch (innerError) {
      try { await transaction.rollback(); } catch {}
      if (innerError.original && (innerError.original.errno === 1146 || innerError.original.code === 'ER_NO_SUCH_TABLE')) {
        return res.status(400).json({
          success: false,
          needs_db_migration: true,
          message: 'Bảng payroll chưa tồn tại trong cơ sở dữ liệu. Vui lòng tạo bảng trước khi lưu lương!'
        });
      }
      throw innerError;
    }
  } catch (error) {
    try { await transaction.rollback(); } catch {}
    res.status(500).json({ success: false, message: error.message });
  }
};

// 16. Lấy lịch sử chấm công chi tiết có bộ lọc (Từ ngày, Đến ngày, Trạng thái, Tìm kiếm)
exports.getAttendanceHistory = async (req, res) => {
  try {
    const { startDate, endDate, status, search, role_name, lite, personal } = req.query;
    const isLite = lite === 'true';
    const isPersonal = personal === 'true';
    const todayVN = getTodayVN();

    let query = `
      SELECT 
        t.timekeeping_id, t.work_date, t.status, t.check_in, t.check_out, t.notes,
        t.latitude, t.longitude, t.location_address, t.device_info,
        ${isLite ? 'CASE WHEN t.face_image_url IS NOT NULL THEN 1 ELSE 0 END AS has_face_image,' : 't.face_image_url,'} t.face_verified, t.match_confidence,
        t.checkout_latitude, t.checkout_longitude, t.checkout_location_address,
        ${isLite ? 'CASE WHEN t.checkout_face_image_url IS NOT NULL THEN 1 ELSE 0 END AS has_checkout_face_image,' : 't.checkout_face_image_url,'} t.checkout_match_confidence,
        u.user_id, u.full_name, u.email, r.role_name
      FROM timekeeping t
      JOIN users u ON t.employee_id = u.user_id
      JOIN roles r ON u.role_id = r.role_id
      WHERE (DATE(t.work_date) <= ? OR t.status = 'Leave' OR (t.check_in IS NOT NULL AND t.check_in != ''))
        AND NOT (COALESCE(t.notes, '') LIKE 'Tự động chốt công ngày đi tour%' AND COALESCE(t.face_verified, 0) = 0)
    `;
    const replacements = [todayVN];

    // Nếu là xem cá nhân (personal=true) hoặc không phải Admin [1] / HR Manager [2], chỉ lấy công của chính mình
    const currentUserId = req.user?.user_id || req.user?.id || req.user?.userId;
    const currentUserRole = req.user?.role_id || req.user?.role;
    if (isPersonal || ![1, 2].includes(Number(currentUserRole))) {
      query += ` AND t.employee_id = ?`;
      replacements.push(currentUserId);
    }

    if (startDate && endDate) {
      query += ` AND t.work_date BETWEEN ? AND ?`;
      replacements.push(startDate, endDate);
    } else if (startDate) {
      query += ` AND t.work_date >= ?`;
      replacements.push(startDate);
    } else if (endDate) {
      query += ` AND t.work_date <= ?`;
      replacements.push(endDate);
    }

    if (status && status !== 'All') {
      query += ` AND t.status = ?`;
      replacements.push(status);
    }

    if (search) {
      query += ` AND (u.full_name LIKE ? OR u.email LIKE ?)`;
      replacements.push(`%${search}%`, `%${search}%`);
    }

    if (role_name && role_name !== 'All') {
      query += ` AND r.role_name = ?`;
      replacements.push(role_name);
    }

    query += ` ORDER BY t.work_date DESC, u.user_id ASC`;

    try {
      const [history] = await sequelize.query(query, { replacements });
      res.status(200).json({
        success: true,
        needs_db_migration: false,
        data: history
      });
    } catch (innerError) {
      if (innerError.original && (innerError.original.errno === 1146 || innerError.original.code === 'ER_NO_SUCH_TABLE')) {
        return res.status(200).json({
          success: true,
          needs_db_migration: true,
          data: []
        });
      }
      throw innerError;
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 12. Lấy toàn bộ danh sách tất cả người dùng trong hệ thống (Dành riêng cho Admin)
exports.getAllUsers = async (req, res) => {
  try {
    const [users] = await sequelize.query(`
      SELECT u.user_id, u.role_id, u.full_name, u.email, u.phone, u.avatar, u.gender, u.date_of_birth, u.status, u.created_at, r.role_name 
      FROM users u 
      LEFT JOIN roles r ON u.role_id = r.role_id 
      ORDER BY u.user_id DESC
    `);

    res.status(200).json({
      success: true,
      data: users
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 13. Phân vai trò người dùng & cập nhật trạng thái tài khoản (Dành riêng cho Admin)
exports.updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role_id, status } = req.body;

    await sequelize.query(`
      UPDATE users 
      SET role_id = COALESCE(?, role_id), status = COALESCE(?, status), updated_at = NOW()
      WHERE user_id = ?
    `, {
      replacements: [role_id || null, status || null, id]
    });

    notifyHRChange('hr_role_updated', { userId: id });
    res.status(200).json({
      success: true,
      message: 'Cập nhật phân vai trò người dùng thành công!'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 17. ĐIỂM DANH / CHẤM CÔNG GPS REALTIME & FACE ID (Dành cho tất cả nhân sự, trừ Customer)
exports.gpsCheckIn = async (req, res) => {
  try {
    await ensureBiometricAndAttendanceSchema();

    const userId = req.user?.user_id || req.user?.id || req.user?.userId;
    const userRole = req.user?.role_id || req.user?.role;

    if (Number(userRole) === 6 || userRole === 'Customer') {
      return res.status(403).json({ success: false, message: 'Khách hàng không sử dụng tính năng chấm công nhân sự!' });
    }

    const { latitude, longitude, location_address, device_info, notes, face_image, face_descriptor, match_confidence, face_verified } = req.body;
    
    // Sử dụng ngày và giờ chuẩn theo múi giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+7)
    const now = new Date();
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
    const nowTime = new Intl.DateTimeFormat('en-GB', { 
      timeZone: 'Asia/Ho_Chi_Minh', 
      hour12: false, 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit' 
    }).format(now);

    // 🔒 KIỂM TRA BẮT BUỘC: PHẢI CÓ ẢNH VÀ QUÉT ĐÚNG KHUÔN MẶT CHÍNH CHỦ
    if (!face_image || typeof face_image !== 'string' || !face_image.startsWith('data:image')) {
      return res.status(400).json({
        success: false,
        message: 'Chấm công FaceID bắt buộc phải quét khuôn mặt trực tiếp qua camera!'
      });
    }

    const confidenceScore = match_confidence !== undefined && match_confidence !== null ? parseFloat(match_confidence) : 0;

    // Ngưỡng bảo mật: khuôn mặt phải được hệ thống xác thực (face_verified === true) và độ khớp >= 75%
    if (!face_verified || confidenceScore < 75.0) {
      return res.status(400).json({
        success: false,
        message: `Xác thực khuôn mặt thất bại! Khuôn mặt không trùng khớp với hồ sơ nhân viên (Độ khớp: ${confidenceScore.toFixed(1)}% < 75%). Hệ thống từ chối ghi nhận chấm công!`
      });
    }

    // 🔒 ĐỐI CHIẾU SINH TRẮC HỌC 128 CHIỀU PHÍA SERVER (Chống giả mạo body request)
    const [userFaceRows] = await sequelize.query(
      'SELECT face_descriptor FROM users WHERE user_id = ? LIMIT 1',
      { replacements: [userId] }
    );
    const storedRaw = userFaceRows[0]?.face_descriptor;
    if (storedRaw) {
      let storedDescriptors = [];
      try {
        const parsed = typeof storedRaw === 'string' ? JSON.parse(storedRaw) : storedRaw;
        if (Array.isArray(parsed) && parsed.length > 0) {
          storedDescriptors = Array.isArray(parsed[0]) ? parsed : [parsed];
        }
      } catch {
        storedDescriptors = [];
      }

      if (storedDescriptors.length > 0) {
        if (!Array.isArray(face_descriptor) || face_descriptor.length !== 128 || face_descriptor.some(v => !Number.isFinite(Number(v)))) {
          return res.status(400).json({
            success: false,
            message: 'Thiếu dữ liệu véc-tơ khuôn mặt 128 chiều để xác thực sinh trắc học!'
          });
        }
        let minDistance = Infinity;
        for (const refVec of storedDescriptors) {
          if (!Array.isArray(refVec) || refVec.length !== 128) continue;
          let sumSq = 0;
          for (let i = 0; i < 128; i++) {
            const diff = Number(face_descriptor[i]) - Number(refVec[i]);
            sumSq += diff * diff;
          }
          const dist = Math.sqrt(sumSq);
          if (dist < minDistance) minDistance = dist;
        }
        if (minDistance > 0.38) {
          return res.status(403).json({
            success: false,
            message: `Xác thực sinh trắc học phía máy chủ thất bại (khoảng cách Euclid ${minDistance.toFixed(3)} > 0.38)!`
          });
        }
      }
    }

    // 🏢 KIỂM TRA BÁN KÍNH GPS THEO VAI TRÒ (ROLE-BASED GEOFENCING)
    // Khối văn phòng (Office Staff: 4, HR Manager: 2, Admin: 1): Bắt buộc ở trong bán kính văn phòng cấu hình
    // Khối hiện trường (Tour Guide: 5, Driver: 8): Được tự do chấm công hiện trường theo tour/điểm đón
    const isStrictOfficeStaff = (Number(userRole) === 4 || Number(userRole) === 3 || Number(userRole) === 2 || Number(userRole) === 1);
    const officeConfig = await getOfficeSettingsHelper();
    let currentDistance = null;

    if (isStrictOfficeStaff) {
      if (!latitude || !longitude) {
        return res.status(400).json({
          success: false,
          message: '❌ Nhân viên văn phòng bắt buộc phải bật định vị GPS để xác thực có mặt tại trụ sở công ty!'
        });
      }

      currentDistance = calculateDistanceMeters(
        parseFloat(latitude), 
        parseFloat(longitude), 
        officeConfig.latitude, 
        officeConfig.longitude
      );

      if (currentDistance > officeConfig.radius) {
        return res.status(400).json({
          success: false,
          message: `❌ TỌA ĐỘ NGOÀI BÁN KÍNH VĂN PHÒNG: Bạn đang ở cách trụ sở ${currentDistance}m (Vượt quá bán kính cho phép ${officeConfig.radius}m). Nhân viên văn phòng bắt buộc phải có mặt tại ${officeConfig.address} để chấm công!`
        });
      }
    }

    // Lưu trực tiếp ảnh Base64 (data:image/...) vào DB để không bị mất khi Render redeploy
    let face_image_url = face_image.startsWith('data:image') ? face_image : null;

    // Cắt ngắn chuỗi an toàn chống lỗi ER_DATA_TOO_LONG (tối đa 245 ký tự)
    const safeAddress = (location_address || 'Vị trí GPS thời gian thực').slice(0, 245);
    const safeDevice = (device_info || req.headers['user-agent'] || 'Browser HTML5 Geolocation + Camera FaceID').slice(0, 245);

    // Kiểm tra xem hôm nay nhân viên đã có bản ghi chấm công nào chưa
    const [existing] = await sequelize.query(`
      SELECT * FROM timekeeping WHERE employee_id = ? AND work_date = ?
    `, { replacements: [userId, today] });

    const toSec = (t) => {
      const [hh = 0, mm = 0, ss = 0] = String(t || '').split(':').map(Number);
      return hh * 3600 + mm * 60 + ss;
    };
    const lateDeadlineSec = toSec(officeConfig.work_start_time) + (Number(officeConfig.late_grace_minutes) || 0) * 60;
    const vnWeekday = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' })).getDay();
    const workingDaysSet = String(officeConfig.working_days || '1,2,3,4,5,6')
      .split(',')
      .map(s => Number(s.trim()))
      .filter(n => !Number.isNaN(n));
    const isScheduledWorkDay = workingDaysSet.includes(vnWeekday);

    if (existing.length > 0 && existing[0].status === 'Leave' && !existing[0].check_in) {
      return res.status(400).json({
        success: false,
        message: 'Hôm nay bạn đang có đơn nghỉ phép đã được duyệt. Không cần chấm công!'
      });
    }

    if (existing.length === 0 || !existing[0].check_in) {
      // 🚀 CHƯA CHẤM CÔNG HÔM NAY -> CHECK-IN VÀO CA (chặn cứng theo lịch cố định cho khối văn phòng)
      if (isStrictOfficeStaff) {
        if (!isScheduledWorkDay) {
          return res.status(400).json({
            success: false,
            message: '❌ Hôm nay không nằm trong lịch làm việc cố định đã cấu hình. Không thể chấm công vào ca!'
          });
        }
        const nowSec = toSec(nowTime);
        const earlySec = toSec(officeConfig.earliest_checkin_time);
        const endSec = toSec(officeConfig.work_end_time);
        if (nowSec < earlySec) {
          return res.status(400).json({
            success: false,
            message: `⏰ Chưa đến giờ mở cổng chấm công! Khung giờ vào ca bắt đầu từ ${String(officeConfig.earliest_checkin_time).slice(0, 5)} (hiện tại: ${nowTime.slice(0, 5)}).`
          });
        }
        if (nowSec > endSec) {
          return res.status(400).json({
            success: false,
            message: `⏰ Đã qua giờ làm việc (${String(officeConfig.work_end_time).slice(0, 5)}). Không thể chấm công vào ca lúc ${nowTime.slice(0, 5)}!`
          });
        }
      }

      const status = isStrictOfficeStaff
        ? (toSec(nowTime) <= lateDeadlineSec ? 'Present' : 'Late')
        : 'Present';
      const locNote = currentDistance !== null ? ` (Tại văn phòng ${currentDistance}m)` : '';
      const dayNote = (isStrictOfficeStaff && !isScheduledWorkDay) ? ' [Ngoài lịch T2-T7]' : '';
      const defaultNote = (notes || `Điểm danh FaceID chính chủ (${confidenceScore.toFixed(1)}%)${locNote}${dayNote} Check-in lúc ${nowTime}`).slice(0, 245);

      if (existing.length === 0) {
        await sequelize.query(`
          INSERT INTO timekeeping (
            employee_id, work_date, status, check_in, 
            latitude, longitude, location_address, device_info, 
            face_image_url, face_verified, match_confidence, notes
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        `, {
          replacements: [
            userId, today, status, nowTime,
            latitude || null, longitude || null,
            safeAddress,
            safeDevice,
            face_image_url,
            confidenceScore,
            defaultNote
          ]
        });
      } else {
        await sequelize.query(`
          UPDATE timekeeping
          SET status = ?, check_in = ?, latitude = ?, longitude = ?, location_address = ?,
              device_info = ?, face_image_url = ?, face_verified = 1, match_confidence = ?, notes = ?
          WHERE timekeeping_id = ?
        `, {
          replacements: [
            status, nowTime, latitude || null, longitude || null, safeAddress,
            safeDevice, face_image_url, confidenceScore, defaultNote, existing[0].timekeeping_id
          ]
        });
      }

      await syncEmployeeDraftPayrollDays(userId, String(today).slice(0, 7));
      notifyHRChange('hr_gps_checkin', { userId });
      return res.status(200).json({
        success: true,
        type: 'check_in',
        message: `📍 Điểm danh FaceID & GPS thành công (${status === 'Present' ? 'Đúng giờ' : 'Đến muộn'} - Độ khớp ${confidenceScore.toFixed(1)}%)!`,
        data: { 
          work_date: today, 
          check_in: nowTime, 
          status, 
          latitude, 
          longitude, 
          location_address: safeAddress, 
          face_image_url, 
          match_confidence: confidenceScore, 
          face_verified: 1 
        }
      });

    } else {
      if (existing[0].check_out) {
        return res.status(400).json({
          success: false,
          message: `Bạn đã hoàn tất chấm công ra ca hôm nay lúc ${existing[0].check_out} rồi!`
        });
      }
      // 🚀 ĐÃ CHẤM CÔNG VÀO CA -> CHECK-OUT RA CA (chống gửi đúp / tự check-out ngay sau khi check-in < 60 giây)
      const diffSec = toSec(nowTime) - toSec(existing[0].check_in);
      if (diffSec >= 0 && diffSec < 60) {
        return res.status(429).json({
          success: false,
          message: `Bạn vừa mới chấm công vào ca lúc ${existing[0].check_in}. Vui lòng đợi ít nhất 1 phút trước khi check-out!`
        });
      }

      const isEarlyCheckout = isStrictOfficeStaff && toSec(nowTime) < toSec(officeConfig.work_end_time);
      const earlyNote = isEarlyCheckout ? ` [Về sớm trước ${String(officeConfig.work_end_time).slice(0, 5)}]` : '';
      const locNote = currentDistance !== null ? ` (Tại văn phòng ${currentDistance}m)` : '';
      const checkoutNote = (notes || `Ra ca FaceID chính chủ (${confidenceScore.toFixed(1)}%)${locNote}${earlyNote} Check-out lúc ${nowTime}`).slice(0, 245);

      await sequelize.query(`
        UPDATE timekeeping 
        SET check_out = ?, 
            checkout_latitude = ?, 
            checkout_longitude = ?, 
            checkout_location_address = ?, 
            checkout_face_image_url = ?, 
            checkout_match_confidence = ?, 
            latitude = COALESCE(latitude, ?),
            longitude = COALESCE(longitude, ?),
            location_address = COALESCE(location_address, ?),
            device_info = COALESCE(?, device_info),
            face_verified = 1,
            notes = SUBSTRING(CONCAT(COALESCE(notes, ''), ' | ', ?), 1, 245)
        WHERE timekeeping_id = ?
      `, {
        replacements: [
          nowTime,
          latitude || null, longitude || null,
          safeAddress,
          face_image_url,
          confidenceScore,
          latitude || null, longitude || null,
          safeAddress,
          safeDevice,
          checkoutNote,
          existing[0].timekeeping_id
        ]
      });

      await syncEmployeeDraftPayrollDays(userId, String(today).slice(0, 7));
      notifyHRChange('hr_gps_checkout', { userId });
      return res.status(200).json({
        success: true,
        type: 'check_out',
        message: `🏁 Ra ca làm việc (Check-out FaceID & GPS) lúc ${nowTime} thành công (Độ khớp ${confidenceScore.toFixed(1)}%)!`,
        data: { 
          work_date: today, 
          check_in: existing[0].check_in, 
          check_out: nowTime, 
          status: existing[0].status, 
          latitude: existing[0].latitude, 
          longitude: existing[0].longitude, 
          location_address: existing[0].location_address,
          checkout_latitude: latitude,
          checkout_longitude: longitude,
          checkout_location_address: safeAddress,
          face_image_url, 
          match_confidence: confidenceScore, 
          face_verified: 1 
        }
      });
    }
  } catch (error) {
    console.error("Lỗi gpsCheckIn:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 18. LẤY TRẠNG THÁI CHẤM CÔNG CỦA BẢN THÂN HÔM NAY
exports.getMyAttendanceStatus = async (req, res) => {
  try {
    await ensureBiometricAndAttendanceSchema();
    const userId = req.user?.user_id || req.user?.id || req.user?.userId;
    const now = new Date();
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);

    const [rows] = await sequelize.query(`
      SELECT * FROM timekeeping WHERE employee_id = ? AND work_date = ?
    `, { replacements: [userId, today] });

    res.status(200).json({
      success: true,
      data: rows.length > 0 ? rows[0] : null
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 18b. LẤY HỒ SƠ KHUÔN MẶT FACE ID CỦA NHÂN VIÊN
exports.getMyFaceProfile = async (req, res) => {
  try {
    await ensureBiometricAndAttendanceSchema();
    const userId = req.user?.user_id || req.user?.id || req.user?.userId;
    const [rows] = await sequelize.query(`
      SELECT user_id, full_name, email, role_id, avatar, face_descriptor
      FROM users WHERE user_id = ?
    `, { replacements: [userId] });

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ nhân viên!' });
    }

    const user = rows[0];
    res.status(200).json({
      success: true,
      data: {
        user_id: user.user_id,
        full_name: user.full_name,
        email: user.email,
        avatar: user.avatar,
        face_descriptor: user.face_descriptor,
        has_face_profile: !!user.face_descriptor
      }
    });
  } catch (error) {
    console.error("Lỗi getMyFaceProfile:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 18c. ĐĂNG KÝ KHUÔN MẶT MẪU FACE ID (CHỈ TỰ ĐĂNG KÝ LẦN ĐẦU, ĐÃ CÓ THÌ PHẢI HR/ADMIN RESET)
exports.updateMyFaceProfile = async (req, res) => {
  try {
    await ensureBiometricAndAttendanceSchema();
    const userId = req.user?.user_id || req.user?.id || req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại!' });
    }

    const [existingFaceRows] = await sequelize.query(
      'SELECT face_descriptor FROM users WHERE user_id = ?',
      { replacements: [userId] }
    );
    if (existingFaceRows.length > 0 && existingFaceRows[0].face_descriptor) {
      return res.status(403).json({
        success: false,
        message: 'Hồ sơ FaceID đã được khóa bảo mật sau lần đăng ký đầu tiên. Vui lòng liên hệ HR hoặc Admin để reset nếu cần cập nhật lại!'
      });
    }

    const { face_image, face_descriptor } = req.body;
    if (!face_image || typeof face_image !== 'string' || !face_image.startsWith('data:image')) {
      return res.status(400).json({ success: false, message: 'Thiếu dữ liệu ảnh khuôn mặt FaceID hợp lệ!' });
    }

    const descriptorStr = face_descriptor 
      ? (typeof face_descriptor === 'string' ? face_descriptor : JSON.stringify(face_descriptor))
      : null;

    if (!descriptorStr) {
      return res.status(400).json({ success: false, message: 'Thiếu dữ liệu vector sinh trắc học khuôn mặt!' });
    }

    // Chỉ cập nhật face_descriptor, giữ nguyên hoàn toàn ảnh đại diện cá nhân (avatar)
    await sequelize.query(`
      UPDATE users 
      SET face_descriptor = ? 
      WHERE user_id = ?
    `, { replacements: [descriptorStr, userId] });

    res.status(200).json({
      success: true,
      message: 'Đăng ký khuôn mặt mẫu FaceID vào hồ sơ thành công (Đã khóa bảo mật)!',
      data: { face_descriptor: descriptorStr, has_face_profile: true }
    });
  } catch (error) {
    console.error("Lỗi updateMyFaceProfile:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 18d. ADMIN / HR MANAGER RESET DỮ LIỆU FACE ID CỦA NHÂN VIÊN ĐỂ ĐĂNG KÝ LẠI
exports.resetEmployeeFaceId = async (req, res) => {
  try {
    await ensureBiometricAndAttendanceSchema();
    const targetId = req.params.id;
    const [result] = await sequelize.query(
      'UPDATE users SET face_descriptor = NULL WHERE user_id = ?',
      { replacements: [targetId] }
    );
    const affected = result?.affectedRows ?? 1;
    if (affected === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên!' });
    }
    res.status(200).json({
      success: true,
      message: 'Đã reset hồ sơ FaceID thành công. Nhân viên có thể tự đăng ký lại khuôn mặt mới!'
    });
  } catch (error) {
    console.error("Lỗi resetEmployeeFaceId:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// QUẢN LÝ ĐƠN XIN NGHỈ PHÉP (TƯƠNG LAI) & GIẢI TRÌNH QUÊN CHẤM CÔNG (QUÁ KHỨ)
// =========================================================================

// 1. Tạo mới đơn nghỉ phép / giải trình
exports.createLeaveRequest = async (req, res) => {
  try {
    const userId = req.user?.user_id || req.user?.id || req.user?.userId;
    const userRole = Number(req.user?.role_id || req.user?.role);

    if (userRole === 6 || userRole === 7) {
      return res.status(403).json({ success: false, message: 'Khách hàng và Đối tác không có quyền thực hiện chức năng này!' });
    }

    const {
      request_type = 'Future_Leave',
      leave_type,
      explanation_type,
      start_date,
      end_date,
      target_date,
      proposed_check_in,
      proposed_check_out,
      reason
    } = req.body;

    if (!reason || reason.trim() === '') {
      return res.status(400).json({ success: false, message: 'Vui lòng cung cấp lý do xin nghỉ hoặc giải trình!' });
    }

    let attachment_url = null;
    if (req.file) {
      attachment_url = `/uploads/${req.file.filename}`;
    }

    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

    let final_leave_type = null;
    let final_explanation_type = null;
    let final_start_date = null;
    let final_end_date = null;
    let final_target_date = null;
    let final_check_in = null;
    let final_check_out = null;

    if (request_type === 'Future_Leave') {
      if (!start_date || !end_date) {
        return res.status(400).json({ success: false, message: 'Vui lòng chọn Từ ngày và Đến ngày xin nghỉ phép!' });
      }
      if (start_date < todayStr) {
        return res.status(400).json({ success: false, message: 'Ngày bắt đầu xin nghỉ phép tương lai phải từ hôm nay trở đi!' });
      }
      if (end_date < start_date) {
        return res.status(400).json({ success: false, message: 'Ngày kết thúc không được nhỏ hơn ngày bắt đầu!' });
      }
      final_leave_type = leave_type || 'Nghỉ phép năm';
      final_start_date = start_date;
      final_end_date = end_date;
    } else if (request_type === 'Past_Explanation') {
      if (!target_date) {
        return res.status(400).json({ success: false, message: 'Vui lòng chọn ngày cần giải trình trong quá khứ!' });
      }
      if (target_date > todayStr) {
        return res.status(400).json({ success: false, message: 'Ngày giải trình quên chấm công phải là ngày trong quá khứ (hoặc hôm nay)!' });
      }
      final_explanation_type = explanation_type || 'Quên Check-in';
      final_target_date = target_date;
      
      const formatTime = (t, defaultVal) => {
        if (!t || typeof t !== 'string' || t.trim() === '' || t === ':00') return defaultVal;
        if (t.length === 5) return t + ':00';
        return t;
      };
      
      final_check_in = formatTime(proposed_check_in, '08:00:00');
      final_check_out = formatTime(proposed_check_out, '17:00:00');
    }

    await sequelize.query(`
      INSERT INTO leave_requests (
        employee_id, request_type, leave_type, explanation_type,
        start_date, end_date, target_date, proposed_check_in, proposed_check_out,
        reason, attachment_url, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', NOW())
    `, {
      replacements: [
        userId,
        request_type,
        final_leave_type,
        final_explanation_type,
        final_start_date,
        final_end_date,
        final_target_date,
        final_check_in,
        final_check_out,
        reason,
        attachment_url
      ]
    });

    notifyHRChange('hr_leave_created', { userId });
    res.status(201).json({
      success: true,
      message: request_type === 'Future_Leave' ? '🎉 Đã gửi đơn xin nghỉ phép tương lai thành công!' : '🎉 Đã gửi giải trình quên chấm công quá khứ thành công!'
    });
  } catch (error) {
    console.error("Lỗi createLeaveRequest:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 2. Lấy danh sách đơn của chính tài khoản đăng nhập ("Đơn của tôi")
exports.getMyLeaveRequests = async (req, res) => {
  try {
    const userId = req.user?.user_id || req.user?.id || req.user?.userId;
    const [requests] = await sequelize.query(`
      SELECT lr.*, u.full_name as employee_name, r.role_name as employee_role,
             m.full_name as manager_name
      FROM leave_requests lr
      JOIN users u ON lr.employee_id = u.user_id
      JOIN roles r ON u.role_id = r.role_id
      LEFT JOIN users m ON lr.manager_id = m.user_id
      WHERE lr.employee_id = ?
      ORDER BY lr.request_id DESC
    `, { replacements: [userId] });

    res.status(200).json({ success: true, data: requests });
  } catch (error) {
    console.error("Lỗi getMyLeaveRequests:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 3. Lấy danh sách đơn toàn công ty (Dành cho HR Manager & Admin)
exports.getAllLeaveRequests = async (req, res) => {
  try {
    const { status, request_type } = req.query;
    let whereClause = 'WHERE 1=1';
    const replacements = [];

    if (status && status !== 'All') {
      whereClause += ' AND lr.status = ?';
      replacements.push(status);
    }
    if (request_type && request_type !== 'All') {
      whereClause += ' AND lr.request_type = ?';
      replacements.push(request_type);
    }

    const [requests] = await sequelize.query(`
      SELECT lr.*, u.full_name as employee_name, u.email as employee_email, r.role_name as employee_role,
             m.full_name as manager_name
      FROM leave_requests lr
      JOIN users u ON lr.employee_id = u.user_id
      JOIN roles r ON u.role_id = r.role_id
      LEFT JOIN users m ON lr.manager_id = m.user_id
      ${whereClause}
      ORDER BY CASE WHEN lr.status = 'Pending' THEN 1 ELSE 2 END, lr.request_id DESC
    `, { replacements });

    res.status(200).json({ success: true, data: requests });
  } catch (error) {
    console.error("Lỗi getAllLeaveRequests:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 4. Duyệt hoặc Từ chối đơn (Tự động ghi nhận vào bảng chấm công timekeeping khi duyệt)
exports.reviewLeaveRequest = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { status, manager_note } = req.body; // 'Approved' hoặc 'Rejected'
    const managerId = req.user?.user_id || req.user?.id || req.user?.userId;

    if (!['Approved', 'Rejected'].includes(status)) {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: 'Trạng thái xử lý không hợp lệ!' });
    }

    const [existing] = await sequelize.query(`
      SELECT * FROM leave_requests WHERE request_id = ?
    `, { replacements: [id], transaction });

    if (existing.length === 0) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn!' });
    }

    const reqData = existing[0];

    // Cập nhật trạng thái đơn
    await sequelize.query(`
      UPDATE leave_requests
      SET status = ?, manager_id = ?, manager_note = ?, updated_at = NOW()
      WHERE request_id = ?
    `, { replacements: [status, managerId, manager_note || null, id], transaction });

    // Nếu Phê duyệt (Approved), tự động đồng bộ sang bảng công timekeeping
    if (status === 'Approved') {
      if (reqData.request_type === 'Future_Leave') {
        const start = new Date(reqData.start_date);
        const end = new Date(reqData.end_date);
        let curr = new Date(start);

        while (curr <= end) {
          const dateStr = curr.toISOString().split('T')[0];
          await sequelize.query(`
            INSERT INTO timekeeping (employee_id, work_date, status, notes)
            VALUES (?, ?, 'Leave', ?)
            ON DUPLICATE KEY UPDATE
              status = 'Leave',
              notes = VALUES(notes)
          `, {
            replacements: [
              reqData.employee_id,
              dateStr,
              `Nghỉ phép (${reqData.leave_type || 'Được duyệt'}) theo đơn #${reqData.request_id}`
            ],
            transaction
          });
          curr.setDate(curr.getDate() + 1);
        }
      } else if (reqData.request_type === 'Past_Explanation') {
        const targetDate = reqData.target_date;
        const checkIn = reqData.proposed_check_in || '08:00:00';
        const checkOut = reqData.proposed_check_out || '17:00:00';
        const attStatus = checkIn <= '08:15:00' ? 'Present' : 'Late';

        await sequelize.query(`
          INSERT INTO timekeeping (employee_id, work_date, status, check_in, check_out, notes)
          VALUES (?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            status = VALUES(status),
            check_in = VALUES(check_in),
            check_out = VALUES(check_out),
            notes = VALUES(notes)
        `, {
          replacements: [
            reqData.employee_id,
            targetDate,
            attStatus,
            checkIn,
            checkOut,
            `Giải trình quên chấm công (${reqData.explanation_type || 'Được duyệt'}) theo đơn #${reqData.request_id}`
          ],
          transaction
        });
      }
    }

    await transaction.commit();
    if (status === 'Approved') {
      const affectedMonths = new Set();
      if (reqData.request_type === 'Future_Leave' && reqData.start_date && reqData.end_date) {
        let curr = new Date(reqData.start_date);
        const end = new Date(reqData.end_date);
        while (curr <= end) {
          affectedMonths.add(curr.toISOString().slice(0, 7));
          curr.setDate(curr.getDate() + 1);
        }
      } else if (reqData.target_date) {
        affectedMonths.add(String(reqData.target_date).slice(0, 7));
      }
      for (const ym of affectedMonths) {
        await syncEmployeeDraftPayrollDays(reqData.employee_id, ym);
      }
    }
    notifyHRChange('hr_leave_reviewed', { requestId: id, status });
    res.status(200).json({
      success: true,
      message: status === 'Approved' ? '✅ Đã duyệt đơn và cập nhật bảng công thành công!' : '❌ Đã từ chối đơn!'
    });
  } catch (error) {
    await transaction.rollback();
    console.error("Lỗi reviewLeaveRequest:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 5. Rút lại / Xóa đơn (Khi đơn đang ở trạng thái Pending)
exports.deleteLeaveRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.user_id || req.user?.id || req.user?.userId;

    const [existing] = await sequelize.query(`
      SELECT * FROM leave_requests WHERE request_id = ? AND employee_id = ?
    `, { replacements: [id, userId] });

    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hoặc bạn không có quyền hủy đơn này!' });
    }

    if (existing[0].status !== 'Pending') {
      return res.status(400).json({ success: false, message: 'Chỉ có thể rút lại đơn khi ở trạng thái Chờ duyệt!' });
    }

    await sequelize.query(`DELETE FROM leave_requests WHERE request_id = ?`, { replacements: [id] });
    notifyHRChange('hr_leave_deleted', { requestId: id });

    res.status(200).json({ success: true, message: 'Rút lại đơn thành công!' });
  } catch (error) {
    console.error("Lỗi deleteLeaveRequest:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 6. Lấy cấu hình vị trí văn phòng & bán kính GPS (Dành cho tất cả nhân viên đã đăng nhập)
exports.getOfficeLocationSettings = async (req, res) => {
  try {
    await ensureBiometricAndAttendanceSchema();
    const settings = await getOfficeSettingsHelper();
    res.status(200).json({
      success: true,
      data: settings
    });
  } catch (error) {
    console.error("Lỗi getOfficeLocationSettings:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 7. Cập nhật cấu hình vị trí văn phòng & bán kính GPS (Dành riêng cho Admin [1] & HR Manager [2])
exports.updateOfficeLocationSettings = async (req, res) => {
  try {
    await ensureBiometricAndAttendanceSchema();
    const {
      address, latitude, longitude, radius,
      work_start_time, late_grace_minutes, work_end_time, earliest_checkin_time, working_days
    } = req.body;

    if (!latitude || !longitude) {
      return res.status(400).json({ success: false, message: 'Tọa độ vĩ độ và kinh độ không được để trống!' });
    }

    const currentSettings = await getOfficeSettingsHelper();
    const normalizeTime = (val, fallback) => {
      if (!val) return fallback;
      const clean = String(val).trim();
      return clean.length === 5 ? `${clean}:00` : clean;
    };

    const latVal = parseFloat(latitude);
    const lngVal = parseFloat(longitude);
    const radVal = parseInt(radius, 10) || 500;
    const addrVal = (address || '').trim() || 'Trụ sở công ty';
    const startVal = normalizeTime(work_start_time, currentSettings.work_start_time);
    const endVal = normalizeTime(work_end_time, currentSettings.work_end_time);
    const earlyVal = normalizeTime(earliest_checkin_time, currentSettings.earliest_checkin_time);
    const graceVal = late_grace_minutes !== undefined && late_grace_minutes !== ''
      ? Math.max(0, parseInt(late_grace_minutes, 10) || 0)
      : currentSettings.late_grace_minutes;
    const daysVal = working_days ? String(working_days).trim() : currentSettings.working_days;

    const queries = [
      { key: 'office_address', val: addrVal, desc: 'Địa chỉ trụ sở văn phòng' },
      { key: 'office_latitude', val: latVal.toString(), desc: 'Vĩ độ GPS trụ sở' },
      { key: 'office_longitude', val: lngVal.toString(), desc: 'Kinh độ GPS trụ sở' },
      { key: 'office_radius', val: radVal.toString(), desc: 'Bán kính chấm công tối đa (mét)' },
      { key: 'work_start_time', val: startVal, desc: 'Giờ vào ca cố định' },
      { key: 'late_grace_minutes', val: graceVal.toString(), desc: 'Số phút cho phép đi muộn' },
      { key: 'work_end_time', val: endVal, desc: 'Giờ tan ca cố định' },
      { key: 'earliest_checkin_time', val: earlyVal, desc: 'Giờ mở cổng chấm công sớm nhất' },
      { key: 'working_days', val: daysVal, desc: 'Các ngày làm việc cố định trong tuần (0=CN, 1=T2..6=T7)' }
    ];

    for (const q of queries) {
      await sequelize.query(`
        INSERT INTO company_settings (setting_key, setting_value, description)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), description = VALUES(description)
      `, { replacements: [q.key, q.val, q.desc] });
    }

    notifyHRChange('hr_office_settings_updated');
    res.status(200).json({
      success: true,
      message: '✅ Cập nhật cấu hình vị trí văn phòng & lịch làm việc cố định thành công!',
      data: {
        address: addrVal,
        latitude: latVal,
        longitude: lngVal,
        radius: radVal,
        work_start_time: startVal,
        late_grace_minutes: graceVal,
        work_end_time: endVal,
        earliest_checkin_time: earlyVal,
        working_days: daysVal
      }
    });
  } catch (error) {
    console.error("Lỗi updateOfficeLocationSettings:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// 8. Tìm kiếm địa chỉ & Tọa độ bản đồ (Geocoding Proxy - Tránh lỗi CORS trên trình duyệt)
exports.geocodeSearch = async (req, res) => {
  try {
    const { query } = req.query;
    if (!query || !query.trim()) {
      return res.status(400).json({ success: false, message: 'Từ khóa tìm kiếm không được để trống' });
    }

    const cleanQuery = query.trim();
    let results = [];

    // 1. Thử qua Nominatim OpenStreetMap với User-Agent hợp lệ
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(cleanQuery)}&format=json&limit=5&accept-language=vi`;
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'TMS-Travel-System/1.0 (contact@travelmanagement.com)',
          'Accept': 'application/json'
        },
        signal: AbortSignal.timeout(6000)
      });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data) && data.length > 0) {
          results = data.map(item => ({
            display_name: item.display_name,
            lat: item.lat,
            lon: item.lon
          }));
        }
      }
    } catch (nomErr) {
      console.warn("Nominatim search error:", nomErr.message);
    }

    // 2. Dự phòng qua Photon Komoot nếu Nominatim không có kết quả
    if (results.length === 0) {
      try {
        const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(cleanQuery)}&limit=5`;
        const pRes = await fetch(photonUrl, {
          signal: AbortSignal.timeout(6000)
        });
        if (pRes.ok) {
          const pData = await pRes.json();
          if (pData && pData.features && pData.features.length > 0) {
            results = pData.features.map(f => {
              const props = f.properties || {};
              const coords = f.geometry?.coordinates || [0, 0];
              const nameParts = [props.name, props.street, props.city, props.state, props.country].filter(Boolean);
              return {
                display_name: nameParts.join(', ') || props.name || cleanQuery,
                lat: coords[1]?.toString(),
                lon: coords[0]?.toString()
              };
            });
          }
        }
      } catch (pErr) {
        console.warn("Photon search error:", pErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      data: results
    });
  } catch (error) {
    console.error("Lỗi geocodeSearch:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

