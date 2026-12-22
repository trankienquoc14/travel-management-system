import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Search, RefreshCw, Plus, Edit2, Trash2, RotateCcw, Users, LayoutGrid, List } from 'lucide-react';
import '../styles/partner.css'; // Tái sử dụng CSS Form chung của Partner/Service Management
import { useRealtime } from '../services/realtimeService';
import { getBaseApiUrl } from '../utils/imageUrl';

const HREmployeeManagement = () => {
  const API_BASE = getBaseApiUrl();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState('All');
  const [viewMode, setViewMode] = useState('table');
  
  // Trạng thái Form
  const [showForm, setShowForm] = useState(false);
  const [editData, setEditData] = useState(null);
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    password: '',
    phone: '',
    role_id: 4, // Mặc định Nhân viên văn phòng
    gender: 'Male',
    date_of_birth: '',
    status: 'Active'
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchEmployees();
  }, []);

  useRealtime('realtime:dashboard', () => {
    fetchEmployees();
  });

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE}/api/hr/employees`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        setEmployees(res.data.data);
      }
    } catch (error) {
      console.error('Lỗi tải danh sách nhân viên:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (emp) => {
    setEditData(emp);
    setFormData({
      full_name: emp.full_name || '',
      email: emp.email || '',
      password: '', // Để trống nếu không muốn đổi mật khẩu
      phone: emp.phone || '',
      role_id: emp.role_id || 4,
      gender: emp.gender || 'Male',
      date_of_birth: emp.date_of_birth ? emp.date_of_birth.slice(0, 10) : '',
      status: emp.status || 'Active'
    });
    setShowForm(true);
  };

  const handleAddNew = () => {
    setEditData(null);
    setFormData({
      full_name: '',
      email: '',
      password: '',
      phone: '',
      role_id: 4,
      gender: 'Male',
      date_of_birth: '',
      status: 'Active'
    });
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa nhân viên này? Hành động này không thể hoàn tác.')) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const res = await axios.delete(`${API_BASE}/api/hr/employees/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        alert('Xóa nhân viên thành công!');
        fetchEmployees();
      }
    } catch (error) {
      alert(error.response?.data?.message || 'Không thể xóa nhân viên này.');
    }
  };

  const handleResetFaceId = async (emp) => {
    if (!window.confirm(`Bạn có chắc muốn reset dữ liệu FaceID của "${emp.full_name}"? Nhân viên sẽ cần đăng ký lại khuôn mặt mới.`)) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const res = await axios.put(`${API_BASE}/api/hr/employees/${emp.user_id}/reset-face`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        alert(res.data.message || 'Đã reset FaceID thành công!');
        fetchEmployees();
      }
    } catch (error) {
      alert(error.response?.data?.message || 'Không thể reset FaceID cho nhân viên này.');
    }
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const cleanName = formData.full_name.trim();
    const cleanEmail = formData.email.trim().toLowerCase();
    const cleanPhone = (formData.phone || '').trim();

    if (!cleanName || cleanName.length < 2) {
      return alert('Họ và tên phải có ít nhất 2 ký tự.');
    }
    if (/^\d+$/.test(cleanName)) {
      return alert('Họ và tên không hợp lệ (không thể chỉ chứa chữ số).');
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return alert('Vui lòng nhập email đúng định dạng (ví dụ: ten@gmail.com).');
    }
    if (!editData && (!formData.password || formData.password.length < 6)) {
      return alert('Mật khẩu cho tài khoản mới phải có ít nhất 6 ký tự.');
    }
    if (editData && formData.password && formData.password.length < 6) {
      return alert('Mật khẩu mới phải có ít nhất 6 ký tự.');
    }
    if (!editData && !cleanPhone) {
      return alert('Vui lòng nhập số điện thoại nhân viên.');
    }
    if (cleanPhone && !/^0(3|5|7|8|9)\d{8}$/.test(cleanPhone)) {
      return alert('Số điện thoại phải gồm 10 chữ số hợp lệ tại Việt Nam (bắt đầu bằng 03, 05, 07, 08 hoặc 09).');
    }
    if (formData.date_of_birth) {
      const dob = new Date(formData.date_of_birth);
      const today = new Date();
      if (isNaN(dob.getTime()) || dob > today) {
        return alert('Ngày sinh không hợp lệ hoặc lớn hơn ngày hiện tại.');
      }
      let age = today.getFullYear() - dob.getFullYear();
      const m = today.getMonth() - dob.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
        age--;
      }
      if (age < 18) {
        return alert('Nhân viên phải đủ 18 tuổi trở lên.');
      }
    }

    const submitPayload = {
      ...formData,
      full_name: cleanName,
      email: cleanEmail,
      phone: cleanPhone
    };

    setIsSubmitting(true);
    try {
      const token = localStorage.getItem('token');
      if (editData) {
        // Cập nhật
        const res = await axios.put(
          `${API_BASE}/api/hr/employees/${editData.user_id}`,
          submitPayload,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (res.data.success) {
          alert('Cập nhật nhân viên thành công!');
          setShowForm(false);
          fetchEmployees();
        }
      } else {
        // Thêm mới
        const res = await axios.post(
          `${API_BASE}/api/hr/employees`,
          submitPayload,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (res.data.success) {
          alert('Thêm nhân viên thành công!');
          setShowForm(false);
          fetchEmployees();
        }
      }
    } catch (error) {
      alert(error.response?.data?.message || 'Có lỗi xảy ra.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getRoleName = (roleId) => {
    switch (Number(roleId)) {
      case 1: return 'Quản trị viên';
      case 2: return 'Quản lý nhân sự';
      case 3: return 'Quản lý Tour';
      case 4: return 'Nhân viên văn phòng';
      case 5: return 'Hướng dẫn viên';
      case 7: return 'Đối tác';
      case 8: return 'Tài xế';
      default: return 'Khác';
    }
  };

  const getRoleBadgeStyle = (roleId) => {
    switch (Number(roleId)) {
      case 1: return { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' };
      case 2: return { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' };
      case 3: return { bg: '#eef2ff', color: '#4338ca', border: '#c7d2fe' };
      case 4: return { bg: '#f8fafc', color: '#334155', border: '#cbd5e1' };
      case 5: return { bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' };
      case 8: return { bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
      default: return { bg: '#f1f5f9', color: '#475569', border: '#e2e8f0' };
    }
  };

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Active': return 'success';
      case 'Inactive': return 'warning';
      case 'Blocked': return 'danger';
      default: return 'secondary';
    }
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'Active': return 'Đang hoạt động';
      case 'Inactive': return 'Tạm ngưng';
      case 'Blocked': return 'Đã khóa';
      default: return status;
    }
  };

  // Lọc tìm kiếm & phân loại vai trò
  const matchRoleFilter = (emp, filterKey) => {
    const r = Number(emp.role_id);
    if (filterKey === 'All') return true;
    if (filterKey === 'office') return r === 4;
    if (filterKey === 'guide') return r === 5;
    if (filterKey === 'driver') return r === 8;
    if (filterKey === 'manager') return r === 1 || r === 2 || r === 3;
    return true;
  };

  const filteredEmployees = employees.filter(emp => {
    const q = search.toLowerCase();
    const matchText =
      emp.full_name.toLowerCase().includes(q) ||
      emp.email.toLowerCase().includes(q) ||
      (emp.phone && emp.phone.includes(search));
    return matchText && matchRoleFilter(emp, selectedRole);
  });

  const activeCount = employees.filter(e => e.status === 'Active').length;
  const faceIdCount = employees.filter(e => Boolean(e.has_face_id)).length;
  const roleFilters = [
    { key: 'All', label: 'Tất cả', count: employees.length },
    { key: 'office', label: 'Văn phòng', count: employees.filter(e => matchRoleFilter(e, 'office')).length },
    { key: 'guide', label: 'HDV', count: employees.filter(e => matchRoleFilter(e, 'guide')).length },
    { key: 'driver', label: 'Tài xế', count: employees.filter(e => matchRoleFilter(e, 'driver')).length },
    { key: 'manager', label: 'Quản lý', count: employees.filter(e => matchRoleFilter(e, 'manager')).length }
  ];

  if (loading && employees.length === 0) {
    return (
      <div style={{ padding: '48px 24px', textAlign: 'center', color: '#64748b', fontSize: '15px' }}>
        ⏳ Đang tải danh sách nhân sự...
      </div>
    );
  }

  if (showForm) {
    return (
      <div className="form-page-container">
        <div className="form-page-header">
          <button className="btn-back" type="button" onClick={() => setShowForm(false)}>
            ⬅ Quay lại danh sách
          </button>
          <h2>{editData ? `Cập nhật nhân viên: ${editData.full_name}` : 'Thêm Nhân viên mới'}</h2>
        </div>

        <form className="full-page-form" onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label>Họ và Tên *</label>
              <input 
                type="text" 
                name="full_name" 
                value={formData.full_name} 
                onChange={handleChange}
                minLength={2}
                maxLength={100}
                placeholder="Nhập họ và tên đầy đủ"
                required 
              />
            </div>

            <div className="form-group">
              <label>Email (Tài khoản) *</label>
              <input 
                type="email" 
                name="email" 
                value={formData.email} 
                onChange={handleChange} 
                placeholder="example@gmail.com"
                required 
                disabled={!!editData} // Không cho đổi email của user đã có để tránh lỗi
              />
            </div>

            <div className="form-group">
              <label>Mật khẩu {editData ? '(Bỏ trống nếu giữ nguyên)' : '* (Tối thiểu 6 ký tự)'}</label>
              <input 
                type="password" 
                name="password" 
                value={formData.password} 
                onChange={handleChange} 
                minLength={6}
                placeholder={editData ? '••••••' : 'Tối thiểu 6 ký tự'} 
                required={!editData}
              />
            </div>

            <div className="form-group">
              <label>Số điện thoại {editData ? '' : '*'}</label>
              <input 
                type="tel" 
                name="phone" 
                value={formData.phone} 
                onChange={handleChange}
                maxLength={10}
                pattern="0[35789][0-9]{8}"
                placeholder="VD: 0912345678"
                required={!editData}
              />
            </div>

            <div className="form-group">
              <label>Giới tính</label>
              <select name="gender" value={formData.gender} onChange={handleChange}>
                <option value="Male">Nam</option>
                <option value="Female">Nữ</option>
                <option value="Other">Khác</option>
              </select>
            </div>

            <div className="form-group">
              <label>Ngày sinh (Đủ 18 tuổi)</label>
              <input 
                type="date" 
                name="date_of_birth" 
                value={formData.date_of_birth} 
                onChange={handleChange}
                max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().split('T')[0]}
              />
            </div>

            <div className="form-group">
              <label>Trạng thái tài khoản *</label>
              <select name="status" value={formData.status} onChange={handleChange} required>
                <option value="Active">Hoạt động</option>
                <option value="Inactive">Tạm ngưng</option>
                <option value="Blocked">Khóa tài khoản</option>
              </select>
            </div>
          </div>

          <div className="form-actions">
            <button type="button" className="btn-cancel-lg" onClick={() => setShowForm(false)}>
              Hủy bỏ
            </button>
            <button type="submit" className="btn-save-lg" disabled={isSubmitting}>
              {isSubmitting ? 'Đang xử lý...' : editData ? 'Lưu thay đổi' : 'Tạo nhân viên'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div style={{ padding: '24px', background: '#f8fafc', minHeight: '100%' }}>
      {/* Header Section (Đồng bộ PartnerManagement) */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '16px',
        marginBottom: '20px',
        background: '#ffffff',
        padding: '20px 24px',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
      }}>
        <div>
          <h2 style={{ fontSize: '22px', fontWeight: '800', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Users size={22} style={{ color: '#0284c7' }} />
            Quản Lý Hồ Sơ Nhân Viên
          </h2>
          <p style={{ fontSize: '13px', color: '#64748b', margin: '6px 0 0 0' }}>
            Quản lý hồ sơ nhân sự nội bộ, trạng thái tài khoản và đặt lại FaceID chấm công.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={fetchEmployees}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#334155',
              fontSize: '13px',
              fontWeight: '600',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <RefreshCw size={15} />
            Tải lại
          </button>
          <button
            onClick={handleAddNew}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '10px 18px',
              borderRadius: '8px',
              border: 'none',
              background: 'linear-gradient(135deg, #0194f3 0%, #0284c7 100%)',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 12px rgba(1, 148, 243, 0.25)'
            }}
          >
            <Plus size={16} />
            Thêm Nhân Viên Mới
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '14px',
        marginBottom: '20px'
      }}>
        <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #0194f3' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Tổng nhân sự</div>
          <div style={{ fontSize: '24px', fontWeight: '800', color: '#0f172a', marginTop: '6px' }}>{employees.length}</div>
        </div>
        <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #10b981' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Đang hoạt động</div>
          <div style={{ fontSize: '24px', fontWeight: '800', color: '#059669', marginTop: '6px' }}>{activeCount}</div>
        </div>
        <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #0284c7' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Đã đăng ký FaceID</div>
          <div style={{ fontSize: '24px', fontWeight: '800', color: '#0284c7', marginTop: '6px' }}>{faceIdCount}</div>
        </div>
        <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #8b5cf6' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Kết quả đang lọc</div>
          <div style={{ fontSize: '24px', fontWeight: '800', color: '#6d28d9', marginTop: '6px' }}>{filteredEmployees.length}</div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '14px',
        flexWrap: 'wrap',
        background: '#ffffff',
        padding: '14px 18px',
        borderRadius: '12px',
        border: '1px solid #e2e8f0',
        marginBottom: '20px'
      }}>
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '360px' }}>
          <Search size={17} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            placeholder="Tìm kiếm tên nhân viên, email, SĐT..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px 9px 38px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              fontSize: '13px',
              color: '#0f172a',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          {roleFilters.map(f => {
            const isActive = selectedRole === f.key;
            return (
              <button
                key={f.key}
                onClick={() => setSelectedRole(f.key)}
                style={{
                  padding: '7px 13px',
                  borderRadius: '999px',
                  border: isActive ? '1px solid #0284c7' : '1px solid #e2e8f0',
                  background: isActive ? '#0284c7' : '#f8fafc',
                  color: isActive ? '#ffffff' : '#475569',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                {f.label} ({f.count})
              </button>
            );
          })}

          <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: '3px', borderRadius: '9px', gap: '3px', border: '1px solid #e2e8f0', marginLeft: '4px' }}>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Hiển thị dạng thẻ"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 10px',
                borderRadius: '7px',
                border: 'none',
                background: viewMode === 'grid' ? '#ffffff' : 'transparent',
                color: viewMode === 'grid' ? '#0284c7' : '#64748b',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                boxShadow: viewMode === 'grid' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
              }}
            >
              <LayoutGrid size={15} />
              Dạng thẻ
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="Hiển thị dạng bảng"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 10px',
                borderRadius: '7px',
                border: 'none',
                background: viewMode === 'table' ? '#ffffff' : 'transparent',
                color: viewMode === 'table' ? '#0284c7' : '#64748b',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                boxShadow: viewMode === 'table' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
              }}
            >
              <List size={15} />
              Dạng bảng
            </button>
          </div>
        </div>
      </div>

      {/* Employees Table or Grid */}
      {filteredEmployees.length === 0 ? (
        <div style={{
          background: '#ffffff',
          borderRadius: '14px',
          border: '1px dashed #cbd5e1',
          padding: '48px 24px',
          textAlign: 'center',
          color: '#64748b'
        }}>
          <Users size={36} style={{ color: '#94a3b8', marginBottom: '10px' }} />
          <h3 style={{ margin: '0 0 6px 0', fontSize: '16px', color: '#334155' }}>Không tìm thấy nhân viên</h3>
          <p style={{ margin: 0, fontSize: '13px' }}>Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc vai trò.</p>
        </div>
      ) : viewMode === 'table' ? (
        <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', color: '#475569', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Mã</th>
                <th style={{ padding: '12px 14px', fontWeight: '700' }}>Nhân viên & Email</th>
                <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Vai trò</th>
                <th style={{ padding: '12px 14px', fontWeight: '700' }}>Liên hệ</th>
                <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Trạng thái</th>
                <th style={{ padding: '12px 14px', fontWeight: '700', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.map(emp => {
                const roleBadge = getRoleBadgeStyle(emp.role_id);
                const isActive = emp.status === 'Active';
                const genderLabel = emp.gender === 'Male' ? 'Nam' : emp.gender === 'Female' ? 'Nữ' : 'Khác';
                const dobLabel = emp.date_of_birth ? new Date(emp.date_of_birth).toLocaleDateString('vi-VN') : '—';
                return (
                  <tr
                    key={emp.user_id}
                    onClick={() => handleEdit(emp)}
                    style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
                  >
                    <td style={{ padding: '12px 14px', fontWeight: '700', color: '#0284c7', whiteSpace: 'nowrap' }}>
                      #{emp.user_id}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: '700', color: '#0f172a' }}>{emp.full_name}</div>
                      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px', wordBreak: 'break-word' }}>
                        {emp.email}
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '4px 10px',
                        borderRadius: '999px',
                        background: roleBadge.bg,
                        color: roleBadge.color,
                        fontSize: '12px',
                        fontWeight: '700'
                      }}>
                        {getRoleName(emp.role_id)}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: '600', color: '#1e293b' }}>{emp.phone || 'Chưa cập nhật'}</div>
                      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>{genderLabel} • {dobLabel}</div>
                    </td>
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <span style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '11px',
                        fontWeight: '700',
                        background: isActive ? '#dcfce7' : '#fee2e2',
                        color: isActive ? '#15803d' : '#b91c1c'
                      }}>
                        {isActive ? '● Hoạt động' : `● ${getStatusText(emp.status)}`}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                        {emp.has_face_id ? (
                          <button
                            onClick={(e) => { e.stopPropagation(); handleResetFaceId(emp); }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '5px 10px',
                              borderRadius: '6px',
                              border: '1px solid #bfdbfe',
                              background: '#eff6ff',
                              color: '#1d4ed8',
                              fontSize: '12px',
                              fontWeight: '600',
                              cursor: 'pointer'
                            }}
                            title="Reset dữ liệu FaceID để nhân viên đăng ký lại"
                          >
                            <RotateCcw size={13} />
                            Reset FaceID
                          </button>
                        ) : null}
                        <button
                          onClick={(e) => { e.stopPropagation(); handleEdit(emp); }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '5px 10px',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            background: '#ffffff',
                            color: '#334155',
                            fontSize: '12px',
                            fontWeight: '600',
                            cursor: 'pointer'
                          }}
                          title="Chỉnh sửa"
                        >
                          <Edit2 size={13} />
                          Sửa
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDelete(emp.user_id); }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '5px 10px',
                            borderRadius: '6px',
                            border: 'none',
                            background: '#fee2e2',
                            color: '#dc2626',
                            fontSize: '12px',
                            fontWeight: '600',
                            cursor: 'pointer'
                          }}
                          title="Xóa tài khoản"
                        >
                          <Trash2 size={13} />
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
          gap: '16px'
        }}>
          {filteredEmployees.map(emp => {
            const roleBadge = getRoleBadgeStyle(emp.role_id);
            const isActive = emp.status === 'Active';
            return (
              <div
                key={emp.user_id}
                onClick={() => handleEdit(emp)}
                style={{
                  background: '#ffffff',
                  borderRadius: '14px',
                  border: '1px solid #e2e8f0',
                  padding: '18px',
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: '700', color: '#0284c7' }}>#{emp.user_id}</div>
                    <div style={{ fontSize: '15px', fontWeight: '700', color: '#0f172a', marginTop: '2px' }}>{emp.full_name}</div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>{emp.email}</div>
                  </div>
                  <span style={{
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: roleBadge.bg,
                    color: roleBadge.color,
                    fontSize: '11.5px',
                    fontWeight: '700',
                    whiteSpace: 'nowrap'
                  }}>
                    {getRoleName(emp.role_id)}
                  </span>
                </div>
                <div style={{ fontSize: '12.5px', color: '#475569' }}>
                  SĐT: <strong style={{ color: '#0f172a' }}>{emp.phone || 'Chưa cập nhật'}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: '10px', marginTop: 'auto', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{
                    padding: '4px 10px',
                    borderRadius: '999px',
                    fontSize: '11px',
                    fontWeight: '700',
                    background: isActive ? '#dcfce7' : '#fee2e2',
                    color: isActive ? '#15803d' : '#b91c1c'
                  }}>
                    {isActive ? '● Hoạt động' : `● ${getStatusText(emp.status)}`}
                  </span>
                  <div style={{ display: 'inline-flex', gap: '6px' }}>
                    {emp.has_face_id ? (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleResetFaceId(emp); }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 9px', borderRadius: '6px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', fontSize: '11.5px', fontWeight: '600', cursor: 'pointer' }}
                      >
                        <RotateCcw size={12} />
                        Reset FaceID
                      </button>
                    ) : null}
                    <button
                      onClick={(e) => { e.stopPropagation(); handleEdit(emp); }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontSize: '11.5px', fontWeight: '600', cursor: 'pointer' }}
                    >
                      <Edit2 size={12} />
                      Sửa
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDelete(emp.user_id); }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 9px', borderRadius: '6px', border: 'none', background: '#fee2e2', color: '#dc2626', fontSize: '11.5px', fontWeight: '600', cursor: 'pointer' }}
                    >
                      <Trash2 size={12} />
                      Xóa
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default HREmployeeManagement;
