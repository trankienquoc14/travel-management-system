import React, { useState, useEffect } from 'react';
import axios from 'axios';

const UserProfile = ({ onProfileUpdated }) => {
    const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'password'
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    // Form Hồ sơ cá nhân
    const [fullName, setFullName] = useState('');
    const [phone, setPhone] = useState('');
    const [gender, setGender] = useState('Male');
    const [dateOfBirth, setDateOfBirth] = useState('');
    const [address, setAddress] = useState('');
    const [avatar, setAvatar] = useState('');

    // Form Đổi mật khẩu
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    useEffect(() => {
        fetchProfile();
    }, []);

    const fetchProfile = async () => {
        try {
            setLoading(true);
            const token = localStorage.getItem('token');
            const res = await axios.get('http://localhost:5000/api/auth/me', {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (res.data.success) {
                const data = res.data.data;
                setProfile(data);
                setFullName(data.full_name || '');
                setPhone(data.phone || '');
                setGender(data.gender || 'Male');
                setDateOfBirth(data.date_of_birth ? data.date_of_birth.split('T')[0] : '');
                setAddress(data.address || '');
                setAvatar(data.avatar || '');
            }
        } catch (error) {
            console.error('Lỗi tải hồ sơ cá nhân:', error);
            setMessage({ type: 'error', text: 'Không thể tải thông tin hồ sơ cá nhân!' });
        } finally {
            setLoading(false);
        }
    };

    // Xử lý upload avatar kèm kiểm tra dung lượng (< 3MB) và định dạng (Luồng ngoại lệ 5.1)
    const handleAvatarChange = (e) => {
        setMessage({ type: '', text: '' });
        const file = e.target.files[0];
        if (!file) return;

        // 1. Kiểm tra định dạng ảnh
        if (!file.type.startsWith('image/')) {
            setMessage({
                type: 'error',
                text: 'Không thể tải lên ảnh đại diện. Vui lòng kiểm tra dung lượng ảnh (< 3MB) và thử lại'
            });
            return;
        }

        // 2. Kiểm tra dung lượng (< 3MB = 3,145,728 bytes)
        const MAX_SIZE = 3 * 1024 * 1024;
        if (file.size > MAX_SIZE) {
            setMessage({
                type: 'error',
                text: 'Không thể tải lên ảnh đại diện. Vui lòng kiểm tra dung lượng ảnh (< 3MB) và thử lại'
            });
            return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
            setAvatar(reader.result);
        };
        reader.onerror = () => {
            setMessage({
                type: 'error',
                text: 'Không thể tải lên ảnh đại diện. Vui lòng kiểm tra dung lượng ảnh (< 3MB) và thử lại'
            });
        };
        reader.readAsDataURL(file);
    };

    // Xử lý Lưu hồ sơ cá nhân (Luồng chính 4, 5, 6, 7)
    const handleSaveProfile = async (e) => {
        e.preventDefault();
        setMessage({ type: '', text: '' });

        if (!fullName || !fullName.trim()) {
            setMessage({ type: 'error', text: 'Vui lòng nhập họ và tên' });
            return;
        }

        // Kiểm tra định dạng số điện thoại nếu có nhập (Luồng 5)
        if (phone && phone.trim()) {
            const phoneRegex = /^(0|\+84)[0-9]{9}$/;
            if (!phoneRegex.test(phone.trim())) {
                setMessage({
                    type: 'error',
                    text: 'Số điện thoại không đúng định dạng. Vui lòng nhập số điện thoại hợp lệ (10 chữ số)!'
                });
                return;
            }
        }

        try {
            setSaving(true);
            const token = localStorage.getItem('token');
            const payload = {
                full_name: fullName.trim(),
                phone: phone ? phone.trim() : '',
                gender: gender,
                date_of_birth: dateOfBirth || null,
                address: address ? address.trim() : '',
                avatar: avatar
            };

            const res = await axios.put('http://localhost:5000/api/auth/profile', payload, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (res.data.success) {
                // Luồng 7: Thông báo cập nhật thành công
                setMessage({ type: 'success', text: 'Cập nhật hồ sơ cá nhân thành công!' });
                setProfile(res.data.data);

                // Cập nhật lại thông tin phiên làm việc (Luồng 6)
                const currentStored = JSON.parse(localStorage.getItem('user') || '{}');
                const updatedUser = {
                    ...currentStored,
                    fullName: res.data.data.full_name,
                    avatar: res.data.data.avatar,
                    phone: res.data.data.phone,
                    address: res.data.data.address
                };
                localStorage.setItem('user', JSON.stringify(updatedUser));

                if (onProfileUpdated) {
                    onProfileUpdated(res.data.data);
                }
            }
        } catch (error) {
            console.error('Lỗi cập nhật hồ sơ:', error);
            const errMsg = error.response?.data?.message || 'Lỗi cập nhật hồ sơ cá nhân!';
            setMessage({ type: 'error', text: errMsg });
        } finally {
            setSaving(false);
        }
    };

    // Xử lý Xác nhận đổi mật khẩu (Luồng thay thế 3.1 - 3.5)
    const handleChangePassword = async (e) => {
        e.preventDefault();
        setMessage({ type: '', text: '' });

        // 1. Kiểm tra bỏ trống các trường
        if (!currentPassword || !newPassword || !confirmPassword) {
            setMessage({ type: 'error', text: 'Vui lòng nhập đầy đủ các thông tin bắt buộc' });
            return;
        }

        // 2. Luồng 3.4: Kiểm tra mật khẩu mới dưới 6 ký tự
        if (newPassword.length < 6) {
            setMessage({ type: 'error', text: 'Mật khẩu mới phải từ 6 ký tự trở lên' });
            return;
        }

        // 3. Luồng 3.4: Kiểm tra mật khẩu xác nhận không khớp
        if (newPassword !== confirmPassword) {
            setMessage({ type: 'error', text: 'Mật khẩu xác nhận không khớp' });
            return;
        }

        try {
            setSaving(true);
            const token = localStorage.getItem('token');
            const res = await axios.put('http://localhost:5000/api/auth/change-password', {
                current_password: currentPassword,
                new_password: newPassword,
                confirm_password: confirmPassword
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (res.data.success) {
                // Luồng 3.5: Thông báo thành công & yêu cầu đăng nhập lại
                setMessage({
                    type: 'success',
                    text: 'Đổi mật khẩu thành công! Vui lòng đăng nhập lại với mật khẩu mới'
                });
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');

                // Tự động đăng xuất sau 2.5 giây
                setTimeout(() => {
                    localStorage.removeItem('token');
                    localStorage.removeItem('user');
                    window.location.href = '/login';
                }, 2500);
            }
        } catch (error) {
            console.error('Lỗi đổi mật khẩu:', error);
            const errMsg = error.response?.data?.message || 'Đổi mật khẩu thất bại!';
            setMessage({ type: 'error', text: errMsg });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '360px', gap: '14px', fontFamily: '"Outfit", "Inter", -apple-system, sans-serif' }}>
                <div style={{ width: '42px', height: '42px', border: '3.5px solid #e2e8f0', borderTop: '3.5px solid #0194f3', borderRadius: '50%', animation: 'spin 0.9s linear infinite' }} />
                <div style={{ fontSize: '14.5px', color: '#64748b', fontWeight: '600' }}>Đang tải thông tin hồ sơ...</div>
                <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
            </div>
        );
    }

    return (
        <div className="up-wrapper" style={{ maxWidth: '840px', margin: '0 auto', fontFamily: '"Outfit", "Inter", -apple-system, sans-serif', color: '#0f172a' }}>
            <style>{`
                .up-input {
                    width: 100%;
                    height: 44px;
                    padding: 0 14px;
                    border-radius: 12px;
                    border: 1.5px solid #e2e8f0;
                    background-color: #f8fafc;
                    color: #0f172a;
                    font-size: 14px;
                    font-weight: 500;
                    font-family: inherit;
                    outline: none;
                    box-sizing: border-box;
                    transition: all 0.2s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .up-input:hover:not(:disabled) {
                    border-color: #cbd5e1;
                    background-color: #ffffff;
                }
                .up-input:focus:not(:disabled) {
                    border-color: #0194f3;
                    background-color: #ffffff;
                    box-shadow: 0 0 0 4px rgba(1, 148, 243, 0.12);
                }
                .up-input:disabled {
                    background-color: #f1f5f9;
                    border-color: #e2e8f0;
                    color: #64748b;
                    cursor: not-allowed;
                }
                .up-tab-btn {
                    transition: all 0.2s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .up-tab-btn:hover {
                    color: #0f172a !important;
                }
                .up-avatar-upload:hover {
                    transform: scale(1.08);
                    background-color: #f0f9ff !important;
                }
                .up-submit-btn {
                    transition: all 0.2s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .up-submit-btn:hover:not(:disabled) {
                    transform: translateY(-1px);
                    box-shadow: 0 8px 20px rgba(1, 148, 243, 0.34) !important;
                    filter: brightness(1.03);
                }
                .up-submit-btn:active:not(:disabled) {
                    transform: translateY(0);
                }
                .up-eye-btn {
                    transition: background-color 0.15s ease, transform 0.15s ease;
                }
                .up-eye-btn:hover {
                    background-color: #e2e8f0 !important;
                }
                @media (max-width: 680px) {
                    .user-profile-header-card {
                        flex-direction: column !important;
                        text-align: center !important;
                        padding: 22px 18px !important;
                        gap: 14px !important;
                    }
                    .up-header-badges {
                        justify-content: center !important;
                    }
                    .up-header-meta {
                        justify-content: center !important;
                    }
                    .user-profile-form-grid {
                        grid-template-columns: 1fr !important;
                        gap: 14px !important;
                    }
                    .user-profile-body-card {
                        padding: 20px 18px !important;
                    }
                }
            `}</style>

            {/* Header Profile Hero Card */}
            <div className="user-profile-header-card" style={{
                background: 'linear-gradient(135deg, #0b1f3a 0%, #0369a1 58%, #0194f3 100%)',
                borderRadius: '20px',
                padding: '22px 28px',
                color: '#fff',
                boxShadow: '0 12px 28px -6px rgba(3, 105, 161, 0.28)',
                marginBottom: '18px',
                display: 'flex',
                alignItems: 'center',
                gap: '22px',
                position: 'relative',
                overflow: 'hidden',
                border: '1px solid rgba(255,255,255,0.12)'
            }}>
                {/* Background Decor Shapes */}
                <div style={{ position: 'absolute', width: '210px', height: '210px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(125,211,252,0.22) 0%, transparent 70%)', top: '-70px', right: '-30px', pointerEvents: 'none' }} />
                <div style={{ position: 'absolute', width: '130px', height: '130px', borderRadius: '50%', background: 'rgba(255,255,255,0.06)', bottom: '-40px', right: '110px', pointerEvents: 'none' }} />

                {/* Avatar Preview + Upload Trigger */}
                <div style={{ position: 'relative', flexShrink: 0, zIndex: 1 }}>
                    <div style={{
                        width: '84px',
                        height: '84px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, #ffffff 0%, #e0f2fe 100%)',
                        color: '#0284c7',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '30px',
                        fontWeight: '800',
                        boxShadow: '0 8px 22px rgba(0,0,0,0.22)',
                        border: '3px solid rgba(255,255,255,0.9)',
                        overflow: 'hidden'
                    }}>
                        {avatar ? (
                            <img
                                src={avatar.startsWith('data:') || avatar.startsWith('http') ? avatar : `http://localhost:5000${avatar}`}
                                alt="Avatar"
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                        ) : (
                            (fullName || 'U').charAt(0).toUpperCase()
                        )}
                    </div>
                    <label
                        className="up-avatar-upload"
                        style={{
                            position: 'absolute',
                            bottom: '-2px',
                            right: '-2px',
                            background: '#ffffff',
                            color: '#0284c7',
                            width: '30px',
                            height: '30px',
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            boxShadow: '0 3px 10px rgba(0,0,0,0.25)',
                            fontSize: '14px',
                            border: '2px solid #ffffff',
                            transition: 'transform 0.15s ease, background-color 0.15s ease'
                        }}
                        title="Tải lên ảnh đại diện mới (< 3MB)"
                    >
                        📷
                        <input
                            type="file"
                            accept="image/*"
                            onChange={handleAvatarChange}
                            style={{ display: 'none' }}
                        />
                    </label>
                </div>

                {/* Info Text */}
                <div style={{ flex: 1, zIndex: 1, minWidth: 0 }}>
                    <div className="up-header-badges" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <h2 style={{ margin: 0, fontSize: '22px', fontWeight: '800', letterSpacing: '-0.3px', lineHeight: '1.25' }}>
                            {fullName || 'Người dùng'}
                        </h2>
                        <span style={{
                            background: 'rgba(255, 255, 255, 0.18)',
                            border: '1px solid rgba(255, 255, 255, 0.25)',
                            color: '#ffffff',
                            padding: '3px 12px',
                            borderRadius: '999px',
                            fontSize: '12px',
                            fontWeight: '700',
                            backdropFilter: 'blur(6px)'
                        }}>
                            {profile?.role_name || 'Khách hàng'}
                        </span>
                    </div>
                    <div className="up-header-meta" style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', gap: '14px', fontSize: '13.5px', color: 'rgba(241, 245, 249, 0.92)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <span>✉️</span> {profile?.email}
                        </span>
                        {profile?.phone && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <span>📞</span> {profile.phone}
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {/* Navigation Tabs (Hồ sơ cá nhân & Đổi mật khẩu) */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '6px',
                background: '#eef2f7',
                padding: '5px',
                borderRadius: '14px',
                border: '1px solid #e2e8f0',
                marginBottom: '18px'
            }}>
                <button
                    type="button"
                    className="up-tab-btn"
                    onClick={() => { setActiveTab('profile'); setMessage({ type: '', text: '' }); }}
                    style={{
                        padding: '10px 18px',
                        borderRadius: '10px',
                        border: 'none',
                        background: activeTab === 'profile' ? '#ffffff' : 'transparent',
                        color: activeTab === 'profile' ? '#0194f3' : '#64748b',
                        fontWeight: '700',
                        fontSize: '14px',
                        cursor: 'pointer',
                        boxShadow: activeTab === 'profile' ? '0 2px 8px rgba(15, 23, 42, 0.08)' : 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px'
                    }}
                >
                    <span>👤</span> Hồ sơ cá nhân
                </button>
                <button
                    type="button"
                    className="up-tab-btn"
                    onClick={() => { setActiveTab('password'); setMessage({ type: '', text: '' }); }}
                    style={{
                        padding: '10px 18px',
                        borderRadius: '10px',
                        border: 'none',
                        background: activeTab === 'password' ? '#ffffff' : 'transparent',
                        color: activeTab === 'password' ? '#0194f3' : '#64748b',
                        fontWeight: '700',
                        fontSize: '14px',
                        cursor: 'pointer',
                        boxShadow: activeTab === 'password' ? '0 2px 8px rgba(15, 23, 42, 0.08)' : 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px'
                    }}
                >
                    <span>🔒</span> Đổi mật khẩu
                </button>
            </div>

            {/* Alert Notification Box */}
            {message.text && (
                <div style={{
                    padding: '12px 16px',
                    borderRadius: '12px',
                    marginBottom: '18px',
                    fontWeight: '600',
                    fontSize: '13.5px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    background: message.type === 'error' ? '#fef2f2' : '#ecfdf5',
                    color: message.type === 'error' ? '#b91c1c' : '#047857',
                    border: message.type === 'error' ? '1px solid #fecaca' : '1px solid #a7f3d0',
                    borderLeft: `4px solid ${message.type === 'error' ? '#dc2626' : '#10b981'}`
                }}>
                    <span style={{ fontSize: '16px' }}>{message.type === 'error' ? '⚠️' : '✅'}</span>
                    <span style={{ flex: 1 }}>{message.text}</span>
                    <button
                        type="button"
                        onClick={() => setMessage({ type: '', text: '' })}
                        style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '15px', color: 'inherit', padding: '2px 4px', opacity: 0.75 }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Content Container */}
            <div className="user-profile-body-card" style={{
                background: '#ffffff',
                padding: '26px 28px',
                borderRadius: '20px',
                boxShadow: '0 6px 24px rgba(15, 23, 42, 0.04)',
                border: '1px solid #e2e8f0'
            }}>
                {/* ================================= TAB 1: HỒ SƠ CÁ NHÂN ================================= */}
                {activeTab === 'profile' && (
                    <form onSubmit={handleSaveProfile}>
                        <div style={{ marginBottom: '20px', paddingBottom: '14px', borderBottom: '1px solid #f1f5f9' }}>
                            <h3 style={{ margin: '0 0 4px 0', fontSize: '17.5px', fontWeight: '800', color: '#0f172a' }}>
                                Thông tin tài khoản
                            </h3>
                            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
                                Cập nhật thông tin chi tiết hồ sơ cá nhân và thông tin liên hệ của bạn
                            </p>
                        </div>

                        <div className="user-profile-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px 20px', marginBottom: '18px' }}>
                            {/* Họ và tên */}
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                                    Họ và tên <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    type="text"
                                    className="up-input"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    placeholder="Ví dụ: Nguyễn Văn A"
                                    required
                                />
                            </div>

                            {/* Email (Chỉ đọc) */}
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                                    Email <span style={{ color: '#64748b', fontWeight: '500', fontSize: '12px' }}>(Chỉ đọc)</span>
                                </label>
                                <input
                                    type="email"
                                    className="up-input"
                                    value={profile?.email || ''}
                                    disabled
                                />
                            </div>

                            {/* Số điện thoại */}
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                                    Số điện thoại
                                </label>
                                <input
                                    type="tel"
                                    className="up-input"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    placeholder="Ví dụ: 0912345678 (10 số)"
                                />
                            </div>

                            {/* Giới tính */}
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                                    Giới tính
                                </label>
                                <select
                                    className="up-input"
                                    value={gender}
                                    onChange={(e) => setGender(e.target.value)}
                                    style={{ cursor: 'pointer' }}
                                >
                                    <option value="Male">Nam</option>
                                    <option value="Female">Nữ</option>
                                    <option value="Other">Khác</option>
                                </select>
                            </div>

                            {/* Ngày sinh */}
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                                    Ngày sinh
                                </label>
                                <input
                                    type="date"
                                    className="up-input"
                                    value={dateOfBirth}
                                    onChange={(e) => setDateOfBirth(e.target.value)}
                                />
                            </div>

                            {/* Ngày tham gia */}
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                                    Ngày tham gia hệ thống
                                </label>
                                <input
                                    type="text"
                                    className="up-input"
                                    value={profile?.created_at ? new Date(profile.created_at).toLocaleDateString('vi-VN') : 'Mới khởi tạo'}
                                    disabled
                                />
                            </div>
                        </div>

                        {/* Địa chỉ (Toàn hàng) */}
                        <div style={{ marginBottom: '24px' }}>
                            <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                                Địa chỉ
                            </label>
                            <input
                                type="text"
                                className="up-input"
                                value={address}
                                onChange={(e) => setAddress(e.target.value)}
                                placeholder="Ví dụ: Số 123 Đường Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh"
                            />
                        </div>

                        {/* Nút submit: Lưu hồ sơ cá nhân (Luồng 4) */}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '18px', borderTop: '1px dashed #e2e8f0' }}>
                            <button
                                type="submit"
                                className="up-submit-btn"
                                disabled={saving}
                                style={{
                                    padding: '11px 26px',
                                    background: 'linear-gradient(135deg, #0194f3 0%, #0284c7 100%)',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: '12px',
                                    fontSize: '14.5px',
                                    fontWeight: '700',
                                    cursor: saving ? 'not-allowed' : 'pointer',
                                    boxShadow: '0 4px 14px rgba(1, 148, 243, 0.26)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '8px'
                                }}
                            >
                                {saving ? '⏳ Đang lưu...' : '💾 Lưu hồ sơ cá nhân'}
                            </button>
                        </div>
                    </form>
                )}

                {/* ================================= TAB 2: ĐỔI MẬT KHẨU ================================= */}
                {activeTab === 'password' && (
                    <form onSubmit={handleChangePassword} style={{ maxWidth: '520px', margin: '0 auto' }}>
                        <div style={{ marginBottom: '22px', paddingBottom: '14px', borderBottom: '1px solid #f1f5f9', textAlign: 'center' }}>
                            <h3 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                                Thay đổi mật khẩu tài khoản
                            </h3>
                            <p style={{ margin: 0, fontSize: '13px', color: '#64748b', lineHeight: '1.5' }}>
                                Mật khẩu mới cần có độ dài tối thiểu từ 6 ký tự để đảm bảo tính an toàn
                            </p>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
                            {/* Mật khẩu hiện tại (Luồng 3.1) */}
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                                    Mật khẩu hiện tại <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <div style={{ position: 'relative' }}>
                                    <input
                                        type={showCurrentPassword ? 'text' : 'password'}
                                        className="up-input"
                                        value={currentPassword}
                                        onChange={(e) => setCurrentPassword(e.target.value)}
                                        placeholder="Nhập mật khẩu hiện tại"
                                        required
                                        style={{ paddingRight: '44px' }}
                                    />
                                    <button
                                        type="button"
                                        className="up-eye-btn"
                                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                                        style={{
                                            position: 'absolute',
                                            right: '6px',
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            border: 'none',
                                            background: 'transparent',
                                            width: '32px',
                                            height: '32px',
                                            borderRadius: '8px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            fontSize: '15px',
                                            color: '#64748b'
                                        }}
                                    >
                                        {showCurrentPassword ? '🙈' : '👁️'}
                                    </button>
                                </div>
                            </div>

                            {/* Mật khẩu mới (Luồng 3.1) */}
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                                    Mật khẩu mới <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <div style={{ position: 'relative' }}>
                                    <input
                                        type={showNewPassword ? 'text' : 'password'}
                                        className="up-input"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        placeholder="Tối thiểu 6 ký tự"
                                        required
                                        style={{ paddingRight: '44px' }}
                                    />
                                    <button
                                        type="button"
                                        className="up-eye-btn"
                                        onClick={() => setShowNewPassword(!showNewPassword)}
                                        style={{
                                            position: 'absolute',
                                            right: '6px',
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            border: 'none',
                                            background: 'transparent',
                                            width: '32px',
                                            height: '32px',
                                            borderRadius: '8px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            fontSize: '15px',
                                            color: '#64748b'
                                        }}
                                    >
                                        {showNewPassword ? '🙈' : '👁️'}
                                    </button>
                                </div>
                            </div>

                            {/* Nhập lại mật khẩu mới (Luồng 3.1) */}
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                                    Nhập lại mật khẩu mới <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <div style={{ position: 'relative' }}>
                                    <input
                                        type={showConfirmPassword ? 'text' : 'password'}
                                        className="up-input"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        placeholder="Nhập lại mật khẩu mới"
                                        required
                                        style={{ paddingRight: '44px' }}
                                    />
                                    <button
                                        type="button"
                                        className="up-eye-btn"
                                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                        style={{
                                            position: 'absolute',
                                            right: '6px',
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            border: 'none',
                                            background: 'transparent',
                                            width: '32px',
                                            height: '32px',
                                            borderRadius: '8px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            fontSize: '15px',
                                            color: '#64748b'
                                        }}
                                    >
                                        {showConfirmPassword ? '🙈' : '👁️'}
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Nút submit: Xác nhận đổi mật khẩu (Luồng 3.2) */}
                        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '18px', borderTop: '1px dashed #e2e8f0' }}>
                            <button
                                type="submit"
                                className="up-submit-btn"
                                disabled={saving}
                                style={{
                                    width: '100%',
                                    padding: '12px 26px',
                                    background: 'linear-gradient(135deg, #0194f3 0%, #0284c7 100%)',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: '12px',
                                    fontSize: '14.5px',
                                    fontWeight: '700',
                                    cursor: saving ? 'not-allowed' : 'pointer',
                                    boxShadow: '0 4px 14px rgba(1, 148, 243, 0.26)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '8px'
                                }}
                            >
                                {saving ? '⏳ Đang xử lý...' : '🔑 Xác nhận đổi mật khẩu'}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};

export default UserProfile;
