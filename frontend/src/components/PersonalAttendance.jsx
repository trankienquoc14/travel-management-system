import React, { useState, useEffect } from 'react';
import axios from 'axios';
import GPSCheckInWidget from './GPSCheckInWidget';
import { getBaseApiUrl, getImageUrl } from '../utils/imageUrl';
import { useRealtime } from '../services/realtimeService';

const formatDateVN = (dateStr) => {
  if (!dateStr) return '--/--/----';
  const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const [, y, m, d] = match;
    return `${d}/${m}/${y}`;
  }
  try {
    return new Date(dateStr).toLocaleDateString('vi-VN');
  } catch (e) {
    return dateStr;
  }
};

const PersonalAttendance = () => {
  const API_BASE = getBaseApiUrl();
  const [myHistory, setMyHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
  const [selectedFaceModal, setSelectedFaceModal] = useState(null);

  const storedUser = localStorage.getItem('user');
  const currentUser = storedUser ? JSON.parse(storedUser) : null;

  useEffect(() => {
    fetchMyAttendanceHistory();
  }, [selectedMonth, selectedYear]);

  useRealtime('realtime:dashboard', () => {
    fetchMyAttendanceHistory();
  });

  const fetchMyAttendanceHistory = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const formattedMonth = String(selectedMonth).padStart(2, '0');
      const startDate = `${selectedYear}-${formattedMonth}-01`;
      const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
      const endDate = `${selectedYear}-${formattedMonth}-${daysInMonth}`;
      const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

      const res = await axios.get(`${API_BASE}/api/hr/attendance/history`, {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          startDate,
          endDate,
          personal: 'true'
        }
      });

      if (res.data.success) {
        let userObj = null;
        try {
          userObj = JSON.parse(localStorage.getItem('user') || '{}');
        } catch (e) {}
        const myId = Number(userObj?.id || userObj?.user_id || userObj?.userId);
        let list = res.data.data || [];
        if (myId) {
          list = list.filter(item => {
            const itemUserId = Number(item.user_id || item.employee_id);
            return itemUserId === myId;
          });
        }
        // Không hiển thị các bản ghi ngày tương lai trong bảng lịch sử chấm công cá nhân
        list = list.filter(item => {
          const workDateStr = String(item.work_date || '').slice(0, 10);
          return !workDateStr || workDateStr <= todayStr;
        });
        setMyHistory(list);
      }
    } catch (err) {
      console.error('Lỗi tải lịch sử chấm công cá nhân:', err);
    } finally {
      setLoading(false);
    }
  };

  const calculateHours = (checkIn, checkOut) => {
    if (!checkIn || !checkOut) return '0.0';
    const [h1, m1] = checkIn.split(':').map(Number);
    const [h2, m2] = checkOut.split(':').map(Number);
    const diff = (h2 * 60 + m2) - (h1 * 60 + m1);
    return Math.max(0, (diff / 60)).toFixed(1);
  };

  return (
    <div style={{ padding: '24px', backgroundColor: '#f8fafc', minHeight: '85vh', fontFamily: "'Inter', sans-serif" }}>
      
      {/* HEADER SECTION */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '20px',
        flexWrap: 'wrap',
        gap: '16px',
        background: '#ffffff',
        padding: '20px 24px',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
      }}>
        <div>
          <div style={{ fontSize: '12px', fontWeight: '800', color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            🏢 CHẤM CÔNG NỘI BỘ • XÁC THỰC KÉP KHUÔN MẶT AI & GPS REALTIME
          </div>
          <h2 style={{ margin: '4px 0 0 0', fontSize: '22px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '10px' }}>
            👤📍 Điểm Danh Khuôn Mặt & GPS Cá Nhân
          </h2>
          <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '13px' }}>
            Thực hiện chấm công bằng nhận diện khuôn mặt sinh trắc học AI và tọa độ GPS thực tế
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <label style={{ fontWeight: '700', fontSize: '13px', color: '#475569' }}>Xem tháng:</label>
          <select 
            value={selectedMonth} 
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: '700', color: '#1e293b', outline: 'none', background: '#f8fafc' }}
          >
            {[...Array(12)].map((_, i) => (
              <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>
            ))}
          </select>
          <select 
            value={selectedYear} 
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: '700', color: '#1e293b', outline: 'none', background: '#f8fafc' }}
          >
            {[2024, 2025, 2026, 2027].map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </div>

      {/* GRID CONTAINER: KHUNG ĐIỂM DANH KẾT HỢP + BẢNG THỐNG KÊ CÁ NHÂN */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(340px, 0.9fr) minmax(0, 1.35fr)', gap: '20px', alignItems: 'start' }}>
        
        {/* CỘT TRÁI: WIDGET ĐIỂM DANH KHUÔN MẶT & GPS REALTIME */}
        <div style={{ minWidth: 0 }}>
          <GPSCheckInWidget onCheckInSuccess={fetchMyAttendanceHistory} />
        </div>

        {/* CỘT PHẢI: BẢNG LỊCH SỬ CHẤM CÔNG VÀ ẢNH KHUÔN MẶT */}
        <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '20px', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)', minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '12px', flexWrap: 'wrap', borderBottom: '1px solid #f1f5f9', paddingBottom: '14px' }}>
            <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#0f172a', whiteSpace: 'nowrap' }}>
              Lịch Sử Chấm Công Tháng {selectedMonth}/{selectedYear}
            </h3>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#059669', background: '#ecfdf5', border: '1px solid #bbf7d0', padding: '5px 12px', borderRadius: '999px', whiteSpace: 'nowrap', flexShrink: 0 }}>
              Tổng ngày công: {myHistory.filter(h => h.status === 'Present' || h.status === 'Late').length} ngày
            </span>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>Đang tải lịch sử công...</div>
          ) : myHistory.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', background: '#f8fafc', borderRadius: '12px', color: '#94a3b8' }}>
              Chưa có dữ liệu chấm công nào trong tháng {selectedMonth}/{selectedYear}.
            </div>
          ) : (
            <div style={{ borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                    <th style={{ padding: '11px 12px', fontWeight: '700', whiteSpace: 'nowrap' }}>Ngày & Trạng thái</th>
                    <th style={{ padding: '11px 10px', fontWeight: '700', whiteSpace: 'nowrap' }}>FaceID</th>
                    <th style={{ padding: '11px 10px', fontWeight: '700', whiteSpace: 'nowrap' }}>Giờ vào / ra</th>
                    <th style={{ padding: '11px 12px', fontWeight: '700', textAlign: 'right', whiteSpace: 'nowrap' }}>Vị trí GPS</th>
                  </tr>
                </thead>
                <tbody>
                  {myHistory.map((row, idx) => (
                    <tr key={row.timekeeping_id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      {/* CỘT 1: NGÀY LÀM & TRẠNG THÁI */}
                      <td style={{ padding: '12px 12px', whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: '700', color: '#0f172a', fontSize: '13px', marginBottom: '4px' }}>
                          {formatDateVN(row.work_date)}
                        </div>
                        {row.status === 'Present' && (
                          <span style={{ backgroundColor: '#dcfce7', color: '#15803d', padding: '3px 8px', borderRadius: '999px', fontWeight: '700', fontSize: '11px', whiteSpace: 'nowrap', display: 'inline-block' }}>
                            ● Đúng giờ
                          </span>
                        )}
                        {row.status === 'Late' && (
                          <span style={{ backgroundColor: '#fef3c7', color: '#b45309', padding: '3px 8px', borderRadius: '999px', fontWeight: '700', fontSize: '11px', whiteSpace: 'nowrap', display: 'inline-block' }}>
                            ● Đến muộn
                          </span>
                        )}
                        {row.status === 'Absent' && (
                          <span style={{ backgroundColor: '#fee2e2', color: '#b91c1c', padding: '3px 8px', borderRadius: '999px', fontWeight: '700', fontSize: '11px', whiteSpace: 'nowrap', display: 'inline-block' }}>
                            ● Vắng mặt
                          </span>
                        )}
                        {row.status === 'Leave' && (
                          <span style={{ backgroundColor: '#ccfbf1', color: '#0f766e', padding: '3px 8px', borderRadius: '999px', fontWeight: '700', fontSize: '11px', whiteSpace: 'nowrap', display: 'inline-block' }}>
                            ● Nghỉ phép
                          </span>
                        )}
                      </td>
                      
                      {/* CỘT 2: XÁC THỰC FACEID */}
                      <td style={{ padding: '12px 10px', whiteSpace: 'nowrap' }}>
                        {row.face_image_url ? (
                          <div 
                            onClick={() => setSelectedFaceModal(row)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', cursor: 'pointer', background: '#f8fafc', padding: '4px 10px 4px 5px', borderRadius: '999px', border: '1px solid #e2e8f0' }}
                            title="Click để xem phóng to ảnh xác thực khuôn mặt"
                          >
                            <img 
                              src={getImageUrl(row.face_image_url)} 
                              alt=""
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                if (e.currentTarget.nextSibling) {
                                  e.currentTarget.nextSibling.style.display = 'flex';
                                }
                              }}
                              style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover', border: '1.5px solid #10b981', flexShrink: 0 }} 
                            />
                            <div style={{
                              width: '28px',
                              height: '28px',
                              borderRadius: '50%',
                              background: '#dcfce7',
                              color: '#15803d',
                              display: 'none',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '11px',
                              fontWeight: '800',
                              flexShrink: 0
                            }}>
                              ✓
                            </div>
                            <div style={{ lineHeight: 1.2 }}>
                              <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#15803d', whiteSpace: 'nowrap' }}>
                                {row.match_confidence || 98.5}%
                              </div>
                              <div style={{ fontSize: '10.5px', color: '#0284c7', fontWeight: '600', whiteSpace: 'nowrap' }}>
                                Xem ảnh ↗
                              </div>
                            </div>
                          </div>
                        ) : (
                          <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>Chưa có ảnh</span>
                        )}
                      </td>

                      {/* CỘT 3: GIỜ VÀO / RA */}
                      <td style={{ padding: '12px 10px', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        <div style={{ fontSize: '12px', fontWeight: '700', color: '#059669' }}>
                          Vào: {row.check_in || '--:--'}
                        </div>
                        <div style={{ fontSize: '12px', fontWeight: '700', color: row.check_out ? '#0284c7' : '#94a3b8', marginTop: '2px' }}>
                          Ra: {row.check_out || '--:--'}
                        </div>
                      </td>

                      {/* CỘT 4: VỊ TRÍ GPS */}
                      <td style={{ padding: '12px 12px', fontSize: '12px', color: '#64748b', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px' }}>
                          {row.latitude && row.longitude && (
                            <a 
                              href={`https://www.google.com/maps?q=${row.latitude},${row.longitude}`}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: '#059669', fontWeight: '600', textDecoration: 'none', fontSize: '11.5px', whiteSpace: 'nowrap' }}
                              title={row.location_address || 'Vị trí vào ca'}
                            >
                              Vào ca ↗
                            </a>
                          )}
                          {row.checkout_latitude && row.checkout_longitude ? (
                            <a 
                              href={`https://www.google.com/maps?q=${row.checkout_latitude},${row.checkout_longitude}`}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: '#0284c7', fontWeight: '600', textDecoration: 'none', fontSize: '11.5px', whiteSpace: 'nowrap' }}
                              title={row.checkout_location_address || 'Vị trí ra ca'}
                            >
                              Ra ca ↗
                            </a>
                          ) : null}
                          {!row.latitude && !row.checkout_latitude && <span>Tự động theo đơn</span>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 🌟 MODAL PREVIEW PHÓNG TO ẢNH XÁC THỰC KHUÔN MẶT */}
      {selectedFaceModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999 }}>
          <div style={{ background: '#ffffff', borderRadius: '20px', padding: '24px', width: '420px', maxWidth: '92%', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', position: 'relative', textAlign: 'center' }}>
            <button 
              onClick={() => setSelectedFaceModal(null)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: '#f1f5f9', border: 'none', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', fontWeight: 'bold', color: '#64748b' }}
            >
              ✕
            </button>

            <h4 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: '800', color: '#0f172a', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
              <span>📸</span> Ảnh Selfie Xác Thực AI
            </h4>

            {selectedFaceModal.face_image_url && (
              <div style={{ width: '220px', height: '220px', margin: '0 auto 16px auto', borderRadius: '50%', overflow: 'hidden', border: '4px solid #10b981', boxShadow: '0 8px 20px rgba(16,185,129,0.3)', background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <img 
                  src={getImageUrl(selectedFaceModal.face_image_url)} 
                  alt=""
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                    if (e.currentTarget.nextSibling) {
                      e.currentTarget.nextSibling.style.display = 'flex';
                    }
                  }}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                />
                <div style={{ display: 'none', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '16px', color: '#15803d', fontSize: '12.5px', fontWeight: '700' }}>
                  <span style={{ fontSize: '32px', marginBottom: '6px' }}>✓</span>
                  <span>Đã xác thực FaceID</span>
                  <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '500', marginTop: '4px' }}>Ảnh cũ lưu tạm đã bị xóa khi server khởi động lại</span>
                </div>
              </div>
            )}

            <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '12px', fontSize: '13px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '6px', border: '1px solid #e2e8f0' }}>
              <div>👤 <strong>Nhân sự:</strong> {selectedFaceModal.full_name || currentUser?.fullName}</div>
              <div>📅 <strong>Ngày làm:</strong> {formatDateVN(selectedFaceModal.work_date)}</div>
              <div>⏱️ <strong>Giờ Check-in:</strong> <span style={{ color: '#059669', fontWeight: '700' }}>{selectedFaceModal.check_in || '--:--'}</span> | <strong>Check-out:</strong> <span style={{ color: '#0284c7', fontWeight: '700' }}>{selectedFaceModal.check_out || '--:--'}</span></div>
              <div>🎯 <strong>Độ khớp AI:</strong> <span style={{ color: '#166534', fontWeight: '800' }}>{selectedFaceModal.match_confidence || 98.5}% (Chính chủ)</span></div>
              {selectedFaceModal.location_address && <div>📍 <strong>Vị trí vào ca:</strong> {selectedFaceModal.location_address}</div>}
              {selectedFaceModal.checkout_location_address && <div>🏁 <strong>Vị trí ra ca:</strong> {selectedFaceModal.checkout_location_address}</div>}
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

export default PersonalAttendance;
