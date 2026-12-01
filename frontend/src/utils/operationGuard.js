const formatYMD = (val) => {
  if (!val) return null;
  if (val instanceof Date) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(val);
  }
  const str = String(val).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
};

const formatVN = (ymd) => {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
};

/**
 * Đánh giá quyền vận hành thực tế của HDV / Tài xế đối với một đợt khởi hành
 * dựa trên:
 * 1. operational_status === 'Confirmed'
 * 2. today >= departure_date (theo giờ Việt Nam)
 * 3. today >= return_date để đánh dấu hoàn thành
 */
export const getOperationStatusInfo = (dep) => {
  if (!dep) {
    return { canOperate: false, canComplete: false, badge: null, reason: '', completeReason: '' };
  }

  const opStatus = dep.operational_status || 'Pending';
  const todayYMD = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const depYMD = formatYMD(dep.departure_date);
  const retYMD = formatYMD(dep.return_date);

  if (opStatus === 'Cancelled') {
    return {
      canOperate: false,
      canComplete: false,
      badge: { text: '❌ Đã hủy vận hành', bg: '#fee2e2', color: '#991b1b' },
      reason: 'Chuyến đi này đã bị Quản lý đóng / hủy vận hành do không đủ điều kiện khởi hành.',
      completeReason: 'Chuyến đi đã bị hủy vận hành.'
    };
  }

  if (opStatus !== 'Confirmed') {
    return {
      canOperate: false,
      canComplete: false,
      badge: { text: '⏳ Chờ xác nhận vận hành', bg: '#fef3c7', color: '#b45309' },
      reason: 'Tour đang chờ Quản lý xác nhận vận hành (mốc T-30). Hiện chỉ có thể xem trước danh sách và lịch trình chuẩn bị.',
      completeReason: 'Tour chưa được Quản lý xác nhận vận hành.'
    };
  }

  if (depYMD && todayYMD < depYMD) {
    return {
      canOperate: false,
      canComplete: false,
      badge: { text: `📅 Đã chốt (Đi ${formatVN(depYMD)})`, bg: '#e0f2fe', color: '#0369a1' },
      reason: `Tour đã được Quản lý xác nhận vận hành. Chức năng điểm danh & bắt đầu chuyến đi sẽ tự động mở khóa vào đúng ngày khởi hành (${formatVN(depYMD)}).`,
      completeReason: `Chưa đến ngày khởi hành (${formatVN(depYMD)}).`
    };
  }

  if (retYMD && todayYMD < retYMD) {
    return {
      canOperate: true,
      canComplete: false,
      badge: { text: '✅ Đủ điều kiện vận hành', bg: '#dcfce7', color: '#15803d' },
      reason: '',
      completeReason: `Chưa đến ngày kết thúc lịch trình (${formatVN(retYMD)}).`
    };
  }

  return {
    canOperate: true,
    canComplete: true,
    badge: { text: '✅ Đủ điều kiện vận hành', bg: '#dcfce7', color: '#15803d' },
    reason: '',
    completeReason: ''
  };
};
