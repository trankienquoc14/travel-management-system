import React, { useEffect, useState } from 'react';
import axios from 'axios';
import '../styles/partner.css'; // Tái sử dụng CSS chung của Partner/Service Management

const HREmployeeManagement = () => {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  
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

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const res = await axios.get('http://localhost:5000/api/hr/employees', {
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
      const res = await axios.delete(`http://localhost:5000/api/hr/employees/${id}`, {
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
      const res = await axios.put(`http://localhost:5000/api/hr/employees/${emp.user_id}/reset-face`, {}, {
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

    if (!formData.full_name.trim()) return alert('Vui lòng nhập họ tên.');
    if (!formData.email.trim()) return alert('Vui lòng nhập email.');
    if (!editData && !formData.password.trim()) return alert('Vui lòng nhập mật khẩu cho tài khoản mới.');

    setIsSubmitting(true);
    try {
      const token = localStorage.getItem('token');
      if (editData) {
        // Cập nhật
        const res = await axios.put(
          `http://localhost:5000/api/hr/employees/${editData.user_id}`,
          formData,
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
          'http://localhost:5000/api/hr/employees',
          formData,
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

  // Lọc tìm kiếm
  const filteredEmployees = employees.filter(emp => 
    emp.full_name.toLowerCase().includes(search.toLowerCase()) ||
    emp.email.toLowerCase().includes(search.toLowerCase()) ||
    (emp.phone && emp.phone.includes(search))
  );

  if (loading && employees.length === 0) {
    return <div style={{ padding: 20 }}>Đang tải danh sách nhân sự...</div>;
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
                required 
                disabled={!!editData} // Không cho đổi email của user đã có để tránh lỗi
              />
            </div>

            <div className="form-group">
              <label>Mật khẩu {editData ? '(Bỏ trống nếu giữ nguyên)' : '*'}</label>
              <input 
                type="password" 
                name="password" 
                value={formData.password} 
                onChange={handleChange} 
                placeholder={editData ? '••••••' : 'Nhập mật khẩu'} 
                required={!editData}
              />
            </div>

            <div className="form-group">
              <label>Số điện thoại</label>
              <input 
                type="text" 
                name="phone" 
                value={formData.phone} 
                onChange={handleChange} 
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
              <label>Ngày sinh</label>
              <input 
                type="date" 
                name="date_of_birth" 
                value={formData.date_of_birth} 
                onChange={handleChange} 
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
      {/* Header Section (Đồng bộ ERP) */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '16px',
        marginBottom: '16px',
        background: '#ffffff',
        padding: '20px 24px',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
      }}>
        <div>
          <h2 style={{ fontSize: '21px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
            Quản Lý Hồ Sơ Nhân Viên
          </h2>
          <p style={{ fontSize: '13px', color: '#64748b', margin: '5px 0 0 0' }}>
            Quản lý thông tin hồ sơ, trạng thái tài khoản và đặt lại FaceID của toàn bộ nhân sự nội bộ.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={fetchEmployees}
            style={{
              padding: '9px 14px',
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
            Tải lại
          </button>
          <button
            onClick={handleAddNew}
            style={{
              padding: '9px 18px',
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
            + Thêm Nhân viên
          </button>
        </div>
      </div>

      {/* Note + Search Bar Card */}
      <div style={{
        background: '#ffffff',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        padding: '16px 20px',
        marginBottom: '16px',
        boxShadow: '0 1px 4px rgba(15, 23, 42, 0.03)'
      }}>
        <div style={{
          backgroundColor: '#eff6ff',
          border: '1px solid #bfdbfe',
          borderRadius: '8px',
          padding: '9px 12px',
          marginBottom: '14px',
          fontSize: '12.5px',
          color: '#1e40af'
        }}>
          <strong>Lưu ý phân quyền:</strong> Trang này quản lý hồ sơ & đặt lại FaceID nhân sự. Việc thay đổi <strong>Vai trò hệ thống</strong> được thực hiện bởi <strong>Admin</strong> tại mục <em>Quản lý Người dùng</em>.
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <input 
            type="text" 
            placeholder="Tìm theo tên, email, số điện thoại..." 
            value={search} 
            onChange={(e) => setSearch(e.target.value)} 
            style={{
              padding: '9px 14px',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              width: '340px',
              maxWidth: '100%',
              fontSize: '13.5px',
              outline: 'none'
            }}
          />
          <span style={{ fontSize: '13px', color: '#64748b', fontWeight: '600', whiteSpace: 'nowrap' }}>
            Tổng cộng: <strong style={{ color: '#0f172a' }}>{filteredEmployees.length}</strong> nhân sự
          </span>
        </div>
      </div>

      {/* Table Card (6 cột gọn gàng, không cần kéo ngang) */}
      <div style={{
        background: '#ffffff',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
        overflow: 'hidden'
      }}>
        <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'auto' }}>
          <thead>
            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
              <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', fontWeight: '700', color: '#475569', textTransform: 'uppercase' }}>Nhân viên</th>
              <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: '12px', fontWeight: '700', color: '#475569', textTransform: 'uppercase' }}>Liên hệ & Cá nhân</th>
              <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: '12px', fontWeight: '700', color: '#475569', textTransform: 'uppercase' }}>Vai trò</th>
              <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: '12px', fontWeight: '700', color: '#475569', textTransform: 'uppercase' }}>FaceID</th>
              <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: '12px', fontWeight: '700', color: '#475569', textTransform: 'uppercase' }}>Trạng thái</th>
              <th style={{ padding: '12px 16px', textAlign: 'right', fontSize: '12px', fontWeight: '700', color: '#475569', textTransform: 'uppercase' }}>Hành động</th>
            </tr>
          </thead>
          <tbody>
            {filteredEmployees.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '28px', color: '#64748b' }}>
                  Không tìm thấy nhân viên nào phù hợp.
                </td>
              </tr>
            ) : (
              filteredEmployees.map(emp => {
                const roleBadge = getRoleBadgeStyle(emp.role_id);
                const genderLabel = emp.gender === 'Male' ? 'Nam' : emp.gender === 'Female' ? 'Nữ' : 'Khác';
                const dobLabel = emp.date_of_birth ? new Date(emp.date_of_birth).toLocaleDateString('vi-VN') : '—';
                return (
                <tr key={emp.user_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '600' }}>#{emp.user_id}</span>
                      <span style={{ fontWeight: '700', color: '#0f172a', fontSize: '13.5px' }}>{emp.full_name}</span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px', wordBreak: 'break-word' }}>
                      {emp.email}
                    </div>
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ fontSize: '13px', fontWeight: '600', color: '#1e293b' }}>{emp.phone || '—'}</div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>{genderLabel} • {dobLabel}</div>
                  </td>
                  <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                    <span 
                      style={{ 
                        padding: '4px 10px', 
                        background: roleBadge.bg,
                        color: roleBadge.color,
                        border: `1px solid ${roleBadge.border}`,
                        borderRadius: '999px', 
                        fontSize: '12px',
                        fontWeight: '600',
                        display: 'inline-block',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {getRoleName(emp.role_id)}
                    </span>
                  </td>
                  <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                    {emp.has_face_id ? (
                      <span style={{
                        padding: '4px 9px',
                        background: '#f0fdf4',
                        color: '#15803d',
                        border: '1px solid #bbf7d0',
                        borderRadius: '999px',
                        fontSize: '11.5px',
                        fontWeight: '600',
                        whiteSpace: 'nowrap'
                      }}>
                        Đã đăng ký
                      </span>
                    ) : (
                      <span style={{
                        padding: '4px 9px',
                        background: '#f8fafc',
                        color: '#64748b',
                        border: '1px solid #e2e8f0',
                        borderRadius: '999px',
                        fontSize: '11.5px',
                        fontWeight: '500',
                        whiteSpace: 'nowrap'
                      }}>
                        Chưa ĐK
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                    <span className={`status-badge ${getStatusBadgeClass(emp.status)}`} style={{ whiteSpace: 'nowrap' }}>
                      {getStatusText(emp.status)}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px', flexWrap: 'nowrap' }}>
                      {emp.has_face_id ? (
                        <button
                          onClick={() => handleResetFaceId(emp)}
                          title="Reset dữ liệu FaceID để nhân viên đăng ký lại"
                          style={{
                            background: '#eff6ff',
                            color: '#1d4ed8',
                            border: '1px solid #bfdbfe',
                            borderRadius: '8px',
                            padding: '5px 9px',
                            fontSize: '11.5px',
                            fontWeight: '600',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          Reset FaceID
                        </button>
                      ) : null}
                      <button
                        className="btn-action edit"
                        onClick={() => handleEdit(emp)}
                        title="Chỉnh sửa"
                        style={{ padding: '5px 8px', borderRadius: '8px', flexShrink: 0 }}
                      >
                        ✏️
                      </button>
                      <button
                        className="btn-action delete"
                        onClick={() => handleDelete(emp.user_id)}
                        title="Xóa tài khoản"
                        style={{ padding: '5px 8px', borderRadius: '8px', flexShrink: 0 }}
                      >
                        🗑️
                      </button>
                    </div>
                  </td>
                </tr>
              );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default HREmployeeManagement;
