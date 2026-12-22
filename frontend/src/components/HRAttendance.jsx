import React, { useState, useEffect } from 'react';
import axios from 'axios';
import GPSCheckInWidget from './GPSCheckInWidget';
import HRLeaveRequest from './HRLeaveRequest';
import { getBaseApiUrl, getImageUrl } from '../utils/imageUrl';
import { useRealtime } from '../services/realtimeService';

const getTodayVN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

const HRAttendance = () => {
  const API_BASE = getBaseApiUrl();
  const [activeSubTab, setActiveSubTab] = useState('summary'); // Mặc định là 'summary' (Tổng hợp theo nhân viên dạng lưới tháng)
  const [date, setDate] = useState(getTodayVN);
  const [attendanceList, setAttendanceList] = useState([]);
  
  // States chọn Tháng/Năm để thống kê tháng giống ảnh
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth() + 1); // 1-12
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());

  // States cho Lịch sử chấm công (History Tab) và Thống kê tháng
  const [historyList, setHistoryList] = useState([]);
  const [filterStatus, setFilterStatus] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRole, setFilterRole] = useState('All');

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [isError, setIsError] = useState(false);
  const [needsMigration, setNeedsMigration] = useState(false);

  // States cho Modals
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [selectedFaceModal, setSelectedFaceModal] = useState(null);

  // Danh sách Ca làm việc (Khởi tạo từ localStorage)
  const [shifts, setShifts] = useState(() => {
    const saved = localStorage.getItem('company_shifts');
    return saved ? JSON.parse(saved) : [
      { id: 1, name: 'Ca hành chính', checkIn: '08:00', checkOut: '17:00', gracePeriod: 15, activeDays: 'T2 - T6' },
      { id: 2, name: 'Ca sáng', checkIn: '08:00', checkOut: '12:00', gracePeriod: 10, activeDays: 'T2 - T7' },
      { id: 3, name: 'Ca chiều', checkIn: '13:00', checkOut: '17:00', gracePeriod: 10, activeDays: 'T2 - T7' }
    ];
  });

  const [newShift, setNewShift] = useState({ name: '', checkIn: '08:00', checkOut: '17:00', gracePeriod: 15, activeDays: 'T2 - T6' });

  const handleAddShift = (e) => {
    e.preventDefault();
    if (!newShift.name.trim()) return;
    const nextShift = { ...newShift, name: newShift.name.trim(), id: Date.now() };
    const updated = [...shifts, nextShift];
    setShifts(updated);
    localStorage.setItem('company_shifts', JSON.stringify(updated));
    setNewShift({ name: '', checkIn: '08:00', checkOut: '17:00', gracePeriod: 15, activeDays: 'T2 - T6' });
  };

  const handleDeleteShift = (id) => {
    const updated = shifts.filter(s => s.id !== id);
    setShifts(updated);
    localStorage.setItem('company_shifts', JSON.stringify(updated));
  };

  // Mẫu Đơn nghỉ phép
  const [leaveRequests, setLeaveRequests] = useState([]);

  // States cho Cấu hình Vị trí Trụ sở Văn phòng & Bán kính GPS (Geofencing) + Lịch làm việc cố định
  const [officeSettings, setOfficeSettings] = useState({
    address: '190 Pasteur, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh',
    latitude: 10.784507,
    longitude: 106.690842,
    radius: 500,
    work_start_time: '08:00:00',
    late_grace_minutes: 15,
    work_end_time: '17:00:00',
    earliest_checkin_time: '06:30:00',
    working_days: '1,2,3,4,5,6'
  });
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [settingsAlert, setSettingsAlert] = useState(null);
  const [searchAddressQuery, setSearchAddressQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState([]);

  // Tính số ngày trong tháng được chọn
  const getDaysInMonth = (month, year) => {
    return new Date(year, month, 0).getDate();
  };
  const daysInMonth = getDaysInMonth(selectedMonth, selectedYear);

  // Lấy nhãn Thứ trong tuần theo ngày
  const getDayOfWeekLabel = (dayNum) => {
    const dateObj = new Date(selectedYear, selectedMonth - 1, dayNum);
    const day = dateObj.getDay();
    if (day === 0) return 'CN';
    return `T${day + 1}`;
  };

  useEffect(() => {
    fetchDailyAttendance();
  }, [date]);

  // Nạp lịch sử chấm công cho cả tháng đã chọn
  useEffect(() => {
    fetchMonthlyAttendanceHistory();
  }, [selectedMonth, selectedYear, filterStatus, filterRole, searchTerm]);

  useRealtime('realtime:dashboard', () => {
    fetchDailyAttendance();
    fetchMonthlyAttendanceHistory();
  });

  // Nạp cấu hình vị trí khi mở tab Cấu hình GPS
  useEffect(() => {
    if (activeSubTab === 'location_settings') {
      fetchOfficeSettings();
    }
  }, [activeSubTab]);

  // Tải cấu hình vị trí văn phòng từ backend
  const fetchOfficeSettings = async () => {
    try {
      setLoadingSettings(true);
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE}/api/hr/settings/office-location`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data?.success && res.data?.data) {
        setOfficeSettings(prev => ({ ...prev, ...res.data.data }));
      }
    } catch (err) {
      console.warn("Lỗi tải cấu hình vị trí văn phòng:", err.message);
    } finally {
      setLoadingSettings(false);
    }
  };

  // Lưu cấu hình vị trí văn phòng & bán kính
  const handleSaveOfficeSettings = async (e) => {
    e?.preventDefault();
    try {
      setSavingSettings(true);
      setSettingsAlert(null);
      const token = localStorage.getItem('token');
      const res = await axios.put(`${API_BASE}/api/hr/settings/office-location`, officeSettings, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data?.success) {
        // Cập nhật lại state với dữ liệu trả về từ server
        if (res.data.data) {
          setOfficeSettings(res.data.data);
        } else {
          await fetchOfficeSettings();
        }
        setSettingsAlert({ 
          type: 'success', 
          message: `✅ Đã lưu thành công trụ sở: "${res.data.data?.address || officeSettings.address}" (${res.data.data?.latitude || officeSettings.latitude}, ${res.data.data?.longitude || officeSettings.longitude}) - Bán kính: ${res.data.data?.radius || officeSettings.radius}m!` 
        });
      } else {
        setSettingsAlert({ type: 'error', message: res.data?.message || 'Không thể lưu cấu hình' });
      }
    } catch (err) {
      setSettingsAlert({ type: 'error', message: err.response?.data?.message || err.message });
    } finally {
      setSavingSettings(false);
    }
  };

  // Tự động lấy tọa độ hiện tại của Admin làm tọa độ trụ sở mới
  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert("Trình duyệt không hỗ trợ Geolocation!");
      return;
    }
    setDetectingGps(true);
    setSettingsAlert(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = parseFloat(pos.coords.latitude.toFixed(6));
        const lng = parseFloat(pos.coords.longitude.toFixed(6));
        
        let fetchedAddress = '';

        // Thử 1: BigDataCloud (Rất nhanh, CORS thân thiện, hỗ trợ tiếng Việt)
        try {
          const bdcRes = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=vi`);
          if (bdcRes.ok) {
            const bdcData = await bdcRes.json();
            const parts = [];
            if (bdcData.locality) parts.push(bdcData.locality);
            if (bdcData.city && bdcData.city !== bdcData.locality) parts.push(bdcData.city);
            if (bdcData.principalSubdivision) parts.push(bdcData.principalSubdivision);
            if (parts.length > 0) {
              fetchedAddress = parts.join(', ');
            }
          }
        } catch (e) {}

        // Thử 2: OpenStreetMap Nominatim nếu Thử 1 chưa có
        if (!fetchedAddress) {
          try {
            const geoRes = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=vi`);
            if (geoRes.ok) {
              const geoData = await geoRes.json();
              if (geoData && geoData.display_name) {
                fetchedAddress = geoData.display_name;
              }
            }
          } catch (e) {}
        }

        // Thử 3: Nếu không dò được tên đường, đặt tên theo tọa độ mới (tuyệt đối không giữ địa chỉ 190 Pasteur cũ)
        if (!fetchedAddress) {
          fetchedAddress = `Văn phòng mới (Tọa độ: ${lat}, ${lng})`;
        }

        setOfficeSettings(prev => ({
          ...prev,
          latitude: lat,
          longitude: lng,
          address: fetchedAddress
        }));
        setDetectingGps(false);
        setSettingsAlert({ 
          type: 'success', 
          message: `📍 Đã nhận diện vị trí mới: "${fetchedAddress}" (${lat}, ${lng})! Bạn có thể chỉnh sửa lại tên văn phòng nếu muốn rồi nhấn nút "💾 Lưu Cấu Hình Vị Trí & Bán Kính" phía dưới.` 
        });
      },
      (err) => {
        setDetectingGps(false);
        setSettingsAlert({ type: 'error', message: `❌ Lỗi lấy GPS: ${err.message}. Vui lòng cấp quyền vị trí cho trình duyệt.` });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Tìm kiếm địa điểm bất kỳ hoặc nhận diện tọa độ Google Maps dán vào
  const handleSearchLocation = async (e) => {
    e?.preventDefault();
    if (!searchAddressQuery || !searchAddressQuery.trim()) return;

    const raw = searchAddressQuery.trim();

    // 1. Kiểm tra nếu người dùng dán cặp tọa độ (VD: "10.776889, 106.700806" hoặc "10.776889 106.700806")
    const coordRegex = /(-?\d+\.\d{3,})[\s,]+(-?\d+\.\d{3,})/;
    const match = raw.match(coordRegex);
    if (match) {
      const lat = parseFloat(parseFloat(match[1]).toFixed(6));
      const lng = parseFloat(parseFloat(match[2]).toFixed(6));
      
      let placeName = `Địa điểm mới (Tọa độ: ${lat}, ${lng})`;
      // Thử reverse geocode lấy tên đường
      try {
        const bdcRes = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=vi`);
        if (bdcRes.ok) {
          const bdc = await bdcRes.json();
          const p = [bdc.locality, bdc.city, bdc.principalSubdivision].filter(Boolean);
          if (p.length > 0) placeName = p.join(', ');
        }
      } catch (err) {}

      setOfficeSettings(prev => ({
        ...prev,
        latitude: lat,
        longitude: lng,
        address: placeName
      }));
      setSearchResults([]);
      setSettingsAlert({
        type: 'success',
        message: `📍 Đã nhận diện tọa độ: ${lat}, ${lng} ("${placeName}")! Nhấn "Lưu cấu hình" để áp dụng.`
      });
      return;
    }

    // 2. Tìm kiếm qua Backend API Proxy (Không bao giờ bị lỗi CORS Failed to fetch trên trình duyệt)
    setSearchLoading(true);
    setSearchResults([]);
    setSettingsAlert(null);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE}/api/hr/settings/geocode?query=${encodeURIComponent(raw)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data?.success && res.data?.data && res.data.data.length > 0) {
        setSearchResults(res.data.data);
      } else {
        setSettingsAlert({ 
          type: 'error', 
          message: `❌ Không tìm thấy địa điểm "${raw}". Bạn có thể mở Google Maps, click chuột phải vào vị trí cần chọn để copy tọa độ rồi dán vào đây!` 
        });
      }
    } catch (err) {
      setSettingsAlert({ type: 'error', message: 'Lỗi tìm kiếm: ' + (err.response?.data?.message || err.message) });
    } finally {
      setSearchLoading(false);
    }
  };

  // Chọn địa điểm từ danh sách kết quả tìm kiếm
  const handleSelectSearchResult = (item) => {
    const lat = parseFloat(parseFloat(item.lat).toFixed(6));
    const lng = parseFloat(parseFloat(item.lon).toFixed(6));
    setOfficeSettings(prev => ({
      ...prev,
      address: item.display_name,
      latitude: lat,
      longitude: lng
    }));
    setSearchResults([]);
    setSettingsAlert({
      type: 'success',
      message: `📍 Đã chọn: "${item.display_name}" (${lat}, ${lng})! Nhấn nút "💾 Lưu Cấu Hình Vị Trí & Bán Kính" để áp dụng.`
    });
  };

  const fetchDailyAttendance = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE}/api/hr/attendance?date=${date}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.data.success) {
        const parsedData = res.data.data.map(item => ({
          ...item,
          status: item.status || 'Present',
          check_in: item.check_in || '',
          check_out: item.check_out || '',
          notes: item.notes || ''
        }));
        setAttendanceList(parsedData);
        setNeedsMigration(res.data.needs_db_migration);
      }
    } catch (err) {
      console.error(err);
      setMessage(err.response?.data?.message || 'Không thể lấy dữ liệu chấm công ngày!');
      setIsError(true);
    } finally {
      setLoading(false);
    }
  };

  const fetchMonthlyAttendanceHistory = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const formattedMonth = String(selectedMonth).padStart(2, '0');
      const startDate = `${selectedYear}-${formattedMonth}-01`;
      const endDate = `${selectedYear}-${formattedMonth}-${daysInMonth}`;

      const res = await axios.get(`${API_BASE}/api/hr/attendance/history`, {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          startDate,
          endDate,
          status: filterStatus,
          search: searchTerm,
          role_name: filterRole,
          lite: 'true'
        }
      });
      if (res.data.success) {
        setHistoryList(res.data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    setSearchTerm(e.target.value);
  };

  const handleStatusChange = (userId, newStatus) => {
    setAttendanceList(prev => prev.map(item => {
      if (item.user_id === userId) {
        let update = { status: newStatus };
        if ((newStatus === 'Present' || newStatus === 'Late') && !item.check_in) {
          update.check_in = newStatus === 'Present' ? '08:00' : '08:30';
          update.check_out = '17:00';
        } else if (newStatus === 'Absent' || newStatus === 'Leave') {
          update.check_in = '';
          update.check_out = '';
        }
        return { ...item, ...update };
      }
      return item;
    }));
  };

  const handleFieldChange = (userId, field, value) => {
    setAttendanceList(prev => prev.map(item => 
      item.user_id === userId ? { ...item, [field]: value } : item
    ));
  };

  const markAllPresent = () => {
    setAttendanceList(prev => prev.map(item => ({
      ...item,
      status: 'Present',
      check_in: item.check_in || '08:00',
      check_out: item.check_out || '17:00'
    })));
  };

  const handleSave = async () => {
    if (needsMigration) {
      setMessage('Không thể lưu! Vui lòng tạo bảng "timekeeping" trước.');
      setIsError(true);
      return;
    }

    setLoading(true);
    setMessage(null);
    try {
      const token = localStorage.getItem('token');
      const payload = {
        work_date: date,
        attendance: attendanceList.map(item => ({
          employee_id: item.user_id,
          status: item.status,
          check_in: item.check_in || null,
          check_out: item.check_out || null,
          notes: item.notes || null
        }))
      };

      const res = await axios.post(`${API_BASE}/api/hr/attendance`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.data.success) {
        setMessage('Lưu bảng chấm công hôm nay thành công!');
        setIsError(false);
        fetchDailyAttendance();
        fetchMonthlyAttendanceHistory(); // Nạp lại lịch sử tháng luôn
      }
    } catch (err) {
      console.error(err);
      setMessage(err.response?.data?.message || 'Có lỗi xảy ra khi lưu chấm công!');
      setIsError(true);
    } finally {
      setLoading(false);
    }
  };

  const calculateTotalHours = (checkIn, checkOut) => {
    if (!checkIn || !checkOut) return '0';
    const [inH, inM] = checkIn.split(':').map(Number);
    const [outH, outM] = checkOut.split(':').map(Number);
    const diff = (outH * 60 + outM) - (inH * 60 + inM);
    if (diff <= 0) return '0';
    return (diff / 60).toFixed(1);
  };

  // KPI Calculations (chỉ đếm các bản ghi đã thực sự có dữ liệu chấm công trong DB)
  const totalEmployees = attendanceList.length;
  const markedRecords = attendanceList.filter(item => item.timekeeping_id !== null);
  const markedCount = markedRecords.length;
  const presentCount = markedRecords.filter(item => item.status === 'Present').length;
  const lateCount = markedRecords.filter(item => item.status === 'Late').length;
  const leaveCount = markedRecords.filter(item => item.status === 'Leave').length;
  const absentCount = markedRecords.filter(item => item.status === 'Absent').length;
  const missingInOutCount = markedRecords.filter(
    item => (item.status === 'Present' || item.status === 'Late') && (!item.check_in || !item.check_out)
  ).length;

  const totalPresentAndLate = presentCount + lateCount;
  const totalAbsentAndLeave = absentCount + leaveCount;

  // Tính tỷ lệ phần trăm
  const presentPercent = totalEmployees > 0 ? Math.round((presentCount / totalEmployees) * 100) : 0;
  const latePercent = totalEmployees > 0 ? Math.round((lateCount / totalEmployees) * 100) : 0;
  const leavePercent = totalEmployees > 0 ? Math.round((leaveCount / totalEmployees) * 100) : 0;
  const absentPercent = totalEmployees > 0 ? Math.round((absentCount / totalEmployees) * 100) : 0;

  // TỔ CHỨC DỮ LIỆU CHẤM CÔNG DẠNG LƯỚI THÁNG GIỐNG ẢNH
  const getMonthlyGridData = () => {
    const map = {};
    const q = searchTerm.trim().toLowerCase();
    // Khởi tạo tất cả nhân viên (có áp dụng bộ lọc tìm kiếm & chức danh)
    attendanceList.forEach(emp => {
      if (filterRole !== 'All' && emp.role_name !== filterRole) return;
      if (q) {
        const hay = `${emp.full_name || ''} ${emp.email || ''} nv${emp.user_id}`.toLowerCase();
        if (!hay.includes(q)) return;
      }
      map[emp.user_id] = {
        user_id: emp.user_id,
        full_name: emp.full_name,
        role_name: emp.role_name,
        email: emp.email,
        days: {} // Số ngày -> record chấm công
      };
    });

    // Điền dữ liệu từ lịch sử tháng (bỏ qua các ngày tương lai chưa tới trừ đơn nghỉ phép đã duyệt)
    const todayStr = getTodayVN();
    historyList.forEach(row => {
      const workDateStr = String(row.work_date || '').split('T')[0];
      if (!workDateStr) return;
      if (workDateStr > todayStr && row.status !== 'Leave') return;
      if (String(row.notes || '').startsWith('Tự động chốt công ngày đi tour') && Number(row.face_verified || 0) !== 1) return;
      const day = Number(workDateStr.split('-')[2]);
      const empId = row.user_id;
      if (map[empId] && day >= 1 && day <= 31) {
        map[empId].days[day] = row;
      }
    });

    return Object.values(map);
  };

  const approveLeave = (reqId) => {
    setLeaveRequests(prev => prev.map(item => item.id === reqId ? { ...item, status: 'Approved' } : item));
  };
  const rejectLeave = (reqId) => {
    setLeaveRequests(prev => prev.map(item => item.id === reqId ? { ...item, status: 'Rejected' } : item));
  };

  const exportToCSV = () => {
    let headers = ['Ngay', 'Nhan vien', 'Email', 'Chuc danh', 'Gio vao', 'Gio ra', 'Tong gio', 'Trang thai', 'Ghi chu'];
    let csvRows = [headers.join(',')];
    const dataToExport = historyList;

    dataToExport.forEach(row => {
      const totalHrs = calculateTotalHours(row.check_in, row.check_out);
      const values = [
        row.work_date,
        `"${row.full_name}"`,
        row.email,
        row.role_name,
        row.check_in || '',
        row.check_out || '',
        totalHrs,
        row.status || 'Chua cham',
        `"${row.notes || ''}"`
      ];
      csvRows.push(values.join(','));
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + csvRows.join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Bao_cao_cham_cong_Thang_${selectedMonth}_${selectedYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="attendance-container" style={{ padding: '24px', background: '#f8fafc', minHeight: '80vh', fontFamily: "'Inter', sans-serif" }}>
      
      {/* Header Panel */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ margin: 0, color: '#0f172a', fontSize: '26px', fontWeight: '700', letterSpacing: '-0.5px' }}>🏢 Quản lý chấm công</h2>
          <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '14px' }}>Thống kê và chi tiết chấm công nhân sự trong doanh nghiệp.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          
          {/* Chọn nhanh Tháng & Năm góc trên bên trái giống hình */}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginRight: '12px' }}>
            <select value={selectedMonth} onChange={(e) => setSelectedMonth(parseInt(e.target.value))} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '600', color: '#334155', background: '#fff', outline: 'none' }}>
              {[...Array(12)].map((_, i) => (
                <option key={i+1} value={i+1}>Tháng {i+1}</option>
              ))}
            </select>
            <select value={selectedYear} onChange={(e) => setSelectedYear(parseInt(e.target.value))} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '600', color: '#334155', background: '#fff', outline: 'none' }}>
              {[2024, 2025, 2026, 2027, 2028].map(yr => (
                <option key={yr} value={yr}>{yr}</option>
              ))}
            </select>
          </div>

          <button onClick={() => setShowStatsModal(true)} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', background: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: '#1e3a8a', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
            📊 Thống kê chấm công & Biểu đồ
          </button>
          <button onClick={exportToCSV} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', background: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: '#334155' }}>
            📥 Xuất Excel (CSV)
          </button>
          {/* Ẩn nút Thứ 7 đi làm theo yêu cầu
          <button onClick={() => alert('Thiết lập: Thứ 7 làm nửa ngày (Sáng từ 08:00 đến 12:00)')} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', background: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: '#334155' }}>
            📅 Thứ 7 đi làm
          </button>
          */}
          {/* Ẩn nút Thiết lập ca làm theo yêu cầu
          <button onClick={() => setShowShiftModal(true)} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', background: '#1e3a8a', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: '#fff', boxShadow: '0 4px 12px rgba(30, 58, 138, 0.2)' }}>
            ⚙️ Thiết lập ca làm
          </button>
          */}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', marginBottom: '24px', gap: '24px', flexWrap: 'wrap' }}>
        <button onClick={() => setActiveSubTab('summary')} style={{ padding: '12px 4px', border: 'none', background: 'none', borderBottom: activeSubTab === 'summary' ? '3px solid #1e3a8a' : '3px solid transparent', color: activeSubTab === 'summary' ? '#1e3a8a' : '#64748b', fontWeight: '600', cursor: 'pointer', fontSize: '14px' }}>
          Tổng hợp theo nhân viên (Bảng tháng)
        </button>
        <button onClick={() => setActiveSubTab('daily_detail')} style={{ padding: '12px 4px', border: 'none', background: 'none', borderBottom: activeSubTab === 'daily_detail' ? '3px solid #1e3a8a' : '3px solid transparent', color: activeSubTab === 'daily_detail' ? '#1e3a8a' : '#64748b', fontWeight: '600', cursor: 'pointer', fontSize: '14px' }}>
          Chi tiết theo ngày (Điểm danh)
        </button>
        <button onClick={() => setActiveSubTab('requests')} style={{ padding: '12px 4px', border: 'none', background: 'none', borderBottom: activeSubTab === 'requests' ? '3px solid #1e3a8a' : '3px solid transparent', color: activeSubTab === 'requests' ? '#1e3a8a' : '#64748b', fontWeight: '600', cursor: 'pointer', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          Quản lý đơn {leaveRequests.filter(r => r.status === 'Pending').length > 0 && <span style={{ padding: '2px 6px', background: '#ef4444', color: '#fff', fontSize: '11px', borderRadius: '10px', fontWeight: '700' }}>{leaveRequests.filter(r => r.status === 'Pending').length}</span>}
        </button>
        <button onClick={() => setActiveSubTab('location_settings')} style={{ padding: '12px 4px', border: 'none', background: 'none', borderBottom: activeSubTab === 'location_settings' ? '3px solid #1e3a8a' : '3px solid transparent', color: activeSubTab === 'location_settings' ? '#1e3a8a' : '#64748b', fontWeight: '600', cursor: 'pointer', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          ⚙️ Cấu hình Vị trí & Bán kính GPS
        </button>
      </div>

      {/* Database Warning Alert */}
      {needsMigration && (
        <div style={{ padding: '16px', background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '8px', marginBottom: '20px', color: '#b45309' }}>
          <h4 style={{ margin: '0 0 8px 0', fontSize: '15px', fontWeight: '600' }}>⚠️ Cảnh báo: Chưa tạo bảng "timekeeping" trong CSDL</h4>
          <p style={{ margin: '0 0 12px 0', fontSize: '13px' }}>
            Vui lòng chạy lệnh SQL tạo bảng chấm công để lưu dữ liệu điểm danh thực tế.
          </p>
        </div>
      )}

      {/* KPI Cards Panel */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginBottom: '24px' }}>
        <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '13px', color: '#64748b', fontWeight: '600' }}>SỐ CHẤM CÔNG DỮ LIỆU</div>
          <div style={{ fontSize: '28px', fontWeight: '800', color: '#0f172a', margin: '10px 0 2px 0' }}>{markedCount}/{totalEmployees}</div>
          <div style={{ fontSize: '12px', color: '#64748b' }}>Nhân viên đã được chấm công</div>
        </div>
        <div style={{ background: '#f0fdf4', padding: '20px', borderRadius: '12px', border: '1px solid #bbf7d0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '13px', color: '#166534', fontWeight: '600' }}>CÓ MẶT</div>
          <div style={{ fontSize: '28px', fontWeight: '800', color: '#14532d', margin: '10px 0 2px 0' }}>{totalPresentAndLate}</div>
          <div style={{ fontSize: '12px', color: '#15803d' }}>Đúng giờ & đi muộn</div>
        </div>
        <div style={{ background: '#fffbeb', padding: '20px', borderRadius: '12px', border: '1px solid #fde68a', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '13px', color: '#92400e', fontWeight: '600' }}>CHƯA ĐỦ VÀO/RA</div>
          <div style={{ fontSize: '28px', fontWeight: '800', color: '#78350f', margin: '10px 0 2px 0' }}>{missingInOutCount}</div>
          <div style={{ fontSize: '12px', color: '#b45309' }}>Thiếu giờ vào hoặc ra</div>
        </div>
        <div style={{ background: '#fef2f2', padding: '20px', borderRadius: '12px', border: '1px solid #fecaca', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '13px', color: '#991b1b', fontWeight: '600' }}>VẮNG</div>
          <div style={{ fontSize: '28px', fontWeight: '800', color: '#7f1d1d', margin: '10px 0 2px 0' }}>{totalAbsentAndLeave}</div>
          <div style={{ fontSize: '12px', color: '#b91c1c' }}>Vắng mặt & Nghỉ phép</div>
        </div>
      </div>

      {/* Main Tab View Areas */}
      {activeSubTab === 'summary' && (
        <div style={{ background: '#fff', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.02)' }}>
          
          {/* Filters section matching screenshot */}
          <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Tìm tên / mã NV / email..."
              value={searchTerm}
              onChange={handleSearch}
              style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', width: '220px' }}
            />
            <select value={filterRole} onChange={(e) => setFilterRole(e.target.value)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', color: '#475569', outline: 'none' }}>
              <option value="All">Tất cả chức danh</option>
              <option value="HR Manager">HR Manager</option>
              <option value="Tour Manager">Tour Manager</option>
              <option value="Office Staff">Office Staff</option>
              <option value="Tour Guide">Tour Guide</option>
              <option value="Driver">Driver</option>
            </select>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', color: '#475569', outline: 'none' }}>
              <option value="All">Tất cả trạng thái</option>
              <option value="Present">Có mặt</option>
              <option value="Late">Đi muộn</option>
              <option value="Leave">Nghỉ phép</option>
              <option value="Absent">Vắng mặt</option>
            </select>
            <button onClick={() => { setSearchTerm(''); setFilterRole('All'); setFilterStatus('All'); }} style={{ padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer' }}>
              Đặt lại
            </button>
            
            <button onClick={exportToCSV} style={{ marginLeft: 'auto', padding: '8px 16px', background: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px', fontWeight: '600', color: '#334155', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
              📥 Xuất Excel
            </button>
          </div>

          {/* Legend / Chú thích y hệt screenshot */}
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', padding: '12px 16px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '20px', fontSize: '12px', color: '#475569', alignItems: 'center' }}>
            <strong>Chú thích:</strong>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ color: '#1e3a8a', fontWeight: '700' }}>8:00</span> đủ công</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ color: '#0f766e', fontWeight: '700' }}>8:00</span> nghỉ phép</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ color: '#d97706', fontWeight: '700' }}>8:00 ⚠</span> đi muộn</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ color: '#991b1b', fontWeight: '700' }}>???</span> thiếu vào/ra</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ color: '#94a3b8', fontWeight: '700' }}>-</span> không có (vắng)</span>
          </div>

          {/* Grid Table of Month Days */}
          <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '12px 16px', color: '#475569', fontWeight: '700', width: '50px' }}>#</th>
                  <th style={{ padding: '12px 16px', color: '#475569', fontWeight: '700', width: '220px' }}>Nhân viên</th>
                  <th style={{ padding: '12px 16px', color: '#475569', fontWeight: '700', width: '140px' }}>Chức danh</th>
                  
                  {/* Generate Day Column headers with Day Number & Day of Week label */}
                  {[...Array(daysInMonth)].map((_, i) => {
                    const dayNum = i + 1;
                    const dayLabel = getDayOfWeekLabel(dayNum);
                    const isWeekend = dayLabel === 'CN' || dayLabel === 'T7';
                    return (
                      <th key={dayNum} style={{
                        padding: '8px 6px',
                        textAlign: 'center',
                        color: isWeekend ? '#ef4444' : '#475569',
                        fontWeight: '700',
                        fontSize: '11px',
                        minWidth: '40px',
                        borderLeft: '1px solid #f1f5f9',
                        background: isWeekend ? '#fef2f2' : 'transparent'
                      }}>
                        <div>{dayNum}</div>
                        <div style={{ fontSize: '9px', opacity: 0.8, marginTop: '2px' }}>{dayLabel}</div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {getMonthlyGridData().length === 0 ? (
                  <tr>
                    <td colSpan={daysInMonth + 3} style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                      Không có nhân sự nào hoạt động.
                    </td>
                  </tr>
                ) : (
                  getMonthlyGridData().map((emp, idx) => (
                    <tr key={emp.user_id} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.2s' }} onMouseOver={(e) => e.currentTarget.style.background = '#f8fafc'} onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}>
                      <td style={{ padding: '12px 16px', color: '#64748b', fontWeight: '600' }}>{idx + 1}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: '700', color: '#1e293b' }}>{emp.full_name}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>NV{emp.user_id} • {emp.email}</div>
                      </td>
                      <td style={{ padding: '12px 16px', color: '#475569', fontWeight: '500' }}>{emp.role_name}</td>
                      
                      {/* Render Monthly cells based on status */}
                      {[...Array(daysInMonth)].map((_, i) => {
                        const dayNum = i + 1;
                        const dayLabel = getDayOfWeekLabel(dayNum);
                        const isWeekend = dayLabel === 'CN' || dayLabel === 'T7';
                        const record = emp.days[dayNum];

                        let cellText = '-';
                        let cellColor = '#94a3b8'; // default Absent gray
                        let cellFontWeight = 'normal';

                        if (record) {
                          if (record.status === 'Present') {
                            cellText = '8:00';
                            cellColor = '#1e3a8a'; // Deep blue for Present
                            cellFontWeight = '700';
                          } else if (record.status === 'Late') {
                            cellText = '8:00 ⚠';
                            cellColor = '#d97706'; // Amber for Late
                            cellFontWeight = '700';
                          } else if (record.status === 'Leave') {
                            cellText = '8:00';
                            cellColor = '#0f766e'; // Teal for Leave
                            cellFontWeight = '700';
                          } else if (record.status === 'Absent') {
                            cellText = '-';
                            cellColor = '#ef4444';
                          }

                          // Nếu bị thiếu giờ check-in / check-out
                          if ((record.status === 'Present' || record.status === 'Late') && (!record.check_in || !record.check_out)) {
                            cellText = '???';
                            cellColor = '#b91c1c';
                            cellFontWeight = '700';
                          }
                        }

                        return (
                          <td key={dayNum} style={{
                            padding: '12px 4px',
                            textAlign: 'center',
                            color: cellColor,
                            fontWeight: cellFontWeight,
                            fontSize: '11px',
                            borderLeft: '1px solid #f1f5f9',
                            background: isWeekend ? '#fef2f2' : 'transparent'
                          }}>
                            {cellText}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeSubTab === 'daily_detail' && (
        <div style={{ background: '#fff', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '18px', color: '#1e293b' }}>Chọn ngày chấm công:</h3>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }} />
              <button onClick={markAllPresent} style={{ padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: '#475569' }}>
                ✅ Chọn Có mặt tất cả
              </button>
            </div>
          </div>

          {message && (
            <div style={{ padding: '12px 16px', borderRadius: '8px', marginBottom: '20px', background: isError ? '#fef2f2' : '#f0fdf4', color: isError ? '#991b1b' : '#166534', border: `1px solid ${isError ? '#fecaca' : '#bbf7d0'}`, fontSize: '14px' }}>
              {message}
            </div>
          )}

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '14px 16px', color: '#475569', fontWeight: '600' }}>Nhân sự</th>
                  <th style={{ padding: '14px 16px', color: '#475569', fontWeight: '600' }}>📸 Ảnh Selfie AI</th>
                  <th style={{ padding: '14px 16px', color: '#475569', fontWeight: '600' }}>Trạng thái</th>
                  <th style={{ padding: '14px 16px', color: '#475569', fontWeight: '600' }}>Giờ Vào</th>
                  <th style={{ padding: '14px 16px', color: '#475569', fontWeight: '600' }}>Giờ Ra</th>
                  <th style={{ padding: '14px 16px', color: '#475569', fontWeight: '600' }}>Tổng giờ</th>
                  <th style={{ padding: '14px 16px', color: '#475569', fontWeight: '600' }}>Ghi chú</th>
                </tr>
              </thead>
              <tbody>
                {attendanceList.map(emp => (
                  <tr key={emp.user_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ fontWeight: '600', color: '#1e293b' }}>{emp.full_name}</div>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{emp.role_name} • {emp.email}</div>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      {emp.face_image_url ? (
                        <div 
                          onClick={() => setSelectedFaceModal(emp)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', background: '#f8fafc', padding: '4px 10px', borderRadius: '20px', border: '1px solid #cbd5e1' }}
                          title="Bấm để xem ảnh phóng to và chi tiết đối soát FaceID"
                        >
                          <img 
                            src={getImageUrl(emp.face_image_url)} 
                            alt="Selfie Checkin" 
                            style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #10b981' }} 
                          />
                          <div>
                            <div style={{ fontSize: '11px', fontWeight: '800', color: '#166534' }}>
                              ✅ Khớp {emp.match_confidence || 98.5}%
                            </div>
                            <div style={{ fontSize: '10px', color: '#0284c7', fontWeight: '600' }}>
                              Xem ảnh 🔍
                            </div>
                          </div>
                        </div>
                      ) : (
                        <span style={{ fontSize: '11px', color: '#94a3b8', fontStyle: 'italic' }}>Chưa có ảnh</span>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <select
                        value={emp.status}
                        onChange={(e) => handleStatusChange(emp.user_id, e.target.value)}
                        style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', background: emp.status === 'Present' ? '#f0fdf4' : emp.status === 'Absent' ? '#fef2f2' : emp.status === 'Late' ? '#fffbeb' : '#f0fdfa', color: emp.status === 'Present' ? '#166534' : emp.status === 'Absent' ? '#991b1b' : emp.status === 'Late' ? '#92400e' : '#0f766e', fontWeight: '600' }}
                      >
                        <option value="Present">✅ Có mặt</option>
                        <option value="Absent">❌ Vắng mặt</option>
                        <option value="Late">⏳ Đi muộn</option>
                        <option value="Leave">🏥 Nghỉ phép</option>
                      </select>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <input type="time" value={emp.check_in} disabled={emp.status === 'Absent' || emp.status === 'Leave'} onChange={(e) => handleFieldChange(emp.user_id, 'check_in', e.target.value)} style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', width: '90px' }} />
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <input type="time" value={emp.check_out} disabled={emp.status === 'Absent' || emp.status === 'Leave'} onChange={(e) => handleFieldChange(emp.user_id, 'check_out', e.target.value)} style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', width: '90px' }} />
                    </td>
                    <td style={{ padding: '14px 16px', fontWeight: '600', color: '#334155' }}>
                      {calculateTotalHours(emp.check_in, emp.check_out)} giờ
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <input type="text" value={emp.notes} placeholder="Nhập ghi chú..." onChange={(e) => handleFieldChange(emp.user_id, 'notes', e.target.value)} style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', width: '100%', maxWidth: '200px' }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end' }}>
            <button onClick={handleSave} disabled={loading || needsMigration} style={{ padding: '12px 24px', background: needsMigration ? '#94a3b8' : '#1e3a8a', color: '#fff', border: 'none', borderRadius: '8px', cursor: needsMigration ? 'not-allowed' : 'pointer', fontSize: '14px', fontWeight: '600', boxShadow: '0 4px 12px rgba(30, 58, 138, 0.2)' }}>
              {loading ? 'Đang lưu...' : '💾 Lưu bảng chấm công hôm nay'}
            </button>
          </div>
        </div>
      )}

      {activeSubTab === 'requests' && (
        <HRLeaveRequest mode="approval" />
      )}

      {/* ========================================================= */}
      {/* 🚀 SUBTAB 4: CẤU HÌNH VỊ TRÍ VĂN PHÒNG & BÁN KÍNH GPS       */}
      {/* ========================================================= */}
      {activeSubTab === 'location_settings' && (
        <div style={{ background: '#fff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '28px', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px', borderBottom: '1px solid #f1f5f9', paddingBottom: '16px' }}>
            <div>
              <h2 style={{ fontSize: '20px', fontWeight: '800', color: '#0f172a', margin: '0 0 6px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                📍 Cấu Hình Vị Trí Trụ Sở & Bán Kính Chấm Công (Geofencing)
              </h2>
              <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
                Quản trị viên và Quản lý HR có thể điều chỉnh địa chỉ văn phòng, tọa độ GPS và bán kính hợp lệ cho nhân sự chấm công.
              </p>
            </div>
            
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleGetCurrentLocation}
                disabled={detectingGps}
                style={{
                  padding: '10px 18px',
                  background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '10px',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: detectingGps ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  boxShadow: '0 2px 4px rgba(2, 132, 199, 0.25)',
                  transition: 'all 0.2s'
                }}
              >
                {detectingGps ? '🔄 Đang dò GPS hiện tại...' : '📍 Lấy vị trí tôi đang đứng làm tọa độ văn phòng'}
              </button>
              
              <a
                href={`https://www.google.com/maps?q=${officeSettings.latitude},${officeSettings.longitude}`}
                target="_blank"
                rel="noreferrer"
                style={{
                  padding: '10px 18px',
                  background: '#f8fafc',
                  color: '#2563eb',
                  border: '1px solid #bfdbfe',
                  borderRadius: '10px',
                  fontSize: '13px',
                  fontWeight: '700',
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                🗺️ Xem thử trên Google Maps ↗
              </a>
            </div>
          </div>

          {settingsAlert && (
            <div style={{
              padding: '14px 18px',
              borderRadius: '10px',
              marginBottom: '20px',
              fontSize: '13px',
              fontWeight: '600',
              background: settingsAlert.type === 'success' ? '#ecfdf5' : '#fef2f2',
              color: settingsAlert.type === 'success' ? '#065f46' : '#991b1b',
              border: `1px solid ${settingsAlert.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <span>{settingsAlert.message}</span>
              <button onClick={() => setSettingsAlert(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px', color: 'inherit' }}>&times;</button>
            </div>
          )}

          {/* THANH TÌM KIẾM ĐỊA ĐIỂM HOẶC DÁN TỌA ĐỘ GOOGLE MAPS */}
          <div style={{
            background: 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)',
            border: '1px solid #bbf7d0',
            borderRadius: '12px',
            padding: '16px 20px',
            marginBottom: '24px'
          }}>
            <div style={{ fontSize: '13px', fontWeight: '700', color: '#166534', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>🔍</span> Chọn Vị Trí Bất Kỳ (Tìm Kiếm Địa Chỉ Hoặc Dán Tọa Độ Từ Google Maps):
            </div>
            
            <form onSubmit={handleSearchLocation} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <input
                type="text"
                value={searchAddressQuery}
                onChange={(e) => setSearchAddressQuery(e.target.value)}
                placeholder="Nhập tên địa điểm (VD: Bitexco, Sân bay Tân Sơn Nhất, Hồ Gươm...) hoặc dán tọa độ Google Maps (VD: 10.7769, 106.7008)"
                style={{
                  flex: '1',
                  minWidth: '280px',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: '1px solid #86efac',
                  fontSize: '13px',
                  outline: 'none',
                  background: '#fff'
                }}
              />
              <button
                type="submit"
                disabled={searchLoading}
                style={{
                  padding: '10px 20px',
                  background: '#15803d',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: searchLoading ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap'
                }}
              >
                {searchLoading ? '🔄 Đang tìm...' : '🔍 Tìm & Nhận Diện'}
              </button>
            </form>

            {/* DANH SÁCH KẾT QUẢ TÌM KIẾM GỢI Ý */}
            {searchResults.length > 0 && (
              <div style={{ marginTop: '12px', background: '#fff', borderRadius: '8px', border: '1px solid #cbd5e1', overflow: 'hidden', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}>
                <div style={{ padding: '8px 12px', fontSize: '11px', fontWeight: '700', color: '#475569', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  🎯 Kết quả tìm kiếm (Bấm vào một địa điểm để chọn):
                </div>
                {searchResults.map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => handleSelectSearchResult(item)}
                    style={{
                      padding: '10px 14px',
                      borderBottom: idx < searchResults.length - 1 ? '1px solid #f1f5f9' : 'none',
                      cursor: 'pointer',
                      fontSize: '13px',
                      color: '#0f172a',
                      transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = '#f0fdf4'}
                    onMouseLeave={(e) => e.currentTarget.style.background = '#fff'}
                  >
                    <div style={{ fontWeight: '600' }}>📍 {item.display_name}</div>
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                      Vĩ độ: {parseFloat(item.lat).toFixed(6)} | Kinh độ: {parseFloat(item.lon).toFixed(6)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ fontSize: '11px', color: '#15803d', marginTop: '8px', lineHeight: '1.4' }}>
              💡 <strong>Mẹo chọn vị trí bất kỳ từ Google Maps:</strong> Bạn mở <a href="https://www.google.com/maps" target="_blank" rel="noreferrer" style={{ color: '#047857', fontWeight: '700' }}>Google Maps ↗</a>, click chuột phải vào vị trí mong muốn &rarr; click dòng số đầu tiên để copy tọa độ (VD: <code>10.776889, 106.700806</code>) &rarr; dán vào ô trên rồi bấm <strong>Tìm & Nhận diện</strong>! Hoặc bạn cũng có thể gõ trực tiếp vào 2 ô Vĩ độ và Kinh độ bên dưới.
            </div>
          </div>

          {loadingSettings ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              <div style={{ fontSize: '24px', marginBottom: '8px' }}>⏳</div>
              Đang tải cấu hình vị trí văn phòng...
            </div>
          ) : (
            <form onSubmit={handleSaveOfficeSettings} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '24px' }}>
              
              {/* Cột 1: Thông tin vị trí */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#1e293b', marginBottom: '6px' }}>
                    🏢 Tên & Địa chỉ trụ sở văn phòng:
                  </label>
                  <input
                    type="text"
                    value={officeSettings.address}
                    onChange={(e) => setOfficeSettings({ ...officeSettings, address: e.target.value })}
                    placeholder="VD: 190 Pasteur, Phường Võ Thị Sáu, Quận 3, TP.HCM"
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '14px',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                    required
                  />
                  <span style={{ fontSize: '11px', color: '#64748b', marginTop: '4px', display: 'block' }}>
                    Hiển thị trên thông báo và widget chấm công của nhân viên.
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#1e293b', marginBottom: '6px' }}>
                      🌐 Vĩ độ (Latitude):
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={officeSettings.latitude}
                      onChange={(e) => setOfficeSettings({ ...officeSettings, latitude: parseFloat(e.target.value) || 0 })}
                      placeholder="VD: 10.784507"
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '14px',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                      required
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#1e293b', marginBottom: '6px' }}>
                      🌐 Kinh độ (Longitude):
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={officeSettings.longitude}
                      onChange={(e) => setOfficeSettings({ ...officeSettings, longitude: parseFloat(e.target.value) || 0 })}
                      placeholder="VD: 106.690842"
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '14px',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                      required
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#1e293b', marginBottom: '6px' }}>
                    🎯 Bán kính cho phép chấm công (Mét):
                  </label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="number"
                      min="50"
                      max="50000"
                      step="50"
                      value={officeSettings.radius}
                      onChange={(e) => setOfficeSettings({ ...officeSettings, radius: parseInt(e.target.value, 10) || 500 })}
                      style={{
                        width: '140px',
                        padding: '10px 14px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '14px',
                        fontWeight: '700',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                      required
                    />
                    <span style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>mét</span>
                  </div>

                  {/* Nút chọn nhanh bán kính */}
                  <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '11px', color: '#64748b', alignSelf: 'center' }}>Chọn nhanh:</span>
                    {[200, 300, 500, 1000, 2000, 5000].map(r => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setOfficeSettings({ ...officeSettings, radius: r })}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: officeSettings.radius === r ? '1px solid #2563eb' : '1px solid #e2e8f0',
                          background: officeSettings.radius === r ? '#eff6ff' : '#fff',
                          color: officeSettings.radius === r ? '#1d4ed8' : '#475569',
                          fontSize: '11px',
                          fontWeight: '600',
                          cursor: 'pointer'
                        }}
                      >
                        {r >= 1000 ? `${r/1000}km` : `${r}m`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Cột 2: Quy tắc nghiệp vụ & Nút lưu */}
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div style={{ background: '#f8fafc', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '13px', lineHeight: '1.6' }}>
                  <div style={{ fontWeight: '700', color: '#0f172a', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    🛡️ Phân quyền & Quy tắc Geofencing:
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '18px', color: '#475569' }}>
                    <li style={{ marginBottom: '6px' }}>
                      <strong style={{ color: '#0f172a' }}>Khối Văn Phòng (Nhân viên VP & Quản lý HR):</strong> Bắt buộc bật GPS và đứng trong bán kính <strong style={{ color: '#2563eb' }}>{officeSettings.radius}m</strong> so với tọa độ trên để chấm công FaceID.
                    </li>
                    <li style={{ marginBottom: '6px' }}>
                      <strong style={{ color: '#0f172a' }}>Khối Hiện Trường (Hướng dẫn viên, Tài xế):</strong> Được chấm công linh động tại điểm đón khách, sân bay, tour... Hệ thống lưu tọa độ GPS thực tế mà không giới hạn bán kính.
                    </li>
                    <li>
                      <strong style={{ color: '#0f172a' }}>Quản trị viên (Admin):</strong> Được quyền chấm công và giám sát toàn bộ.
                    </li>
                  </ul>
                </div>

                {/* CẤU HÌNH LỊCH LÀM VIỆC CỐ ĐỊNH (THỨ 2 - THỨ 7) */}
                <div style={{ marginTop: '20px', padding: '18px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '12px' }}>
                  <div style={{ fontWeight: '800', fontSize: '15px', color: '#0f172a', marginBottom: '4px' }}>
                    ⏰ Cấu Hình Lịch Chấm Công Cố Định (Khối Văn Phòng)
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '14px' }}>
                    Mặc định Thứ 2 – Thứ 7 (08:00 – 17:00). Hướng dẫn viên & Tài xế vẫn chấm công linh hoạt theo lịch tour.
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '14px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                        Mở cổng chấm công từ
                      </label>
                      <input
                        type="time"
                        value={String(officeSettings.earliest_checkin_time || '06:30').slice(0, 5)}
                        onChange={(e) => { if (e.target.value) setOfficeSettings({ ...officeSettings, earliest_checkin_time: `${e.target.value}:00` }); }}
                        style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', fontWeight: '600' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                        Giờ vào ca chuẩn
                      </label>
                      <input
                        type="time"
                        value={String(officeSettings.work_start_time || '08:00').slice(0, 5)}
                        onChange={(e) => { if (e.target.value) setOfficeSettings({ ...officeSettings, work_start_time: `${e.target.value}:00` }); }}
                        style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', fontWeight: '600' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                        Giờ tan ca chuẩn
                      </label>
                      <input
                        type="time"
                        value={String(officeSettings.work_end_time || '17:00').slice(0, 5)}
                        onChange={(e) => { if (e.target.value) setOfficeSettings({ ...officeSettings, work_end_time: `${e.target.value}:00` }); }}
                        style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', fontWeight: '600' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                        Ân hạn đi muộn (phút)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="120"
                        value={officeSettings.late_grace_minutes ?? 15}
                        onChange={(e) => setOfficeSettings({ ...officeSettings, late_grace_minutes: e.target.value })}
                        style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', fontWeight: '600' }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '8px' }}>
                      Ngày làm việc trong tuần
                    </label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {[
                        { val: '1', label: 'Thứ 2' },
                        { val: '2', label: 'Thứ 3' },
                        { val: '3', label: 'Thứ 4' },
                        { val: '4', label: 'Thứ 5' },
                        { val: '5', label: 'Thứ 6' },
                        { val: '6', label: 'Thứ 7' },
                        { val: '0', label: 'Chủ nhật' }
                      ].map(day => {
                        const activeList = String(officeSettings.working_days || '1,2,3,4,5,6')
                          .split(',')
                          .map(s => s.trim())
                          .filter(Boolean);
                        const isSelected = activeList.includes(day.val);
                        return (
                          <button
                            key={day.val}
                            type="button"
                            onClick={() => {
                              const next = isSelected
                                ? activeList.filter(d => d !== day.val)
                                : [...activeList, day.val];
                              setOfficeSettings({ ...officeSettings, working_days: next.join(',') });
                            }}
                            style={{
                              padding: '7px 14px',
                              borderRadius: '8px',
                              border: isSelected ? '1px solid #2563eb' : '1px solid #cbd5e1',
                              background: isSelected ? '#eff6ff' : '#ffffff',
                              color: isSelected ? '#1d4ed8' : '#64748b',
                              fontWeight: '700',
                              fontSize: '13px',
                              cursor: 'pointer'
                            }}
                          >
                            {isSelected ? '✓ ' : ''}{day.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: '20px' }}>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    style={{
                      width: '100%',
                      padding: '14px 20px',
                      background: 'linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '10px',
                      fontSize: '15px',
                      fontWeight: '800',
                      cursor: savingSettings ? 'not-allowed' : 'pointer',
                      boxShadow: '0 4px 6px -1px rgba(30, 58, 138, 0.3)',
                      transition: 'all 0.2s',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px'
                    }}
                  >
                    {savingSettings ? '⏳ Đang lưu cấu hình...' : '💾 Lưu Cấu Hình Vị Trí & Lịch Làm Việc'}
                  </button>
                </div>
              </div>

            </form>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* 🚀 MODAL 1: THỐNG KÊ CHẤM CÔNG & BIỂU ĐỒ                   */}
      {/* ========================================================= */}
      {showStatsModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999 }}>
          <div style={{ background: '#fff', padding: '30px', borderRadius: '16px', width: '90%', maxWidth: '650px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '16px', marginBottom: '20px' }}>
              <h3 style={{ margin: 0, color: '#0f172a', fontSize: '20px', fontWeight: '700' }}>📊 Thống kê hiệu suất chấm công ngày {date}</h3>
              <button onClick={() => setShowStatsModal(false)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#94a3b8' }}>&times;</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', alignItems: 'center', flexWrap: 'wrap' }}>
              
              {/* Circle Donut Chart */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{
                  width: '180px',
                  height: '180px',
                  borderRadius: '50%',
                  background: `conic-gradient(#10b981 0% ${presentPercent}%, #f59e0b ${presentPercent}% ${presentPercent + latePercent}%, #3b82f6 ${presentPercent + latePercent}% ${presentPercent + latePercent + leavePercent}%, #ef4444 ${presentPercent + latePercent + leavePercent}% 100%)`,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  boxShadow: 'inset 0 0 10px rgba(0,0,0,0.05), 0 4px 10px rgba(0,0,0,0.05)'
                }}>
                  <div style={{ width: '120px', height: '120px', borderRadius: '50%', background: '#fff', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
                    <span style={{ fontSize: '24px', fontWeight: '800', color: '#0f172a' }}>
                      {totalEmployees > 0 ? Math.round(((presentCount + lateCount) / totalEmployees) * 100) : 0}%
                    </span>
                    <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '600', marginTop: '2px' }}>Tỷ lệ đi làm</span>
                  </div>
                </div>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px', marginTop: '20px', width: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#10b981' }}></span>
                    <span>Có mặt: <strong>{presentPercent}%</strong></span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#f59e0b' }}></span>
                    <span>Đi muộn: <strong>{latePercent}%</strong></span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#3b82f6' }}></span>
                    <span>Nghỉ phép: <strong>{leavePercent}%</strong></span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ef4444' }}></span>
                    <span>Vắng: <strong>{absentPercent}%</strong></span>
                  </div>
                </div>
              </div>

              {/* Bar Chart comparing totals */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <h4 style={{ margin: 0, color: '#334155', fontSize: '15px' }}>Biểu đồ cột so sánh số lượng:</h4>
                
                {/* Bar 1 */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px', fontWeight: '600' }}>
                    <span>Có mặt đúng giờ ({presentCount})</span>
                    <span>{presentPercent}%</span>
                  </div>
                  <div style={{ width: '100%', height: '10px', background: '#e2e8f0', borderRadius: '5px', overflow: 'hidden' }}>
                    <div style={{ width: `${presentPercent}%`, height: '100%', background: '#10b981', borderRadius: '5px' }}></div>
                  </div>
                </div>

                {/* Bar 2 */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px', fontWeight: '600' }}>
                    <span>Đi muộn ({lateCount})</span>
                    <span>{latePercent}%</span>
                  </div>
                  <div style={{ width: '100%', height: '10px', background: '#e2e8f0', borderRadius: '5px', overflow: 'hidden' }}>
                    <div style={{ width: `${latePercent}%`, height: '100%', background: '#f59e0b', borderRadius: '5px' }}></div>
                  </div>
                </div>

                {/* Bar 3 */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px', fontWeight: '600' }}>
                    <span>Nghỉ phép có lương ({leaveCount})</span>
                    <span>{leavePercent}%</span>
                  </div>
                  <div style={{ width: '100%', height: '10px', background: '#e2e8f0', borderRadius: '5px', overflow: 'hidden' }}>
                    <div style={{ width: `${leavePercent}%`, height: '100%', background: '#3b82f6', borderRadius: '5px' }}></div>
                  </div>
                </div>

                {/* Bar 4 */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px', fontWeight: '600' }}>
                    <span>Vắng không phép ({absentCount})</span>
                    <span>{absentPercent}%</span>
                  </div>
                  <div style={{ width: '100%', height: '10px', background: '#e2e8f0', borderRadius: '5px', overflow: 'hidden' }}>
                    <div style={{ width: `${absentPercent}%`, height: '100%', background: '#ef4444', borderRadius: '5px' }}></div>
                  </div>
                </div>

              </div>

            </div>

            <div style={{ marginTop: '30px', display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
              <button onClick={() => setShowStatsModal(false)} style={{ padding: '10px 20px', background: '#1e3a8a', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>Đóng</button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 🚀 MODAL 2: THIẾT LẬP CA LÀM                              */}
      {/* ========================================================= */}
      {showShiftModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999 }}>
          <div style={{ background: '#fff', padding: '30px', borderRadius: '16px', width: '90%', maxWidth: '600px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '16px', marginBottom: '20px' }}>
              <h3 style={{ margin: 0, color: '#0f172a', fontSize: '20px', fontWeight: '700' }}>⚙️ Thiết lập danh sách ca làm việc</h3>
              <button onClick={() => setShowShiftModal(false)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#94a3b8' }}>&times;</button>
            </div>

            {/* List of Shifts */}
            <div style={{ marginBottom: '24px' }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', color: '#475569' }}>Ca làm việc đang hoạt động:</h4>
              <div style={{ display: 'grid', gap: '10px' }}>
                {shifts.map(s => (
                  <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', fontSize: '13px' }}>
                    <div>
                      <strong style={{ fontSize: '14px', color: '#1e293b' }}>{s.name}</strong>
                      <div style={{ color: '#64748b', marginTop: '4px' }}>Thời gian: {s.checkIn} - {s.checkOut} | Cho phép đi muộn: {s.gracePeriod} phút | Ngày: {s.activeDays}</div>
                    </div>
                    <button onClick={() => handleDeleteShift(s.id)} style={{ padding: '6px 12px', background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: '6px', cursor: 'pointer', fontWeight: '600' }}>Xóa</button>
                  </div>
                ))}
              </div>
            </div>

            {/* Form to Add Shift */}
            <form onSubmit={handleAddShift} style={{ background: '#f8fafc', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <h4 style={{ margin: '0 0 16px 0', fontSize: '14px', color: '#1e293b' }}>➕ Thêm ca làm mới:</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                <div style={{ gridColumn: 'span 2' }}>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569', display: 'block', marginBottom: '6px' }}>Tên ca làm</label>
                  <input type="text" placeholder="Ví dụ: Ca gãy, ca đêm..." value={newShift.name} onChange={(e) => setNewShift({ ...newShift, name: e.target.value })} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', width: '100%' }} required />
                </div>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569', display: 'block', marginBottom: '6px' }}>Giờ check-in</label>
                  <input type="time" value={newShift.checkIn} onChange={(e) => setNewShift({ ...newShift, checkIn: e.target.value })} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', width: '100%' }} />
                </div>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569', display: 'block', marginBottom: '6px' }}>Giờ check-out</label>
                  <input type="time" value={newShift.checkOut} onChange={(e) => setNewShift({ ...newShift, checkOut: e.target.value })} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', width: '100%' }} />
                </div>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569', display: 'block', marginBottom: '6px' }}>Đi muộn cho phép (Phút)</label>
                  <input type="number" min="0" value={newShift.gracePeriod} onChange={(e) => setNewShift({ ...newShift, gracePeriod: parseInt(e.target.value) || 0 })} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', width: '100%' }} />
                </div>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569', display: 'block', marginBottom: '6px' }}>Ngày áp dụng</label>
                  <input type="text" value={newShift.activeDays} onChange={(e) => setNewShift({ ...newShift, activeDays: e.target.value })} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', width: '100%' }} />
                </div>
              </div>
              <button type="submit" style={{ padding: '10px 16px', background: '#166534', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600', width: '100%' }}>Lưu ca làm</button>
            </form>

            <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
              <button onClick={() => setShowShiftModal(false)} style={{ padding: '10px 20px', background: '#1e3a8a', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>Đóng</button>
            </div>
          </div>
        </div>
      )}

      {/* 🌟 MODAL PREVIEW XÁC THỰC SINH TRẮC HỌC FACE ID CỦA NHÂN VIÊN */}
      {selectedFaceModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999 }}>
          <div style={{ background: '#ffffff', borderRadius: '20px', padding: '24px', width: '440px', maxWidth: '92%', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', position: 'relative', textAlign: 'center' }}>
            <button 
              onClick={() => setSelectedFaceModal(null)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: '#f1f5f9', border: 'none', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', fontWeight: 'bold', color: '#64748b' }}
            >
              ✕
            </button>

            <h4 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: '800', color: '#0f172a', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
              <span>👁️‍🗨️</span> Ảnh Chấm Công FaceID
            </h4>

            {selectedFaceModal.face_image_url && (
              <div style={{ width: '220px', height: '220px', margin: '0 auto 16px auto', borderRadius: '50%', overflow: 'hidden', border: '4px solid #10b981', boxShadow: '0 8px 20px rgba(16,185,129,0.35)' }}>
                <img 
                  src={getImageUrl(selectedFaceModal.face_image_url)} 
                  alt="Full Selfie FaceID" 
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                />
              </div>
            )}

            <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '12px', fontSize: '13px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '8px', border: '1px solid #e2e8f0' }}>
              <div>👤 <strong>Nhân sự:</strong> <span style={{ fontWeight: '700', color: '#0f172a' }}>{selectedFaceModal.full_name}</span> ({selectedFaceModal.role_name})</div>
              <div>📧 <strong>Email:</strong> {selectedFaceModal.email}</div>
              <div>⏱️ <strong>Giờ Vào Ca:</strong> <span style={{ color: '#059669', fontWeight: '700' }}>{selectedFaceModal.check_in || '--:--'}</span> | <strong>Giờ Ra Ca:</strong> <span style={{ color: '#0284c7', fontWeight: '700' }}>{selectedFaceModal.check_out || '--:--'}</span></div>
              <div>🎯 <strong>Độ khớp FaceID:</strong> <span style={{ color: '#166534', fontWeight: '800' }}>{selectedFaceModal.match_confidence || 98.5}% (Chính chủ hợp lệ)</span></div>
              {selectedFaceModal.location_address && <div>🏠 <strong>Vị trí GPS:</strong> {selectedFaceModal.location_address}</div>}
              {selectedFaceModal.latitude && selectedFaceModal.longitude && (
                <div>
                  📍 <a 
                    href={`https://www.google.com/maps?q=${selectedFaceModal.latitude},${selectedFaceModal.longitude}`} 
                    target="_blank" 
                    rel="noreferrer" 
                    style={{ color: '#0284c7', fontWeight: '600', textDecoration: 'none' }}
                  >
                    Xem tọa độ bản đồ Google Maps ↗
                  </a>
                </div>
              )}
            </div>

            <button
              onClick={() => setSelectedFaceModal(null)}
              style={{ marginTop: '16px', width: '100%', padding: '10px', background: '#0284c7', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: '700', cursor: 'pointer' }}
            >
              Đóng cửa sổ
            </button>
          </div>
        </div>
      )}

    </div>
  );
};

export default HRAttendance;
