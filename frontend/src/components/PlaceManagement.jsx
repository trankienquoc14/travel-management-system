import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Search, MapPin, Building2, Plus, Edit2, Trash2, RefreshCw, LayoutGrid, List } from 'lucide-react';
import { getBaseApiUrl, getImageUrl } from '../utils/imageUrl';
import '../styles/PlaceManagement.css'; // MỚI: Dùng CSS tùy chỉnh thay vì Tailwind

const PlaceManagement = () => {
    const [places, setPlaces] = useState([]);
    const [destinations, setDestinations] = useState([]);
    const [partners, setPartners] = useState([]);
    const [loading, setLoading] = useState(true);
    
    // Filter & Search states
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [selectedDestination, setSelectedDestination] = useState('');
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'
    
    // Form states
    const [showForm, setShowForm] = useState(false);
    const [editId, setEditId] = useState(null);
    const [formData, setFormData] = useState({
        place_name: '',
        destination_id: '',
        partner_id: '',
        category: 'Tham quan',
        estimated_price: 0,
        description: '',
        status: 'Active'
    });
    const [imageFile, setImageFile] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);

    const categories = ['All', 'Tham quan', 'Vui chơi', 'Ăn uống', 'Mua sắm', 'Nghỉ dưỡng'];

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
            const token = localStorage.getItem('token');
            const config = { headers: { Authorization: `Bearer ${token}` } };
            
            const baseUrl = getBaseApiUrl();
            const [resPlaces, resDest, resPartners] = await Promise.all([
                axios.get(`${baseUrl}/api/places/all`, config),
                axios.get(`${baseUrl}/api/destinations`, config),
                axios.get(`${baseUrl}/api/partners`, config)
            ]);

            if (resPlaces.data.success) setPlaces(resPlaces.data.data);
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

    const handleAddNewClick = () => {
        setFormData({
            place_name: '',
            destination_id: '',
            partner_id: '',
            category: 'Tham quan',
            estimated_price: 0,
            description: '',
            status: 'Active'
        });
        setImageFile(null);
        setImagePreview(null);
        setEditId(null);
        setShowForm(true);
    };

    const handleEditClick = (place) => {
        setFormData({
            place_name: place.place_name,
            destination_id: place.destination_id || '',
            partner_id: place.partner_id || '',
            category: place.category || 'Tham quan',
            estimated_price: place.estimated_price || 0,
            description: place.description || '',
            status: place.status || 'Active',
            existing_image_url: place.image_url || ''
        });
        setImageFile(null);
        setImagePreview(place.image_url ? getImageUrl(place.image_url) : null);
        setEditId(place.place_id);
        setShowForm(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            const token = localStorage.getItem('token');
            const config = { headers: { Authorization: `Bearer ${token}` } }; // multer sẽ tự xử lý headers khi dùng FormData, axios có thể nhận diện

            const data = new FormData();
            Object.keys(formData).forEach(key => {
                if (formData[key] !== null) {
                    data.append(key, formData[key]);
                }
            });
            if (imageFile) {
                data.append('image', imageFile);
            }

            const baseUrl = getBaseApiUrl();
            if (editId) {
                await axios.put(`${baseUrl}/api/places/${editId}`, data, config);
            } else {
                await axios.post(`${baseUrl}/api/places`, data, config);
            }

            setImageFile(null);
            setImagePreview(null);
            setShowForm(false);
            await fetchData();
        } catch (error) {
            alert('Lỗi: ' + (error.response?.data?.message || error.message));
        }
    };

    const handleImageChange = (e) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setImageFile(file);
            setImagePreview(URL.createObjectURL(file));
        }
    };

    const handleDelete = async (id) => {
        if (window.confirm('Bạn có chắc muốn xóa địa điểm này?')) {
            try {
                const token = localStorage.getItem('token');
                await axios.delete(`${getBaseApiUrl()}/api/places/${id}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                await fetchData();
            } catch (error) {
                alert('Lỗi khi xóa địa điểm');
            }
        }
    };

    // Filter logic
    const filteredPlaces = places.filter(place => {
        const matchSearch = place.place_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            (place.partner_name || '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchCategory = selectedCategory === 'All' || place.category === selectedCategory;
        const matchDestination = selectedDestination === '' || String(place.destination_id) === String(selectedDestination);
        return matchSearch && matchCategory && matchDestination;
    });

    const getCategoryIcon = (cat) => {
        switch(cat) {
            case 'Tham quan': return '🏞️';
            case 'Vui chơi': return '🎢';
            case 'Ăn uống': return '🍽️';
            case 'Mua sắm': return '🛍️';
            case 'Nghỉ dưỡng': return '🏖️';
            default: return '📍';
        }
    };

    const getCategoryColor = (cat) => {
        switch(cat) {
            case 'Tham quan': return '#0ea5e9'; // Blue
            case 'Vui chơi': return '#f59e0b'; // Amber
            case 'Ăn uống': return '#ef4444'; // Red
            case 'Mua sắm': return '#8b5cf6'; // Purple
            case 'Nghỉ dưỡng': return '#10b981'; // Emerald
            default: return '#64748b';
        }
    };

    if (loading) {
        return (
            <div style={{ padding: '48px 24px', textAlign: 'center', color: '#64748b', fontSize: '15px' }}>
                ⏳ Đang tải danh sách địa điểm...
            </div>
        );
    }

    const linkedPartnerCount = places.filter(p => Boolean(p.partner_id)).length;
    const freePlaceCount = places.length - linkedPartnerCount;

    return (
        <div style={{ padding: '24px', background: '#f8fafc', minHeight: '100%' }}>
            
            {/* Header Section */}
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
                    <h2 style={{ fontSize: '22px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
                        📍 Quản Lý Địa Điểm & Dịch Vụ
                    </h2>
                    <p style={{ fontSize: '13px', color: '#64748b', margin: '6px 0 0 0' }}>
                        Quản lý các điểm tham quan, vui chơi và liên kết với đối tác cung cấp.
                    </p>
                </div>
                {!showForm && (
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <button
                            onClick={fetchData}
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
                            onClick={handleAddNewClick}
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
                            Thêm Địa Điểm Mới
                        </button>
                    </div>
                )}
            </div>

            {showForm ? (
                /* FORM THÊM / SỬA (CHUYÊN NGHIỆP, KO DÙNG TAILWIND) */
                <div className="pm-form-card">
                    <div className="pm-form-header">
                        <h3>{editId ? '✏️ Sửa Thông Tin Địa Điểm' : '✨ Tạo Địa Điểm Mới'}</h3>
                        <button type="button" onClick={() => setShowForm(false)} className="pm-btn-secondary">
                            Hủy bỏ
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="pm-form-body">
                        <div className="pm-form-grid">
                            
                            <div className="pm-form-group full">
                                <label className="pm-form-label">Tên Địa Điểm / Dịch Vụ <span>*</span></label>
                                <input 
                                    type="text" name="place_name" value={formData.place_name} onChange={handleInputChange} required 
                                    className="pm-form-input"
                                    placeholder="Ví dụ: Vé cáp treo Sun World"
                                />
                            </div>
                            
                            <div className="pm-form-group">
                                <label className="pm-form-label">Điểm Đến <span>*</span></label>
                                <select 
                                    name="destination_id" value={formData.destination_id} onChange={handleInputChange} required
                                    className="pm-form-select"
                                >
                                    <option value="">-- Lựa chọn điểm đến --</option>
                                    {destinations.map(d => (
                                        <option key={d.destination_id} value={d.destination_id}>{d.destination_name}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="pm-form-group">
                                <label className="pm-form-label">Phân Loại <span>*</span></label>
                                <select 
                                    name="category" value={formData.category} onChange={handleInputChange} required
                                    className="pm-form-select"
                                >
                                    {categories.filter(c => c !== 'All').map(c => (
                                        <option key={c} value={c}>{c}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="pm-form-group">
                                <label className="pm-form-label">Đối Tác Cung Cấp</label>
                                <select 
                                    name="partner_id" value={formData.partner_id} onChange={handleInputChange}
                                    className="pm-form-select"
                                >
                                    <option value="">-- Tự do (Không thuộc đối tác) --</option>
                                    {partners.map(p => (
                                        <option key={p.partner_id} value={p.partner_id}>{p.partner_name} ({p.partner_type})</option>
                                    ))}
                                </select>
                            </div>

                            <div className="pm-form-group">
                                <label className="pm-form-label">Giá Tham Khảo (VNĐ)</label>
                                <input 
                                    type="number" name="estimated_price" value={formData.estimated_price} onChange={handleInputChange} 
                                    className="pm-form-input"
                                    placeholder="0"
                                />
                            </div>

                            <div className="pm-form-group full">
                                <label className="pm-form-label">Mô Tả Nhanh</label>
                                <textarea 
                                    name="description" value={formData.description} onChange={handleInputChange} rows="3"
                                    className="pm-form-textarea"
                                    placeholder="Thông tin thêm về địa điểm này..."
                                ></textarea>
                            </div>

                            <div className="pm-form-group full">
                                <label className="pm-form-label">Hình Ảnh Địa Điểm</label>
                                <input 
                                    type="file" accept="image/*" onChange={handleImageChange}
                                    className="pm-form-file"
                                />
                                {imagePreview && (
                                    <img src={imagePreview} alt="Preview" className="pm-image-preview" />
                                )}
                            </div>
                        </div>

                        <div className="pm-form-footer">
                            <button type="submit" className="pm-form-submit">
                                {editId ? '💾 Lưu Thay Đổi' : 'Xác Nhận Tạo'}
                            </button>
                        </div>
                    </form>
                </div>
            ) : (
                <>
                    {/* KPI Summary Cards */}
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                        gap: '14px',
                        marginBottom: '20px'
                    }}>
                        <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #0194f3' }}>
                            <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Tổng địa điểm</div>
                            <div style={{ fontSize: '24px', fontWeight: '800', color: '#0f172a', marginTop: '6px' }}>{places.length}</div>
                        </div>
                        <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #10b981' }}>
                            <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Có đối tác liên kết</div>
                            <div style={{ fontSize: '24px', fontWeight: '800', color: '#059669', marginTop: '6px' }}>{linkedPartnerCount}</div>
                        </div>
                        <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #f59e0b' }}>
                            <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Địa điểm tự do</div>
                            <div style={{ fontSize: '24px', fontWeight: '800', color: '#d97706', marginTop: '6px' }}>{freePlaceCount}</div>
                        </div>
                        <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #8b5cf6' }}>
                            <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Kết quả đang lọc</div>
                            <div style={{ fontSize: '24px', fontWeight: '800', color: '#6d28d9', marginTop: '6px' }}>{filteredPlaces.length}</div>
                        </div>
                    </div>

                    {/* Toolbar Section */}
                    <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                        background: '#ffffff',
                        padding: '16px 18px',
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        marginBottom: '20px'
                    }}>
                        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                            <div style={{ position: 'relative', flex: '1 1 280px' }}>
                                <Search size={17} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                                <input 
                                    type="text"
                                    placeholder="Tìm kiếm địa điểm hoặc nhà cung cấp..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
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
                            
                            <select 
                                style={{
                                    minWidth: '220px',
                                    padding: '9px 12px',
                                    borderRadius: '8px',
                                    border: '1px solid #cbd5e1',
                                    background: '#f8fafc',
                                    fontSize: '13px',
                                    color: '#0f172a',
                                    outline: 'none'
                                }}
                                value={selectedDestination}
                                onChange={(e) => setSelectedDestination(e.target.value)}
                            >
                                <option value="">Tất cả điểm đến</option>
                                {destinations.map(d => (
                                    <option key={d.destination_id} value={d.destination_id}>{d.destination_name}</option>
                                ))}
                            </select>
                        </div>

                        {/* Category Filters & View Mode Toggle */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                                {categories.map(cat => {
                                    const isActive = selectedCategory === cat;
                                    const count = cat === 'All' ? places.length : places.filter(p => p.category === cat).length;
                                    return (
                                        <button
                                            key={cat}
                                            onClick={() => setSelectedCategory(cat)}
                                            style={{
                                                padding: '7px 14px',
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
                                            {cat === 'All' ? `Tất cả (${count})` : `${cat} (${count})`}
                                        </button>
                                    );
                                })}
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

                    {/* Places Grid or Table */}
                    {filteredPlaces.length === 0 ? (
                        <div style={{
                            background: '#ffffff',
                            borderRadius: '14px',
                            border: '1px dashed #cbd5e1',
                            padding: '48px 24px',
                            textAlign: 'center',
                            color: '#64748b'
                        }}>
                            <MapPin size={36} style={{ color: '#94a3b8', marginBottom: '10px' }} />
                            <h3 style={{ margin: '0 0 6px 0', fontSize: '16px', color: '#334155' }}>Không tìm thấy địa điểm</h3>
                            <p style={{ margin: 0, fontSize: '13px' }}>Thử thay đổi từ khóa hoặc bộ lọc của bạn.</p>
                        </div>
                    ) : viewMode === 'table' ? (
                        <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                <thead>
                                    <tr style={{ background: '#f8fafc', color: '#475569', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                                        <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Mã</th>
                                        <th style={{ padding: '12px 14px', fontWeight: '700' }}>Tên địa điểm</th>
                                        <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Điểm đến</th>
                                        <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Phân loại</th>
                                        <th style={{ padding: '12px 14px', fontWeight: '700' }}>Cung cấp bởi</th>
                                        <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Giá tham khảo</th>
                                        <th style={{ padding: '12px 14px', fontWeight: '700', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredPlaces.map(place => {
                                        const catColor = getCategoryColor(place.category);
                                        return (
                                            <tr key={place.place_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                <td style={{ padding: '12px 14px', fontWeight: '700', color: '#0284c7', whiteSpace: 'nowrap' }}>
                                                    #{place.place_id}
                                                </td>
                                                <td style={{ padding: '12px 14px' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                        {place.image_url && (
                                                            <img
                                                                src={getImageUrl(place.image_url)}
                                                                alt={place.place_name}
                                                                style={{ width: '40px', height: '32px', objectFit: 'cover', borderRadius: '6px', flexShrink: 0 }}
                                                            />
                                                        )}
                                                        <span style={{ fontWeight: '700', color: '#0f172a' }}>{place.place_name}</span>
                                                    </div>
                                                </td>
                                                <td style={{ padding: '12px 14px', color: '#475569', whiteSpace: 'nowrap' }}>
                                                    {place.destination_name}
                                                </td>
                                                <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                                    <span style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '5px',
                                                        padding: '4px 10px',
                                                        borderRadius: '999px',
                                                        background: `${catColor}18`,
                                                        color: catColor,
                                                        fontSize: '12px',
                                                        fontWeight: '700'
                                                    }}>
                                                        <span>{getCategoryIcon(place.category)}</span>
                                                        {place.category}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '12px 14px', color: '#1e293b' }}>
                                                    {place.partner_id ? (
                                                        <span style={{ fontWeight: '600' }}>{place.partner_name}</span>
                                                    ) : (
                                                        <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Tự do (Không đối tác)</span>
                                                    )}
                                                </td>
                                                <td style={{ padding: '12px 14px', fontWeight: '700', color: '#0284c7', whiteSpace: 'nowrap' }}>
                                                    {Number(place.estimated_price) === 0
                                                        ? 'Miễn phí'
                                                        : `${Number(place.estimated_price).toLocaleString('vi-VN')} đ`}
                                                </td>
                                                <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                    <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                                                        <button
                                                            onClick={() => handleEditClick(place)}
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
                                                            onClick={() => handleDelete(place.place_id)}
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
                                                            title="Xóa"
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
                            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
                            gap: '18px'
                        }}>
                            {filteredPlaces.map(place => {
                                const catColor = getCategoryColor(place.category);
                                return (
                                    <div
                                        key={place.place_id}
                                        style={{
                                            background: '#ffffff',
                                            borderRadius: '14px',
                                            border: '1px solid #e2e8f0',
                                            borderTop: `4px solid ${catColor}`,
                                            padding: '18px 20px',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '12px',
                                            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
                                        }}
                                    >
                                        {/* Optional Cover Image (only rendered when image_url exists) */}
                                        {place.image_url && (
                                            <img
                                                src={getImageUrl(place.image_url)}
                                                alt={place.place_name}
                                                style={{
                                                    width: '100%',
                                                    height: '140px',
                                                    objectFit: 'cover',
                                                    borderRadius: '10px',
                                                    border: '1px solid #f1f5f9'
                                                }}
                                            />
                                        )}

                                        {/* Top Row: Category Badge & Destination */}
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                            <span style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '5px',
                                                padding: '4px 10px',
                                                borderRadius: '999px',
                                                background: `${catColor}18`,
                                                color: catColor,
                                                fontSize: '12px',
                                                fontWeight: '700',
                                                whiteSpace: 'nowrap'
                                            }}>
                                                <span>{getCategoryIcon(place.category)}</span>
                                                {place.category}
                                            </span>

                                            <span style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                fontSize: '12px',
                                                fontWeight: '600',
                                                color: '#64748b'
                                            }}>
                                                <MapPin size={13} color="#94a3b8" />
                                                {place.destination_name}
                                            </span>
                                        </div>

                                        {/* Title */}
                                        <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#0f172a', margin: 0, lineHeight: '1.4' }}>
                                            {place.place_name}
                                        </h3>

                                        {/* Partner Info Box */}
                                        <div style={{
                                            background: '#f8fafc',
                                            border: '1px solid #f1f5f9',
                                            borderRadius: '10px',
                                            padding: '10px 14px',
                                            marginTop: 'auto',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '4px'
                                        }}>
                                            <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                                                Cung cấp bởi
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: '600', color: '#1e293b' }}>
                                                {place.partner_id ? (
                                                    <><Building2 size={14} color="#10b981" /> {place.partner_name}</>
                                                ) : (
                                                    <span style={{ color: '#94a3b8', fontStyle: 'italic', fontWeight: '500' }}>Tự do (Không đối tác)</span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Price & Actions */}
                                        <div style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            paddingTop: '10px',
                                            borderTop: '1px solid #f1f5f9',
                                            gap: '8px'
                                        }}>
                                            <div>
                                                <div style={{ fontSize: '11px', fontWeight: '600', color: '#64748b' }}>Giá tham khảo</div>
                                                <div style={{ fontSize: '16px', fontWeight: '800', color: '#0284c7', marginTop: '2px' }}>
                                                    {Number(place.estimated_price) === 0 
                                                        ? 'Miễn phí' 
                                                        : `${Number(place.estimated_price).toLocaleString('vi-VN')} đ`}
                                                </div>
                                            </div>
                                            
                                            <div style={{ display: 'flex', gap: '8px' }}>
                                                <button
                                                    onClick={() => handleEditClick(place)}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '5px',
                                                        padding: '6px 12px',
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
                                                    onClick={() => handleDelete(place.place_id)}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '5px',
                                                        padding: '6px 12px',
                                                        borderRadius: '6px',
                                                        border: 'none',
                                                        background: '#fee2e2',
                                                        color: '#dc2626',
                                                        fontSize: '12px',
                                                        fontWeight: '600',
                                                        cursor: 'pointer'
                                                    }}
                                                    title="Xóa"
                                                >
                                                    <Trash2 size={13} />
                                                    Xóa
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </>
            )}
        </div>
    );
};

export default PlaceManagement;
