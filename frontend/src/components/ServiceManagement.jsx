import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Search, MapPin, Building2, Plus, Edit2, Trash2, Tag, DollarSign, Package } from 'lucide-react';
import '../styles/PlaceManagement.css'; // Dùng chung CSS với PlaceManagement để đồng bộ thiết kế
import { getImageUrl } from '../utils/imageUrl';

const ServiceManagement = () => {
    const [services, setServices] = useState([]);
    const [destinations, setDestinations] = useState([]);
    const [partners, setPartners] = useState([]);
    const [loading, setLoading] = useState(true);
    
    // Filter & Search states
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('Tất cả');
    const [selectedDestination, setSelectedDestination] = useState('');
    
    // Form states
    const [showForm, setShowForm] = useState(false);
    const [editId, setEditId] = useState(null);
    const [formData, setFormData] = useState({
        service_name: '',
        service_type: 'Xe vận chuyển',
        description: '',
        partner_id: '',
        destination_id: '',
        unit: '',
        base_cost: 0,
        selling_price: 0,
        capacity: 0,
        status: 'Active'
    });
    const [focusedField, setFocusedField] = useState(null);
    const [imageFile, setImageFile] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [mainTab, setMainTab] = useState('Active'); // 'Active' or 'Pending'
    const [showDedupModal, setShowDedupModal] = useState(false);
    const [dedupScope, setDedupScope] = useState('same_partner');
    const [dedupLoading, setDedupLoading] = useState(false);

    const categories = ['Tất cả', 'Khách sạn', 'Xe vận chuyển', 'Nhà hàng', 'Vé tham quan', 'Vé máy bay', 'Khác'];

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
            const token = localStorage.getItem('token');
            const config = { headers: { Authorization: `Bearer ${token}` } };
            
            const [resServices, resDest, resPartners] = await Promise.all([
                axios.get('http://localhost:5000/api/services', config),
                axios.get('http://localhost:5000/api/destinations', config),
                axios.get('http://localhost:5000/api/services/partners', config)
            ]);

            if (resServices.data.success) setServices(resServices.data.data);
            if (resDest.data.success) setDestinations(resDest.data.data);
            if (resPartners.data.success) setPartners(resPartners.data.data);
            
        } catch (error) {
            console.error('Lỗi tải dữ liệu:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleInputChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleImageChange = (e) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setImageFile(file);
            setImagePreview(URL.createObjectURL(file));
        }
    };

    const handleAddNewClick = () => {
        setFormData({
            service_name: '',
            service_type: 'Khách sạn',
            description: '',
            partner_id: '',
            destination_id: '',
            unit: '',
            base_cost: 0,
            selling_price: 0,
            capacity: 0,
            status: 'Active'
        });
        setImageFile(null);
        setImagePreview(null);
        setEditId(null);
        setShowForm(true);
    };

    const handleEditClick = (service) => {
        setFormData({
            service_name: service.service_name,
            service_type: service.service_type || 'Khách sạn',
            description: service.description || '',
            partner_id: service.partner_id || '',
            destination_id: service.destination_id || '',
            unit: service.unit || '',
            base_cost: service.base_cost ? parseInt(service.base_cost, 10) : 0,
            selling_price: service.selling_price ? parseInt(service.selling_price, 10) : 0,
            capacity: service.capacity || 0,
            status: service.status || 'Active',
            existing_image_url: service.image_url || '',
            proposed_cost: service.proposed_cost || null
        });
        setImageFile(null);
        setImagePreview(service.image_url ? getImageUrl(service.image_url) : null);
        setEditId(service.service_id);
        setShowForm(true);
    };

    
    const handleCurrencyChange = (e) => {
        const { name, value } = e.target;
        if (!/^\d*$/.test(value)) return;
        setFormData({ ...formData, [name]: value });
    };

    const handleSubmit = async (e, overrideStatus = null) => {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        if (overrideStatus && e && typeof e.preventDefault === 'function') { /* no-op */ }
        try {
            const token = localStorage.getItem('token');
            const config = { headers: { Authorization: `Bearer ${token}` } }; 

            const data = new FormData();
            const payload = { ...formData };
            if (overrideStatus) payload.status = overrideStatus;
            if (payload.selling_price) payload.selling_price = parseInt(payload.selling_price, 10);
            if (payload.base_cost) payload.base_cost = parseInt(payload.base_cost, 10);
            Object.keys(payload).forEach(key => {
                if (payload[key] !== null && payload[key] !== "") {
                    let value = payload[key];
                    if (typeof value === 'object' && !(value instanceof File)) {
                        value = JSON.stringify(value);
                    }
                    data.append(key, value);
                }
            });
            if (imageFile) {
                data.append('image', imageFile);
            }

            if (editId) {
                await axios.put(`http://localhost:5000/api/services/${editId}`, data, config);
            } else {
                await axios.post('http://localhost:5000/api/services', data, config);
            }

            setShowForm(false);
            fetchData();
        } catch (error) {
            alert('Lỗi: ' + (error.response?.data?.message || error.message));
        }
    };

    const handleDelete = async (service_id) => {
        if (window.confirm('Bạn có chắc chắn muốn gỡ đăng bán phương tiện này? Dịch vụ sẽ không còn hiển thị cho khách hàng.')) {
            try {
                const token = localStorage.getItem('token');
                await axios.delete(`http://localhost:5000/api/services/${service_id}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                alert('Đã gỡ đăng bán thành công!');
                fetchData();
            } catch (error) {
                alert('Lỗi khi gỡ đăng bán: ' + (error.response?.data?.message || error.message));
            }
        }
    };

    const handleDeduplicate = async () => {
        setDedupLoading(true);
        try {
            const token = localStorage.getItem('token');
            const res = await axios.post(
                'http://localhost:5000/api/services/deduplicate',
                { scope: dedupScope, service_type: 'Khách sạn' },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            alert(res.data?.message || 'Đã hoàn tất dọn phòng trùng!');
            setShowDedupModal(false);
            fetchData();
        } catch (error) {
            alert('Lỗi khi dọn phòng trùng: ' + (error.response?.data?.message || error.message));
        } finally {
            setDedupLoading(false);
        }
    };

    // Filter logic
    const filteredServices = services.filter(service => {
        // Hiển thị tất cả dịch vụ (bao gồm Khách sạn, Xe vận chuyển...)

        if (mainTab === 'Active' && service.status === 'Pending') return false;
        if (mainTab === 'Pending' && service.status !== 'Pending') return false;

        const matchSearch = service.service_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            (service.partner_name || '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchCategory = selectedCategory === 'Tất cả' || service.service_type === selectedCategory;
        const matchDestination = selectedDestination === '' || String(service.destination_id) === String(selectedDestination);
        return matchSearch && matchCategory && matchDestination;
    });

    const getCategoryIcon = (cat) => {
        switch(cat) {
            case 'Khách sạn': return '🏨';
            case 'Nhà hàng': return '🍽️';
            case 'Xe vận chuyển': return '🚌';
            case 'Vé máy bay': return '✈️';
            case 'Vé tham quan': return '🎫';
            default: return '🔖';
        }
    };

    const getCategoryColor = (cat) => {
        switch(cat) {
            case 'Khách sạn': return '#3b82f6'; // Blue
            case 'Nhà hàng': return '#ef4444'; // Red
            case 'Xe vận chuyển': return '#f59e0b'; // Amber
            case 'Vé máy bay': return '#0ea5e9'; // Light Blue
            case 'Vé tham quan': return '#8b5cf6'; // Purple
            default: return '#64748b'; // Slate
        }
    };

    const isGlobalService = formData.service_type === 'Xe vận chuyển' || formData.service_type === 'Vé máy bay';

    if (loading) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', width: '100%' }}>
                <p style={{ fontSize: '18px', color: '#64748b' }}>Đang tải dữ liệu...</p>
            </div>
        );
    }

    return (
        <div className="pm-container">
            
            {/* Header Section */}
            <div className="pm-header">
                <div>
                    <h2>Quản Lý Dịch Vụ</h2>
                    <p>Quản lý thông tin dịch vụ khách sạn, phương tiện vận chuyển và đối tác cung cấp.</p>
                </div>
            </div>

            {/* Main Tabs */}
            {!showForm && (
                <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', padding: '0 20px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <button 
                        onClick={() => setMainTab('Active')} 
                        style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', backgroundColor: mainTab === 'Active' ? '#3b82f6' : '#e2e8f0', color: mainTab === 'Active' ? '#fff' : '#475569', fontWeight: 'bold', cursor: 'pointer', transition: '0.2s' }}
                    >
                        ✅ Đang Hoạt Động
                    </button>
                    <button 
                        onClick={() => setMainTab('Pending')} 
                        style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', backgroundColor: mainTab === 'Pending' ? '#f59e0b' : '#e2e8f0', color: mainTab === 'Pending' ? '#fff' : '#475569', fontWeight: 'bold', cursor: 'pointer', transition: '0.2s' }}
                    >
                        ⏳ Chờ Duyệt / Tạm Ngưng
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowDedupModal(true)}
                        style={{ marginLeft: 'auto', padding: '10px 18px', borderRadius: '8px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#b91c1c', fontWeight: 'bold', cursor: 'pointer', transition: '0.2s' }}
                    >
                        🧹 Dọn phòng trùng
                    </button>
                </div>
            )}

            {showDedupModal && (
                <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' }}>
                    <div style={{ backgroundColor: '#fff', borderRadius: '16px', padding: '24px', maxWidth: '460px', width: '100%', boxShadow: '0 20px 35px rgba(0,0,0,0.2)' }}>
                        <h3 style={{ margin: '0 0 10px 0', fontSize: '18px', color: '#0f172a' }}>🧹 Dọn Dẹp Phòng Khách Sạn Bị Trùng</h3>
                        <p style={{ margin: '0 0 16px 0', fontSize: '13.5px', color: '#475569', lineHeight: 1.5 }}>
                            Hệ thống sẽ tự động quét tất cả các tỉnh, giữ lại 1 bản ghi đang hoạt động mới nhất (hoặc bản đang có đơn đặt) và xóa các bản trùng dư thừa.
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
                            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '10px 12px', borderRadius: '10px', border: dedupScope === 'same_partner' ? '2px solid #2563eb' : '1px solid #cbd5e1', cursor: 'pointer', background: dedupScope === 'same_partner' ? '#eff6ff' : '#fff' }}>
                                <input type="radio" name="dedupScope" value="same_partner" checked={dedupScope === 'same_partner'} onChange={() => setDedupScope('same_partner')} style={{ marginTop: '3px' }} />
                                <div style={{ fontSize: '13px' }}>
                                    <strong>Trùng cùng Tỉnh + Tên phòng + Đối tác (An toàn)</strong>
                                    <div style={{ color: '#64748b', marginTop: '2px' }}>Giữ lại phòng nếu thuộc khách sạn/đối tác khác nhau trong cùng tỉnh.</div>
                                </div>
                            </label>
                            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '10px 12px', borderRadius: '10px', border: dedupScope === 'same_destination' ? '2px solid #dc2626' : '1px solid #cbd5e1', cursor: 'pointer', background: dedupScope === 'same_destination' ? '#fef2f2' : '#fff' }}>
                                <input type="radio" name="dedupScope" value="same_destination" checked={dedupScope === 'same_destination'} onChange={() => setDedupScope('same_destination')} style={{ marginTop: '3px' }} />
                                <div style={{ fontSize: '13px' }}>
                                    <strong>Gộp trùng theo Tỉnh + Tên phòng (Tất cả đối tác)</strong>
                                    <div style={{ color: '#64748b', marginTop: '2px' }}>Mỗi tỉnh chỉ giữ duy nhất 1 bản ghi cho mỗi tên phòng (VD: chỉ 1 Phòng Standard ở Hội An).</div>
                                </div>
                            </label>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                            <button type="button" onClick={() => setShowDedupModal(false)} disabled={dedupLoading} style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', color: '#475569', fontWeight: '600', cursor: 'pointer' }}>
                                Hủy
                            </button>
                            <button type="button" onClick={handleDeduplicate} disabled={dedupLoading} style={{ padding: '9px 18px', borderRadius: '8px', border: 'none', background: '#dc2626', color: '#fff', fontWeight: '700', cursor: dedupLoading ? 'wait' : 'pointer' }}>
                                {dedupLoading ? 'Đang dọn...' : 'Xác nhận dọn trùng'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showForm ? (
                /* FORM THÊM / SỬA */
                <div className="pm-form-card">
                    <div className="pm-form-header">
                        <h3>{editId ? '✏️ Sửa Thông Tin Dịch Vụ' : '✨ Tạo Dịch Vụ Mới'}</h3>
                        <button type="button" onClick={() => setShowForm(false)} className="pm-btn-secondary">
                            Hủy bỏ
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="pm-form-body">
                        <div className="pm-form-grid">
                            
                            <div className="pm-form-group full">
                                <label className="pm-form-label">Tên Dịch Vụ <span>*</span></label>
                                <input 
                                    type="text" name="service_name" value={formData.service_name} onChange={handleInputChange} required 
                                    className="pm-form-input"
                                />
                            </div>
                            
                            <div className="pm-form-group">
                                <label className="pm-form-label">Phân Loại</label>
                                <select 
                                    name="service_type" value={formData.service_type} onChange={handleInputChange} required
                                    className="pm-form-select"
                                >
                                    {categories.filter(c => c !== 'Tất cả').map(c => (
                                        <option key={c} value={c}>{c}</option>
                                    ))}
                                </select>
                            </div>

                            

                            

                            <div className="pm-form-group">
                                <label className="pm-form-label">Đơn Vị Tính</label>
                                <input 
                                    type="text" name="unit" value={formData.unit} onChange={handleInputChange} 
                                    className="pm-form-input"
                                />
                            </div>

                            <div className="pm-form-group">
                                <label className="pm-form-label">Sức Chứa / Số Lượng</label>
                                <input 
                                    type="number" name="capacity" value={formData.capacity} onChange={handleInputChange} 
                                    className="pm-form-input"
                                />
                            </div>

                            <div className="pm-form-group">
                                <label className="pm-form-label">Giá Vốn (Net) (VNĐ)</label>
                                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                    <input 
                                    type="text" name="base_cost" 
                                    value={formData.base_cost ? Number(formData.base_cost).toLocaleString('vi-VN') : ''} 
                                    className="pm-form-input" disabled style={{ backgroundColor: '#f1f5f9' }}
                                />
                                    <span style={{ position: 'absolute', right: '15px', color: '#64748b', fontWeight: 'bold' }}>đ</span>
                                </div>
                            </div>
                            
                            

                            <div className="pm-form-group full">
                                <label className="pm-form-label" style={{ color: '#10b981', fontSize: '15px' }}>💰 Giá Bán Chính Thức (Niêm Yết Cho Khách) <span>*</span></label>
                                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                    <input 
                                    type="text" name="selling_price" 
                                    value={focusedField === 'selling_price' ? (formData.selling_price || '') : (formData.selling_price ? Number(formData.selling_price).toLocaleString('vi-VN') : '')} 
                                    onFocus={() => setFocusedField('selling_price')}
                                    onBlur={() => setFocusedField(null)}
                                    onChange={handleCurrencyChange} 
                                    className="pm-form-input" required
                                    style={{ border: '2px solid #10b981', fontSize: '16px', fontWeight: 'bold' }}
                                />
                                    <span style={{ position: 'absolute', right: '15px', color: '#64748b', fontWeight: 'bold' }}>đ</span>
                                </div>
                            </div>

                            <div className="pm-form-group full">
                                <label className="pm-form-label">Mô Tả Nhanh</label>
                                <textarea 
                                    name="description" value={formData.description} onChange={handleInputChange} rows="3"
                                    className="pm-form-textarea"
                                ></textarea>
                            </div>

                            <div className="pm-form-group full">
                                <label className="pm-form-label">Hình Ảnh Dịch Vụ (Cập nhật nếu cần)</label>
                                {imagePreview ? (
                                    <img src={imagePreview} alt="Preview" className="pm-image-preview" style={{ opacity: 1, marginBottom: '10px' }} />
                                ) : (
                                    <p style={{ fontSize: '14px', color: '#64748b', marginBottom: '10px' }}>Chưa có hình ảnh</p>
                                )}
                                <input 
                                    type="file" 
                                    accept="image/*" 
                                    onChange={(e) => {
                                        const file = e.target.files[0];
                                        if (file) {
                                            setImageFile(file);
                                            setImagePreview(URL.createObjectURL(file));
                                        }
                                    }} 
                                    className="pm-form-input" 
                                    style={{ padding: '5px' }}
                                />
                            </div>
                        </div>

                        <div className="pm-form-footer">
                            {formData.status === 'Pending' ? (
                                <button type="button" onClick={() => handleSubmit(null, 'Active')} className="pm-form-submit" style={{ backgroundColor: '#10b981' }}>
                                    ✅ Duyệt & Đăng Bán
                                </button>
                            ) : (
                                <button type="submit" className="pm-form-submit">
                                    💾 Lưu Thay Đổi
                                </button>
                            )}
                        </div>
                    </form>
                </div>
            ) : (
                <>
                    {/* Toolbar Section */}
                    <div className="pm-toolbar">
                        
                        {/* Search Bar & Destination Filter */}
                        <div style={{ display: 'flex', gap: '15px', flex: 1 }}>
                            <div className="pm-search-box" style={{ flex: 1 }}>
                                <Search size={20} />
                                <input 
                                    type="text"
                                    placeholder="Tìm kiếm dịch vụ hoặc đối tác..."
                                    className="pm-search-input"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                            
                            <select 
                                className="pm-form-select" 
                                style={{ width: '250px', backgroundColor: '#f1f5f9', border: 'none' }}
                                value={selectedDestination}
                                onChange={(e) => setSelectedDestination(e.target.value)}
                            >
                                <option value="">Tất cả điểm đến</option>
                                {destinations.map(d => (
                                    <option key={d.destination_id} value={d.destination_id}>{d.destination_name}</option>
                                ))}
                            </select>
                        </div>

                        {/* Category Filters */}
                        <div className="pm-filters">
                            {categories.map(cat => (
                                <button
                                    key={cat}
                                    onClick={() => setSelectedCategory(cat)}
                                    className={`pm-filter-btn ${selectedCategory === cat ? 'active' : ''}`}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Services Grid */}
                    {filteredServices.length === 0 ? (
                        <div className="pm-empty">
                            <div className="pm-empty-icon">
                                <Package size={32} />
                            </div>
                            <h3>Không tìm thấy phương tiện</h3>
                            <p>Thử thay đổi từ khóa hoặc bộ lọc của bạn.</p>
                        </div>
                    ) : (
                        <div className="pm-grid">
                            {filteredServices.map(service => (
                                <div key={service.service_id} className="pm-card">
                                    
                                    {/* Card Header */}
                                    <div 
                                        className="pm-card-header" 
                                        style={{ 
                                            backgroundColor: service.image_url ? 'transparent' : `${getCategoryColor(service.service_type)}15`,
                                            backgroundImage: service.image_url ? `url("${getImageUrl(service.image_url)}")` : 'none'
                                        }}
                                    >
                                        <div className="pm-badge" style={{ color: getCategoryColor(service.service_type) }}>
                                            <span>{getCategoryIcon(service.service_type)}</span> {service.service_type}
                                        </div>
                                        {service.status === 'Pending' && (
                                            <div className="pm-badge" style={{ backgroundColor: '#fef3c7', color: '#d97706', border: '1px solid #fcd34d', fontWeight: 'bold' }}>
                                                ⏳ Yêu Cầu Duyệt
                                            </div>
                                        )}
                                        {!service.image_url && (
                                            <div className="pm-card-icon">
                                                {getCategoryIcon(service.service_type)}
                                            </div>
                                        )}
                                    </div>

                                    {/* Card Body */}
                                    <div className="pm-card-body">
                                        <h3 className="pm-card-title">{service.service_name}</h3>
                                        
                                        <div className="pm-card-location">
                                            <MapPin size={16} /> {service.destination_name || "Di động / Toàn cục"}
                                        </div>

                                        {/* Partner Badge */}
                                        
                                        
                                        {/* Cost Info */}
                                        <div className="pm-partner-info" style={{ marginTop: '8px', borderTop: 'none', paddingTop: '0' }}>
                                            <div className="pm-partner-label">Giá vốn (Net)</div>
                                            <div style={{ color: '#d97706', fontWeight: 'bold' }}>
                                                {service.proposed_cost ? Number(service.proposed_cost).toLocaleString('vi-VN') : Number(service.base_cost).toLocaleString('vi-VN')} đ 
                                                <span style={{ fontSize: '12px', fontWeight: 'normal', color: '#64748b' }}>
                                                    {service.unit ? ` / ${service.unit}` : ''}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Price & Actions */}
                                        <div className="pm-card-footer">
                                            <div>
                                                <div className="pm-price-label">Giá Bán Lẻ</div>
                                                <div className="pm-price-value" style={{ color: '#10b981' }}>
                                                    {Number(service.selling_price) === 0 
                                                        ? 'Theo báo giá' 
                                                        : `${Number(service.selling_price).toLocaleString('vi-VN')} đ`}
                                                </div>
                                            </div>
                                            
                                            <div className="pm-actions">
                                                <button onClick={() => handleEditClick(service)} className="pm-btn-icon edit" title={service.status === 'Pending' ? "Xét duyệt" : "Xem chi tiết / Cập nhật giá"}>
                                                    <Edit2 size={18} />
                                                </button>
                                                {service.status !== 'Inactive' && (
                                                    <button onClick={() => handleDelete(service.service_id)} className="pm-btn-icon delete" title="Gỡ đăng bán (Tạm ẩn)">
                                                        <Trash2 size={18} />
                                                    </button>
                                                )}
                                                {service.status === 'Inactive' && (
                                                    <span style={{ fontSize: '12px', color: '#ef4444', fontWeight: 'bold', marginLeft: '10px' }}>Đã gỡ</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}
        </div>
    );
};

export default ServiceManagement;
