import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, Compass, CalendarCheck, Sparkles, User, Download, X } from 'lucide-react';

const CUSTOMER_HIDDEN_PREFIXES = ['/dashboard', '/admin', '/login', '/register'];

const MobileCustomerNav = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 768 : false));
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installDismissed, setInstallDismissed] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const onChange = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const handleAppInstalled = () => {
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  let isStaffUser = false;
  let isLoggedIn = false;
  try {
    const userStr = localStorage.getItem('user');
    const token = localStorage.getItem('token');
    if (userStr && token) {
      isLoggedIn = true;
      const u = JSON.parse(userStr);
      const roleId = Number(u.role_id || u.role);
      if (roleId && roleId !== 6) isStaffUser = true;
    }
  } catch (e) {}

  const isHiddenRoute = CUSTOMER_HIDDEN_PREFIXES.some((prefix) => location.pathname.startsWith(prefix));
  const shouldShow = isMobile && !isHiddenRoute && !isStaffUser;

  useEffect(() => {
    if (shouldShow) {
      document.body.classList.add('has-mobile-customer-nav');
    } else {
      document.body.classList.remove('has-mobile-customer-nav');
    }
    return () => document.body.classList.remove('has-mobile-customer-nav');
  }, [shouldShow]);

  if (!shouldShow) return null;

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  const tabs = [
    { key: 'home', label: 'Trang chủ', path: '/home', icon: Home, match: (p) => p === '/' || p.startsWith('/home') },
    { key: 'tours', label: 'Tour', path: '/tours', icon: Compass, match: (p) => p.startsWith('/tours') || p.startsWith('/tour/') },
    { key: 'bookings', label: 'Đặt chỗ', path: '/my-bookings', icon: CalendarCheck, match: (p) => p.startsWith('/my-bookings') || p.startsWith('/booking-form') },
    { key: 'build', label: 'Thiết kế', path: '/build-tour', icon: Sparkles, match: (p) => p.startsWith('/build-tour') || p.startsWith('/my-quotes') },
    { key: 'account', label: isLoggedIn ? 'Báo giá' : 'Đăng nhập', path: isLoggedIn ? '/my-quotes' : '/login', icon: User, match: (p) => isLoggedIn ? p.startsWith('/my-quotes') : p.startsWith('/login') }
  ];

  return (
    <>
      <style>{`
        @media (max-width: 768px) {
          body.has-mobile-customer-nav {
            padding-bottom: calc(66px + env(safe-area-inset-bottom, 0px)) !important;
          }
        }
      `}</style>

      {deferredPrompt && !installDismissed && (
        <div style={{
          position: 'fixed',
          left: '12px',
          right: '12px',
          bottom: 'calc(72px + env(safe-area-inset-bottom, 0px))',
          zIndex: 9990,
          background: '#0f172a',
          color: '#ffffff',
          borderRadius: '14px',
          padding: '10px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          boxShadow: '0 10px 25px rgba(15, 23, 42, 0.28)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <img src="/icons/icon-192.png" alt="TravelVN" style={{ width: '34px', height: '34px', borderRadius: '8px', flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '12.5px', fontWeight: '700' }}>Cài ứng dụng TravelVN</div>
              <div style={{ fontSize: '11px', color: '#cbd5e1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Đặt tour & theo dõi vé nhanh trên điện thoại
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            <button
              onClick={handleInstallClick}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                background: '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '6px 10px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              <Download size={13} />
              Cài đặt
            </button>
            <button
              onClick={() => setInstallDismissed(true)}
              aria-label="Đóng"
              style={{ background: 'transparent', border: 'none', color: '#94a3b8', padding: '4px', cursor: 'pointer', display: 'flex' }}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      <nav
        aria-label="Điều hướng ứng dụng khách hàng"
        style={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 9991,
          background: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(10px)',
          borderTop: '1px solid #e2e8f0',
          paddingTop: '6px',
          paddingBottom: 'calc(6px + env(safe-area-inset-bottom, 0px))',
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
          boxShadow: '0 -4px 16px rgba(15, 23, 42, 0.06)'
        }}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.match(location.pathname);
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => navigate(tab.path)}
              style={{
                background: 'none',
                border: 'none',
                padding: '4px 2px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '3px',
                color: active ? '#0284c7' : '#64748b',
                fontWeight: active ? '700' : '500',
                fontSize: '10.5px',
                cursor: 'pointer'
              }}
            >
              <Icon size={19} strokeWidth={active ? 2.4 : 1.9} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};

export default MobileCustomerNav;
