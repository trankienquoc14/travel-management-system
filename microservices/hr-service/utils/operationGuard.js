/**
 * Kiểm tra điều kiện tiên quyết để Hướng dẫn viên / Tài xế được phép vận hành chuyến đi:
 * 1. Quản lý Tour phải đã xác nhận vận hành (operational_status === 'Confirmed').
 * 2. Phải đúng ngày khởi hành trở đi (today >= departure_date theo múi giờ Việt Nam).
 * 3. Nếu đánh dấu Hoàn thành ('complete'): phải từ ngày kết thúc lịch trình trở đi (today >= return_date).
 */
const formatDateYMD = (val) => {
  if (!val) return null;
  if (val instanceof Date) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(val);
  }
  const str = String(val).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
};

const formatDateVN = (ymd) => {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
};

const validateOperationalPermission = async (sequelize, departureId, action = 'operate') => {
  if (!departureId) {
    return { ok: false, statusCode: 400, message: 'Thiếu mã đợt khởi hành để kiểm tra điều kiện vận hành!' };
  }

  const [rows] = await sequelize.query(
    `SELECT departure_id, departure_date, return_date, status, operational_status FROM departures WHERE departure_id = ?`,
    { replacements: [departureId] }
  );

  if (!rows || rows.length === 0) {
    return { ok: false, statusCode: 404, message: 'Không tìm thấy đợt khởi hành!' };
  }

  const dep = rows[0];
  const opStatus = dep.operational_status || 'Pending';

  if (opStatus === 'Cancelled') {
    return {
      ok: false,
      statusCode: 400,
      errorCode: 'OPERATION_CANCELLED',
      message: 'Chuyến đi này đã bị Quản lý đóng / hủy vận hành. Không thể thực hiện thao tác!'
    };
  }

  if (opStatus !== 'Confirmed') {
    return {
      ok: false,
      statusCode: 400,
      errorCode: 'OPERATION_NOT_CONFIRMED',
      message: 'Tour chưa được Quản lý xác nhận vận hành (đang chờ xét duyệt). Chỉ được phép điểm danh và vận hành sau khi Quản lý xác nhận!'
    };
  }

  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const depDateStr = formatDateYMD(dep.departure_date);
  const retDateStr = formatDateYMD(dep.return_date);

  if (depDateStr && todayStr < depDateStr) {
    return {
      ok: false,
      statusCode: 400,
      errorCode: 'BEFORE_DEPARTURE_DATE',
      message: `Chưa đến ngày khởi hành (${formatDateVN(depDateStr)}). Hệ thống chỉ mở khóa vận hành và điểm danh vào đúng ngày khởi hành!`
    };
  }

  if (action === 'complete' && retDateStr && todayStr < retDateStr) {
    return {
      ok: false,
      statusCode: 400,
      errorCode: 'BEFORE_RETURN_DATE',
      message: `Chưa đến ngày kết thúc lịch trình (${formatDateVN(retDateStr)}). Chưa thể đánh dấu hoàn thành chuyến đi trước thời hạn!`
    };
  }

  return { ok: true, departure: dep };
};

module.exports = {
  validateOperationalPermission,
  formatDateYMD,
  formatDateVN
};
