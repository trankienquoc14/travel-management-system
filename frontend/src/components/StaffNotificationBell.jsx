import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import {
  Bell,
  BellOff,
  CheckCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  X,
  Calendar,
  Users,
  ArrowRight,
  Flag,
  Bus,
  ClipboardList,
  FileText,
  ShoppingCart,
  CreditCard,
  XCircle,
  Wrench
} from 'lucide-react';
import soundService from '../utils/soundService';
import { notifyBell } from '../context/NotificationContext';
import { useRealtime } from '../services/realtimeService';

const GATEWAY_URL = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/+$/, '');
const STAFF_NOTIF_CACHE_KEY = 'travelvn_staff_notifications_cache';

const getCurrentStaffSnapshot = () => {
  try {
    const token = localStorage.getItem('token');
    const raw = localStorage.getItem('user');
    if (!token || !raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const getCachedStaffNotifs = () => {
  try {
    const curUser = getCurrentStaffSnapshot();
    if (!curUser) return { notifications: [], unreadCount: 0 };
    const uid = String(curUser.id || curUser.user_id || curUser.email || '');
    const raw = sessionStorage.getItem(STAFF_NOTIF_CACHE_KEY);
    if (!raw) return { notifications: [], unreadCount: 0 };
    const parsed = JSON.parse(raw);
    if (parsed && String(parsed.userId || '') === uid && Array.isArray(parsed.notifications)) {
      return {
        notifications: parsed.notifications,
        unreadCount: Number(parsed.unreadCount || 0)
      };
    }
  } catch {}
  return { notifications: [], unreadCount: 0 };
};

const saveCachedStaffNotifs = (notifications, unreadCount) => {
  try {
    const curUser = getCurrentStaffSnapshot();
    if (!curUser) return;
    const uid = String(curUser.id || curUser.user_id || curUser.email || '');
    sessionStorage.setItem(STAFF_NOTIF_CACHE_KEY, JSON.stringify({
      userId: uid,
      notifications: Array.isArray(notifications) ? notifications : [],
      unreadCount: Number(unreadCount || 0)
    }));
  } catch {}
};

const StaffNotificationBell = ({ onNavigate, onNavigateToServiceRequest }) => {
  const initialCache = useRef(getCachedStaffNotifs());
  const [notifications, setNotifications] = useState(() => initialCache.current.notifications);
  const [unreadCount, setUnreadCount] = useState(() => initialCache.current.unreadCount);
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState('ALL'); // 'ALL' | 'UNREAD'
  const [loading, setLoading] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const prevUnreadCountRef = useRef(initialCache.current.unreadCount);
  const knownIdsRef = useRef(new Set(initialCache.current.notifications.map(n => n.notification_id)));
  const isInitialFetchRef = useRef(initialCache.current.notifications.length === 0);
  const dropdownRef = useRef(null);

  // Fetch danh sách thông báo từ backend (theo đúng user_id và role)
  const fetchNotifications = async (isBackground = false) => {
    const token = localStorage.getItem('token');
    if (!token) return;

    if (!isBackground && notifications.length === 0) setLoading(true);
    try {
      const response = await axios.get(`${GATEWAY_URL}/api/bookings/staff-notifications`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        const newNotifs = response.data.data || [];
        const newUnread = response.data.unreadCount || 0;

        if (isInitialFetchRef.current) {
          // Lưu danh sách ban đầu để không reo chuông dồn dập khi vừa mở trang
          newNotifs.forEach(n => knownIdsRef.current.add(n.notification_id));
          isInitialFetchRef.current = false;
        } else {
          // Tìm các thông báo mới xuất hiện
          const newlyArrived = newNotifs.filter(n => !knownIdsRef.current.has(n.notification_id));
          if (newlyArrived.length > 0) {
            // Rung chuông
            setIsShaking(true);
            setTimeout(() => setIsShaking(false), 1500);

            // Bắn toast thông báo nổi màn hình (NotificationContext sẽ tự phát âm thanh 1 lần)
            const latest = newlyArrived[0];
            notifyBell(latest.title, latest.content, latest.action_url);

            // Cập nhật danh sách đã biết
            newlyArrived.forEach(n => knownIdsRef.current.add(n.notification_id));
          } else if (newUnread > prevUnreadCountRef.current && prevUnreadCountRef.current >= 0) {
            if (document.visibilityState === 'visible') {
              soundService.playNotificationBell();
            }
            setIsShaking(true);
            setTimeout(() => setIsShaking(false), 1500);
          }
        }

        prevUnreadCountRef.current = newUnread;
        setNotifications(newNotifs);
        setUnreadCount(newUnread);
        saveCachedStaffNotifs(newNotifs, newUnread);
      }
    } catch (error) {
      console.error('Lỗi khi tải thông báo quản trị:', error);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  // Thiết lập Realtime Polling (chỉ poll khi tab đang hiển thị để tránh tab nền kêu liên tục)
  useEffect(() => {
    fetchNotifications();

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications(true);
      }
    }, 8000);

    return () => clearInterval(intervalId);
  }, []);

  useRealtime(['realtime:notification', 'realtime:booking', 'realtime:request'], () => {
    fetchNotifications(true);
  });

  // Xử lý đóng dropdown khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Đánh dấu 1 thông báo là đã đọc
  const handleMarkAsRead = async (notificationId, e) => {
    if (e) e.stopPropagation();
    const token = localStorage.getItem('token');
    try {
      await axios.put(`${GATEWAY_URL}/api/bookings/staff-notifications/${notificationId}/read`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setNotifications(prev => {
        const next = prev.map(n => n.notification_id === notificationId ? { ...n, is_read: 1 } : n);
        const nextUnread = next.filter(n => !n.is_read).length;
        setUnreadCount(nextUnread);
        prevUnreadCountRef.current = nextUnread;
        saveCachedStaffNotifs(next, nextUnread);
        return next;
      });
    } catch (error) {
      console.error('Lỗi đánh dấu đã đọc:', error);
    }
  };

  // Đánh dấu tất cả là đã đọc (đúng tài khoản hiện tại)
  const handleMarkAllAsRead = async () => {
    const token = localStorage.getItem('token');
    try {
      await axios.put(`${GATEWAY_URL}/api/bookings/staff-notifications/read-all`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setNotifications(prev => {
        const next = prev.map(n => ({ ...n, is_read: 1 }));
        saveCachedStaffNotifs(next, 0);
        return next;
      });
      setUnreadCount(0);
      prevUnreadCountRef.current = 0;
    } catch (error) {
      console.error('Lỗi đánh dấu tất cả đã đọc:', error);
    }
  };

  // Xóa thông báo
  const handleDelete = async (notificationId, e) => {
    if (e) e.stopPropagation();
    const token = localStorage.getItem('token');
    try {
      await axios.delete(`${GATEWAY_URL}/api/bookings/staff-notifications/${notificationId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setNotifications(prev => {
        const next = prev.filter(n => n.notification_id !== notificationId);
        const nextUnread = next.filter(n => !n.is_read).length;
        setUnreadCount(nextUnread);
        prevUnreadCountRef.current = nextUnread;
        saveCachedStaffNotifs(next, nextUnread);
        return next;
      });
      fetchNotifications(true);
    } catch (error) {
      console.error('Lỗi xóa thông báo:', error);
    }
  };

  // Điều hướng chính xác theo công việc của từng Role & từng thông báo
  const handleActionClick = (notif) => {
    if (!notif.is_read) {
      handleMarkAsRead(notif.notification_id);
    }
    setIsOpen(false);

    // Xác định tab mục tiêu
    let targetTab = notif.action_url;
    if (!targetTab) {
      switch (notif.type) {
        case 'TOUR_T30_REVIEW':
        case 'TOUR_CLOSED':
          targetTab = 'tour_operations';
          break;
        case 'GUIDE_ASSIGNED':
        case 'GUIDE_TOUR_UPCOMING':
          targetTab = 'guide_assigned';
          break;
        case 'DRIVER_ASSIGNED':
          targetTab = 'driver_assigned';
          break;
        case 'DRIVER_TRIP_UPCOMING':
          targetTab = 'driver_schedule';
          break;
        case 'PARTNER_SERVICE_REQUEST':
          targetTab = 'partner_requests';
          break;
        case 'HR_LEAVE_REQUEST':
          targetTab = 'hr_employees';
          break;
        case 'TOUR_PENDING_APPROVAL':
        case 'CUSTOM_TOUR_PENDING_APPROVAL':
          targetTab = 'approve_quotes';
          break;
        case 'CUSTOM_TOUR_NEW_REQUEST':
          targetTab = 'tour_requests_pending';
          break;
        case 'CUSTOM_TOUR_CUSTOMER_ACCEPTED':
        case 'CUSTOM_TOUR_MANAGER_APPROVED':
          targetTab = 'tour_requests';
          break;
        case 'CUSTOM_TOUR_CUSTOMER_REVISION':
        case 'CUSTOM_TOUR_MANAGER_REJECTED':
          targetTab = 'tour_requests_revision';
          break;
        case 'TOUR_INCIDENT':
        case 'ADMIN_INCIDENT':
          targetTab = 'incidents';
          break;
        case 'CHANGE_REQUEST_PENDING':
          targetTab = 'change_request';
          break;
        case 'BOOKING_NEW':
        case 'TOUR_CANCELLED_STAFF_REFUND':
          targetTab = 'orders';
          break;
        case 'TOUR_CANCELLED_GUIDE':
          targetTab = 'guide_assigned';
          break;
        case 'TOUR_CANCELLED_DRIVER':
          targetTab = 'driver_assigned';
          break;
        default:
          targetTab = 'overview';
      }
    }

    if (onNavigate) {
      onNavigate(targetTab, notif);
    } else if (onNavigateToServiceRequest && targetTab === 'create_request') {
      onNavigateToServiceRequest(notif.departure_id, notif.tour_id);
    }
  };

  // Định dạng thời gian
  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    const diffSec = Math.floor((now - date) / 1000);

    if (diffSec < 60) return 'Vừa xong';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
    if (diffSec < 604800) return `${Math.floor(diffSec / 86400)} ngày trước`;
    return date.toLocaleDateString('vi-VN');
  };

  // Icon, màu sắc và tiêu đề hành động theo từng loại thông báo
  const getNotificationMeta = (type) => {
    switch (type) {
      case 'TOUR_T30_REVIEW':
      case 'TOUR_CLOSED':
        return { icon: <AlertTriangle size={16} strokeWidth={2.2} />, badgeColor: '#ea580c', badgeBg: '#fff7ed', actionText: 'Xem xét vận hành' };
      case 'GUIDE_ASSIGNED':
        return { icon: <Flag size={16} strokeWidth={2.2} />, badgeColor: '#0284c7', badgeBg: '#eff6ff', actionText: 'Xem tour phân công' };
      case 'GUIDE_TOUR_UPCOMING':
        return { icon: <Clock size={16} strokeWidth={2.2} />, badgeColor: '#d97706', badgeBg: '#fffbeb', actionText: 'Xem lịch khởi hành' };
      case 'DRIVER_ASSIGNED':
        return { icon: <Bus size={16} strokeWidth={2.2} />, badgeColor: '#059669', badgeBg: '#ecfdf5', actionText: 'Xem chuyến xe' };
      case 'DRIVER_TRIP_UPCOMING':
        return { icon: <Clock size={16} strokeWidth={2.2} />, badgeColor: '#d97706', badgeBg: '#fffbeb', actionText: 'Xem lịch trình xe' };
      case 'PARTNER_SERVICE_REQUEST':
        return { icon: <Bell size={16} strokeWidth={2.2} />, badgeColor: '#7c3aed', badgeBg: '#f5f3ff', actionText: 'Xử lý yêu cầu dịch vụ' };
      case 'HR_LEAVE_REQUEST':
        return { icon: <FileText size={16} strokeWidth={2.2} />, badgeColor: '#2563eb', badgeBg: '#eff6ff', actionText: 'Xem xét phê duyệt' };
      case 'TOUR_PENDING_APPROVAL':
        return { icon: <ClipboardList size={16} strokeWidth={2.2} />, badgeColor: '#d97706', badgeBg: '#fffbeb', actionText: 'Duyệt tour mở bán' };
      case 'CUSTOM_TOUR_PENDING_APPROVAL':
        return { icon: <ClipboardList size={16} strokeWidth={2.2} />, badgeColor: '#d97706', badgeBg: '#fffbeb', actionText: 'Phê duyệt thiết kế' };
      case 'CUSTOM_TOUR_NEW_REQUEST':
        return { icon: <FileText size={16} strokeWidth={2.2} />, badgeColor: '#2563eb', badgeBg: '#eff6ff', actionText: 'Xem yêu cầu mới' };
      case 'CUSTOM_TOUR_CUSTOMER_ACCEPTED':
        return { icon: <CheckCircle2 size={16} strokeWidth={2.2} />, badgeColor: '#16a34a', badgeBg: '#f0fdf4', actionText: 'Xem đơn đã chốt' };
      case 'CUSTOM_TOUR_CUSTOMER_REVISION':
        return { icon: <AlertTriangle size={16} strokeWidth={2.2} />, badgeColor: '#ea580c', badgeBg: '#fff7ed', actionText: 'Chỉnh sửa theo yêu cầu' };
      case 'CUSTOM_TOUR_MANAGER_APPROVED':
        return { icon: <CheckCircle2 size={16} strokeWidth={2.2} />, badgeColor: '#16a34a', badgeBg: '#f0fdf4', actionText: 'Gửi cho khách hàng' };
      case 'CUSTOM_TOUR_MANAGER_REJECTED':
        return { icon: <RefreshCw size={16} strokeWidth={2.2} />, badgeColor: '#dc2626', badgeBg: '#fef2f2', actionText: 'Chỉnh sửa bản thiết kế' };
      case 'TOUR_INCIDENT':
      case 'ADMIN_INCIDENT':
        return { icon: <AlertTriangle size={16} strokeWidth={2.2} />, badgeColor: '#dc2626', badgeBg: '#fef2f2', actionText: 'Xử lý sự cố' };
      case 'CHANGE_REQUEST_PENDING':
        return { icon: <RefreshCw size={16} strokeWidth={2.2} />, badgeColor: '#ea580c', badgeBg: '#fff7ed', actionText: 'Xử lý đổi/hủy vé' };
      case 'BOOKING_NEW':
        return { icon: <ShoppingCart size={16} strokeWidth={2.2} />, badgeColor: '#16a34a', badgeBg: '#f0fdf4', actionText: 'Xem đơn hàng' };
      case 'PAYMENT_SUCCESS':
        return { icon: <CreditCard size={16} strokeWidth={2.2} />, badgeColor: '#16a34a', badgeBg: '#f0fdf4', actionText: 'Xem thanh toán' };
      case 'PARTNER_ACCEPTED':
        return { icon: <CheckCircle2 size={16} strokeWidth={2.2} />, badgeColor: '#16a34a', badgeBg: '#f0fdf4', actionText: 'Xem yêu cầu NCC' };
      case 'PARTNER_REJECTED':
        return { icon: <XCircle size={16} strokeWidth={2.2} />, badgeColor: '#dc2626', badgeBg: '#fef2f2', actionText: 'Đổi nhà cung cấp' };
      case 'DRIVER_INCIDENT_UPDATE':
        return { icon: <Wrench size={16} strokeWidth={2.2} />, badgeColor: '#0284c7', badgeBg: '#eff6ff', actionText: 'Xem trạng thái xe' };
      case 'TOUR_CANCELLED_STAFF_REFUND':
        return { icon: <AlertTriangle size={16} strokeWidth={2.2} />, badgeColor: '#dc2626', badgeBg: '#fef2f2', actionText: 'Xử lý hoàn tiền 100%' };
      case 'TOUR_CANCELLED_GUIDE':
        return { icon: <Flag size={16} strokeWidth={2.2} />, badgeColor: '#ea580c', badgeBg: '#fff7ed', actionText: 'Lịch đã giải phóng' };
      case 'TOUR_CANCELLED_DRIVER':
        return { icon: <Bus size={16} strokeWidth={2.2} />, badgeColor: '#ea580c', badgeBg: '#fff7ed', actionText: 'Xe đã hoàn về bãi' };
      case 'TOUR_CANCELLED_REFUND':
        return { icon: <AlertTriangle size={16} strokeWidth={2.2} />, badgeColor: '#dc2626', badgeBg: '#fef2f2', actionText: 'Xem đơn hủy' };
      case 'PAYMENT_REFUNDED':
        return { icon: <CheckCircle2 size={16} strokeWidth={2.2} />, badgeColor: '#16a34a', badgeBg: '#f0fdf4', actionText: 'Đã hoàn tiền' };
      default:
        return { icon: <Bell size={16} strokeWidth={2.2} />, badgeColor: '#0284c7', badgeBg: '#eff6ff', actionText: 'Xem chi tiết' };
    }
  };

  // Lọc thông báo theo tab
  const filteredNotifications = notifications.filter(n => {
    if (filter === 'UNREAD') return !n.is_read;
    return true;
  });

  return (
    <div style={{ position: 'relative' }} ref={dropdownRef}>
      {/* NÚT CHUÔNG THÔNG BÁO QUẢN TRỊ */}
      <button
        onClick={() => {
          setIsOpen(!isOpen);
          if (!isOpen) fetchNotifications(true);
        }}
        title="Thông báo công việc & điều hành"
        aria-label="Thông báo"
        style={{
          position: 'relative',
          width: '44px',
          height: '44px',
          borderRadius: '50%',
          border: isOpen ? '1.5px solid #93c5fd' : '1.5px solid #e2e8f0',
          background: isOpen ? '#eff6ff' : '#f8fafc',
          color: isOpen ? '#0194f3' : '#334155',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          transition: 'all 0.2s ease',
          outline: 'none',
          boxShadow: isOpen ? '0 0 0 4px rgba(1, 148, 243, 0.12)' : '0 1px 2px rgba(15, 23, 42, 0.04)',
          animation: isShaking ? 'bellShake 0.6s ease infinite' : 'none'
        }}
      >
        <Bell size={19} strokeWidth={2.1} />

        {/* HUY HIỆU SỐ THÔNG BÁO CHƯA ĐỌC */}
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '-4px',
              right: '-4px',
              minWidth: '20px',
              height: '20px',
              padding: '0 6px',
              borderRadius: '999px',
              background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 6px rgba(239, 68, 68, 0.4)',
              border: '2px solid #ffffff',
              lineHeight: 1
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* DROPDOWN DANH SÁCH THÔNG BÁO */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: '54px',
            right: 0,
            width: 'min(400px, calc(100vw - 24px))',
            background: '#ffffff',
            borderRadius: '18px',
            boxShadow: '0 20px 45px rgba(15, 23, 42, 0.14), 0 0 0 1px rgba(15, 23, 42, 0.06)',
            zIndex: 9999,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            animation: 'dropdownFadeIn 0.18s ease-out'
          }}
        >
          {/* HEADER DROPDOWN */}
          <div
            style={{
              padding: '14px 18px',
              background: 'linear-gradient(135deg, #f0f7ff 0%, #e0f2fe 100%)',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <span
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '10px',
                  background: '#ffffff',
                  border: '1px solid #dbeafe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#0194f3',
                  flexShrink: 0,
                  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)'
                }}
              >
                <Bell size={16} strokeWidth={2.2} />
              </span>
              <span style={{ fontSize: '15px', fontWeight: '700', color: '#0f172a', letterSpacing: '-0.2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Thông báo
              </span>
              {unreadCount > 0 && (
                <span
                  style={{
                    background: '#fee2e2',
                    color: '#dc2626',
                    fontSize: '11px',
                    fontWeight: '700',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    flexShrink: 0
                  }}
                >
                  {unreadCount} mới
                </span>
              )}
            </div>

            <button
              onClick={() => fetchNotifications(false)}
              title="Làm mới thông báo"
              style={{
                background: '#ffffff',
                border: '1px solid #dbeafe',
                color: '#0194f3',
                borderRadius: '999px',
                padding: '6px 10px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '600',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                flexShrink: 0,
                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)'
              }}
            >
              <RefreshCw size={13} strokeWidth={2.2} />
            </button>
          </div>

          {/* BỘ LỌC TABS & NÚT ĐÁNH DẤU TẤT CẢ */}
          <div
            style={{
              padding: '10px 18px',
              background: '#ffffff',
              borderBottom: '1px solid #f1f5f9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap'
            }}
          >
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                onClick={() => setFilter('ALL')}
                style={{
                  padding: '5px 12px',
                  borderRadius: '999px',
                  border: filter === 'ALL' ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  background: filter === 'ALL' ? '#eff6ff' : '#f8fafc',
                  color: filter === 'ALL' ? '#0194f3' : '#64748b',
                  transition: 'all 0.15s ease'
                }}
              >
                Tất cả ({notifications.length})
              </button>
              <button
                onClick={() => setFilter('UNREAD')}
                style={{
                  padding: '5px 12px',
                  borderRadius: '999px',
                  border: filter === 'UNREAD' ? '1px solid #fecaca' : '1px solid #e2e8f0',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  background: filter === 'UNREAD' ? '#fef2f2' : '#f8fafc',
                  color: filter === 'UNREAD' ? '#dc2626' : '#64748b',
                  transition: 'all 0.15s ease'
                }}
              >
                Chưa đọc ({unreadCount})
              </button>
            </div>

            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllAsRead}
                style={{
                  background: '#ffffff',
                  border: '1px solid #dbeafe',
                  color: '#0194f3',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  padding: '5px 10px',
                  borderRadius: '999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)'
                }}
                title="Đánh dấu tất cả thông báo là đã đọc"
              >
                <CheckCheck size={13} />
                <span>Đọc tất cả</span>
              </button>
            )}
          </div>

          {/* DANH SÁCH THÔNG BÁO (SCROLLABLE) */}
          <div
            style={{
              maxHeight: 'min(400px, 65vh)',
              overflowY: 'auto',
              scrollbarWidth: 'thin',
              background: '#ffffff'
            }}
          >
            {loading ? (
              <div style={{ textAlign: 'center', padding: '36px 20px', color: '#64748b', fontSize: '13px' }}>
                Đang tải thông báo...
              </div>
            ) : filteredNotifications.length === 0 ? (
              <div style={{ padding: '40px 24px', textAlign: 'center', color: '#94a3b8' }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    margin: '0 auto 12px',
                    borderRadius: '50%',
                    background: '#f1f5f9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#94a3b8'
                  }}
                >
                  <BellOff size={22} />
                </div>
                <div style={{ fontSize: '14px', fontWeight: '600', color: '#475569' }}>
                  {filter === 'UNREAD' ? 'Không có thông báo chưa đọc nào' : 'Bạn chưa có thông báo nào'}
                </div>
                <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px', lineHeight: 1.5 }}>
                  Hệ thống sẽ thông báo khi có phân công, nhiệm vụ hoặc cập nhật mới.
                </div>
              </div>
            ) : (
              filteredNotifications.map((notif) => {
                const meta = getNotificationMeta(notif.type);
                const isRead = notif.is_read;
                const cleanTitle = (notif.title || '').replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\s]+/u, '').trim() || notif.title;

                return (
                  <div
                    key={notif.notification_id}
                    onClick={() => handleActionClick(notif)}
                    style={{
                      padding: '14px 18px',
                      borderBottom: '1px solid #f1f5f9',
                      background: isRead ? '#ffffff' : '#f8fbff',
                      cursor: 'pointer',
                      transition: 'background 0.15s ease',
                      display: 'flex',
                      gap: '12px',
                      alignItems: 'flex-start'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = isRead ? '#f8fafc' : '#eff6ff';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = isRead ? '#ffffff' : '#f8fbff';
                    }}
                  >
                    <div
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '10px',
                        background: meta.badgeBg,
                        color: meta.badgeColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: '2px'
                      }}
                    >
                      {meta.icon}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                        <span style={{ fontSize: '13.5px', fontWeight: isRead ? '600' : '700', color: '#0f172a', lineHeight: 1.35 }}>
                          {cleanTitle}
                        </span>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, marginTop: '2px' }}>
                          {!isRead && (
                            <span
                              title="Chưa đọc"
                              style={{
                                width: '8px',
                                height: '8px',
                                borderRadius: '50%',
                                background: '#0194f3',
                                display: 'inline-block'
                              }}
                            />
                          )}
                          <button
                            onClick={(e) => handleDelete(notif.notification_id, e)}
                            title="Xóa thông báo"
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#cbd5e1',
                              cursor: 'pointer',
                              padding: '2px',
                              borderRadius: '4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.color = '#ef4444')}
                            onMouseLeave={(e) => (e.currentTarget.style.color = '#cbd5e1')}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>

                      <div style={{ fontSize: '12.5px', color: '#475569', lineHeight: 1.5, marginBottom: '8px', wordBreak: 'break-word' }}>
                        {notif.content}
                      </div>

                      {/* HỘP TÓM TẮT THÔNG TIN (NẾU CÓ NGÀY ĐI HOẶC SỐ KHÁCH) */}
                      {(notif.departure_date || notif.num_booked > 0) && (
                        <div
                          style={{
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: '8px',
                            padding: '6px 10px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            flexWrap: 'wrap',
                            marginBottom: '8px',
                            fontSize: '12px'
                          }}
                        >
                          {notif.departure_date ? (
                            <span style={{ color: '#0284c7', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              <Calendar size={12} />
                              Khởi hành: {new Date(notif.departure_date).toLocaleDateString('vi-VN')}
                            </span>
                          ) : <span />}
                          {notif.num_booked > 0 && (
                            <span
                              style={{
                                background: '#e0f2fe',
                                color: '#0369a1',
                                fontWeight: '700',
                                padding: '2px 8px',
                                borderRadius: '999px',
                                fontSize: '11px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              <Users size={11} />
                              {notif.num_booked} khách
                            </span>
                          )}
                        </div>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '4px' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', color: '#94a3b8', fontWeight: '500' }}>
                          <Clock size={11} />
                          <span>{formatTimeAgo(notif.created_at)}</span>
                        </div>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleActionClick(notif);
                          }}
                          style={{
                            background: '#eff6ff',
                            color: '#0194f3',
                            border: '1px solid #dbeafe',
                            borderRadius: '999px',
                            padding: '4px 10px',
                            fontSize: '11.5px',
                            fontWeight: '600',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            transition: 'all 0.15s ease'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = '#0194f3';
                            e.currentTarget.style.color = '#ffffff';
                            e.currentTarget.style.borderColor = '#0194f3';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = '#eff6ff';
                            e.currentTarget.style.color = '#0194f3';
                            e.currentTarget.style.borderColor = '#dbeafe';
                          }}
                        >
                          <span>{meta.actionText}</span>
                          <ArrowRight size={11} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* FOOTER DROPDOWN */}
          <div
            style={{
              padding: '10px 18px',
              background: '#f8fafc',
              borderTop: '1px solid #f1f5f9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '11px',
              color: '#64748b'
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
              Cập nhật tự động
            </span>
            <span>Hệ thống TravelVN ERP</span>
          </div>
        </div>
      )}

      {/* CSS KEYFRAME ANIMATION CHO CHUÔNG RUNG */}
      <style>{`
        @keyframes bellShake {
          0% { transform: rotate(0); }
          15% { transform: rotate(15deg); }
          30% { transform: rotate(-15deg); }
          45% { transform: rotate(10deg); }
          60% { transform: rotate(-10deg); }
          75% { transform: rotate(5deg); }
          85% { transform: rotate(-5deg); }
          100% { transform: rotate(0); }
        }
        @keyframes dropdownFadeIn {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};

export default StaffNotificationBell;
