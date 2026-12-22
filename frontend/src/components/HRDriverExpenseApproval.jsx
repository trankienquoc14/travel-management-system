import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { getBaseApiUrl, getImageUrl } from '../utils/imageUrl';
import { useRealtime } from '../services/realtimeService';

const CATEGORY_LABELS = {
  Fuel: '⛽ Tiền xăng dầu',
  Toll: '🛣️ Vé cầu đường / BOT',
  Parking: '🅿️ Phí đỗ xe',
  CarWash: '🧼 Phụ phí rửa xe',
  Repair: '🔧 Sửa chữa dọc đường',
  Other: '📦 Chi phí khác'
};

const HRDriverExpenseApproval = () => {
  const API_BASE = getBaseApiUrl();
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterMonth, setFilterMonth] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [bannerMsg, setBannerMsg] = useState(null);

  const [previewReceipt, setPreviewReceipt] = useState(null);
  const [previewImgError, setPreviewImgError] = useState(false);
  const [actionModal, setActionModal] = useState(null); // { expense, targetStatus }
  const [reviewNote, setReviewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchExpenses = async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE}/api/driver/expenses/all`, {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          status: filterStatus,
          month: filterMonth || undefined,
          search: searchTerm.trim() || undefined
        }
      });
      if (res.data?.success) {
        setExpenses(res.data.data || []);
      }
    } catch (err) {
      console.error('Lỗi tải danh sách chi phí tài xế:', err);
      if (!isBackground) {
        setBannerMsg({ type: 'error', text: err.response?.data?.message || 'Không thể tải danh sách kê khai chi phí tài xế.' });
      }
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, [filterStatus, filterMonth, searchTerm]);

  useRealtime('realtime:dashboard', (payload) => {
    if (!payload || ['driver_expense_created', 'driver_expense_reviewed'].includes(payload.type)) {
      fetchExpenses(true);
    }
  });

  const openActionModal = (expense, targetStatus) => {
    setActionModal({ expense, targetStatus });
    setReviewNote('');
  };

  const handleConfirmAction = async () => {
    if (!actionModal) return;
    const { expense, targetStatus } = actionModal;
    if (targetStatus === 'Rejected' && !reviewNote.trim()) {
      alert('Vui lòng nhập lý do từ chối để tài xế nắm thông tin!');
      return;
    }

    setSubmitting(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.put(
        `${API_BASE}/api/driver/expenses/${expense.expense_id}/status`,
        { status: targetStatus, review_note: reviewNote.trim() },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.data?.success) {
        setBannerMsg({ type: 'success', text: res.data.message });
        setActionModal(null);
        setReviewNote('');
        fetchExpenses(true);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi xử lý khoản chi phí!');
    } finally {
      setSubmitting(false);
    }
  };

  const formatMoney = (val) => `${Number(val || 0).toLocaleString('vi-VN')} đ`;
  const formatDate = (d) => (d ? new Date(d).toLocaleDateString('vi-VN') : '—');
  const formatDateTime = (d) => (d ? new Date(d).toLocaleString('vi-VN') : '—');

  const pendingList = expenses.filter(e => e.status === 'Pending' || !e.status);
  const approvedList = expenses.filter(e => e.status === 'Approved');
  const paidList = expenses.filter(e => e.status === 'Paid');
  const rejectedList = expenses.filter(e => e.status === 'Rejected');

  const sumAmount = (arr) => arr.reduce((acc, item) => acc + Number(item.amount || 0), 0);

  const renderStatusBadge = (status) => {
    const baseStyle = {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '4px',
      padding: '4px 10px',
      borderRadius: '20px',
      fontSize: '12px',
      fontWeight: '700',
      whiteSpace: 'nowrap'
    };
    if (status === 'Paid') {
      return <span style={{ ...baseStyle, background: '#dbeafe', color: '#1d4ed8', border: '1px solid #bfdbfe' }}>💸 Đã chi trả</span>;
    }
    if (status === 'Approved') {
      return <span style={{ ...baseStyle, background: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0' }}>✅ Đã duyệt (Chờ chi)</span>;
    }
    if (status === 'Rejected') {
      return <span style={{ ...baseStyle, background: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca' }}>❌ Từ chối</span>;
    }
    return <span style={{ ...baseStyle, background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}>⏳ Chờ duyệt</span>;
  };

  return (
    <div style={{ padding: '24px', background: '#f8fafc', minHeight: '80vh', fontFamily: "'Inter', sans-serif" }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, color: '#0f172a', fontSize: '24px', fontWeight: '800' }}>
            ⛽ Duyệt & Chi Trả Chi Phí Chuyến Đi Tài Xế
          </h2>
          <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '14px' }}>
            Dành riêng cho Quản lý Nhân sự & Admin kiểm tra hóa đơn, phê duyệt và xác nhận hoàn tiền cho tài xế.
          </p>
        </div>
        <button
          onClick={() => fetchExpenses()}
          style={{ padding: '9px 16px', background: '#fff', border: '1px solid #cbd5e1', borderRadius: '10px', fontWeight: '700', color: '#334155', cursor: 'pointer', fontSize: '13px' }}
        >
          🔄 Tải lại
        </button>
      </div>

      {bannerMsg && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '10px',
          marginBottom: '18px',
          background: bannerMsg.type === 'error' ? '#fef2f2' : '#f0fdf4',
          border: `1px solid ${bannerMsg.type === 'error' ? '#fecaca' : '#bbf7d0'}`,
          color: bannerMsg.type === 'error' ? '#b91c1c' : '#15803d',
          fontWeight: '600',
          fontSize: '13.5px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <span>{bannerMsg.text}</span>
          <button onClick={() => setBannerMsg(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: '700', color: 'inherit' }}>✕</button>
        </div>
      )}

      {/* KPI SUMMARY */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '22px' }}>
        <div style={{ background: '#fffbeb', padding: '18px', borderRadius: '14px', border: '1px solid #fde68a' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#92400e', textTransform: 'uppercase' }}>Chờ duyệt ({pendingList.length})</div>
          <div style={{ fontSize: '22px', fontWeight: '800', color: '#b45309', marginTop: '6px' }}>{formatMoney(sumAmount(pendingList))}</div>
        </div>
        <div style={{ background: '#f0fdf4', padding: '18px', borderRadius: '14px', border: '1px solid #bbf7d0' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#166534', textTransform: 'uppercase' }}>Đã duyệt - Chờ chi ({approvedList.length})</div>
          <div style={{ fontSize: '22px', fontWeight: '800', color: '#15803d', marginTop: '6px' }}>{formatMoney(sumAmount(approvedList))}</div>
        </div>
        <div style={{ background: '#eff6ff', padding: '18px', borderRadius: '14px', border: '1px solid #bfdbfe' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#1e40af', textTransform: 'uppercase' }}>Đã chi trả ({paidList.length})</div>
          <div style={{ fontSize: '22px', fontWeight: '800', color: '#1d4ed8', marginTop: '6px' }}>{formatMoney(sumAmount(paidList))}</div>
        </div>
        <div style={{ background: '#fef2f2', padding: '18px', borderRadius: '14px', border: '1px solid #fecaca' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#991b1b', textTransform: 'uppercase' }}>Từ chối ({rejectedList.length})</div>
          <div style={{ fontSize: '22px', fontWeight: '800', color: '#b91c1c', marginTop: '6px' }}>{formatMoney(sumAmount(rejectedList))}</div>
        </div>
      </div>

      {/* FILTER BAR */}
      <div style={{ background: '#fff', padding: '18px', borderRadius: '14px', border: '1px solid #e2e8f0', marginBottom: '20px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { key: 'All', label: 'Tất cả' },
            { key: 'Pending', label: '⏳ Chờ duyệt' },
            { key: 'Approved', label: '✅ Đã duyệt (Chờ chi)' },
            { key: 'Paid', label: '💸 Đã chi trả' },
            { key: 'Rejected', label: '❌ Từ chối' }
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => setFilterStatus(tab.key)}
              style={{
                padding: '8px 14px',
                borderRadius: '20px',
                border: 'none',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                background: filterStatus === tab.key ? '#1e3a8a' : '#f1f5f9',
                color: filterStatus === tab.key ? '#fff' : '#475569'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="month"
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '600', color: '#334155' }}
          />
          {filterMonth && (
            <button onClick={() => setFilterMonth('')} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer', fontSize: '12px', fontWeight: '700' }}>
              Xóa tháng
            </button>
          )}
          <input
            type="text"
            placeholder="Tìm tài xế, biển số, tour, mã chuyến..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', minWidth: '240px' }}
          />
        </div>
      </div>

      {/* DATA TABLE */}
      <div style={{ background: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)' }}>
        {loading ? (
          <div style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>⏳ Đang tải dữ liệu chi phí chuyến đi...</div>
        ) : expenses.length === 0 ? (
          <div style={{ padding: '48px', textAlign: 'center', color: '#94a3b8' }}>Không có khoản kê khai chi phí nào phù hợp.</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: '13.5px', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: '12.5px', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                <th style={{ padding: '13px 16px', width: '19%' }}>Mã & Tài xế</th>
                <th style={{ padding: '13px 16px', width: '31%' }}>Chuyến xe & Chi phí</th>
                <th style={{ padding: '13px 16px', width: '16%' }}>Số tiền & Hóa đơn</th>
                <th style={{ padding: '13px 16px', width: '15%' }}>Trạng thái</th>
                <th style={{ padding: '13px 16px', width: '19%', textAlign: 'right' }}>Xử lý / Chi trả</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((item) => (
                <tr key={item.expense_id} style={{ borderBottom: '1px solid #f1f5f9', background: item.status === 'Pending' ? '#fffdf5' : '#fff', verticalAlign: 'top' }}>
                  <td style={{ padding: '14px 16px', wordBreak: 'break-word' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: '800', color: '#0f172a' }}>#EXP-{item.expense_id}</span>
                      <span style={{ fontSize: '12px', color: '#64748b' }}>📅 {formatDate(item.expense_date || item.created_at)}</span>
                    </div>
                    <div style={{ fontWeight: '700', color: '#1e293b', marginTop: '6px' }}>{item.driver_name || `Tài xế #${item.driver_id}`}</div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>📞 {item.driver_phone || 'N/A'}</div>
                  </td>

                  <td style={{ padding: '14px 16px', wordBreak: 'break-word' }}>
                    <div style={{ fontWeight: '700', color: '#0284c7', fontSize: '13px' }}>
                      Chuyến #{item.departure_id} {item.vehicle_number ? `• ${item.vehicle_number}` : ''}
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#334155', marginTop: '2px', lineHeight: '1.4' }}>
                      {item.tour_name || 'Chưa gắn tên tour'}
                    </div>
                    <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed #e2e8f0' }}>
                      <div style={{ fontWeight: '700', color: '#0f172a', fontSize: '13px' }}>
                        {CATEGORY_LABELS[item.category] || item.category}
                      </div>
                      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px', lineHeight: '1.4' }}>
                        {item.description || 'Không có mô tả'}
                      </div>
                    </div>
                  </td>

                  <td style={{ padding: '14px 16px' }}>
                    <div style={{ fontWeight: '800', fontSize: '15px', color: '#dc2626', whiteSpace: 'nowrap' }}>
                      {formatMoney(item.amount)}
                    </div>
                    <div style={{ marginTop: '8px' }}>
                      {item.receipt_image ? (
                        <button
                          onClick={() => { setPreviewImgError(false); setPreviewReceipt(getImageUrl(item.receipt_image)); }}
                          style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#0284c7', fontWeight: '700', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          🖼️ Xem hóa đơn
                        </button>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '12px' }}>Không có hóa đơn</span>
                      )}
                    </div>
                  </td>

                  <td style={{ padding: '14px 16px', wordBreak: 'break-word' }}>
                    {renderStatusBadge(item.status)}
                    {item.reviewed_by_name && (
                      <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '6px' }}>
                        Bởi: {item.reviewed_by_name}
                      </div>
                    )}
                    {item.review_note && (
                      <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '2px', fontStyle: 'italic' }}>
                        "{item.review_note}"
                      </div>
                    )}
                  </td>

                  <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      {(!item.status || item.status === 'Pending') && (
                        <>
                          <button
                            onClick={() => openActionModal(item, 'Approved')}
                            style={{ padding: '6px 10px', borderRadius: '8px', border: 'none', background: '#16a34a', color: '#fff', fontWeight: '700', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                          >
                            ✓ Duyệt
                          </button>
                          <button
                            onClick={() => openActionModal(item, 'Paid')}
                            style={{ padding: '6px 10px', borderRadius: '8px', border: 'none', background: '#2563eb', color: '#fff', fontWeight: '700', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                          >
                            💸 Duyệt & Chi
                          </button>
                          <button
                            onClick={() => openActionModal(item, 'Rejected')}
                            style={{ padding: '6px 10px', borderRadius: '8px', border: 'none', background: '#dc2626', color: '#fff', fontWeight: '700', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                          >
                            ✕ Từ chối
                          </button>
                        </>
                      )}
                      {item.status === 'Approved' && (
                        <>
                          <button
                            onClick={() => openActionModal(item, 'Paid')}
                            style={{ padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#2563eb', color: '#fff', fontWeight: '700', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                          >
                            💸 Xác nhận đã chi trả
                          </button>
                          <button
                            onClick={() => openActionModal(item, 'Rejected')}
                            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontWeight: '700', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                          >
                            ✕ Từ chối
                          </button>
                        </>
                      )}
                      {item.status === 'Paid' && (
                        <span style={{ fontSize: '12px', color: '#1d4ed8', fontWeight: '600' }}>
                          Đã chi: {formatDateTime(item.paid_at || item.reviewed_at)}
                        </span>
                      )}
                      {item.status === 'Rejected' && (
                        <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                          Đã từ chối ({formatDateTime(item.reviewed_at)})
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* MODAL XEM ẢNH HÓA ĐƠN */}
      {previewReceipt && (
        <div
          onClick={() => setPreviewReceipt(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '20px' }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: '16px', padding: '16px', maxWidth: '640px', width: '100%', textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <strong style={{ color: '#0f172a' }}>🖼️ Ảnh hóa đơn / chứng từ</strong>
              <button onClick={() => setPreviewReceipt(null)} style={{ background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '6px 12px', cursor: 'pointer', fontWeight: '700' }}>Đóng</button>
            </div>
            {previewImgError ? (
              <div style={{ padding: '32px 16px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', color: '#b91c1c', fontSize: '13.5px', fontWeight: '600' }}>
                ⚠️ Không thể tải ảnh hóa đơn này (tệp ảnh cũ lưu trên ổ đĩa tạm của server đã bị xóa sau khi khởi động lại/deploy). Các hóa đơn kê khai mới sẽ được lưu trực tiếp vào cơ sở dữ liệu và luôn xem được.
              </div>
            ) : (
              <img
                src={previewReceipt}
                alt="Hóa đơn chi phí"
                onError={() => setPreviewImgError(true)}
                style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: '10px', objectFit: 'contain' }}
              />
            )}
          </div>
        </div>
      )}

      {/* MODAL XÁC NHẬN DUYỆT / CHI TRẢ / TỪ CHỐI */}
      {actionModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '20px' }}>
          <div style={{ background: '#fff', borderRadius: '16px', padding: '24px', maxWidth: '480px', width: '100%', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)' }}>
            <h3 style={{ margin: '0 0 10px 0', color: '#0f172a', fontSize: '18px' }}>
              {actionModal.targetStatus === 'Approved'
                ? '✅ Phê duyệt khoản chi phí'
                : actionModal.targetStatus === 'Paid'
                ? '💸 Xác nhận chi trả / hoàn tiền'
                : '❌ Từ chối khoản chi phí'}
            </h3>
            <p style={{ margin: '0 0 14px 0', fontSize: '13.5px', color: '#475569' }}>
              Khoản <strong>#EXP-{actionModal.expense.expense_id}</strong> của tài xế{' '}
              <strong>{actionModal.expense.driver_name}</strong> — Số tiền:{' '}
              <strong style={{ color: '#dc2626' }}>{formatMoney(actionModal.expense.amount)}</strong>
            </p>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
              {actionModal.targetStatus === 'Rejected' ? 'Lý do từ chối (bắt buộc) *' : 'Ghi chú duyệt / chi trả (tùy chọn)'}
            </label>
            <textarea
              rows={3}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder={actionModal.targetStatus === 'Rejected' ? 'Nhập lý do từ chối...' : 'VD: Đã kiểm tra hóa đơn hợp lệ, chuyển khoản hoàn tiền...'}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box', outline: 'none' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '18px' }}>
              <button
                onClick={() => setActionModal(null)}
                disabled={submitting}
                style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#f1f5f9', color: '#475569', fontWeight: '700', cursor: 'pointer' }}
              >
                Hủy
              </button>
              <button
                onClick={handleConfirmAction}
                disabled={submitting}
                style={{
                  padding: '9px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: actionModal.targetStatus === 'Rejected' ? '#dc2626' : actionModal.targetStatus === 'Paid' ? '#2563eb' : '#16a34a',
                  color: '#fff',
                  fontWeight: '700',
                  cursor: submitting ? 'not-allowed' : 'pointer'
                }}
              >
                {submitting ? '⏳ Đang xử lý...' : 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HRDriverExpenseApproval;
