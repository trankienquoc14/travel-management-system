import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';

// Import nhẹ cho màn hình khởi đầu
import Login from './components/Login';
import HomePage from './components/HomePage';
import ErrorBoundary from './components/ErrorBoundary';
import MobileCustomerNav from './components/MobileCustomerNav';
import CustomerAIChatWidget from './components/CustomerAIChatWidget';
import CustomerChatWidget from './components/CustomerChatWidget';

// Code-splitting theo Route để giảm tải JS ban đầu
const Dashboard = lazy(() => import('./components/Dashboard'));
const TourListPage = lazy(() => import('./components/TourListPage'));
const TourDetail = lazy(() => import('./components/TourDetail'));
const MyBookings = lazy(() => import('./components/MyBookings'));
const BookingForm = lazy(() => import('./components/BookingForm'));
const CustomerTourBuilder = lazy(() => import('./components/CustomerTourBuilder'));
const StaffTourRequestManager = lazy(() => import('./components/StaffTourRequestManager'));
const CustomerQuotes = lazy(() => import('./components/CustomerQuotes'));
const StaffFixedTourDesigner = lazy(() => import('./components/StaffFixedTourDesigner'));
const PersonalSchedule = lazy(() => import('./components/PersonalSchedule'));
const ContactPage = lazy(() => import('./components/ContactPage'));
const ArticlePage = lazy(() => import('./components/ArticlePage'));
const ArticlesPage = lazy(() => import('./components/ArticlesPage'));

// 1. Bảo vệ cơ bản: Chỉ cần có đăng nhập
const ProtectedRoute = ({ children }) => {
  const userStr = localStorage.getItem('user');
  const token = localStorage.getItem('token');
  const location = useLocation();
  
  if (!userStr || !token) {
    const fullPath = location.pathname + location.search;
    return <Navigate to={`/login?redirect=${encodeURIComponent(fullPath)}`} replace />;
  }
  return children;
};

const parseJwtPayload = (token) => {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch (e) {
    return null;
  }
};

// 2. BẢO VỆ NÂNG CAO: Chặn khách hàng vào trang của Nhân viên/Quản lý
const StaffProtectedRoute = ({ children }) => {
  const userStr = localStorage.getItem('user');
  const token = localStorage.getItem('token');
  
  if (!userStr || !token) return <Navigate to="/login" replace />;

  const clearSession = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    for (const store of [localStorage, sessionStorage]) {
      Object.keys(store).forEach((k) => {
        if (k.startsWith('cached_my_bookings_')) store.removeItem(k);
      });
    }
  };

  const payload = parseJwtPayload(token);
  if (!payload || (payload.exp && payload.exp * 1000 < Date.now())) {
    clearSession();
    return <Navigate to="/login" replace />;
  }

  let user;
  try {
    user = JSON.parse(userStr);
  } catch (e) {
    clearSession();
    return <Navigate to="/login" replace />;
  }

  const tokenRole = Number(payload.role_id || payload.role);
  const userRole = Number(user?.role_id || user?.role);

  // Nếu là Khách hàng (6) theo token hoặc user, đá về trang chủ
  if (tokenRole === 6 || userRole === 6) {
    return <Navigate to="/home" replace />;
  }

  // Nếu localStorage.user bị sửa sai lệch vai trò so với token, đồng bộ lại theo token
  if (tokenRole && userRole !== tokenRole) {
    const syncedUser = { ...user, role: tokenRole, role_id: tokenRole };
    localStorage.setItem('user', JSON.stringify(syncedUser));
  }
  
  // Nếu là Nhân viên/Admin (khác 6) thì cho phép vào
  return children;
};

// 3. Phân luồng lúc mới vào web
const RootRedirect = () => {
  const userStr = localStorage.getItem('user');
  if (userStr) {
    try {
      const user = JSON.parse(userStr);
      const userRole = Number(user.role_id || user.role);
      if (userRole !== 6) {
        return <Navigate to="/dashboard" replace />;
      }
    } catch (e) {}
  }
  return <Navigate to="/home" replace />;
};

import { NotificationProvider, notifySuccess, notifyError, notifyBell } from './context/NotificationContext';
import soundService from './utils/soundService';

const GlobalActionNotifier = () => {
  React.useEffect(() => {
    const originalAlert = window.alert;
    window.alert = function (message) {
      const text = String(message || '');
      const isSuccess = /thành công|hoàn tất|đã lưu|đã gửi|chấp thuận|đã duyệt/i.test(text);
      const isError = /lỗi|thất bại|không thể|vui lòng|từ chối|hỏng|sai/i.test(text);

      if (isSuccess) {
        soundService.playSuccessChime();
        notifySuccess('Thao tác thành công', text);
      } else if (isError) {
        soundService.playErrorChime();
        notifyError('Cảnh báo / Lỗi', text);
      } else {
        soundService.playNotificationBell();
        notifyBell('Thông báo hệ thống', text);
      }

      originalAlert.call(window, message);
    };

    return () => {
      window.alert = originalAlert;
    };
  }, []);

  return null;
};

const CUSTOMER_WIDGET_HIDDEN_PREFIXES = ['/dashboard', '/admin', '/login', '/register'];

const CustomerChatWidgets = () => {
  const location = useLocation();
  const isHiddenRoute = CUSTOMER_WIDGET_HIDDEN_PREFIXES.some((prefix) =>
    location.pathname.startsWith(prefix)
  );
  if (isHiddenRoute) return null;

  let isStaffUser = false;
  try {
    const userStr = localStorage.getItem('user');
    const token = localStorage.getItem('token');
    if (userStr && token) {
      const u = JSON.parse(userStr);
      const roleId = Number(u?.role_id || u?.role);
      if (roleId && roleId !== 6) isStaffUser = true;
    }
  } catch (e) {}

  if (isStaffUser) return null;

  return (
    <>
      <CustomerAIChatWidget />
      <CustomerChatWidget />
    </>
  );
};

function App() {
  return (
    <NotificationProvider>
      <GlobalActionNotifier />
      <BrowserRouter>
        <Suspense fallback={<div style={{ padding: '48px', textAlign: 'center', color: '#64748b', fontSize: '15px' }}>⏳ Đang tải trang...</div>}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Login defaultRegister={true} />} />
          <Route path="/" element={<RootRedirect />} />

        {/* =========================================
            KHU VỰC DÀNH CHO KHÁCH HÀNG (MỌI ROLE ĐỀU VÀO ĐƯỢC) 
            ========================================= */}
        <Route path="/home" element={<HomePage />} />
        <Route path="/tours" element={<TourListPage />} />
        <Route path="/services" element={<Navigate to="/tours" replace />} />
        <Route path="/contact" element={<ContactPage />} />
        
        <Route path="/articles" element={<ArticlesPage />} />
        <Route path="/article/:slug" element={<ArticlePage />} />
        <Route path="/tour/:id" element={<TourDetail />} />
        <Route path="/booking-form" element={<ProtectedRoute><BookingForm /></ProtectedRoute>} />
        <Route path="/my-bookings" element={<ProtectedRoute><ErrorBoundary><MyBookings /></ErrorBoundary></ProtectedRoute>} />
        <Route path="/my-quotes" element={<ProtectedRoute><CustomerQuotes /></ProtectedRoute>} />

        
        {/* Đã bọc bảo vệ cho việc khách hàng tự build tour */}
        <Route path="/build-tour" element={<ProtectedRoute><CustomerTourBuilder /></ProtectedRoute>} />


        {/* =========================================
            KHU VỰC DÀNH CHO NHÂN VIÊN VÀ QUẢN LÝ (Chặn Role 6) 
            ========================================= */}
        <Route path="/dashboard" element={
          <StaffProtectedRoute><Dashboard /></StaffProtectedRoute>
        } />
        
        {/* Đã bọc bảo vệ chống khách hàng xem trộm */}
        <Route path="/admin/tour-requests" element={
          <StaffProtectedRoute><StaffTourRequestManager /></StaffProtectedRoute>
        } />

        {/* Khai báo thêm trang thiết kế tour cố định mà chúng ta vừa làm */}
        <Route path="/admin/schedule" element={<StaffProtectedRoute><PersonalSchedule /></StaffProtectedRoute>} />
        <Route path="/admin/fixed-tours" element={
          <StaffProtectedRoute><StaffFixedTourDesigner /></StaffProtectedRoute>
        } />
        
      </Routes>
      </Suspense>
      <MobileCustomerNav />
      <CustomerChatWidgets />
    </BrowserRouter>
  </NotificationProvider>
  );
}

export default App;