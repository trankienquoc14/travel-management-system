import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { User, Package, ClipboardList, Heart, Settings, LogOut, Crown, ChevronRight, Bell, ChevronDown, Clock, CheckCheck, AlertTriangle, CheckCircle2, BellOff } from 'lucide-react';
import UserProfile from './UserProfile';
import soundService from '../utils/soundService';
import { notifyBell } from '../context/NotificationContext';
import { useRealtime } from '../services/realtimeService';
import { clearChatSessionOnLogout } from '../utils/authSession';

const GATEWAY_URL = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/+$/, '');
const NOTIF_CACHE_KEY = 'travelvn_customer_notifications_cache';

const getCurrentUserSnapshot = () => {
    try {
        const token = localStorage.getItem('token');
        const raw = localStorage.getItem('user');
        if (!token || !raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
};

const getCachedCustomerNotifs = () => {
    try {
        const curUser = getCurrentUserSnapshot();
        if (!curUser) return { notifications: [], unreadCount: 0 };
        const uid = String(curUser.id || curUser.user_id || curUser.email || '');
        const raw = sessionStorage.getItem(NOTIF_CACHE_KEY);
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

const saveCachedCustomerNotifs = (notifications, unreadCount) => {
    try {
        const curUser = getCurrentUserSnapshot();
        if (!curUser) return;
        const uid = String(curUser.id || curUser.user_id || curUser.email || '');
        sessionStorage.setItem(NOTIF_CACHE_KEY, JSON.stringify({
            userId: uid,
            notifications: Array.isArray(notifications) ? notifications : [],
            unreadCount: Number(unreadCount || 0)
        }));
    } catch {}
};

const CustomerNavbar = ({ activeTab = 'home' }) => {
    const [user, setUser] = useState(() => getCurrentUserSnapshot());
    const [showDropdown, setShowDropdown] = useState(false);
    const [showDropdownHome, setShowDropdownHome] = useState(false);
    const [showNotifications, setShowNotifications] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    // Modals
    const [showProfileModal, setShowProfileModal] = useState(false);
    const [showFavoritesModal, setShowFavoritesModal] = useState(false);
    const [showSettingsModal, setShowSettingsModal] = useState(false);

    // Notifications state (Khởi tạo ngay từ sessionStorage cache để chuyển trang không bị chớp mất thông báo)
    const initialNotifCache = useRef(getCachedCustomerNotifs());
    const [notifications, setNotifications] = useState(() => initialNotifCache.current.notifications);
    const [unreadCount, setUnreadCount] = useState(() => initialNotifCache.current.unreadCount);
    const prevCustUnreadCountRef = useRef(initialNotifCache.current.unreadCount);
    const knownCustNotifIdsRef = useRef(new Set(initialNotifCache.current.notifications.map(n => n.notification_id)));
    const isInitialCustFetchRef = useRef(initialNotifCache.current.notifications.length === 0);

    // Favorites state
    const [favorites, setFavorites] = useState([
        { id: 1, name: 'Khám phá Đảo Ngọc Phú Quốc 3N2Đ', price: 3490000, img: 'https://images.unsplash.com/photo-1540206395-68808572332f?q=80&w=800' },
        { id: 2, name: 'Chinh phục Đỉnh Fansipan Sapa 3N2Đ', price: 2990000, img: 'https://images.unsplash.com/photo-1542314831-c6a4d14d8373?q=80&w=800' }
    ]);

    // Settings state
    const [settings, setSettings] = useState({
        emailNotify: true,
        smsNotify: false,
        language: 'vi'
    });

    const dropdownRef = useRef(null);
    const notifRef = useRef(null);
    const navigate = useNavigate();
    const location = useLocation();

    // Fetch thông báo khách hàng từ backend
    const fetchCustomerNotifications = async () => {
        const token = localStorage.getItem('token');
        if (!token) return;
        try {
            const res = await axios.get(`${GATEWAY_URL}/api/bookings/customer-notifications`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data.success) {
                const rawNotifs = res.data.data || [];
                // Chuẩn hóa tiêu đề: Đơn hàng chưa thanh toán (chờ thanh toán / giữ chỗ) tuyệt đối không để tiêu đề "thành công"
                const newNotifs = rawNotifs.map(n => {
                    const content = String(n.content || '').toLowerCase();
                    const title = String(n.title || '');
                    const isPending = n.type === 'BOOKING_PENDING' || content.includes('chờ thanh toán') || content.includes('giữ chỗ tạm thời') || content.includes('vui lòng thanh toán');
                    if (isPending && (title.includes('thành công') || title.includes('Thành công'))) {
                        return {
                            ...n,
                            title: '⏱️ Tiếp nhận đơn đặt tour - Chờ thanh toán'
                        };
                    }
                    return n;
                });
                const newUnread = Number(res.data.unreadCount || 0);

                if (isInitialCustFetchRef.current) {
                    newNotifs.forEach(n => knownCustNotifIdsRef.current.add(n.notification_id));
                    isInitialCustFetchRef.current = false;
                } else {
                    const newlyArrived = newNotifs.filter(n => !knownCustNotifIdsRef.current.has(n.notification_id));
                    if (newlyArrived.length > 0) {
                        const latest = newlyArrived[0];
                        notifyBell(latest.title, latest.content, latest.action_url || '/my-bookings');
                        newlyArrived.forEach(n => knownCustNotifIdsRef.current.add(n.notification_id));
                    } else if (newUnread > prevCustUnreadCountRef.current && prevCustUnreadCountRef.current >= 0) {
                        if (document.visibilityState === 'visible') {
                            soundService.playNotificationBell();
                        }
                    }
                }

                prevCustUnreadCountRef.current = newUnread;
                setNotifications(newNotifs);
                setUnreadCount(newUnread);
                saveCachedCustomerNotifs(newNotifs, newUnread);
            }
        } catch (err) {
            console.error("Lỗi lấy thông báo khách hàng:", err);
        }
    };

    useEffect(() => {
        const storedUser = localStorage.getItem('user');
        if (storedUser) {
            const parsedUser = JSON.parse(storedUser);
            setUser(parsedUser);
            fetchCustomerNotifications();
        }

        // Thiết lập Realtime Polling cho thông báo khách hàng (chỉ poll khi tab đang hiển thị)
        const notifTimer = setInterval(() => {
            const token = localStorage.getItem('token');
            if (token && document.visibilityState === 'visible') {
                fetchCustomerNotifications();
            }
        }, 8000);

        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setShowDropdown(false);
            }
            if (notifRef.current && !notifRef.current.contains(event.target)) {
                setShowNotifications(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            clearInterval(notifTimer);
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    useRealtime(['realtime:notification', 'realtime:booking', 'realtime:request'], () => {
        const token = localStorage.getItem('token');
        if (token) {
            fetchCustomerNotifications();
        }
    });

    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        sessionStorage.removeItem(NOTIF_CACHE_KEY);
        for (const store of [localStorage, sessionStorage]) {
            Object.keys(store).forEach((k) => {
                if (k.startsWith('cached_my_bookings_')) store.removeItem(k);
            });
        }
        clearChatSessionOnLogout();
        setUser(null);
        setNotifications([]);
        setUnreadCount(0);
        setShowDropdown(false);
        navigate('/home');
    };

    const handleExploreClick = () => {
        navigate('/tours');
    };

    // Bấm vào 1 thông báo: Đánh dấu đã đọc, đổi style không bôi đậm, và dẫn tới hoạt động đó
    const handleNotificationClick = async (n) => {
        setShowNotifications(false);
        
        // Đánh dấu đã đọc ngay lập tức ở frontend
        const nextNotifs = notifications.map(x => x.notification_id === n.notification_id ? { ...x, is_read: 1 } : x);
        const nextUnread = !n.is_read ? Math.max(0, unreadCount - 1) : unreadCount;
        setNotifications(nextNotifs);
        if (!n.is_read) {
            setUnreadCount(nextUnread);
            saveCachedCustomerNotifs(nextNotifs, nextUnread);
            const token = localStorage.getItem('token');
            if (token) {
                axios.put(`${GATEWAY_URL}/api/bookings/customer-notifications/${n.notification_id}/read`, {}, {
                    headers: { Authorization: `Bearer ${token}` }
                }).catch(err => console.error(err));
            }
        } else {
            saveCachedCustomerNotifs(nextNotifs, nextUnread);
        }

        // Dẫn tới hoạt động đó (tự gắn requestId cho thông báo tour riêng nếu thông báo cũ chưa có query)
        let targetUrl = n.action_url || '/my-bookings';
        if (targetUrl === '/my-quotes' && (n.type === 'CUSTOM_TOUR_QUOTE_SENT' || n.type === 'CUSTOM_TOUR_DESIGN_SENT' || String(n.content || '').includes('#'))) {
            const match = String(n.content || '').match(/#(\d+)/);
            if (match && match[1]) {
                targetUrl = `/my-quotes?requestId=${match[1]}`;
            }
        }
        setShowNotifications(false);
        navigate(targetUrl);
    };

    // Đọc tất cả thông báo
    const markAllNotificationsRead = async () => {
        const nextNotifs = notifications.map(n => ({ ...n, is_read: 1 }));
        setNotifications(nextNotifs);
        setUnreadCount(0);
        saveCachedCustomerNotifs(nextNotifs, 0);
        const token = localStorage.getItem('token');
        if (token) {
            try {
                await axios.put(`${GATEWAY_URL}/api/bookings/customer-notifications/read-all`, {}, {
                    headers: { Authorization: `Bearer ${token}` }
                });
            } catch (err) {
                console.error(err);
            }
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

    const formatCurrency = (val) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);

    return (
        <>
            {/* HEADER TRANG CHỦ KHÁCH HÀNG THÀNH VIÊN */}
            <nav className="home-navbar" style={{ 
                backgroundColor: 'rgba(255, 255, 255, 0.92)', 
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                boxShadow: '0 4px 25px rgba(0, 0, 0, 0.06)', 
                position: 'sticky', 
                top: 0,
                zIndex: 1000,
                padding: '12px 5%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                transition: 'all 0.3s ease'
            }}>
                {/* LOGO THƯƠNG HIỆU */}
                <div 
                    className="home-logo" 
                    onClick={() => navigate('/home')} 
                    style={{ 
                        cursor: 'pointer', 
                        fontSize: '24px', 
                        fontWeight: '900', 
                        letterSpacing: '-0.5px',
                        color: '#0f172a',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                    }}
                >
                    TravelVN<span style={{ color: '#0194f3' }}> ERP</span>
                </div>

                {/* MENU HEADER CHÍNH (Chức năng sử dụng thường xuyên) */}
                <ul className="home-menu" style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '24px', 
                    listStyle: 'none',
                    margin: 0,
                    padding: 0
                }}>
                    {/* 1. Trang chủ */}
                    <li 
                        className={activeTab === 'home' ? 'active' : ''} 
                        style={{ 
                            cursor: 'pointer', 
                            fontWeight: activeTab === 'home' ? '800' : '600',
                            color: activeTab === 'home' ? '#0194f3' : '#475569',
                            fontSize: '15px',
                            transition: 'color 0.2s ease',
                            position: 'relative'
                        }}
                        onMouseEnter={() => setShowDropdownHome && setShowDropdownHome(true)}
                        onMouseLeave={() => setShowDropdownHome && setShowDropdownHome(false)}
                    >
                        <span onClick={() => navigate('/home')} style={{ display: 'inline-block', padding: '10px 0' }}>Trang chủ</span>
                        {showDropdownHome && (
                            <div 
                                style={{
                                    position: 'absolute',
                                    top: '100%',
                                    left: 0,
                                    background: '#ffffff',
                                    boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
                                    borderRadius: '12px',
                                    padding: '8px 0',
                                    minWidth: '160px',
                                    zIndex: 9999,
                                    display: 'flex',
                                    flexDirection: 'column'
                                }}
                            >
                                <div 
                                    onClick={() => navigate('/article/about')}
                                    style={{ padding: '10px 20px', color: '#475569', fontSize: '14px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.2s' }}
                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.color = '#0194f3'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#475569'; }}
                                >
                                    Về chúng tôi
                                </div>
                                <div 
                                    onClick={() => navigate('/articles')}
                                    style={{ padding: '10px 20px', color: '#475569', fontSize: '14px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.2s' }}
                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.color = '#0194f3'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#475569'; }}
                                >
                                    Cẩm nang & Bài viết
                                </div>
                                <div 
                                    onClick={() => navigate('/contact')}
                                    style={{ padding: '10px 20px', color: '#475569', fontSize: '14px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.2s' }}
                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.color = '#0194f3'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#475569'; }}
                                >
                                    Liên hệ
                                </div>
                            </div>
                        )}
                    </li>

                    {/* 2. Dịch vụ (Đã ẩn theo yêu cầu) */}

                    {/* 3. Khám phá */}
                    <li 
                        className={activeTab === 'explore' ? 'active' : ''} 
                        onClick={handleExploreClick} 
                        style={{ 
                            cursor: 'pointer', 
                            fontWeight: activeTab === 'explore' ? '800' : '600',
                            color: activeTab === 'explore' ? '#0194f3' : '#475569',
                            fontSize: '15px',
                            transition: 'color 0.2s ease'
                        }}
                    >
                        Khám phá
                    </li>

                    {/* 4. Tự thiết kế Tour */}
                    {user && (
                    <li className={activeTab === 'build-tour' ? 'active' : ''} 
                        onClick={() => {
                            if (!user) {
                                navigate('/login');
                            } else {
                                navigate('/build-tour');
                            }
                        }} 
                        style={{ 
                            cursor: 'pointer', 
                            fontWeight: activeTab === 'build-tour' ? '800' : '600',
                            color: activeTab === 'build-tour' ? '#0194f3' : '#0284c7',
                            fontSize: '15px',
                            background: '#eff6ff',
                            padding: '6px 14px',
                            borderRadius: '20px',
                            border: '1px solid #bae6fd',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            transition: 'all 0.2s ease'
                        }}
                    >
                        ✨ Tự thiết kế Tour
                    </li>
                    )}

                </ul>

                {/* HÀNH ĐỘNG KHÁCH HÀNG: THÔNG BÁO & TÀI KHOẢN */}
                <div className="home-user-actions" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    {user ? (
                        <>
                            {/* 6. THÔNG BÁO (HEADER ICON & DROPDOWN) */}
                            <div ref={notifRef} style={{ position: 'relative' }}>
                                <button 
                                    onClick={() => { setShowNotifications(!showNotifications); setShowDropdown(false); }}
                                    style={{ 
                                        position: 'relative',
                                        width: '44px',
                                        height: '44px',
                                        borderRadius: '50%',
                                        border: showNotifications ? '1.5px solid #93c5fd' : '1.5px solid #e2e8f0',
                                        background: showNotifications ? '#eff6ff' : '#f8fafc',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: showNotifications ? '#0194f3' : '#334155',
                                        transition: 'all 0.2s ease',
                                        boxShadow: showNotifications ? '0 0 0 3px rgba(1, 148, 243, 0.15)' : '0 1px 3px rgba(15, 23, 42, 0.04)'
                                    }}
                                    title="Thông báo"
                                >
                                    <Bell size={19} strokeWidth={2.1} />
                                    {unreadCount > 0 && (
                                        <span style={{ 
                                            position: 'absolute', 
                                            top: '-4px', 
                                            right: '-4px', 
                                            background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)', 
                                            color: '#fff', 
                                            fontSize: '10.5px', 
                                            fontWeight: '800', 
                                            minWidth: '20px', 
                                            height: '20px', 
                                            padding: '0 5px',
                                            borderRadius: '999px', 
                                            display: 'flex', 
                                            alignItems: 'center', 
                                            justifyContent: 'center',
                                            border: '2px solid #fff',
                                            boxShadow: '0 2px 6px rgba(239, 68, 68, 0.35)'
                                        }}>
                                            {unreadCount > 99 ? '99+' : unreadCount}
                                        </span>
                                    )}
                                </button>

                                {/* DROPDOWN THÔNG BÁO */}
                                {showNotifications && (
                                    <div className="customer-notification-dropdown" style={{
                                        position: 'absolute',
                                        top: 'calc(100% + 10px)',
                                        right: 0,
                                        width: 'min(390px, calc(100vw - 24px))',
                                        background: '#ffffff',
                                        borderRadius: '18px',
                                        boxShadow: '0 20px 45px rgba(15, 23, 42, 0.14), 0 0 0 1px rgba(15, 23, 42, 0.06)',
                                        zIndex: 9999,
                                        overflow: 'hidden',
                                        animation: 'dropdownFadeIn 0.2s ease-out'
                                    }}>
                                        <div style={{ padding: '14px 18px', background: 'linear-gradient(135deg, #f0f7ff 0%, #e0f2fe 100%)', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                                <span style={{ width: '32px', height: '32px', borderRadius: '10px', background: '#ffffff', border: '1px solid #bae6fd', color: '#0194f3', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                    <Bell size={16} strokeWidth={2.2} />
                                                </span>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                    <strong style={{ fontSize: '14.5px', color: '#0f172a', fontWeight: '800' }}>Thông báo</strong>
                                                    {unreadCount > 0 && (
                                                        <span style={{ background: '#fee2e2', color: '#dc2626', fontSize: '11px', fontWeight: '700', padding: '2px 8px', borderRadius: '999px' }}>
                                                            {unreadCount > 99 ? '99+' : unreadCount} mới
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            {unreadCount > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={markAllNotificationsRead}
                                                    style={{ border: '1px solid #bae6fd', background: '#ffffff', color: '#0284c7', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', padding: '5px 10px', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0, transition: 'all 0.15s ease' }}
                                                    title="Đánh dấu tất cả thông báo là đã đọc"
                                                    onMouseEnter={e => { e.currentTarget.style.background = '#e0f2fe'; }}
                                                    onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; }}
                                                >
                                                    <CheckCheck size={13} />
                                                    <span>Đọc tất cả</span>
                                                </button>
                                            )}
                                        </div>

                                        <div style={{ maxHeight: 'min(400px, 65vh)', overflowY: 'auto', scrollbarWidth: 'thin' }}>
                                            {notifications.length === 0 ? (
                                                <div style={{ padding: '40px 20px', textAlign: 'center', color: '#94a3b8' }}>
                                                    <div style={{ width: '52px', height: '52px', borderRadius: '16px', background: '#f1f5f9', color: '#94a3b8', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px' }}>
                                                        <BellOff size={24} />
                                                    </div>
                                                    <div style={{ fontSize: '14px', fontWeight: '700', color: '#334155' }}>Chưa có thông báo nào</div>
                                                    <div style={{ fontSize: '12px', marginTop: '4px', color: '#64748b' }}>Thông tin đặt tour, thanh toán và lịch trình sẽ hiển thị tại đây.</div>
                                                </div>
                                            ) : (
                                                notifications.map(n => {
                                                    const isUnread = !n.is_read;
                                                    const rawTitle = String(n.title || '');
                                                    const cleanTitle = rawTitle.replace(/^[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]+\s*/u, '').trim() || rawTitle;
                                                    const lowerTitle = rawTitle.toLowerCase();
                                                    const isDanger = /(hủy|từ chối|quá hạn|thất bại|cảnh báo|sự cố)/i.test(lowerTitle);
                                                    const isSuccess = /(thành công|xác nhận|chấp nhận|đã duyệt|hoàn tất|thanh toán đủ)/i.test(lowerTitle);
                                                    const isWarning = /(chờ|tạm giữ|nhắc|sắp)/i.test(lowerTitle);
                                                    const isCustomTour = n.type === 'CUSTOM_TOUR_DESIGN_SENT' || n.type === 'CUSTOM_TOUR_QUOTE_SENT' || /(báo giá|bản thiết kế)/i.test(lowerTitle);
                                                    const badgeStyle = isDanger
                                                        ? { bg: '#fef2f2', color: '#dc2626', Icon: AlertTriangle }
                                                        : isCustomTour
                                                            ? { bg: '#f5f3ff', color: '#7c3aed', Icon: ClipboardList }
                                                            : isSuccess
                                                                ? { bg: '#f0fdf4', color: '#16a34a', Icon: CheckCircle2 }
                                                                : isWarning
                                                                    ? { bg: '#fffbeb', color: '#d97706', Icon: Clock }
                                                                    : { bg: '#eff6ff', color: '#0284c7', Icon: Bell };
                                                    const StatusIcon = badgeStyle.Icon;

                                                    return (
                                                        <div
                                                            key={n.notification_id || n.id}
                                                            onClick={() => handleNotificationClick(n)}
                                                            style={{
                                                                padding: '13px 16px',
                                                                borderBottom: '1px solid #f1f5f9',
                                                                background: isUnread ? '#f8fbff' : '#ffffff',
                                                                cursor: 'pointer',
                                                                transition: 'background 0.15s ease',
                                                                display: 'flex',
                                                                alignItems: 'flex-start',
                                                                gap: '12px'
                                                            }}
                                                            onMouseEnter={e => e.currentTarget.style.background = isUnread ? '#eff6ff' : '#f8fafc'}
                                                            onMouseLeave={e => e.currentTarget.style.background = isUnread ? '#f8fbff' : '#ffffff'}
                                                        >
                                                            <span style={{
                                                                width: '34px',
                                                                height: '34px',
                                                                borderRadius: '10px',
                                                                background: badgeStyle.bg,
                                                                color: badgeStyle.color,
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                flexShrink: 0,
                                                                marginTop: '2px'
                                                            }}>
                                                                <StatusIcon size={16} strokeWidth={2.2} />
                                                            </span>

                                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '3px' }}>
                                                                    <div style={{
                                                                        fontSize: '13.5px',
                                                                        fontWeight: isUnread ? '700' : '600',
                                                                        color: isUnread ? '#0f172a' : '#475569',
                                                                        lineHeight: '1.35'
                                                                    }}>
                                                                        {cleanTitle}
                                                                    </div>
                                                                    {isUnread && (
                                                                        <span
                                                                            title="Chưa đọc"
                                                                            style={{
                                                                                width: '8px',
                                                                                height: '8px',
                                                                                borderRadius: '50%',
                                                                                background: '#0194f3',
                                                                                flexShrink: 0,
                                                                                marginTop: '5px',
                                                                                boxShadow: '0 0 0 3px rgba(1, 148, 243, 0.16)'
                                                                            }}
                                                                        />
                                                                    )}
                                                                </div>

                                                                <div style={{
                                                                    fontSize: '12.5px',
                                                                    fontWeight: isUnread ? '500' : '400',
                                                                    color: isUnread ? '#475569' : '#64748b',
                                                                    lineHeight: '1.45',
                                                                    wordBreak: 'break-word'
                                                                }}>
                                                                    {n.content || n.desc}
                                                                </div>

                                                                <div style={{
                                                                    fontSize: '11px',
                                                                    color: isUnread ? '#0284c7' : '#94a3b8',
                                                                    marginTop: '6px',
                                                                    fontWeight: '600',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '4px'
                                                                }}>
                                                                    <Clock size={11} />
                                                                    <span>{formatTimeAgo(n.created_at || n.time)}</span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                })
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* 7. TÀI KHOẢN (HEADER ICON & DROPDOWN MENU TÀI KHOẢN) */}
                            <div ref={dropdownRef} style={{ position: 'relative' }}>
                                <div 
                                    className="nav-user-pill"
                                    onClick={() => { setShowDropdown(!showDropdown); setShowNotifications(false); }}
                                    style={{ 
                                        cursor: 'pointer', 
                                        display: 'flex', 
                                        alignItems: 'center', 
                                        gap: '10px',
                                        height: '44px',
                                        padding: '4px 12px 4px 5px',
                                        borderRadius: '999px',
                                        background: showDropdown ? '#eff6ff' : '#f8fafc',
                                        border: showDropdown ? '1.5px solid #93c5fd' : '1.5px solid #e2e8f0',
                                        transition: 'all 0.2s ease',
                                        boxShadow: showDropdown ? '0 0 0 3px rgba(1, 148, 243, 0.15)' : '0 1px 3px rgba(15, 23, 42, 0.04)'
                                    }}
                                >
                                    <div style={{ 
                                        width: '34px', 
                                        height: '34px', 
                                        borderRadius: '50%', 
                                        background: 'linear-gradient(135deg, #0194f3 0%, #0066cc 100%)', 
                                        color: '#fff', 
                                        display: 'flex', 
                                        alignItems: 'center', 
                                        justifyContent: 'center', 
                                        fontWeight: '800',
                                        fontSize: '14px',
                                        boxShadow: '0 2px 6px rgba(1, 148, 243, 0.28)',
                                        flexShrink: 0
                                    }}>
                                        {user.fullName ? user.fullName.charAt(0).toUpperCase() : 'U'}
                                    </div>
                                    <span className="nav-user-text" style={{ fontWeight: '700', color: '#0f172a', fontSize: '14px' }}>
                                        {user.fullName}
                                    </span>
                                    <ChevronDown
                                        size={15}
                                        strokeWidth={2.2}
                                        className="nav-user-text"
                                        style={{ 
                                            color: showDropdown ? '#0194f3' : '#64748b', 
                                            transition: 'transform 0.2s ease', 
                                            transform: showDropdown ? 'rotate(180deg)' : 'rotate(0deg)' 
                                        }}
                                    />
                                </div>

                                {/* MENU TÀI KHOẢN DROPDOWN */}
                                {showDropdown && (
                                    <div
                                        style={{
                                            position: 'absolute',
                                            top: 'calc(100% + 10px)',
                                            right: 0,
                                            width: '280px',
                                            background: '#ffffff',
                                            borderRadius: '18px',
                                            boxShadow: '0 20px 45px rgba(15, 23, 42, 0.14), 0 0 0 1px rgba(15, 23, 42, 0.06)',
                                            zIndex: 9999,
                                            overflow: 'hidden'
                                        }}
                                    >
                                        {/* User Card Header */}
                                        <div style={{
                                            padding: '16px 18px',
                                            background: 'linear-gradient(135deg, #f0f7ff 0%, #e0f2fe 100%)',
                                            borderBottom: '1px solid #e2e8f0',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '12px'
                                        }}>
                                            <div style={{
                                                width: '42px',
                                                height: '42px',
                                                borderRadius: '14px',
                                                background: 'linear-gradient(135deg, #102A43 0%, #0194f3 100%)',
                                                color: '#ffffff',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                fontWeight: '800',
                                                fontSize: '16px',
                                                flexShrink: 0,
                                                boxShadow: '0 4px 10px rgba(1, 148, 243, 0.25)'
                                            }}>
                                                {(user.fullName || user.email || 'K').trim().charAt(0).toUpperCase()}
                                            </div>
                                            <div style={{ minWidth: 0, flex: 1 }}>
                                                <div style={{ fontWeight: '800', color: '#0f172a', fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {user.fullName}
                                                </div>
                                                {user.email && (
                                                    <div style={{ fontSize: '11.5px', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '1px' }}>
                                                        {user.email}
                                                    </div>
                                                )}
                                                <div style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '4px',
                                                    marginTop: '6px',
                                                    padding: '2px 8px',
                                                    borderRadius: '999px',
                                                    background: '#ffffff',
                                                    border: '1px solid #bae6fd',
                                                    color: '#0284c7',
                                                    fontSize: '11px',
                                                    fontWeight: '700'
                                                }}>
                                                    <Crown size={11} color="#f59e0b" />
                                                    <span>Thành viên VIP</span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Danh Sách Menu Tài Khoản */}
                                        <div style={{ padding: '8px' }}>
                                            {[
                                                { label: 'Hồ sơ cá nhân', icon: User, color: '#2563eb', bg: '#eff6ff', onClick: () => { setShowDropdown(false); setShowProfileModal(true); } },
                                                { label: 'Đơn hàng của tôi', icon: Package, color: '#0284c7', bg: '#e0f2fe', onClick: () => { setShowDropdown(false); navigate('/my-bookings'); } },
                                                { label: 'Tour đã thiết kế', icon: ClipboardList, color: '#7c3aed', bg: '#f5f3ff', onClick: () => { setShowDropdown(false); navigate('/my-quotes'); } },
                                                { label: 'Yêu thích', icon: Heart, color: '#e11d48', bg: '#fff1f2', onClick: () => { setShowDropdown(false); setShowFavoritesModal(true); } },
                                                { label: 'Cài đặt', icon: Settings, color: '#475569', bg: '#f1f5f9', onClick: () => { setShowDropdown(false); setShowSettingsModal(true); } }
                                            ].map((item) => {
                                                const IconComp = item.icon;
                                                return (
                                                    <button
                                                        key={item.label}
                                                        type="button"
                                                        onClick={item.onClick}
                                                        style={{
                                                            width: '100%',
                                                            padding: '9px 10px',
                                                            border: 'none',
                                                            background: 'transparent',
                                                            borderRadius: '12px',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'space-between',
                                                            cursor: 'pointer',
                                                            transition: 'background 0.15s ease',
                                                            textAlign: 'left'
                                                        }}
                                                        onMouseEnter={(e) => { e.currentTarget.style.background = '#f8fafc'; }}
                                                        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                                    >
                                                        <span style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13.5px', fontWeight: '600', color: '#1e293b' }}>
                                                            <span style={{
                                                                width: '32px',
                                                                height: '32px',
                                                                borderRadius: '10px',
                                                                background: item.bg,
                                                                color: item.color,
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                flexShrink: 0
                                                            }}>
                                                                <IconComp size={16} />
                                                            </span>
                                                            {item.label}
                                                        </span>
                                                        <ChevronRight size={14} color="#94a3b8" />
                                                    </button>
                                                );
                                            })}

                                            <div style={{ height: '1px', background: '#f1f5f9', margin: '6px 8px' }} />

                                            {/* Đăng xuất */}
                                            <button
                                                type="button"
                                                onClick={handleLogout}
                                                style={{
                                                    width: '100%',
                                                    padding: '9px 10px',
                                                    border: 'none',
                                                    background: 'transparent',
                                                    borderRadius: '12px',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '10px',
                                                    cursor: 'pointer',
                                                    fontSize: '13.5px',
                                                    fontWeight: '600',
                                                    color: '#dc2626',
                                                    transition: 'background 0.15s ease',
                                                    textAlign: 'left'
                                                }}
                                                onMouseEnter={(e) => { e.currentTarget.style.background = '#fef2f2'; }}
                                                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                            >
                                                <span style={{
                                                    width: '32px',
                                                    height: '32px',
                                                    borderRadius: '10px',
                                                    background: '#fee2e2',
                                                    color: '#dc2626',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    flexShrink: 0
                                                }}>
                                                    <LogOut size={16} />
                                                </span>
                                                Đăng xuất
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </>
                    ) : (
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                            <button onClick={() => navigate('/login')} className="btn-login-outline" style={{ padding: '8px 18px', borderRadius: '20px', border: '1px solid #0194f3', color: '#0194f3', background: '#fff', fontWeight: '700', cursor: 'pointer', fontSize: '14px' }}>Đăng nhập</button>
                            <button onClick={() => navigate('/register')} className="btn-primary" style={{ padding: '8px 18px', borderRadius: '20px', border: 'none', background: '#0194f3', color: '#fff', fontWeight: '700', cursor: 'pointer', fontSize: '14px' }}>Đăng ký</button>
                        </div>
                    )}

                    {/* MOBILE HAMBURGER BUTTON */}
                    <button 
                        className="mobile-hamburger-btn"
                        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                        aria-label="Menu"
                        style={{
                            background: mobileMenuOpen ? '#eff6ff' : '#f8fafc',
                            border: '1.5px solid #e2e8f0',
                            borderRadius: '12px',
                            width: '40px',
                            height: '40px',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            color: '#0f172a',
                            fontSize: '20px',
                            transition: 'all 0.2s ease'
                        }}
                    >
                        {mobileMenuOpen ? '✕' : '☰'}
                    </button>
                </div>
            </nav>

            {/* MOBILE NAVIGATION DRAWER OVERLAY */}
            {mobileMenuOpen && (
                <div 
                    className="mobile-nav-backdrop"
                    onClick={() => setMobileMenuOpen(false)}
                    style={{
                        position: 'fixed',
                        top: '60px',
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.45)',
                        backdropFilter: 'blur(4px)',
                        zIndex: 9998
                    }}
                >
                    <div 
                        className="mobile-nav-drawer"
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            backgroundColor: '#ffffff',
                            padding: '20px 20px 30px 20px',
                            borderBottomLeftRadius: '24px',
                            borderBottomRightRadius: '24px',
                            boxShadow: '0 20px 40px rgba(0,0,0,0.15)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '12px',
                            animation: 'dropdownFadeIn 0.25s ease-out'
                        }}
                    >
                        <div 
                            onClick={() => { setMobileMenuOpen(false); navigate('/home'); }}
                            style={{
                                padding: '12px 16px',
                                borderRadius: '12px',
                                fontWeight: activeTab === 'home' ? '800' : '600',
                                color: activeTab === 'home' ? '#0194f3' : '#1e293b',
                                background: activeTab === 'home' ? '#eff6ff' : '#f8fafc',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '12px',
                                cursor: 'pointer',
                                fontSize: '15px'
                            }}
                        >
                            <span>🏠</span> Trang chủ
                        </div>

                        <div 
                            onClick={() => { setMobileMenuOpen(false); navigate('/tours'); }}
                            style={{
                                padding: '12px 16px',
                                borderRadius: '12px',
                                fontWeight: activeTab === 'explore' ? '800' : '600',
                                color: activeTab === 'explore' ? '#0194f3' : '#1e293b',
                                background: activeTab === 'explore' ? '#eff6ff' : '#f8fafc',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '12px',
                                cursor: 'pointer',
                                fontSize: '15px'
                            }}
                        >
                            <span>🧭</span> Khám phá các Tour
                        </div>

                        <div 
                            onClick={() => {
                                setMobileMenuOpen(false);
                                if (!user) {
                                    alert('Vui lòng đăng nhập để tự thiết kế tour!');
                                    navigate('/login');
                                } else {
                                    navigate('/build-tour');
                                }
                            }}
                            style={{
                                padding: '12px 16px',
                                borderRadius: '12px',
                                fontWeight: activeTab === 'build-tour' ? '800' : '700',
                                color: '#0284c7',
                                background: 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '12px',
                                cursor: 'pointer',
                                fontSize: '15px'
                            }}
                        >
                            <span>✨</span> Tự thiết kế Tour
                        </div>

                        <div style={{ height: '1px', background: '#e2e8f0', margin: '4px 0' }} />

                        <div 
                            onClick={() => { setMobileMenuOpen(false); navigate('/articles'); }}
                            style={{ padding: '10px 16px', color: '#475569', fontSize: '14px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}
                        >
                            <span>📚</span> Cẩm nang & Bài viết
                        </div>

                        <div 
                            onClick={() => { setMobileMenuOpen(false); navigate('/article/about'); }}
                            style={{ padding: '10px 16px', color: '#475569', fontSize: '14px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}
                        >
                            <span>ℹ️</span> Về chúng tôi
                        </div>

                        <div 
                            onClick={() => { setMobileMenuOpen(false); navigate('/contact'); }}
                            style={{ padding: '10px 16px', color: '#475569', fontSize: '14px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}
                        >
                            <span>📞</span> Liên hệ hỗ trợ
                        </div>

                        {user ? (
                            <>
                                <div style={{ height: '1px', background: '#e2e8f0', margin: '4px 0' }} />
                                <div 
                                    onClick={() => { setMobileMenuOpen(false); setShowProfileModal(true); }}
                                    style={{ padding: '10px 16px', color: '#334155', fontSize: '14px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}
                                >
                                    <span>👤</span> Hồ sơ ({user.name || user.email})
                                </div>
                                <div 
                                    onClick={() => { setMobileMenuOpen(false); navigate('/my-bookings'); }}
                                    style={{ padding: '10px 16px', color: '#334155', fontSize: '14px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}
                                >
                                    <span>📦</span> Đơn đặt tour của tôi
                                </div>
                                <div 
                                    onClick={() => { setMobileMenuOpen(false); navigate('/my-quotes'); }}
                                    style={{ padding: '10px 16px', color: '#334155', fontSize: '14px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}
                                >
                                    <span>📋</span> Tour đã thiết kế
                                </div>
                                <div 
                                    onClick={() => { setMobileMenuOpen(false); handleLogout(); }}
                                    style={{ padding: '12px 16px', color: '#ef4444', fontSize: '14px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', background: '#fef2f2', borderRadius: '12px', marginTop: '6px' }}
                                >
                                    <span>🚪</span> Đăng xuất
                                </div>
                            </>
                        ) : (
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '10px' }}>
                                <button 
                                    onClick={() => { setMobileMenuOpen(false); navigate('/login'); }}
                                    style={{ padding: '12px', borderRadius: '14px', border: '1.5px solid #0194f3', background: '#ffffff', color: '#0194f3', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}
                                >
                                    Đăng nhập
                                </button>
                                <button 
                                    onClick={() => { setMobileMenuOpen(false); navigate('/register'); }}
                                    style={{ padding: '12px', borderRadius: '14px', border: 'none', background: '#0194f3', color: '#ffffff', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}
                                >
                                    Đăng ký
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* MODAL 1: HỒ SƠ CÁ NHÂN */}
            {showProfileModal && (
                <div className="profile-modal-overlay" style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    width: '100vw',
                    height: '100vh',
                    backgroundColor: 'rgba(15, 23, 42, 0.65)',
                    backdropFilter: 'blur(6px)',
                    zIndex: 99999,
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    padding: '20px'
                }}>
                    <div className="profile-modal-box" style={{
                        width: '100%',
                        maxWidth: '850px',
                        maxHeight: '90vh',
                        overflowY: 'auto',
                        background: '#ffffff',
                        borderRadius: '24px',
                        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        position: 'relative',
                        padding: '30px'
                    }}>
                        <button 
                            onClick={() => setShowProfileModal(false)}
                            style={{
                                position: 'absolute',
                                top: '20px',
                                right: '20px',
                                border: 'none',
                                background: '#f1f5f9',
                                width: '36px',
                                height: '36px',
                                borderRadius: '50%',
                                fontSize: '18px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#64748b'
                            }}
                        >
                            ✕
                        </button>
                        <UserProfile onProfileUpdated={(updated) => {
                            const newObj = { ...user, fullName: updated.full_name || user.fullName };
                            setUser(newObj);
                            localStorage.setItem('user', JSON.stringify(newObj));
                        }} />
                    </div>
                </div>
            )}

            {/* MODAL 2: YÊU THÍCH (FAVORITES) */}
            {showFavoritesModal && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
                    backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(6px)', zIndex: 99999,
                    display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px'
                }}>
                    <div style={{
                        width: '100%', maxWidth: '600px', background: '#ffffff', borderRadius: '24px',
                        padding: '28px', position: 'relative', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
                    }}>
                        <button onClick={() => setShowFavoritesModal(false)} style={{ position: 'absolute', top: '20px', right: '20px', border: 'none', background: '#f1f5f9', width: '36px', height: '36px', borderRadius: '50%', cursor: 'pointer', color: '#64748b' }}>✕</button>
                        <h3 style={{ margin: '0 0 16px 0', fontSize: '20px', color: '#0f172a', fontWeight: '800' }}>⭐ Chuyến đi yêu thích của bạn</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '400px', overflowY: 'auto' }}>
                            {favorites.map(f => (
                                <div key={f.id} style={{ display: 'flex', gap: '14px', alignItems: 'center', background: '#f8fafc', padding: '12px', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
                                    <img src={f.img} alt={f.name} style={{ width: '80px', height: '60px', borderRadius: '12px', objectFit: 'cover' }} />
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontWeight: '700', color: '#0f172a', fontSize: '14px' }}>{f.name}</div>
                                        <div style={{ color: '#0284c7', fontWeight: '800', fontSize: '14px', marginTop: '4px' }}>{formatCurrency(f.price)}</div>
                                    </div>
                                    <button onClick={() => { setShowFavoritesModal(false); navigate('/home'); }} style={{ padding: '8px 16px', background: '#0194f3', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: '700', cursor: 'pointer', fontSize: '13px' }}>
                                        Đặt Tour
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 3: CÀI ĐẶT (SETTINGS) */}
            {showSettingsModal && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
                    backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(6px)', zIndex: 99999,
                    display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px'
                }}>
                    <div style={{
                        width: '100%', maxWidth: '520px', background: '#ffffff', borderRadius: '24px',
                        padding: '28px', position: 'relative', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
                    }}>
                        <button onClick={() => setShowSettingsModal(false)} style={{ position: 'absolute', top: '20px', right: '20px', border: 'none', background: '#f1f5f9', width: '36px', height: '36px', borderRadius: '50%', cursor: 'pointer', color: '#64748b' }}>✕</button>
                        <h3 style={{ margin: '0 0 20px 0', fontSize: '20px', color: '#0f172a', fontWeight: '800' }}>⚙️ Cài đặt tài khoản</h3>
                        
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '16px', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
                                <div>
                                    <div style={{ fontWeight: '700', color: '#0f172a', fontSize: '14px' }}>Thông báo qua Email</div>
                                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>Nhận thông báo báo giá & xác nhận đơn qua Email</div>
                                </div>
                                <input type="checkbox" checked={settings.emailNotify} onChange={e => setSettings({ ...settings, emailNotify: e.target.checked })} style={{ width: '20px', height: '20px', cursor: 'pointer' }} />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '16px', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
                                <div>
                                    <div style={{ fontWeight: '700', color: '#0f172a', fontSize: '14px' }}>Ngôn ngữ giao diện</div>
                                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>Chọn ngôn ngữ hiển thị chính trên website</div>
                                </div>
                                <select value={settings.language} onChange={e => setSettings({ ...settings, language: e.target.value })} style={{ padding: '6px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '700', background: '#fff' }}>
                                    <option value="vi">🇻🇳 Tiếng Việt</option>
                                    <option value="en">🇬🇧 English</option>
                                </select>
                            </div>

                            <button onClick={() => { setShowSettingsModal(false); alert('🎉 Đã lưu cài đặt của bạn!'); }} style={{ padding: '12px', background: '#0194f3', color: '#fff', border: 'none', borderRadius: '14px', fontWeight: '700', cursor: 'pointer', fontSize: '15px' }}>
                                Lưu Cài Đặt
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default CustomerNavbar;
