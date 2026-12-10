import React, { useEffect, useState, Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import ErrorBoundary from './ErrorBoundary';
import StaffNotificationBell from './StaffNotificationBell';
import { clearChatSessionOnLogout } from '../utils/authSession';

const TourManagement = lazy(() => import('./TourManagement'));
const TourForm = lazy(() => import('./TourForm'));
const ServiceManagement = lazy(() => import('./ServiceManagement'));
const ServiceForm = lazy(() => import('./ServiceForm'));
const PartnerManagement = lazy(() => import('./PartnerManagement'));
const PartnerForm = lazy(() => import('./PartnerForm'));
const PartnerInventory = lazy(() => import('./PartnerInventory'));
const ServiceRequestList = lazy(() => import('./ServiceRequestList'));
const ServiceRequestCreate = lazy(() => import('./ServiceRequestCreate'));
const ServiceRequestSupplement = lazy(() => import('./ServiceRequestSupplement'));
const PartnerServiceRequests = lazy(() => import('./PartnerServiceRequests'));
const PartnerServiceSummary = lazy(() => import('./PartnerServiceSummary'));
const StaffTourRequestManager = lazy(() => import('./StaffTourRequestManager'));
const StaffTourDesigner = lazy(() => import('./StaffTourDesigner'));
const PlaceManagement = lazy(() => import('./PlaceManagement'));
const StaffPendingTours = lazy(() => import('./StaffPendingTours'));
const ManagerTourApproval = lazy(() => import('./ManagerTourApproval'));
const StaffPaymentManagement = lazy(() => import('./StaffPaymentManagement'));
const HREmployeeManagement = lazy(() => import('./HREmployeeManagement'));
const HRCustomerManagement = lazy(() => import('./HRCustomerManagement'));
const HRPerformanceReview = lazy(() => import('./HRPerformanceReview'));
const HRAttendance = lazy(() => import('./HRAttendance'));
const HRPayroll = lazy(() => import('./HRPayroll'));
const GuideWorkspace = lazy(() => import('./GuideWorkspace'));
const IncidentManagement = lazy(() => import('./IncidentManagement'));
const TourOperationalManager = lazy(() => import('./TourOperationalManager'));
const TourOperations = lazy(() => import('./TourOperations'));
const StaffFixedTourDesigner = lazy(() => import('./StaffFixedTourDesigner'));
const StaffChangeRequestManager = lazy(() => import('./StaffChangeRequestManager'));
const StaffBookingManagement = lazy(() => import('./StaffBookingManagement'));
const StaffServiceBookingManagement = lazy(() => import('./StaffServiceBookingManagement'));
const UserProfile = lazy(() => import('./UserProfile'));
const VehicleFleetManagement = lazy(() => import('./VehicleFleetManagement'));
const TourVehicleDispatching = lazy(() => import('./TourVehicleDispatching'));
const DriverAssignedVehicles = lazy(() => import('./DriverAssignedVehicles'));
const PersonalSchedule = lazy(() => import('./PersonalSchedule'));
const MyBookings = lazy(() => import('./MyBookings'));
const CustomerQuotes = lazy(() => import('./CustomerQuotes'));
const CustomerTourBuilder = lazy(() => import('./CustomerTourBuilder'));
const AdminUserManagement = lazy(() => import('./AdminUserManagement'));
const GPSCheckInWidget = lazy(() => import('./GPSCheckInWidget'));
const GeneralOverview = lazy(() => import('./GeneralOverview'));
const OfficeStaffDashboard = lazy(() => import('./OfficeStaffDashboard'));
const PersonalAttendance = lazy(() => import('./PersonalAttendance'));
const HRLeaveRequest = lazy(() => import('./HRLeaveRequest'));
const DriverWorkspace = lazy(() => import('./DriverWorkspace'));
const StaffVehicleManagement = lazy(() => import('./StaffVehicleManagement'));
const StaffVehicleIncidents = lazy(() => import('./StaffVehicleIncidents'));
const StaffVehicleHistory = lazy(() => import('./StaffVehicleHistory'));
const StaffLiveChat = lazy(() => import('./StaffLiveChat'));
const StaffArticleManagement = lazy(() => import('./StaffArticleManagement'));

// 🚀 KeepAliveTab: Giữ component trong DOM sau khi mở lần đầu, chuyển tab mượt mà 0ms
const KeepAliveTab = ({ tabKey, currentTab, visitedTabs, children, style = {} }) => {
  if (!visitedTabs || !visitedTabs.has(tabKey)) return null;
  const isCurrent = currentTab === tabKey;
  return (
    <div style={{ display: isCurrent ? 'block' : 'none', width: '100%', minHeight: '100%', ...style }}>
      {children}
    </div>
  );
};

const getDefaultDashboardTab = (parsedUser) => {
  if (!parsedUser) return 'overview';
  if (parsedUser.role === 7 || parsedUser.role === 'Partner' || parsedUser.role_id === 7) {
    return 'partner_inventory';
  }
  if (parsedUser.role === 6 || parsedUser.role === 'Customer' || parsedUser.role_id === 6) {
    return 'my_bookings';
  }
  if (parsedUser.role === 4 || parsedUser.role === 'Office Staff' || parsedUser.role_id === 4) {
    return 'tour_requests_pending';
  }
  if (parsedUser.role === 2 || parsedUser.role === 'HR Manager' || parsedUser.role_id === 2) {
    return 'hr_employees';
  }
  if (parsedUser.role === 5 || parsedUser.role === 'Tour Guide' || parsedUser.role_id === 5) {
    return 'guide_assigned';
  }
  if (parsedUser.role === 8 || parsedUser.role === 'Driver' || parsedUser.role === 'Tài xế' || parsedUser.role_id === 8) {
    return 'driver_assigned';
  }
  return 'overview';
};

const getDashboardTabStorageKey = (parsedUser) => {
  const uid = parsedUser?.id || parsedUser?.user_id || parsedUser?.userId || parsedUser?.email;
  return uid ? `dashboard_active_tab_${uid}` : null;
};

const sanitizeRestoredTab = (savedTab) => {
  if (!savedTab) return null;
  const ephemeralParentMap = {
    tour_designer: 'tour_requests',
    service_form: 'services',
    partner_form: 'partners',
    tour_form: 'tours',
    staff_vehicle_history: 'staff_fleet_vehicles'
  };
  return ephemeralParentMap[savedTab] || savedTab;
};

const Dashboard = () => {
  const [user, setUser] = useState(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isPersonalOpen, setIsPersonalOpen] = useState(false);
  const [isWorkOpen, setIsWorkOpen] = useState(true);

  // States toggle cho từng cụm menu trong Sidebar
  const [isOverviewGroupOpen, setIsOverviewGroupOpen] = useState(true);
  const [isRequestGroupOpen, setIsRequestGroupOpen] = useState(false);
  const [isServiceRequestGroupOpen, setIsServiceRequestGroupOpen] = useState(false);
  const [isTourGroupOpen, setIsTourGroupOpen] = useState(false);
  const [isBookingGroupOpen, setIsBookingGroupOpen] = useState(false);
  const [isOfficeStaffVehicleGroupOpen, setIsOfficeStaffVehicleGroupOpen] = useState(false);
  const [isRequestManagerOpen, setIsRequestManagerOpen] = useState(false);
  const [isOperationsGroupOpen, setIsOperationsGroupOpen] = useState(false);
  const [isHRGroupOpen, setIsHRGroupOpen] = useState(false);
  const [isGuideGroupOpen, setIsGuideGroupOpen] = useState(false);
  const [isDriverGroupOpen, setIsDriverGroupOpen] = useState(false);
  const [isSystemGroupOpen, setIsSystemGroupOpen] = useState(false);

  const [stats, setStats] = useState({ revenue: 0, activeTours: 0, pendingRequests: 0 });
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('overview');
  const [visitedTabs, setVisitedTabs] = useState(() => new Set(['overview']));

  useEffect(() => {
    if (activeTab) {
      if (['personal_attendance', 'personal_schedule', 'leave_requests', 'profile'].includes(activeTab)) {
        setIsPersonalOpen(true);
      } else if (['tour_requests_pending', 'tour_requests_revision', 'tour_requests', 'tour_designer'].includes(activeTab)) {
        setIsWorkOpen(true);
        setIsRequestGroupOpen(true);
      } else if (['fixed_tours', 'approved_tours'].includes(activeTab)) {
        setIsWorkOpen(true);
        setIsTourGroupOpen(true);
      } else if (['staff_fleet_vehicles', 'staff_vehicle_history', 'staff_vehicle_incidents'].includes(activeTab)) {
        setIsWorkOpen(true);
        setIsOfficeStaffVehicleGroupOpen(true);
      } else if (['orders', 'payments', 'change_request', 'hr_customers'].includes(activeTab)) {
        setIsWorkOpen(true);
        setIsBookingGroupOpen(true);
      } else if (['approve_quotes', 'tours', 'tour_form', 'operational_manager', 'tour_operations', 'fleet_vehicles', 'places', 'partners', 'partner_form', 'incidents'].includes(activeTab)) {
        setIsWorkOpen(true);
        setIsOperationsGroupOpen(true);
      } else if (['service_requests', 'create_request', 'create_supplement_request'].includes(activeTab)) {
        setIsWorkOpen(true);
        setIsServiceRequestGroupOpen(true);
      } else if (['hr_employees', 'hr_attendance', 'hr_payroll', 'hr_performance'].includes(activeTab)) {
        setIsWorkOpen(true);
        setIsHRGroupOpen(true);
      } else if (['guide_assigned', 'guide_work', 'guide_passengers', 'guide_itinerary', 'guide_map', 'guide_updates', 'guide_incidents'].includes(activeTab)) {
        setIsWorkOpen(true);
        setIsGuideGroupOpen(true);
      } else if (['driver_assigned', 'driver_schedule', 'driver_contacts', 'driver_expenses', 'driver_incidents'].includes(activeTab)) {
        setIsWorkOpen(true);
        setIsDriverGroupOpen(true);
      } else if (activeTab === 'users') {
        setIsWorkOpen(true);
        setIsSystemGroupOpen(true);
      }

      setVisitedTabs(prev => {
        let tabToAdd = activeTab;
        if (['guide_assigned', 'guide_work', 'guide_passengers', 'guide_itinerary', 'guide_map', 'guide_incidents', 'guide_updates'].includes(activeTab)) {
          tabToAdd = 'guide_workspace';
        } else if (['driver_schedule', 'driver_contacts', 'driver_expenses', 'driver_incidents'].includes(activeTab)) {
          tabToAdd = 'driver_workspace';
        }
        if (prev.has(tabToAdd)) return prev;
        const next = new Set(prev);
        next.add(tabToAdd);
        return next;
      });
    }
  }, [activeTab]);
  const [editTourId, setEditTourId] = useState(null);
  const [editServiceData, setEditServiceData] = useState(null);
  const [editPartnerData, setEditPartnerData] = useState(null);
  const [partnerRefreshKey, setPartnerRefreshKey] = useState(0);
  const [designingRequest, setDesigningRequest] = useState(null);
  const [fixedTourToEdit, setFixedTourToEdit] = useState(null);
  const [selectedDeparture, setSelectedDeparture] = useState(null);
  const [notificationDepartureId, setNotificationDepartureId] = useState(null);

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    const token = localStorage.getItem('token');

    if (storedUser && token) {
      const parsedUser = JSON.parse(storedUser);
      setUser(parsedUser);
      fetchDashboardStats(token);
      fetchUserProfile(token, parsedUser);

      const storageKey = getDashboardTabStorageKey(parsedUser);
      const savedTab = storageKey ? sanitizeRestoredTab(sessionStorage.getItem(storageKey)) : null;

      if (savedTab) {
        setActiveTab(savedTab);
      } else {
        setActiveTab(getDefaultDashboardTab(parsedUser));
      }
    } else {
      navigate('/login');
    }
  }, [navigate]);

  useEffect(() => {
    if (!user || !activeTab) return;
    const storageKey = getDashboardTabStorageKey(user);
    if (storageKey) {
      try {
        sessionStorage.setItem(storageKey, activeTab);
      } catch (e) {}
    }
  }, [user, activeTab]);

  const fetchDashboardStats = async (token) => {
    try {
      const response = await axios.get('http://localhost:5000/api/dashboard/stats', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (response.data.success) {
        setStats(response.data.data);
      }
    } catch (error) {
      console.error("Lỗi khi lấy dữ liệu thống kê:", error);
    }
  };

  const fetchUserProfile = async (token, parsedUser) => {
    try {
      const response = await axios.get('http://localhost:5000/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (response.data.success && response.data.data) {
        const fresh = response.data.data;
        if (fresh.status && fresh.status !== 'Active') {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          navigate('/login', { replace: true });
          return;
        }

        const serverRole = Number(fresh.role_id || parsedUser.role_id || parsedUser.role);
        if (serverRole === 6) {
          const customerUser = { ...parsedUser, role: 6, role_id: 6 };
          localStorage.setItem('user', JSON.stringify(customerUser));
          navigate('/home', { replace: true });
          return;
        }

        const updated = {
          ...parsedUser,
          role: serverRole,
          role_id: serverRole,
          role_name: fresh.role_name || parsedUser.role_name,
          fullName: fresh.full_name,
          avatar: fresh.avatar,
          phone: fresh.phone
        };
        setUser(updated);
        localStorage.setItem('user', JSON.stringify(updated));
      }
    } catch (error) {
      const status = error.response?.status;
      if (status === 401 || status === 403) {
        const storageKey = getDashboardTabStorageKey(parsedUser);
        if (storageKey) {
          try {
            sessionStorage.removeItem(storageKey);
          } catch (e) {}
        }
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        navigate('/login', { replace: true });
        return;
      }
      console.error("Lỗi khi đồng bộ thông tin tài khoản:", error);
    }
  };

  const handleLogout = () => {
    const storageKey = getDashboardTabStorageKey(user);
    if (storageKey) {
      try {
        sessionStorage.removeItem(storageKey);
      } catch (e) {}
    }
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    clearChatSessionOnLogout();
    navigate('/home');
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
  };

  if (!user) return null;

  // 🚀 ĐỊNH NGHĨA QUYỀN TRUY CẬP TỪ SƠ ĐỒ USE CASE
  const isPartner = user.role === 7 || user.role === 'Partner' || user.role_id === 7;
  const isCustomer = user.role === 6 || user.role === 'Customer' || user.role_id === 6;
  const isOfficeStaff = user.role === 4 || user.role === 'Office Staff' || user.role_id === 4;
  const isTourManager = user.role === 3 || user.role === 'Tour Manager' || user.role_id === 3;
  const isHRManager = user.role === 2 || user.role === 'HR Manager' || user.role_id === 2;
  const isTourGuide = user.role === 5 || user.role === 'Tour Guide' || user.role_id === 5;
  const isDriver = user.role === 8 || user.role === 'Driver' || user.role === 'Tài xế' || user.role_id === 8;
  const isAdmin = user.role === 1 || user.role_id === 1; // Admin hệ thống
  const isInternalStaff = !isCustomer && !isPartner; // Tất cả nhân viên nội bộ công ty

  // Hàm render trang Overview (Chỉ dành cho Quản lý Tour và Admin theo Use Case: Xem báo cáo thống kê)
  const renderOverview = () => (
    <>
      <div className="page-header">
        <h2>Bảng điều khiển</h2>
        <p>Theo dõi các hoạt động tổng quan và tiến độ vận hành mới nhất.</p>
      </div>
      <div className="stat-cards">
        <div className="stat-card">
          <div className="stat-icon bg-green-light"><svg width="24" height="24" fill="none" stroke="#10b981" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg></div>
          <div className="stat-info">
            <div className="stat-title">Tổng doanh thu</div>
            <div className="stat-value">{formatCurrency(stats.revenue)}</div>
            <div className="stat-trend positive">Dữ liệu thực từ Bookings</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon bg-blue-light"><svg width="24" height="24" fill="none" stroke="#3b82f6" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg></div>
          <div className="stat-info">
            <div className="stat-title">Tour đang vận hành</div>
            <div className="stat-value">{stats.activeTours}</div>
            <div className="stat-trend">Sẵn sàng nhận khách</div>
          </div>
        </div>
        <div className="stat-card" onClick={() => setActiveTab('tour_requests')} style={{ cursor: 'pointer', border: '1px solid #fed7aa' }}>
          <div className="stat-icon bg-orange-light"><svg width="24" height="24" fill="none" stroke="#f97316" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg></div>
          <div className="stat-info">
            <div className="stat-title">Yêu cầu chờ xử lý</div>
            <div className="stat-value">{stats.pendingRequests}</div>
            <div className="stat-trend negative">Click để xem chi tiết</div>
          </div>
        </div>
      </div>
      <div className="welcome-card" style={{ marginTop: '30px' }}>
        <h4>Chào mừng trở lại công việc!</h4>
        <p>Hệ thống đã kết nối thành công với Cơ sở dữ liệu. Các con số trên đang phản ánh chính xác tình hình kinh doanh thực tế.</p>
      </div>
    </>
  );

  return (
    <div className="dashboard-layout">
      {mobileSidebarOpen && (
        <div
          className="mobile-sidebar-backdrop"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}
      <aside
        className={`sidebar sidebar-modern ${mobileSidebarOpen ? 'mobile-open' : ''}`}
        onClick={(e) => {
          if (e.target.closest('li') && window.innerWidth <= 1024) {
            setMobileSidebarOpen(false);
          }
        }}
      >
        <div className="sidebar-logo" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="sidebar-brand-mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" fill="currentColor" />
              </svg>
            </div>
            <h2 style={{ color: '#0f172a', margin: 0 }}>TravelVN<span style={{ color: '#0194f3' }}> ERP</span></h2>
          </div>
          <button
            type="button"
            className="mobile-sidebar-toggle"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Đóng menu"
          >
            ✕
          </button>
        </div>
        <div className="sidebar-scrollable" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column', paddingRight: '2px' }}>
          <div 
            className="sidebar-subtitle" 
            onClick={() => setIsPersonalOpen(!isPersonalOpen)}
            style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', userSelect: 'none' }}
          >
            CÁ NHÂN
            <span>{isPersonalOpen ? '▲' : '▼'}</span>
          </div>
          {isPersonalOpen && (
            <ul className="sidebar-menu" style={{ flex: 'none', overflowY: 'visible', paddingRight: 0 }}>
              {/* ========================================================= */}
              {/* 0. CHẤM CÔNG CÁ NHÂN (Dành cho tất cả Nhân viên nội bộ công ty) */}
              {/* ========================================================= */}
              {isInternalStaff && (
                <>
                  <li
                    className={`sidebar-standalone-item ${activeTab === 'personal_attendance' ? 'active' : ''}`}
                    onClick={() => setActiveTab('personal_attendance')}
                    style={{ borderLeftColor: '#e11d48' }}
                  >
                    📍 Điểm Danh Cá Nhân (GPS)
                  </li>
                  <li
                    className={`sidebar-standalone-item ${activeTab === 'personal_schedule' ? 'active' : ''}`}
                    onClick={() => setActiveTab('personal_schedule')}
                    style={{ borderLeftColor: '#f97316' }}
                  >
                    📋 Công việc cá nhân
                  </li>
                  <li
                    className={`sidebar-standalone-item ${activeTab === 'leave_requests' ? 'active' : ''}`}
                    onClick={() => setActiveTab('leave_requests')}
                    style={{ borderLeftColor: '#14b8a6' }}
                  >
                    📝 Đơn xin nghỉ phép
                  </li>
                </>
              )}
              <li
                className={`sidebar-standalone-item ${activeTab === 'profile' ? 'active' : ''}`}
                onClick={() => setActiveTab('profile')}
                style={{ borderLeftColor: '#a855f7' }}
              >
                👤 Hồ sơ cá nhân
              </li>
            </ul>
          )}

          <div 
            className="sidebar-subtitle" 
            onClick={() => setIsWorkOpen(!isWorkOpen)}
            style={{ marginTop: '24px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', userSelect: 'none' }}
          >
            CÔNG VIỆC & QUẢN LÝ
            <span>{isWorkOpen ? '▲' : '▼'}</span>
          </div>
          {isWorkOpen && (
            <ul className="sidebar-menu" style={{ flex: 'none', overflowY: 'visible', paddingRight: 0 }}>

              {/* ========================================================= */}
              {/* 1. TỔNG QUAN & BÁO CÁO (Nhân viên VP, Quản lý Tour & Admin) */}
              {/* ========================================================= */}
              {(isOfficeStaff || isTourManager || isAdmin) && (
                <li
                  className={`sidebar-standalone-item ${activeTab === 'overview' ? 'active' : ''}`}
                  onClick={() => setActiveTab('overview')}
                >
                  📊 Tổng quan & Báo cáo
                </li>
              )}

              {/* ========================================================= */}
              {/* 2. QUẢN LÝ YÊU CẦU & QUẢN LÝ TOUR & ĐẶT TOUR (Nhân viên VP & Admin) */}
              {/* ========================================================= */}
              {(isOfficeStaff || isAdmin) && (
                <>
                  {/* CHĂM SÓC KHÁCH HÀNG & CHAT TRỰC TUYẾN */}
                  <li
                    className={`sidebar-standalone-item ${activeTab === 'staff_live_chat' ? 'active' : ''}`}
                    onClick={() => setActiveTab('staff_live_chat')}
                    style={{ borderLeftColor: '#84cc16' }}
                  >
                    💬 Tư vấn khách hàng
                  </li>

                  {/* QUẢN LÝ CẨM NANG & KINH NGHIỆM DU LỊCH */}
                  <li
                    className={`sidebar-standalone-item ${activeTab === 'staff_articles' ? 'active' : ''}`}
                    onClick={() => setActiveTab('staff_articles')}
                    style={{ borderLeftColor: '#16a34a' }}
                  >
                    📖 Cẩm nang & Bài viết
                  </li>

                  {/* QUẢN LÝ YÊU CẦU */}
                  <li 
                    onClick={() => setIsRequestGroupOpen(!isRequestGroupOpen)}
                    style={{ 
                      cursor: 'pointer', 
                      background: '#f8fafc', 
                      padding: '10px 14px', 
                      fontSize: '12px', 
                      fontWeight: '800', 
                      color: '#1e293b', 
                      textTransform: 'uppercase', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      borderRadius: '8px',
                      marginTop: '12px',
                      marginBottom: '4px',
                      borderLeft: '4px solid #f59e0b'
                    }}
                  >
                    <span>📦 YÊU CẦU THIẾT KẾ TOUR</span>
                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isRequestGroupOpen ? '▲' : '▼'}</span>
                  </li>
                  {isRequestGroupOpen && (
                    <>
                      <li className={activeTab === 'tour_requests_pending' ? 'active' : ''} onClick={() => setActiveTab('tour_requests_pending')}>
                        ⏳ Báo giá tour theo yêu cầu
                      </li>
                      <li className={activeTab === 'tour_requests_revision' ? 'active' : ''} onClick={() => setActiveTab('tour_requests_revision')}>
                        ✏️ Chỉnh sửa thiết kế
                      </li>
                      <li className={activeTab === 'tour_requests' ? 'active' : ''} onClick={() => setActiveTab('tour_requests')}>
                        🛎️ Thiết kế tour đã báo giá
                      </li>
                    </>
                  )}

                  {/* QUẢN LÝ TOUR */}
                  <li 
                    onClick={() => setIsTourGroupOpen(!isTourGroupOpen)}
                    style={{ 
                      cursor: 'pointer', 
                      background: '#f8fafc', 
                      padding: '10px 14px', 
                      fontSize: '12px', 
                      fontWeight: '800', 
                      color: '#1e293b', 
                      textTransform: 'uppercase', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      borderRadius: '8px',
                      marginTop: '12px',
                      marginBottom: '4px',
                      borderLeft: '4px solid #10b981'
                    }}
                  >
                    <span>🏷️ QUẢN LÝ TOUR</span>
                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isTourGroupOpen ? '▲' : '▼'}</span>
                  </li>
                  {isTourGroupOpen && (
                    <>
                      <li className={activeTab === 'fixed_tours' ? 'active' : ''} onClick={() => setActiveTab('fixed_tours')}>
                        ➕ Tạo tour cố định mới
                      </li>
                      <li className={activeTab === 'approved_tours' ? 'active' : ''} onClick={() => setActiveTab('approved_tours')}>
                        📋 Tour đã thiết kế
                      </li>
                    </>
                  )}

                  
                  {/* QUẢN LÝ XE (Office Staff) */}
                  <li 
                    onClick={() => setIsOfficeStaffVehicleGroupOpen(!isOfficeStaffVehicleGroupOpen)}
                    style={{ 
                      cursor: 'pointer', 
                      background: '#f8fafc', 
                      padding: '10px 14px', 
                      fontSize: '12px', 
                      fontWeight: '800', 
                      color: '#1e293b', 
                      textTransform: 'uppercase', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      borderRadius: '8px',
                      marginTop: '12px',
                      marginBottom: '4px',
                      borderLeft: '4px solid #06b6d4'
                    }}
                  >
                    <span>🚌 QUẢN LÝ ĐỘI XE</span>
                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isOfficeStaffVehicleGroupOpen ? '▲' : '▼'}</span>
                  </li>
                  {isOfficeStaffVehicleGroupOpen && (
                    <>
                      <li className={activeTab === 'staff_fleet_vehicles' || activeTab === 'staff_vehicle_history' ? 'active' : ''} onClick={() => setActiveTab('staff_fleet_vehicles')}>
                        🚌 Cập nhật tình trạng xe
                      </li>
                      <li className={activeTab === 'staff_vehicle_incidents' ? 'active' : ''} onClick={() => setActiveTab('staff_vehicle_incidents')}>
                        ⚠️ Xử lý sự cố xe
                      </li>
                    </>
                  )}

                  {/* QUẢN LÝ ĐẶT TOUR */}
                  <li 
                    onClick={() => setIsBookingGroupOpen(!isBookingGroupOpen)}
                    style={{ 
                      cursor: 'pointer', 
                      background: '#f8fafc', 
                      padding: '10px 14px', 
                      fontSize: '12px', 
                      fontWeight: '800', 
                      color: '#1e293b', 
                      textTransform: 'uppercase', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      borderRadius: '8px',
                      marginTop: '12px',
                      marginBottom: '4px',
                      borderLeft: '4px solid #3b82f6'
                    }}
                  >
                    <span>💳 QUẢN LÝ ĐẶT TOUR</span>
                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isBookingGroupOpen ? '▲' : '▼'}</span>
                  </li>
                  {isBookingGroupOpen && (
                    <>
                      <li className={activeTab === 'orders' ? 'active' : ''} onClick={() => setActiveTab('orders')}>
                        🛒 Quản Lý Booking Tour
                      </li>
                      <li className={activeTab === 'payments' ? 'active' : ''} onClick={() => setActiveTab('payments')}>
                        💳 Xác Nhận Thanh Toán
                      </li>
                      <li className={activeTab === 'change_request' ? 'active' : ''} onClick={() => setActiveTab('change_request')}>
                        🔄 Xử Lý Hủy / Đổi Lịch
                      </li>
                      <li className={activeTab === 'hr_customers' ? 'active' : ''} onClick={() => setActiveTab('hr_customers')}>
                        👥 Quản lý Khách hàng
                      </li>
                    </>
                  )}
                </>
              )}

{/* ========================================================= */}
              {/* 3. VẬN HÀNH & NGUỒN LỰC TOUR (Quản lý Tour & Admin)       */}
              {/* ========================================================= */}
              {(isTourManager || isAdmin) && (
                <>
                  <li 
                    onClick={() => setIsOperationsGroupOpen(!isOperationsGroupOpen)}
                    style={{ 
                      cursor: 'pointer', 
                      background: '#f8fafc', 
                      padding: '10px 14px', 
                      fontSize: '12px', 
                      fontWeight: '800', 
                      color: '#1e293b', 
                      textTransform: 'uppercase', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      borderRadius: '8px',
                      marginTop: '12px',
                      marginBottom: '4px',
                      borderLeft: '4px solid #ef4444'
                    }}
                  >
                    <span>⚙️ ĐIỀU HÀNH & VẬN HÀNH TOUR</span>
                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isOperationsGroupOpen ? '▲' : '▼'}</span>
                  </li>
                  {isOperationsGroupOpen && (
                    <>
                      <li className={activeTab === 'approve_quotes' ? 'active' : ''} onClick={() => setActiveTab('approve_quotes')}>
                        📝 Phê duyệt Thiết kế
                      </li>
                      <li className={activeTab === 'tours' || activeTab === 'tour_form' ? 'active' : ''} onClick={() => setActiveTab('tours')}>
                        🗺️ Danh Mục Tour
                      </li>
                      <li className={activeTab === 'operational_manager' ? 'active' : ''} onClick={() => setActiveTab('operational_manager')}>
                        ⚙️ Thiết lập Lịch trình
                      </li>
                      <li className={activeTab === 'tour_operations' ? 'active' : ''} onClick={() => setActiveTab('tour_operations')}>
                        ⚙️ Vận hành Tour
                      </li>
                      <li className={activeTab === 'fleet_vehicles' ? 'active' : ''} onClick={() => setActiveTab('fleet_vehicles')}>
                        🚌 Quản lý Xe
                      </li>
                      <li className={activeTab === 'places' ? 'active' : ''} onClick={() => setActiveTab('places')}>
                        📍 Quản lý Địa điểm
                      </li>
                      <li className={activeTab === "partners" || activeTab === "partner_form" ? "active" : ""} onClick={() => setActiveTab("partners")}>
                        🤝 Quản lý Đối tác
                      </li>
                      <li className={activeTab === 'services' || activeTab === 'service_form' ? 'active' : ''} onClick={() => setActiveTab('services')}>
                        🏨 Quản lý Dịch vụ
                      </li>
                      <li className={activeTab === 'incidents' ? 'active' : ''} onClick={() => setActiveTab('incidents')}>
                        ⚠️ Xử lý sự cố Tour
                      </li>
                    </>
                  )}
                </>
              )}

              {/* ========================================================= */}
              {/* QUẢN LÝ YÊU CẦU DỊCH VỤ                                   */}
              {/* ========================================================= */}
              {(isTourManager || isAdmin) && (
                <>
                  <li 
                    onClick={() => setIsServiceRequestGroupOpen(!isServiceRequestGroupOpen)}
                    style={{ 
                      cursor: 'pointer', 
                      background: '#f8fafc', 
                      padding: '10px 14px', 
                      fontSize: '12px', 
                      fontWeight: '800', 
                      color: '#1e293b', 
                      textTransform: 'uppercase', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      borderRadius: '8px',
                      marginTop: '12px',
                      marginBottom: '4px',
                      borderLeft: '4px solid #6366f1'
                    }}
                  >
                    <span>🤝 YÊU CẦU DỊCH VỤ ĐỐI TÁC</span>
                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isServiceRequestGroupOpen ? '▲' : '▼'}</span>
                  </li>
                  {isServiceRequestGroupOpen && (
                    <>
                      <li className={activeTab === 'service_requests' ? 'active' : ''} onClick={() => setActiveTab('service_requests')}>
                        📄 Danh sách yêu cầu
                      </li>
                      <li className={activeTab === 'create_request' ? 'active' : ''} onClick={() => setActiveTab('create_request')}>
                        ➕ Tạo yêu cầu cung cấp dịch vụ
                      </li>
                    </>
                  )}
                </>
              )}

              {/* ========================================================= */}
              {/* 4. QUẢN LÝ NHÂN SỰ (HR Manager & Admin)                   */}
              {/* ========================================================= */}
              {(isHRManager || isAdmin) && (
                <>
                  <li 
                    onClick={() => setIsHRGroupOpen(!isHRGroupOpen)}
                    style={{ 
                      cursor: 'pointer', 
                      background: '#f8fafc', 
                      padding: '10px 14px', 
                      fontSize: '12px', 
                      fontWeight: '800', 
                      color: '#1e293b', 
                      textTransform: 'uppercase', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      borderRadius: '8px',
                      marginTop: '12px',
                      marginBottom: '4px',
                      borderLeft: '4px solid #8b5cf6'
                    }}
                  >
                    <span>👥 QUẢN LÝ NHÂN SỰ</span>
                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isHRGroupOpen ? '▲' : '▼'}</span>
                  </li>
                  {isHRGroupOpen && (
                    <>
                      <li className={activeTab === 'hr_employees' ? 'active' : ''} onClick={() => setActiveTab('hr_employees')}>👥 Quản lý Nhân sự</li>
                      <li className={activeTab === 'hr_attendance' ? 'active' : ''} onClick={() => setActiveTab('hr_attendance')}>📅 Quản lý Chấm công</li>
                      <li className={activeTab === 'hr_payroll' ? 'active' : ''} onClick={() => setActiveTab('hr_payroll')}>💰 Tính lương Nhân sự</li>
                      <li className={activeTab === 'hr_performance' ? 'active' : ''} onClick={() => setActiveTab('hr_performance')}>⭐ Đánh giá Hiệu suất</li>
                    </>
                  )}
                </>
              )}

              {/* ========================================================= */}
              {/* 5. KHÔNG GIAN HƯỚNG DẪN VIÊN (Tour Guide & Admin)          */}
              {/* ========================================================= */}
              {(isTourGuide || isAdmin) && (
                <>
                  <li 
                    onClick={() => setIsGuideGroupOpen(!isGuideGroupOpen)}
                    style={{ 
                      cursor: 'pointer', 
                      background: '#f8fafc', 
                      padding: '10px 14px', 
                      fontSize: '12px', 
                      fontWeight: '800', 
                      color: '#1e293b', 
                      textTransform: 'uppercase', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      borderRadius: '8px',
                      marginTop: '12px',
                      marginBottom: '4px',
                      borderLeft: '4px solid #ec4899'
                    }}
                  >
                    <span>🚩 CÔNG VIỆC DẪN ĐOÀN</span>
                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isGuideGroupOpen ? '▲' : '▼'}</span>
                  </li>
                  {isGuideGroupOpen && (
                    <>
                      <li className={activeTab === 'guide_assigned' ? 'active' : ''} onClick={() => setActiveTab('guide_assigned')}>📋 Các tour được phân công</li>
                      <li className={activeTab === 'guide_passengers' ? 'active' : ''} onClick={() => setActiveTab('guide_passengers')}>📋 Điểm danh khách hàng</li>
                      <li className={activeTab === 'guide_itinerary' ? 'active' : ''} onClick={() => setActiveTab('guide_itinerary')}>🗺️ Lịch trình chi tiết</li>
                      <li className={activeTab === 'guide_map' ? 'active' : ''} onClick={() => setActiveTab('guide_map')}>📍 Bản đồ & Định vị</li>
                      <li className={activeTab === 'guide_updates' ? 'active' : ''} onClick={() => setActiveTab('guide_updates')}>📝 Cập nhật hành trình</li>
                      <li className={activeTab === 'guide_incidents' ? 'active' : ''} onClick={() => setActiveTab('guide_incidents')}>🚨 Báo cáo sự cố</li>
                    </>
                  )}
                </>
              )}

              {/* ========================================================= */}
              {/* 5.5 KHÔNG GIAN TÀI XẾ DẪN ĐOÀN (Driver & Admin)            */}
              {/* ========================================================= */}
              {(isDriver || isAdmin) && (
                <>
                  <li 
                    onClick={() => setIsDriverGroupOpen(!isDriverGroupOpen)}
                    style={{ 
                      cursor: 'pointer', 
                      background: '#f8fafc', 
                      padding: '10px 14px', 
                      fontSize: '12px', 
                      fontWeight: '800', 
                      color: '#1e293b', 
                      textTransform: 'uppercase', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      borderRadius: '8px',
                      marginTop: '12px',
                      marginBottom: '4px',
                      borderLeft: '4px solid #0d9488'
                    }}
                  >
                    <span>🚌 CÔNG VIỆC CHUYẾN ĐI</span>
                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isDriverGroupOpen ? '▲' : '▼'}</span>
                  </li>
                  {isDriverGroupOpen && (
                    <>
                      <li className={activeTab === 'driver_assigned' ? 'active' : ''} onClick={() => setActiveTab('driver_assigned')}>📋 Các chuyến xe được phân công</li>
                      <li className={activeTab === 'driver_schedule' ? 'active' : ''} onClick={() => setActiveTab('driver_schedule')}>🚌 Lịch trình & Điểm đón</li>
                      <li className={activeTab === 'driver_contacts' ? 'active' : ''} onClick={() => setActiveTab('driver_contacts')}>📞 Phối hợp Hướng dẫn viên</li>
                      <li className={activeTab === 'driver_expenses' ? 'active' : ''} onClick={() => setActiveTab('driver_expenses')}>⛽ Kê khai chi phí chuyến đi</li>
                      <li className={activeTab === 'driver_incidents' ? 'active' : ''} onClick={() => setActiveTab('driver_incidents')}>🛠️ Báo cáo sự cố xe</li>
                    </>
                  )}
                </>
              )}

              {/* ========================================================= */}
              {/* 6. QUẢN TRỊ HỆ THỐNG (Dành riêng Admin)                   */}
              {/* ========================================================= */}
              {isAdmin && (
                <>
                  <li 
                    onClick={() => setIsSystemGroupOpen(!isSystemGroupOpen)}
                    style={{ 
                      cursor: 'pointer', 
                      background: '#f8fafc', 
                      padding: '10px 14px', 
                      fontSize: '12px', 
                      fontWeight: '800', 
                      color: '#1e293b', 
                      textTransform: 'uppercase', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      borderRadius: '8px',
                      marginTop: '12px',
                      marginBottom: '4px',
                      borderLeft: '4px solid #64748b'
                    }}
                  >
                    <span>🛠️ QUẢN TRỊ HỆ THỐNG</span>
                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isSystemGroupOpen ? '▲' : '▼'}</span>
                  </li>
                  {isSystemGroupOpen && (
                    <>
                      <li className={activeTab === 'users' ? 'active' : ''} onClick={() => setActiveTab('users')}>
                        👥 Quản lý Người dùng
                      </li>
                      <li className={activeTab === 'places' ? 'active' : ''} onClick={() => setActiveTab('places')}>
                        📍 Quản lý Địa điểm
                      </li>
                    </>
                  )}
                </>
              )}

              {/* ========================================================= */}
              {/* 7. DÀNH CHO ĐỐI TÁC                                       */}
              {/* ========================================================= */}
              {isPartner && (
                <>
                  <li className={activeTab === 'partner_inventory' ? 'active' : ''} onClick={() => setActiveTab('partner_inventory')}>🏪 Kho Dịch vụ của tôi</li>
                  <li className={activeTab === 'partner_requests' ? 'active' : ''} onClick={() => setActiveTab('partner_requests')}>📩 Xử lý Yêu cầu dịch vụ</li>
                  <li className={activeTab === 'partner_summary' ? 'active' : ''} onClick={() => setActiveTab('partner_summary')}>📊 Tổng hợp cung cấp dịch vụ</li>
                </>
              )}

              {/* ========================================================= */}
              {/* 8. DÀNH CHO KHÁCH HÀNG                                    */}
              {/* ========================================================= */}
              {isCustomer && (
                <>
                  <li className={activeTab === 'my_bookings' ? 'active' : ''} onClick={() => setActiveTab('my_bookings')}>
                    🛒 Đơn Đặt Tour Của Tôi
                  </li>
                  <li className={activeTab === 'customer_quotes' ? 'active' : ''} onClick={() => setActiveTab('customer_quotes')}>
                    🛎️ Tour Thiết Kế Theo Yêu Cầu
                  </li>
                  <li className={activeTab === 'customer_builder' ? 'active' : ''} onClick={() => setActiveTab('customer_builder')}>
                    ✨ Gửi Yêu Cầu Thiết Kế Tour
                  </li>
                </>
              )}

            </ul>
          )}
        </div>
      </aside>

      <main className="main-content">
        <header className="top-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="top-header-left" style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
            <button
              type="button"
              className="mobile-sidebar-toggle"
              onClick={() => setMobileSidebarOpen(prev => !prev)}
              aria-label="Mở menu điều hướng"
            >
              ☰
            </button>
            <div className="header-search"><input type="text" placeholder="Tìm kiếm mã booking, tên khách..." /></div>
          </div>
          
          <div className="top-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            {/* 🚀 CHẤM CÔNG GPS DÀNH CHO TẤT CẢ NHÂN VIÊN (TRỪ CUSTOMER) */}
            {!isCustomer && (
              <GPSCheckInWidget compact={true} />
            )}

            {/* 🔔 Ô CHUÔNG THÔNG BÁO QUẢN TRỊ & ĐIỀU HÀNH ERP */}
            {!isCustomer && (
              <StaffNotificationBell 
                onNavigate={(targetTab, notif) => {
                  if (targetTab === 'create_request' && notif?.departure_id) {
                    setNotificationDepartureId(notif.departure_id);
                  }
                  if (notif?.departure_id) {
                    setSelectedDeparture({ departure_id: notif.departure_id, tour_id: notif.tour_id });
                  }
                  setActiveTab(targetTab);
                }}
                onNavigateToServiceRequest={(departureId) => {
                  setNotificationDepartureId(departureId);
                  setActiveTab('create_request');
                }}
              />
            )}

            <div className="user-profile" style={{ cursor: 'pointer' }} onClick={() => setActiveTab('profile')} title="Bấm để xem & chỉnh sửa Hồ sơ cá nhân">
              <div className="avatar" style={{ width: '36px', height: '36px', borderRadius: '50%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0284c7', color: '#fff', fontWeight: '800' }}>
                {user.avatar ? (
                  <img src={user.avatar.startsWith('data:') || user.avatar.startsWith('http') ? user.avatar : `http://localhost:5000${user.avatar}`} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  (user.fullName || 'U').charAt(0).toUpperCase()
                )}
              </div>
              <div>
                <span className="user-name">{user.fullName}</span>
                <span className="user-role">
                  {isAdmin ? 'Quản trị viên' : isTourManager ? 'Quản lý Tour' : isOfficeStaff ? 'Nhân viên Văn phòng' : isHRManager ? 'Quản lý Nhân sự' : isTourGuide ? 'Hướng dẫn viên' : isDriver ? 'Tài xế dẫn đoàn' : 'Đối tác'}
                </span>
              </div>
              <button onClick={(e) => { e.stopPropagation(); handleLogout(); }} className="logout-btn">Đăng xuất</button>
            </div>
          </div>
        </header>

        <div className="content-area" style={activeTab === 'staff_live_chat' ? { padding: '16px 20px', overflow: 'hidden' } : {}}>
          <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>⏳ Đang tải chức năng...</div>}>
          {/* Điểm danh & Chấm công cá nhân bằng GPS (Tất cả Nhân viên nội bộ công ty) */}
          <KeepAliveTab tabKey="personal_attendance" currentTab={activeTab} visitedTabs={visitedTabs}>
            {isInternalStaff && <PersonalAttendance />}
          </KeepAliveTab>

          {/* Hồ sơ cá nhân (Dành cho tất cả các tài khoản) */}
          <KeepAliveTab tabKey="profile" currentTab={activeTab} visitedTabs={visitedTabs}>
            <UserProfile 
              onProfileUpdated={(updated) => {
                const updatedUser = { 
                  ...user, 
                  fullName: updated.full_name, 
                  avatar: updated.avatar 
                };
                setUser(updatedUser);
                const stored = JSON.parse(localStorage.getItem('user') || '{}');
                localStorage.setItem('user', JSON.stringify({ ...stored, fullName: updated.full_name, avatar: updated.avatar }));
              }} 
            />
          </KeepAliveTab>

          {/* Vùng chung: Trung tâm Báo cáo Tổng quan & Dashboard */}
          <KeepAliveTab tabKey="overview" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isOfficeStaff || isTourManager || isAdmin) && (
              <GeneralOverview onNavigateToOrders={() => setActiveTab('orders')} onNavigateToChangeRequests={() => setActiveTab('change_request')} />
            )}
          </KeepAliveTab>

          {/* Vùng Tư vấn & Chat Trực Tuyến với Khách Hàng (Nhân viên VP, Admin) */}
          <KeepAliveTab tabKey="staff_live_chat" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isOfficeStaff || isAdmin) && <StaffLiveChat />}
          </KeepAliveTab>

          {/* Vùng Nghiệp vụ Tour & Quản lý Yêu cầu (Nhân viên VP, Admin) */}
          {['tour_requests', 'tour_requests_pending', 'tour_requests_revision'].map((modeKey) => (
            <KeepAliveTab key={modeKey} tabKey={modeKey} currentTab={activeTab} visitedTabs={visitedTabs}>
              {(isOfficeStaff || isAdmin) && (
                <ErrorBoundary key={modeKey}>
                  <StaffTourRequestManager
                    mode={modeKey}
                    defaultFilter={
                      modeKey === 'tour_requests_pending' ? 'Tất cả' :
                      modeKey === 'tour_requests_revision' ? 'Tất cả cần sửa' : 'Tất cả'
                    }
                    onStartDesign={(req) => {
                      setDesigningRequest(req);      // Lưu data khách đang tư vấn dở
                      setActiveTab('tour_designer'); // Chuyển thẳng sang trang Thiết kế
                    }}
                  />
                </ErrorBoundary>
              )}
            </KeepAliveTab>
          ))}

          {/* Vùng Tour đã thiết kế */}
          <KeepAliveTab tabKey="approved_tours" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isOfficeStaff || isAdmin) && (
              <StaffPendingTours
                onEditDesign={(req) => {
                  setDesigningRequest(req);
                  setActiveTab('tour_designer');
                }}
                onEditFixedDesign={(tour) => {
                  setFixedTourToEdit(tour);
                  setActiveTab('fixed_tours');
                }}
              />
            )}
          </KeepAliveTab>

          {/* Vùng Thiết kế Tour */}
          {activeTab === 'tour_designer' && (isOfficeStaff || isAdmin) && (
            <StaffTourDesigner
              requestData={designingRequest}
              onBack={() => setActiveTab('tour_requests')}
            />
          )}

          {/* Vùng Quản lý Tour */}
          <KeepAliveTab tabKey="services" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isTourManager || isAdmin) && (
              <ServiceManagement 
                onAddNew={() => { setEditServiceData(null); setActiveTab('service_form'); }} 
                onEdit={(data) => { setEditServiceData(data); setActiveTab('service_form'); }} 
              />
            )}
          </KeepAliveTab>
          {activeTab === 'service_form' && (isTourManager || isAdmin) && (
            <ServiceForm editData={editServiceData} onBack={() => { setActiveTab('services'); setEditServiceData(null); }} />
          )}

          <KeepAliveTab tabKey="places" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isTourManager || isAdmin) && <PlaceManagement />}
          </KeepAliveTab>

          <KeepAliveTab tabKey="partners" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isTourManager || isAdmin) && (
              <PartnerManagement 
                refreshTrigger={partnerRefreshKey}
                onAddNew={() => { setEditPartnerData(null); setActiveTab("partner_form"); }} 
                onEdit={(data) => { setEditPartnerData(data); setActiveTab("partner_form"); }} 
              />
            )}
          </KeepAliveTab>
          {activeTab === "partner_form" && (isTourManager || isAdmin) && (
            <PartnerForm editData={editPartnerData} onBack={() => { setEditPartnerData(null); setPartnerRefreshKey(prev => prev + 1); setActiveTab("partners"); }} />
          )}

          <KeepAliveTab tabKey="tours" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isTourManager || isAdmin) && (
              <TourManagement 
                onAddNew={() => { setEditTourId(null); setActiveTab('tour_form'); }} 
                onEdit={(id) => { setEditTourId(id); setActiveTab('tour_form'); }} 
              />
            )}
          </KeepAliveTab>
          {activeTab === 'tour_form' && (isTourManager || isAdmin) && (
            <TourForm tourId={editTourId} onBack={() => { setActiveTab('tours'); setEditTourId(null); }} />
          )}

          <KeepAliveTab tabKey="approve_quotes" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isTourManager || isAdmin) && <ManagerTourApproval />}
          </KeepAliveTab>

          <KeepAliveTab tabKey="orders" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isOfficeStaff || isAdmin) && <StaffBookingManagement />}
          </KeepAliveTab>

          <KeepAliveTab tabKey="payments" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isOfficeStaff || isAdmin) && <StaffPaymentManagement />}
          </KeepAliveTab>

          <KeepAliveTab tabKey="change_request" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isOfficeStaff || isAdmin) && <StaffChangeRequestManager />}
          </KeepAliveTab>

          <KeepAliveTab tabKey="operational_manager" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isTourManager || isAdmin) && (
              <TourOperationalManager
                setActiveTab={setActiveTab}
                setNotificationDepartureId={setNotificationDepartureId}
              />
            )}
          </KeepAliveTab>

          <KeepAliveTab tabKey="tour_operations" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isTourManager || isAdmin) && <TourOperations />}
          </KeepAliveTab>

          <KeepAliveTab tabKey="fleet_vehicles" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isTourManager || isAdmin) && <VehicleFleetManagement />}
          </KeepAliveTab>

          <KeepAliveTab tabKey="driver_assigned" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isDriver || isAdmin) && (
              <DriverAssignedVehicles 
                setActiveTab={setActiveTab} 
                setSelectedDeparture={setSelectedDeparture} 
                selectedDeparture={selectedDeparture} 
              />
            )}
          </KeepAliveTab>
          
          {/* QUẢN LÝ YÊU CẦU DỊCH VỤ */}
          <KeepAliveTab tabKey="service_requests" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isTourManager || isAdmin) && <ServiceRequestList />}
          </KeepAliveTab>
          {activeTab === 'create_request' && (isTourManager || isAdmin) && (
            <ServiceRequestCreate 
              setActiveTab={setActiveTab} 
              initialDepartureId={notificationDepartureId} 
            />
          )}
          {activeTab === 'create_supplement_request' && (isTourManager || isAdmin) && <ServiceRequestSupplement />}
          
          {activeTab === 'fixed_tours' && (isOfficeStaff || isAdmin) && <StaffFixedTourDesigner editTourData={fixedTourToEdit} />}

          <KeepAliveTab tabKey="staff_articles" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isOfficeStaff || isAdmin) && <StaffArticleManagement />}
          </KeepAliveTab>

          {/* Vùng đối tác */}
          <KeepAliveTab tabKey="partner_inventory" currentTab={activeTab} visitedTabs={visitedTabs}>
            {isPartner && <PartnerInventory />}
          </KeepAliveTab>
          <KeepAliveTab tabKey="partner_requests" currentTab={activeTab} visitedTabs={visitedTabs}>
            {isPartner && <PartnerServiceRequests />}
          </KeepAliveTab>
          <KeepAliveTab tabKey="partner_summary" currentTab={activeTab} visitedTabs={visitedTabs}>
            {isPartner && <PartnerServiceSummary />}
          </KeepAliveTab>

          {/* Đơn xin nghỉ phép & Giải trình chấm công */}
          <KeepAliveTab tabKey="leave_requests" currentTab={activeTab} visitedTabs={visitedTabs}>
            {isInternalStaff && <HRLeaveRequest mode="my_requests" />}
          </KeepAliveTab>
          <KeepAliveTab tabKey="personal_schedule" currentTab={activeTab} visitedTabs={visitedTabs}>
            {isInternalStaff && <PersonalSchedule />}
          </KeepAliveTab>

          {/* Vùng Quản lý nhân sự */}
          <KeepAliveTab tabKey="hr_employees" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isHRManager || isAdmin) && <HREmployeeManagement />}
          </KeepAliveTab>
          <KeepAliveTab tabKey="hr_customers" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isOfficeStaff || isAdmin) && <HRCustomerManagement />}
          </KeepAliveTab>

          <KeepAliveTab tabKey="staff_fleet_vehicles" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isOfficeStaff || isAdmin) && (
              <StaffVehicleManagement 
                onViewHistory={(vid) => { 
                  if (vid) sessionStorage.setItem('staff_selected_history_vehicle_id', String(vid)); 
                  setActiveTab('staff_vehicle_history'); 
                }} 
              />
            )}
          </KeepAliveTab>
          <KeepAliveTab tabKey="staff_vehicle_incidents" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isOfficeStaff || isAdmin) && (
              <StaffVehicleIncidents 
                onViewHistory={(vid) => { 
                  if (vid) sessionStorage.setItem('staff_selected_history_vehicle_id', String(vid)); 
                  setActiveTab('staff_vehicle_history'); 
                }} 
              />
            )}
          </KeepAliveTab>
          {activeTab === 'staff_vehicle_history' && (isOfficeStaff || isAdmin) && (
            <StaffVehicleHistory onBack={() => setActiveTab('staff_fleet_vehicles')} />
          )}

          <KeepAliveTab tabKey="hr_attendance" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isHRManager || isAdmin) && <HRAttendance />}
          </KeepAliveTab>
          <KeepAliveTab tabKey="hr_payroll" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isHRManager || isAdmin) && <HRPayroll />}
          </KeepAliveTab>
          <KeepAliveTab tabKey="hr_performance" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isHRManager || isAdmin) && <HRPerformanceReview />}
          </KeepAliveTab>

          {/* Vùng Hướng dẫn viên */}
          {visitedTabs.has('guide_workspace') && (isTourGuide || isAdmin) && (
            <div style={{ display: ['guide_assigned', 'guide_work', 'guide_passengers', 'guide_itinerary', 'guide_map', 'guide_incidents', 'guide_updates'].includes(activeTab) ? 'block' : 'none', width: '100%', minHeight: '100%' }}>
              <GuideWorkspace 
                activeTab={activeTab} 
                selectedDeparture={selectedDeparture} 
                setSelectedDeparture={setSelectedDeparture} 
                setActiveTab={setActiveTab} 
              />
            </div>
          )}

          {/* Vùng Tài xế dẫn đoàn */}
          {visitedTabs.has('driver_workspace') && (isDriver || isAdmin) && (
            <div style={{ display: ['driver_schedule', 'driver_contacts', 'driver_expenses', 'driver_incidents'].includes(activeTab) ? 'block' : 'none', width: '100%', minHeight: '100%' }}>
              <DriverWorkspace 
                activeTab={activeTab} 
                selectedDeparture={selectedDeparture} 
                setSelectedDeparture={setSelectedDeparture} 
                setActiveTab={setActiveTab} 
              />
            </div>
          )}

          {/* Vùng Xử lý Sự cố (Dành cho Quản lý Tour & Admin) */}
          <KeepAliveTab tabKey="incidents" currentTab={activeTab} visitedTabs={visitedTabs}>
            {(isTourManager || isAdmin) && <IncidentManagement />}
          </KeepAliveTab>

          {/* Vùng Quản trị viên Admin */}
          <KeepAliveTab tabKey="users" currentTab={activeTab} visitedTabs={visitedTabs}>
            {isAdmin && <AdminUserManagement />}
          </KeepAliveTab>

          {/* Vùng Khách hàng */}
          <KeepAliveTab tabKey="my_bookings" currentTab={activeTab} visitedTabs={visitedTabs}>
            {isCustomer && <MyBookings />}
          </KeepAliveTab>
          <KeepAliveTab tabKey="customer_quotes" currentTab={activeTab} visitedTabs={visitedTabs}>
            {isCustomer && <CustomerQuotes onRequestNew={() => setActiveTab('customer_builder')} />}
          </KeepAliveTab>
          {activeTab === 'customer_builder' && isCustomer && (
            <CustomerTourBuilder onSubmitted={() => setActiveTab('customer_quotes')} />
          )}
          </Suspense>
        </div>
      </main>
    </div>
  );
};

export default Dashboard;