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

const diffDaysYMD = (fromYMD, toYMD) => {
  if (!fromYMD || !toYMD) return null;
  const from = new Date(`${fromYMD}T00:00:00Z`);
  const to = new Date(`${toYMD}T00:00:00Z`);
  return Math.round((to - from) / (1000 * 60 * 60 * 24));
};

/**
 * Đánh giá quyền vận hành thực tế của HDV / Tài xế đối với một đợt khởi hành:
 * 1. isConfirmed: Quản lý Tour đã xác nhận vận hành (operational_status === 'Confirmed')
 * 2. canOperate: isConfirmed && today >= departure_date (theo giờ Việt Nam)
 * 3. canComplete: canOperate && today >= return_date
 */
export const getOperationStatusInfo = (dep) => {
  if (!dep) {
    return { isConfirmed: false, isCancelled: false, canOperate: false, canComplete: false, badge: null, reason: '', completeReason: '' };
  }

  const opStatus = dep.operational_status || 'Pending';
  const todayYMD = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const depYMD = formatYMD(dep.departure_date);
  const retYMD = formatYMD(dep.return_date);

  if (opStatus === 'Cancelled') {
    return {
      isConfirmed: false,
      isCancelled: true,
      canOperate: false,
      canComplete: false,
      badge: { text: '❌ Đã hủy vận hành', bg: '#fee2e2', color: '#991b1b' },
      reason: 'Chuyến đi này đã bị Quản lý đóng / hủy vận hành do không đủ điều kiện khởi hành.',
      completeReason: 'Chuyến đi đã bị hủy vận hành.'
    };
  }

  if (opStatus !== 'Confirmed') {
    return {
      isConfirmed: false,
      isCancelled: false,
      canOperate: false,
      canComplete: false,
      badge: { text: '⏳ Chờ xác nhận vận hành', bg: '#fef3c7', color: '#b45309' },
      reason: 'Quản lý Tour chưa xác nhận vận hành (mốc T-30). Chưa thể dẫn đoàn hoặc điểm danh!',
      completeReason: 'Tour chưa được Quản lý xác nhận vận hành.'
    };
  }

  if (depYMD && todayYMD < depYMD) {
    return {
      isConfirmed: true,
      isCancelled: false,
      canOperate: false,
      canComplete: false,
      badge: { text: `📅 Đã chốt (Đi ${formatVN(depYMD)})`, bg: '#e0f2fe', color: '#0369a1' },
      reason: `Tour đã được Quản lý xác nhận vận hành. Chức năng điểm danh & bắt đầu chuyến đi sẽ tự động mở khóa vào đúng ngày khởi hành (${formatVN(depYMD)}).`,
      completeReason: `Chưa đến ngày khởi hành (${formatVN(depYMD)}).`
    };
  }

  if (retYMD && todayYMD < retYMD) {
    return {
      isConfirmed: true,
      isCancelled: false,
      canOperate: true,
      canComplete: false,
      badge: { text: '✅ Đủ điều kiện vận hành', bg: '#dcfce7', color: '#15803d' },
      reason: '',
      completeReason: `Chưa đến ngày kết thúc lịch trình (${formatVN(retYMD)}).`
    };
  }

  return {
    isConfirmed: true,
    isCancelled: false,
    canOperate: true,
    canComplete: true,
    badge: { text: '✅ Đủ điều kiện vận hành', bg: '#dcfce7', color: '#15803d' },
    reason: '',
    completeReason: ''
  };
};

/**
 * Hiển thị trạng thái thực tế của đợt khởi hành (đồng bộ quy tắc đóng nhận khách trước 30 ngày & trạng thái vận hành)
 */
export const getDepartureDisplayStatus = (dep) => {
  if (!dep) return { text: 'Không xác định', bg: '#f1f5f9', color: '#475569', dot: '#64748b' };

  const opStatus = dep.operational_status || 'Pending';
  const status = dep.status;
  const todayYMD = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const depYMD = formatYMD(dep.departure_date);
  const retYMD = formatYMD(dep.return_date);
  const daysLeft = dep.days_until_departure !== undefined && dep.days_until_departure !== null
    ? Number(dep.days_until_departure)
    : diffDaysYMD(todayYMD, depYMD);
  const isPast = retYMD ? todayYMD > retYMD : (depYMD ? todayYMD > depYMD : false);

  if (opStatus === 'Cancelled') {
    return { text: '❌ Đã hủy (Không chạy)', bg: '#fee2e2', color: '#991b1b', dot: '#dc2626' };
  }
  if (status === 'Completed') {
    return { text: 'Hoàn thành (Completed)', bg: '#dcfce7', color: '#15803d', dot: '#16a34a' };
  }
  if (isPast) {
    return { text: '🔒 Đã khóa (CLOSED)', bg: '#fee2e2', color: '#991b1b', dot: '#dc2626' };
  }
  if (status === 'Closed') {
    if (depYMD && todayYMD < depYMD) {
      return opStatus === 'Confirmed'
        ? { text: '✅ Đã chốt đoàn (Chờ đi)', bg: '#dcfce7', color: '#15803d', dot: '#16a34a' }
        : { text: '🔒 Đã đóng đặt chỗ (Chờ duyệt)', bg: '#fef3c7', color: '#b45309', dot: '#f59e0b' };
    }
    return { text: '🚌 Đang di chuyển', bg: '#fef3c7', color: '#d97706', dot: '#f59e0b' };
  }
  if (status === 'Open') {
    if (daysLeft !== null && daysLeft < 30) {
      return opStatus === 'Confirmed'
        ? { text: '✅ Đã chốt đoàn (Đóng nhận khách)', bg: '#dcfce7', color: '#15803d', dot: '#16a34a' }
        : { text: '🔒 Ngưng nhận khách (Chờ duyệt vận hành)', bg: '#fef3c7', color: '#b45309', dot: '#f59e0b' };
    }
    return { text: 'Mở đăng ký (> 30 ngày)', bg: '#e0f2fe', color: '#0369a1', dot: '#0284c7' };
  }
  return { text: status, bg: '#f1f5f9', color: '#475569', dot: '#64748b' };
};
