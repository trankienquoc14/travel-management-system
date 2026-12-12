import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { LayoutGrid, List } from 'lucide-react';
import { useRealtime } from '../services/realtimeService';

const GATEWAY_URL = 'http://localhost:5000';

const VehicleFleetManagement = () => {
  const [vehicles, setVehicles] = useState([]);
  const [vehicleServices, setVehicleServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showMaintModal, setShowMaintModal] = useState(false);
  const [editVehicle, setEditVehicle] = useState(null);
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [alertMsg, setAlertMsg] = useState({ type: '', text: '' });

  // Filter & Search States
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'

  // Form state
  const [formData, setFormData] = useState({
    vehicle_name: '',
    base_cost: 0,
    selling_price: 0,
    price: 0,
    service_id: '',
    vehicle_code: '',
    license_plate: '',
    seat_capacity: 7,
    vehicle_type: 'Xe 7 chỗ',
    brand_model: '',
    image_url: '',
    color: 'Trắng',
    status: 'AVAILABLE',
    notes: ''
  });

  const [maintData, setMaintData] = useState({
    start_date: '',
    end_date: '',
    reason: ''
  });
  const [vehicleHistory, setVehicleHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const fetchHistory = async (vid) => {
    setLoadingHistory(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${GATEWAY_URL}/api/tours/fleet/staff/vehicles/${vid}/history`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data && res.data.success) {
        setVehicleHistory(res.data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingHistory(false);
    }
  };


  const getImageUrl = (url) => {
    if (!url) return null;
    if (url.startsWith('http')) return url;
    if (url.startsWith('blob:')) return url;
    if (url.startsWith('/')) return `${GATEWAY_URL}${url}`;
    return url;
  };

  useEffect(() => {
    fetchVehicles();
  }, []);

  useRealtime(['realtime:fleet', 'realtime:tour'], () => {
    fetchVehicles(true);
  });

  const fetchVehicles = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };
      const [resVehicles, resServices] = await Promise.all([
        axios.get(`${GATEWAY_URL}/api/tours/fleet/vehicles`, { headers }),
        axios.get(`${GATEWAY_URL}/api/services`, { headers }).catch(() => ({ data: { data: [] } }))
      ]);
      if (resVehicles.data && resVehicles.data.success) {
        setVehicles(resVehicles.data.data || []);
      }
      if (resServices.data && resServices.data.data) {
        const internalRoadServices = resServices.data.data
          .filter(s => s.vehicle_service_id != null && s.service_type === 'Xe vận chuyển' && !s.partner_id)
          .sort((a, b) => Number(a.capacity || 0) - Number(b.capacity || 0));
        setVehicleServices(internalRoadServices);
      }
    } catch (err) {
      console.error("Lỗi khi tải danh sách đội xe:", err);
      setAlertMsg({ type: 'error', text: 'Không thể tải dữ liệu đội xe.' });
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = (veh = null) => {
    if (veh) {
      setEditVehicle(veh);
      setFormData({
        vehicle_name: veh.vehicle_name || veh.brand_model || '',
        base_cost: veh.base_cost !== undefined && veh.base_cost !== null ? veh.base_cost : 0,
        selling_price: veh.selling_price !== undefined && veh.selling_price !== null ? veh.selling_price : (veh.price || 0),
        price: veh.selling_price !== undefined && veh.selling_price !== null ? veh.selling_price : (veh.price || 0),
        service_id: veh.service_id || '',
        vehicle_code: veh.vehicle_code || '',
        license_plate: veh.license_plate || '',
        seat_capacity: veh.seat_capacity || 7,
        vehicle_type: veh.vehicle_type || 'Xe 7 chỗ',
        brand_model: veh.brand_model || '',
        imagePreview: veh.image_url || '',
        image_url: veh.image_url || '',
        color: veh.color || 'Trắng',
        status: veh.status || 'AVAILABLE',
        notes: veh.notes || ''
      });
    } else {
      const defaultSvc = vehicleServices.find(s => Number(s.capacity) === 7) || vehicleServices[0];
      setEditVehicle(null);
      setFormData({
        vehicle_name: '',
        base_cost: defaultSvc ? Number(defaultSvc.base_cost || 0) : 0,
        selling_price: defaultSvc ? Number(defaultSvc.selling_price || 0) : 0,
        price: defaultSvc ? Number(defaultSvc.selling_price || defaultSvc.base_cost || 0) : 0,
        service_id: defaultSvc ? defaultSvc.service_id : '',
        vehicle_code: '',
        license_plate: '',
        seat_capacity: defaultSvc ? Number(defaultSvc.capacity) : 7,
        vehicle_type: defaultSvc ? (defaultSvc.vehicle_detail_type || `Xe ${defaultSvc.capacity} chỗ`) : 'Xe 7 chỗ',
        imagePreview: '',
        brand_model: '',
        image_url: '',
        color: 'Trắng',
        status: 'AVAILABLE',
        notes: ''
      });
    }
    setShowAddModal(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('token');
      const config = { 
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        } 
      };

      const fd = new FormData();
      Object.keys(formData).forEach(key => {
        if (key !== 'imageFile' && key !== 'imagePreview') {
          if (formData[key] !== null && formData[key] !== undefined) {
             fd.append(key, formData[key]);
          }
        }
      });

      if (formData.imageFile) {
        fd.append('image', formData.imageFile);
      }

      if (editVehicle) {
        await axios.put(`${GATEWAY_URL}/api/tours/fleet/vehicles/${editVehicle.vehicle_id}`, fd, config);
        setAlertMsg({ type: 'success', text: `Đã cập nhật xe ${formData.license_plate} thành công!` });
      } else {
        await axios.post(`${GATEWAY_URL}/api/tours/fleet/vehicles`, fd, config);
        setAlertMsg({ type: 'success', text: `Đã thêm phương tiện ${formData.license_plate} vào đội xe!` });
      }

      setShowAddModal(false);
      fetchVehicles();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi khi lưu thông tin xe');
    }
  };

  const handleMaintSubmit = async (e) => {
    e.preventDefault();
    if (!selectedVehicle) return;
    try {
      const token = localStorage.getItem('token');
      const res = await axios.post(`${GATEWAY_URL}/api/tours/fleet/maintenance`, {
        vehicle_id: selectedVehicle.vehicle_id,
        ...maintData
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data && res.data.success) {
        setAlertMsg({ type: 'success', text: `Đã chuyển xe ${selectedVehicle.license_plate} sang chế độ bảo dưỡng!` });
        setShowMaintModal(false);
        fetchVehicles();
      } else {
        alert(res.data?.message || 'Có lỗi xảy ra');
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi khi tạo lịch bảo dưỡng');
    }
  };

  const handleDelete = async (vehicleId, plate) => {
    if (!window.confirm(`Bạn có chắc muốn xóa xe ${plate} khỏi Đội xe?`)) return;
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${GATEWAY_URL}/api/tours/fleet/vehicles/${vehicleId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAlertMsg({ type: 'success', text: `Đã xóa xe ${plate} khỏi hệ thống.` });
      fetchVehicles();
    } catch (err) {
      alert(err.response?.data?.message || 'Không thể xóa xe này.');
    }
  };

  // Trích xuất danh mục các loại xe độc nhất
  const categoriesList = Array.from(new Set(vehicles.map(v => v.vehicle_type || `Xe ${v.seat_capacity} chỗ`))).sort();

  // Filter vehicles logic
  const filteredVehicles = vehicles.filter(v => {
    // Filter Category
    if (selectedCategory !== 'ALL' && (v.vehicle_type || `Xe ${v.seat_capacity} chỗ`) !== selectedCategory) {
      return false;
    }
    // Filter Status
    if (selectedStatus === 'AVAILABLE' && v.status !== 'AVAILABLE') return false;
    if (selectedStatus === 'IN_TOUR' && (v.status !== 'IN_TOUR' && !v.current_tour)) return false;
    if (selectedStatus === 'MAINTENANCE' && (v.status !== 'MAINTENANCE' && !v.current_maintenance)) return false;

    // Search term (Code, License Plate, Model)
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const codeMatch = (v.vehicle_code || '').toLowerCase().includes(q);
      const plateMatch = (v.license_plate || '').toLowerCase().includes(q);
      const modelMatch = (v.brand_model || '').toLowerCase().includes(q);
      if (!codeMatch && !plateMatch && !modelMatch) return false;
    }

    return true;
  });

  // Group vehicles by Category
  const groupedVehicles = {};
  filteredVehicles.forEach(v => {
    const cat = v.vehicle_type || `Xe ${v.seat_capacity} chỗ`;
    if (!groupedVehicles[cat]) groupedVehicles[cat] = [];
    groupedVehicles[cat].push(v);
  });

  const availableVehiclesCount = vehicles.filter(v => v.status === 'AVAILABLE' && !v.current_tour && !v.current_maintenance).length;
  const inTourVehiclesCount = vehicles.filter(v => v.status === 'IN_TOUR' || v.current_tour).length;
  const maintVehiclesCount = vehicles.filter(v => v.status === 'MAINTENANCE' || v.current_maintenance).length;

  return (
    <div style={{ padding: '24px', backgroundColor: '#f8fafc', minHeight: '100vh', fontFamily: "'Inter', sans-serif" }}>
      
      {/* Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '20px',
        flexWrap: 'wrap',
        gap: '16px',
        backgroundColor: '#ffffff',
        padding: '20px 24px',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
      }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: '800', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            🚌 Quản Lý Đội Xe & Phân Loại Phương Tiện
          </h1>
          <p style={{ color: '#64748b', margin: '6px 0 0 0', fontSize: '13px' }}>
            Phân loại theo dòng xe, quản lý chi tiết mã xe, biển số, hình ảnh và kiểm soát lịch bảo dưỡng.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button onClick={fetchVehicles} style={styles.btnSecondary}>🔄 Tải lại dữ liệu</button>
          <button
            onClick={() => openAddModal(null)}
            style={{
              ...styles.btnPrimary,
              background: 'linear-gradient(135deg, #0194f3 0%, #0284c7 100%)',
              boxShadow: '0 4px 12px rgba(1, 148, 243, 0.25)'
            }}
          >
            ➕ Thêm Phương Tiện Mới
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '14px',
        marginBottom: '20px'
      }}>
        <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #0194f3' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Tổng phương tiện</div>
          <div style={{ fontSize: '24px', fontWeight: '800', color: '#0f172a', marginTop: '6px' }}>{vehicles.length}</div>
        </div>
        <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #10b981' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Sẵn sàng hoạt động</div>
          <div style={{ fontSize: '24px', fontWeight: '800', color: '#059669', marginTop: '6px' }}>{availableVehiclesCount}</div>
        </div>
        <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #f59e0b' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Đang phục vụ Tour</div>
          <div style={{ fontSize: '24px', fontWeight: '800', color: '#d97706', marginTop: '6px' }}>{inTourVehiclesCount}</div>
        </div>
        <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #ef4444' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Đang bảo dưỡng</div>
          <div style={{ fontSize: '24px', fontWeight: '800', color: '#dc2626', marginTop: '6px' }}>{maintVehiclesCount}</div>
        </div>
      </div>

      {alertMsg.text && (
        <div style={{
          padding: '12px 16px',
          backgroundColor: alertMsg.type === 'error' ? '#fee2e2' : '#dcfce7',
          color: alertMsg.type === 'error' ? '#991b1b' : '#166534',
          borderRadius: '8px',
          marginBottom: '20px',
          fontWeight: '600',
          fontSize: '14px'
        }}>
          {alertMsg.text}
        </div>
      )}

      {/* Thanh Bộ Lọc & Tìm Kiếm */}
      <div style={{ backgroundColor: '#fff', padding: '18px 20px', borderRadius: '14px', border: '1px solid #e2e8f0', marginBottom: '24px', boxShadow: '0 2px 6px rgba(0,0,0,0.03)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', alignItems: 'center' }}>
          
          {/* Ô Tìm Kiếm */}
          <div>
            <label style={styles.label}>🔍 Tìm Mã xe / Biển số / Dòng xe:</label>
            <input 
              type="text" 
              placeholder="VD: XE-7C-01, 43A-123.45, Fortuner..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={styles.input}
            />
          </div>

          {/* Lọc Theo Loại Xe */}
          <div>
            <label style={styles.label}>🚌 Phân loại loại xe:</label>
            <select 
              value={selectedCategory} 
              onChange={(e) => setSelectedCategory(e.target.value)}
              style={styles.select}
            >
              <option value="ALL">-- Tất cả loại xe ({vehicles.length}) --</option>
              {categoriesList.map(cat => (
                <option key={cat} value={cat}>{cat} ({vehicles.filter(v => (v.vehicle_type || `Xe ${v.seat_capacity} chỗ`) === cat).length} xe)</option>
              ))}
            </select>
          </div>

          {/* Lọc Theo Trạng Thái */}
          <div>
            <label style={styles.label}>🚦 Trạng thái vận hành:</label>
            <select 
              value={selectedStatus} 
              onChange={(e) => setSelectedStatus(e.target.value)}
              style={styles.select}
            >
              <option value="ALL">-- Tất cả trạng thái --</option>
              <option value="AVAILABLE">🟢 Sẵn sàng hoạt động ({vehicles.filter(v => v.status === 'AVAILABLE').length})</option>
              <option value="IN_TOUR">🟡 Đang phục vụ Tour ({vehicles.filter(v => v.status === 'IN_TOUR' || v.current_tour).length})</option>
              <option value="MAINTENANCE">🔴 Đang bảo dưỡng / Sửa chữa ({vehicles.filter(v => v.status === 'MAINTENANCE' || v.current_maintenance).length})</option>
            </select>
          </div>

          {/* Reset button */}
          <div style={{ display: 'flex', alignItems: 'flex-end', height: '100%' }}>
            <button 
              onClick={() => { setSelectedCategory('ALL'); setSelectedStatus('ALL'); setSearchTerm(''); }}
              style={{ ...styles.btnSecondary, width: '100%', padding: '10px', whiteSpace: 'nowrap' }}
            >
              🧹 Xóa bộ lọc
            </button>
          </div>

        </div>

        {/* Row 2: Result count & View Mode Toggle */}
        <div style={{
          marginTop: '14px',
          paddingTop: '12px',
          borderTop: '1px solid #f1f5f9',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px'
        }}>
          <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '600' }}>
            Hiển thị <strong style={{ color: '#0f172a' }}>{filteredVehicles.length}</strong> / {vehicles.length} phương tiện
          </div>

          <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: '3px', borderRadius: '9px', gap: '3px', border: '1px solid #e2e8f0' }}>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Hiển thị dạng thẻ"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '7px',
                border: 'none',
                background: viewMode === 'grid' ? '#ffffff' : 'transparent',
                color: viewMode === 'grid' ? '#0284c7' : '#64748b',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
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
                padding: '6px 12px',
                borderRadius: '7px',
                border: 'none',
                background: viewMode === 'table' ? '#ffffff' : 'transparent',
                color: viewMode === 'table' ? '#0284c7' : '#64748b',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                boxShadow: viewMode === 'table' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
              }}
            >
              <List size={15} />
              Dạng bảng
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px', color: '#64748b' }}>⏳ Đang tải thông tin đội xe...</div>
      ) : viewMode === 'table' && filteredVehicles.length > 0 ? (
        <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', color: '#475569', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Mã xe & Biển số</th>
                <th style={{ padding: '12px 14px', fontWeight: '700' }}>Tên xe & Dòng xe</th>
                <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Loại xe & Số chỗ</th>
                <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Giá vốn / Giá bán</th>
                <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Trạng thái</th>
                <th style={{ padding: '12px 14px', fontWeight: '700', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredVehicles.map(v => {
                const isMaint = v.status === 'MAINTENANCE' || v.current_maintenance;
                const isTour = v.status === 'IN_TOUR' || v.current_tour;
                return (
                  <tr key={v.vehicle_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <div style={{ fontWeight: '800', color: '#2563eb' }}>{v.license_plate}</div>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>{v.vehicle_code || `XE-${v.vehicle_id}`}</div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: '700', color: '#0f172a' }}>{v.vehicle_name || v.brand_model || 'Chưa cập nhật'}</div>
                      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                        Màu: {v.color || 'Trắng'}{v.brand_model && v.brand_model !== v.vehicle_name ? ` • ${v.brand_model}` : ''}
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <div style={{ fontWeight: '600', color: '#1e293b' }}>{v.vehicle_type || `Xe ${v.seat_capacity} chỗ`}</div>
                      <div style={{ fontSize: '12px', color: '#0284c7', fontWeight: '600' }}>{v.seat_capacity} chỗ</div>
                    </td>
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <div style={{ color: '#059669', fontWeight: '700' }}>Vốn: {Number(v.base_cost || 0).toLocaleString('vi-VN')} đ</div>
                      <div style={{ color: '#d97706', fontWeight: '700', fontSize: '12px', marginTop: '2px' }}>Bán: {Number(v.selling_price || v.price || 0).toLocaleString('vi-VN')} đ</div>
                    </td>
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <span style={styles.badge(v.status)}>
                        {isMaint ? '🔴 Bảo dưỡng' : isTour ? '🟡 Đang đi Tour' : '🟢 Sẵn sàng'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                        <button
                          onClick={() => openAddModal(v)}
                          style={{ ...styles.btnSmall, backgroundColor: '#3b82f6', color: '#fff' }}
                        >
                          Sửa
                        </button>
                        <button
                          onClick={() => { setSelectedVehicle(v); fetchHistory(v.vehicle_id); setShowMaintModal(true); }}
                          style={{ ...styles.btnSmall, backgroundColor: '#64748b', color: '#fff' }}
                        >
                          Xem tình trạng
                        </button>
                        <button
                          onClick={() => handleDelete(v.vehicle_id, v.license_plate)}
                          style={{ ...styles.btnSmall, backgroundColor: '#ef4444', color: '#fff' }}
                        >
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
          
          {Object.keys(groupedVehicles).map(catName => {
            const listInCat = groupedVehicles[catName];
            const firstVeh = listInCat[0] || {};
            return (
              <div key={catName} style={{ backgroundColor: '#fff', borderRadius: '16px', border: '1px solid #cbd5e1', padding: '24px', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                
                {/* Tiêu Đề Loại Xe & Liên Kết Bảng Services */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '2px solid #f1f5f9', paddingBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <h2 style={{ fontSize: '18px', fontWeight: '800', color: '#1e3a8a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      🚌 {catName.toUpperCase()}
                      <span style={{ fontSize: '12px', fontWeight: '700', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '3px 10px', borderRadius: '20px' }}>
                        🏢 Xe nội bộ công ty
                      </span>
                    </h2>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', fontSize: '12px', fontWeight: '700' }}>
                    <span style={{ background: '#dcfce7', color: '#166534', padding: '4px 10px', borderRadius: '12px' }}>
                      🟢 Sẵn sàng: {listInCat.filter(v => v.status === 'AVAILABLE').length}
                    </span>
                    <span style={{ background: '#fee2e2', color: '#991b1b', padding: '4px 10px', borderRadius: '12px' }}>
                      🔴 Bảo dưỡng: {listInCat.filter(v => v.status === 'MAINTENANCE' || v.current_maintenance).length}
                    </span>
                    <span style={{ background: '#eff6ff', color: '#1e40af', padding: '4px 10px', borderRadius: '12px' }}>
                      📦 Tổng: {listInCat.length} xe
                    </span>
                  </div>
                </div>

                {/* Danh Sách Các Xe Nhỏ Thuộc Loại Xe Này */}
                <div style={{ display: 'grid', gap: '20px', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
                  {listInCat.map(v => {
                    const isMaint = v.status === 'MAINTENANCE' || v.current_maintenance;
                    const isTour = v.status === 'IN_TOUR' || v.current_tour;
                    const fallbackImg = 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=600&q=80';

                    return (
                      <div key={v.vehicle_id} style={styles.card}>
                        
                        {/* Hình Ảnh Xe & Mã Xe */}
                        <div style={{ position: 'relative', width: '100%', height: '160px', borderRadius: '10px', overflow: 'hidden', marginBottom: '12px', backgroundColor: '#e2e8f0' }}>
                          <img 
                            src={getImageUrl(v.image_url) || fallbackImg} 
                            alt={v.license_plate}
                            onError={(e) => { e.target.src = fallbackImg; }}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                          <span style={{ position: 'absolute', top: '8px', left: '8px', background: '#0f172a', color: '#fff', padding: '4px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: '800', opacity: 0.9 }}>
                            📌 Mã: {v.vehicle_code || `XE-${v.vehicle_id}`}
                          </span>
                          <span style={{ position: 'absolute', top: '8px', right: '8px' }}>
                            <span style={styles.badge(v.status)}>
                              {isMaint ? '🔴 Bảo dưỡng' : isTour ? '🟡 Đang đi Tour' : '🟢 Sẵn sàng'}
                            </span>
                          </span>
                        </div>

                        {/* Thông Tin Xe */}
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                            <div style={{ fontSize: '17px', fontWeight: '800', color: '#1e293b' }}>
                              🚘 Biển số: <span style={{ color: '#2563eb' }}>{v.license_plate}</span>
                            </div>
                          </div>

                          <div style={{ fontSize: '13px', color: '#475569', lineHeight: '1.5' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px dashed #f1f5f9' }}>
                              <span style={{ color: '#64748b' }}>🏎️ Tên xe:</span>
                              <strong>{v.vehicle_name || v.brand_model || 'Chưa cập nhật'}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px dashed #f1f5f9' }}>
                              <span style={{ color: '#64748b' }}>💰 Giá vốn:</span>
                              <strong style={{ color: '#059669', textAlign: 'right' }}>
                                {Number(v.base_cost || 0).toLocaleString('vi-VN')} đ/ngày
                              </strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px dashed #f1f5f9' }}>
                              <span style={{ color: '#64748b' }}>🏷️ Giá bán:</span>
                              <strong style={{ color: '#d97706', textAlign: 'right' }}>
                                {Number(v.selling_price || v.price || 0).toLocaleString('vi-VN')} đ/ngày
                              </strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px dashed #f1f5f9' }}>
                              <span style={{ color: '#64748b' }}>🎨 Màu xe & Số chỗ:</span>
                              <strong>{v.color || 'Trắng'} - <span style={{ color: '#0284c7' }}>{v.seat_capacity} chỗ</span></strong>
                            </div>
                            {v.brand_model && v.brand_model !== v.vehicle_name && (
                              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px dashed #f1f5f9' }}>
                                <span style={{ color: '#64748b' }}>🏷️ Dòng/Đời xe:</span>
                                <span>{v.brand_model}</span>
                              </div>
                            )}
                          </div>

                          {v.current_maintenance && (
                            <div style={{ margin: '8px 0', padding: '8px', background: '#fef2f2', borderRadius: '6px', fontSize: '11px', color: '#991b1b', borderLeft: '3px solid #ef4444' }}>
                              <strong>🛠️ Bảo dưỡng:</strong> {v.current_maintenance.reason} ({v.current_maintenance.start_date} ➔ {v.current_maintenance.end_date})
                            </div>
                          )}

                          {v.current_tour && (
                            <div style={{ margin: '8px 0', padding: '8px', background: '#fefce8', borderRadius: '6px', fontSize: '11px', color: '#854d0e', borderLeft: '3px solid #f59e0b' }}>
                              <strong>🗺️ Đang đi Tour:</strong> {v.current_tour.tour_name} ({v.current_tour.driver_name || 'Tài xế'})
                            </div>
                          )}

                          {v.notes && (
                            <div style={{ marginTop: '6px', fontSize: '11px', color: '#64748b', fontStyle: 'italic' }}>
                              📝 {v.notes}
                            </div>
                          )}
                        </div>

                        {/* Footer nút hành động */}
                        <div style={styles.cardFooter}>
                          <button 
                            onClick={() => openAddModal(v)}
                            style={{ ...styles.btnSmall, backgroundColor: '#3b82f6', color: '#fff' }}
                          >
                            Sửa
                          </button>
                          <button 
                            onClick={() => { setSelectedVehicle(v); fetchHistory(v.vehicle_id); setShowMaintModal(true); }}
                            style={{ ...styles.btnSmall, backgroundColor: '#64748b', color: '#fff' }}
                          >
                            Xem tình trạng
                          </button>
                          <button 
                            onClick={() => handleDelete(v.vehicle_id, v.license_plate)}
                            style={{ ...styles.btnSmall, backgroundColor: '#ef4444', color: '#fff' }}
                          >
                            Xóa
                          </button>
                        </div>

                      </div>
                    );
                  })}
                </div>

              </div>
            );
          })}

          {filteredVehicles.length === 0 && (
            <div style={{ textAlign: 'center', padding: '60px', backgroundColor: '#fff', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '36px', marginBottom: '12px' }}>📭</div>
              <div style={{ fontSize: '16px', fontWeight: '600', color: '#475569' }}>Không tìm thấy phương tiện nào phù hợp bộ lọc.</div>
              <div style={{ fontSize: '13px', color: '#94a3b8', marginTop: '4px' }}>Thử thay đổi từ khóa tìm kiếm hoặc bấm "Xóa bộ lọc".</div>
            </div>
          )}

        </div>
      )}

      {/* Modal Thêm / Chỉnh Sửa Xe */}
      {showAddModal && (
        <div style={styles.modalBackdrop}>
          <div style={{ ...styles.modalCard, width: '800px', maxWidth: '95%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '16px', marginBottom: '20px' }}>
              <h2 style={{ margin: 0, fontSize: '22px', color: '#1e293b', fontWeight: '600' }}>
                {editVehicle ? `Chỉnh sửa thông tin xe (${editVehicle.license_plate})` : 'Thêm xe mới vào Đội xe Nội bộ'}
              </h2>
              <button type="button" onClick={() => setShowAddModal(false)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#64748b' }}>&times;</button>
            </div>

            <div style={{ overflowY: 'auto', flex: 1, paddingRight: '4px' }}>
              <form id="vehicleForm" onSubmit={handleFormSubmit}>
                
                {/* Tên xe & Giá vốn - Giá bán */}
                <div style={{ marginBottom: '20px' }}>
                  <label style={styles.label}>Tên xe *</label>
                  <input 
                    type="text" 
                    required
                    placeholder="VD: VinFast Lux A2.0 Turbo, Toyota Fortuner Legender..."
                    value={formData.vehicle_name}
                    onChange={(e) => setFormData({ ...formData, vehicle_name: e.target.value })}
                    style={{ ...styles.input, height: '42px', fontWeight: '600', borderColor: '#3b82f6' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
                  <div>
                    <label style={styles.label}>💰 Giá vốn (VNĐ/ngày) *</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        type="text" 
                        required
                        placeholder="VD: 800.000"
                        value={formData.base_cost !== undefined && formData.base_cost !== null ? Number(formData.base_cost).toLocaleString('vi-VN') : '0'}
                        onChange={(e) => {
                          const rawVal = Number(e.target.value.replace(/\D/g, '')) || 0;
                          setFormData({ ...formData, base_cost: rawVal });
                        }}
                        style={{ ...styles.input, height: '42px', paddingRight: '60px', fontWeight: '700', color: '#059669', borderColor: '#10b981' }}
                      />
                      <span style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', color: '#059669', fontSize: '13px', fontWeight: '700' }}>
                        đ/ngày
                      </span>
                    </div>
                  </div>
                  <div>
                    <label style={styles.label}>🏷️ Giá bán (VNĐ/ngày) *</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        type="text" 
                        required
                        placeholder="VD: 950.000"
                        value={formData.selling_price !== undefined && formData.selling_price !== null ? Number(formData.selling_price).toLocaleString('vi-VN') : '0'}
                        onChange={(e) => {
                          const rawVal = Number(e.target.value.replace(/\D/g, '')) || 0;
                          setFormData({ ...formData, selling_price: rawVal, price: rawVal });
                        }}
                        style={{ ...styles.input, height: '42px', paddingRight: '60px', fontWeight: '700', color: '#d97706', borderColor: '#f59e0b' }}
                      />
                      <span style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', color: '#d97706', fontSize: '13px', fontWeight: '700' }}>
                        đ/ngày
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
                  <div>
                    <label style={styles.label}>Mã quản lý xe</label>
                    <input 
                      type="text" 
                      placeholder="VD: XE-7C-01"
                      value={formData.vehicle_code}
                      onChange={(e) => setFormData({ ...formData, vehicle_code: e.target.value })}
                      style={{ ...styles.input, height: '42px' }}
                    />
                  </div>
                  <div>
                    <label style={styles.label}>Biển số xe *</label>
                    <input 
                      type="text" 
                      required 
                      placeholder="VD: 43A-123.45"
                      value={formData.license_plate}
                      onChange={(e) => setFormData({ ...formData, license_plate: e.target.value })}
                      style={{ ...styles.input, height: '42px' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
                  <div>
                    <label style={styles.label}>Số chỗ ngồi (Theo hạng dịch vụ) *</label>
                    <input 
                      type="number" 
                      required 
                      value={formData.seat_capacity}
                      onChange={(e) => {
                        const seats = parseInt(e.target.value, 10) || 0;
                        const matchedSvc = vehicleServices.find(s => Number(s.capacity) === seats);
                        setFormData({ 
                          ...formData, 
                          seat_capacity: seats,
                          service_id: matchedSvc ? matchedSvc.service_id : formData.service_id,
                          vehicle_type: matchedSvc ? (matchedSvc.vehicle_detail_type || `Xe ${seats} chỗ`) : `Xe ${seats} chỗ`,
                          base_cost: matchedSvc && (!formData.base_cost || !editVehicle) ? Number(matchedSvc.base_cost || 0) : formData.base_cost,
                          selling_price: matchedSvc && (!formData.selling_price || !editVehicle) ? Number(matchedSvc.selling_price || 0) : formData.selling_price,
                          price: matchedSvc && (!formData.price || !editVehicle) ? Number(matchedSvc.selling_price || matchedSvc.base_cost || 0) : formData.price
                        });
                      }}
                      style={{ ...styles.input, height: '42px' }}
                    />
                  </div>
                  <div>
                    <label style={styles.label}>Phân loại xe</label>
                    <input 
                      type="text" 
                      placeholder="VD: Xe Limousine"
                      value={formData.vehicle_type}
                      onChange={(e) => setFormData({ ...formData, vehicle_type: e.target.value })}
                      style={{ ...styles.input, height: '42px' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '24px' }}>
                  <div>
                    <label style={styles.label}>Dòng xe / Đời xe</label>
                    <input 
                      type="text" 
                      placeholder="VD: Toyota Fortuner 2023"
                      value={formData.brand_model}
                      onChange={(e) => setFormData({ ...formData, brand_model: e.target.value })}
                      style={{ ...styles.input, height: '42px' }}
                    />
                  </div>
                  <div>
                    <label style={styles.label}>Màu xe</label>
                    <input 
                      type="text" 
                      placeholder="VD: Trắng, Đen, Bạc"
                      value={formData.color}
                      onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                      style={{ ...styles.input, height: '42px' }}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '24px' }}>
                  <label style={styles.label}>Hình ảnh xe</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '20px', padding: '16px', border: '1px dashed #cbd5e1', borderRadius: '8px', backgroundColor: '#f8fafc' }}>
                    <div style={{ width: '160px', height: '100px', backgroundColor: '#e2e8f0', borderRadius: '6px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {formData.imagePreview ? (
                        <img src={getImageUrl(formData.imagePreview)} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '13px' }}>Chưa có ảnh</span>
                      )}
                    </div>
                    <div>
                      <label style={{ display: 'inline-block', padding: '8px 16px', backgroundColor: '#fff', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer', fontSize: '14px', fontWeight: '500', color: '#334155', transition: 'all 0.2s' }}>
                        Thay ảnh
                        <input 
                          type="file" 
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            const file = e.target.files[0];
                            if (file) {
                              setFormData({ 
                                ...formData, 
                                imageFile: file,
                                imagePreview: URL.createObjectURL(file)
                              });
                            }
                          }}
                        />
                      </label>
                      <p style={{ margin: '8px 0 0 0', fontSize: '12px', color: '#64748b' }}>Định dạng JPG, PNG. Khuyên dùng tỉ lệ 16:9.</p>
                    </div>
                  </div>
                </div>

                <div style={{ marginBottom: '16px' }}>
                  <label style={styles.label}>Ghi chú tình trạng xe</label>
                  <textarea 
                    rows="3"
                    placeholder="Tiện ích xe (Wifi, Tủ lạnh), lốp mới thay, ngày kiểm định..."
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    style={{ ...styles.input, resize: 'vertical' }}
                  ></textarea>
                </div>
              </form>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', paddingTop: '20px', borderTop: '1px solid #e2e8f0', marginTop: '10px' }}>
              <button type="button" onClick={() => setShowAddModal(false)} style={{ ...styles.btnSecondary, padding: '10px 24px' }}>Hủy</button>
              <button type="submit" form="vehicleForm" style={{ ...styles.btnPrimary, padding: '10px 24px' }}>Lưu thay đổi</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Báo Bảo Dưỡng */}
      {showMaintModal && selectedVehicle && (
        <div style={styles.modalBackdrop}>
          <div style={{ ...styles.modalCard, width: '600px', maxWidth: '90%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
              <h2 style={{ marginTop: 0, fontSize: '18px', margin: 0 }}>
                Tình trạng phương tiện: <span style={{ color: '#2563eb' }}>{selectedVehicle.license_plate}</span>
              </h2>
              <button type="button" onClick={() => setShowMaintModal(false)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#94a3b8' }}>&times;</button>
            </div>
            
            <div style={{ marginBottom: '16px', display: 'flex', gap: '24px' }}>
              <div>
                <label style={{ fontSize: '13px', color: '#64748b', fontWeight: 'bold' }}>Trạng thái kỹ thuật</label>
                <div style={{ marginTop: '4px', fontSize: '15px', fontWeight: 'bold', color: selectedVehicle.status === 'AVAILABLE' ? '#166534' : selectedVehicle.status === 'MAINTENANCE' ? '#9a3412' : selectedVehicle.status === 'REPAIR' ? '#991b1b' : '#475569' }}>
                  {selectedVehicle.status === 'AVAILABLE' ? 'Sẵn sàng' : selectedVehicle.status === 'MAINTENANCE' ? 'Đang bảo dưỡng' : selectedVehicle.status === 'REPAIR' ? 'Đang sửa chữa' : 'Tạm ngưng'}
                </div>
              </div>
              <div>
                <label style={{ fontSize: '13px', color: '#64748b', fontWeight: 'bold' }}>Trạng thái vận hành</label>
                <div style={{ marginTop: '4px', fontSize: '15px', fontWeight: 'bold', color: selectedVehicle.current_tour ? '#854d0e' : '#334155' }}>
                  {selectedVehicle.current_tour ? 'Đang đi tour' : 'Không có lịch chạy'}
                </div>
              </div>
            </div>

            {selectedVehicle.current_maintenance && (
              <div style={{ background: '#fef2f2', borderLeft: '4px solid #ef4444', padding: '12px', borderRadius: '6px', marginBottom: '16px' }}>
                <strong style={{ color: '#991b1b', fontSize: '14px' }}>Thông tin Bảo dưỡng / Sửa chữa:</strong>
                <div style={{ fontSize: '13px', color: '#475569', marginTop: '6px' }}>
                  Lý do: {selectedVehicle.current_maintenance.reason}<br/>
                  Thời gian: {selectedVehicle.current_maintenance.start_date} ➔ {selectedVehicle.current_maintenance.end_date}
                </div>
              </div>
            )}

            <div style={{ marginTop: '20px' }}>
              <h3 style={{ fontSize: '15px', color: '#1e293b', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', marginBottom: '12px' }}>Lịch sử cập nhật trạng thái</h3>
              {loadingHistory ? (
                <div style={{ fontSize: '13px', color: '#64748b' }}>Đang tải lịch sử...</div>
              ) : vehicleHistory && vehicleHistory.length > 0 ? (
                <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead style={{ background: '#f8fafc', position: 'sticky', top: 0 }}>
                      <tr>
                        <th style={{ padding: '8px', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>Ngày</th>
                        <th style={{ padding: '8px', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>Trạng thái</th>
                        <th style={{ padding: '8px', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>Người C.Nhật</th>
                        <th style={{ padding: '8px', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>Lý do</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vehicleHistory.map((h, i) => (
                        <tr key={i}>
                          <td style={{ padding: '8px', borderBottom: '1px solid #f1f5f9' }}>{new Date(h.created_at).toLocaleDateString()}</td>
                          <td style={{ padding: '8px', borderBottom: '1px solid #f1f5f9', fontWeight: 'bold' }}>
                            {h.new_status === 'AVAILABLE' ? 'Sẵn sàng' : h.new_status === 'MAINTENANCE' ? 'Bảo dưỡng' : h.new_status === 'REPAIR' ? 'Sửa chữa' : 'Tạm ngưng'}
                          </td>
                          <td style={{ padding: '8px', borderBottom: '1px solid #f1f5f9' }}>{h.user_name || 'Hệ thống'}</td>
                          <td style={{ padding: '8px', borderBottom: '1px solid #f1f5f9' }}>{h.reason || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ fontSize: '13px', color: '#64748b' }}>Chưa có lịch sử trạng thái cho xe này.</div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '24px' }}>
              <button type="button" onClick={() => setShowMaintModal(false)} style={{ ...styles.btnPrimary }}>Đóng</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

const styles = {
  btnPrimary: { backgroundColor: '#2563eb', color: '#fff', border: 'none', padding: '10px 18px', borderRadius: '8px', cursor: 'pointer', fontWeight: '700', fontSize: '13px' },
  btnSecondary: { backgroundColor: '#fff', border: '1px solid #cbd5e1', padding: '10px 18px', borderRadius: '8px', cursor: 'pointer', fontWeight: '600', color: '#334155' },
  btnSmall: { border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontWeight: '700', fontSize: '12px' },
  card: { backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' },
  cardFooter: { display: 'flex', gap: '8px', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #f1f5f9', justifyContent: 'flex-end' },
  badge: (status) => {
    const isMaint = status === 'MAINTENANCE';
    const isTour = status === 'IN_TOUR';
    return {
      backgroundColor: isMaint ? '#fee2e2' : isTour ? '#fef9c3' : '#dcfce7',
      color: isMaint ? '#991b1b' : isTour ? '#854d0e' : '#166534',
      padding: '4px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: '700'
    };
  },
  modalBackdrop: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modalCard: { backgroundColor: '#fff', borderRadius: '12px', padding: '24px', width: '100%', maxWidth: '520px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' },
  label: { display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '4px' },
  input: { width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box' },
  select: { width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#fff', boxSizing: 'border-box' }
};

export default VehicleFleetManagement;
