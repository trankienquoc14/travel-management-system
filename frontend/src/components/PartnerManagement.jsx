import React, { useEffect, useState } from "react";
import axios from "axios";
import { Search, Plus, Edit2, Trash2, Building2, Phone, MapPin, User, Briefcase, RefreshCw, LayoutGrid, List } from 'lucide-react';

const PartnerManagement = ({ onAddNew, onEdit, refreshTrigger = 0 }) => {
    const [partners, setPartners] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedType, setSelectedType] = useState('All');
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'

    useEffect(() => {
        fetchPartners();
    }, [refreshTrigger]);

    const fetchPartners = async () => {
        setLoading(true);
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get("http://localhost:5000/api/partners", {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
            });
            if (res.data.success) {
                setPartners(res.data.data || []);
            }
        } catch (error) {
            console.error("Lỗi tải đối tác:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm("Bạn có chắc chắn muốn xóa đối tác này?")) return;
        try {
            const token = localStorage.getItem("token");
            await axios.delete(`http://localhost:5000/api/partners/${id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            alert("Đã xóa đối tác thành công!");
            fetchPartners();
        } catch (error) {
            alert(error.response?.data?.message || "Có lỗi xảy ra.");
        }
    };

    const partnerTypes = ['All', ...new Set(partners.map(p => p.partner_type).filter(Boolean))];

    const filteredPartners = partners.filter(p => {
        const keyword = searchTerm.trim().toLowerCase();
        const matchSearch = !keyword ||
            p.partner_name?.toLowerCase().includes(keyword) ||
            p.contact_name?.toLowerCase().includes(keyword) ||
            p.phone?.toLowerCase().includes(keyword) ||
            p.address?.toLowerCase().includes(keyword);
        const matchType = selectedType === 'All' || p.partner_type === selectedType;
        return matchSearch && matchType;
    });

    const getTypeMeta = (type) => {
        const normalized = String(type || '').toLowerCase();
        if (normalized.includes('hotel') || normalized.includes('khách sạn')) {
            return { color: '#0284c7', bg: '#e0f2fe', label: type };
        }
        if (normalized.includes('restaurant') || normalized.includes('nhà hàng')) {
            return { color: '#dc2626', bg: '#fee2e2', label: type };
        }
        if (normalized.includes('transport') || normalized.includes('nhà xe') || normalized.includes('xe')) {
            return { color: '#d97706', bg: '#fef3c7', label: type };
        }
        if (normalized.includes('airline') || normalized.includes('hàng không')) {
            return { color: '#0ea5e9', bg: '#e0f2fe', label: type };
        }
        if (normalized.includes('attraction') || normalized.includes('khu du lịch')) {
            return { color: '#7c3aed', bg: '#ede9fe', label: type };
        }
        return { color: '#475569', bg: '#f1f5f9', label: type || 'Chưa phân loại' };
    };

    const activeCount = partners.filter(p => p.status === 'Active').length;
    const inactiveCount = partners.length - activeCount;

    if (loading) {
        return (
            <div style={{ padding: '48px 24px', textAlign: 'center', color: '#64748b', fontSize: '15px' }}>
                ⏳ Đang tải danh sách đối tác...
            </div>
        );
    }

    return (
        <div style={{ padding: '24px', background: '#f8fafc', minHeight: '100%' }}>
            {/* Header */}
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
                        🤝 Quản Lý Đối Tác
                    </h2>
                    <p style={{ fontSize: '13px', color: '#64748b', margin: '6px 0 0 0' }}>
                        Quản lý mạng lưới đối tác cung cấp dịch vụ và thông tin liên hệ.
                    </p>
                </div>

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button
                        onClick={fetchPartners}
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
                        onClick={onAddNew}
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
                        Thêm Đối Tác Mới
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
                    <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Tổng đối tác</div>
                    <div style={{ fontSize: '24px', fontWeight: '800', color: '#0f172a', marginTop: '6px' }}>{partners.length}</div>
                </div>
                <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #10b981' }}>
                    <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Đang hoạt động</div>
                    <div style={{ fontSize: '24px', fontWeight: '800', color: '#059669', marginTop: '6px' }}>{activeCount}</div>
                </div>
                <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #ef4444' }}>
                    <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Tạm ngưng</div>
                    <div style={{ fontSize: '24px', fontWeight: '800', color: '#dc2626', marginTop: '6px' }}>{inactiveCount}</div>
                </div>
                <div style={{ background: '#fff', padding: '16px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #8b5cf6' }}>
                    <div style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Kết quả đang lọc</div>
                    <div style={{ fontSize: '24px', fontWeight: '800', color: '#6d28d9', marginTop: '6px' }}>{filteredPartners.length}</div>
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
                <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '420px' }}>
                    <Search size={17} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                    <input
                        type="text"
                        placeholder="Tìm kiếm tên đối tác, người liên hệ, SĐT..."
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

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {partnerTypes.map(type => {
                        const isActive = selectedType === type;
                        return (
                            <button
                                key={type}
                                onClick={() => setSelectedType(type)}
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
                                {type === 'All' ? `Tất cả (${partners.length})` : `${type} (${partners.filter(p => p.partner_type === type).length})`}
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

            {/* Partners Grid or Table */}
            {filteredPartners.length === 0 ? (
                <div style={{
                    background: '#ffffff',
                    borderRadius: '14px',
                    border: '1px dashed #cbd5e1',
                    padding: '48px 24px',
                    textAlign: 'center',
                    color: '#64748b'
                }}>
                    <Building2 size={36} style={{ color: '#94a3b8', marginBottom: '10px' }} />
                    <h3 style={{ margin: '0 0 6px 0', fontSize: '16px', color: '#334155' }}>Không tìm thấy đối tác</h3>
                    <p style={{ margin: 0, fontSize: '13px' }}>Thử thay đổi từ khóa hoặc bộ lọc loại đối tác.</p>
                </div>
            ) : viewMode === 'table' ? (
                <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                        <thead>
                            <tr style={{ background: '#f8fafc', color: '#475569', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                                <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Mã</th>
                                <th style={{ padding: '12px 14px', fontWeight: '700' }}>Tên đối tác & Địa chỉ</th>
                                <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Phân loại</th>
                                <th style={{ padding: '12px 14px', fontWeight: '700' }}>Người liên hệ</th>
                                <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Số điện thoại</th>
                                <th style={{ padding: '12px 14px', fontWeight: '700', whiteSpace: 'nowrap' }}>Trạng thái</th>
                                <th style={{ padding: '12px 14px', fontWeight: '700', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredPartners.map(partner => {
                                const typeMeta = getTypeMeta(partner.partner_type);
                                const isActive = partner.status === 'Active';
                                return (
                                    <tr
                                        key={partner.partner_id}
                                        onClick={() => onEdit(partner)}
                                        style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
                                    >
                                        <td style={{ padding: '12px 14px', fontWeight: '700', color: '#0284c7', whiteSpace: 'nowrap' }}>
                                            #{partner.partner_id}
                                        </td>
                                        <td style={{ padding: '12px 14px' }}>
                                            <div style={{ fontWeight: '700', color: '#0f172a' }}>{partner.partner_name}</div>
                                            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                                                {partner.address || 'Chưa cập nhật địa chỉ'}
                                            </div>
                                        </td>
                                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                            <span style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                padding: '4px 10px',
                                                borderRadius: '999px',
                                                background: typeMeta.bg,
                                                color: typeMeta.color,
                                                fontSize: '12px',
                                                fontWeight: '700'
                                            }}>
                                                {typeMeta.label}
                                            </span>
                                        </td>
                                        <td style={{ padding: '12px 14px', fontWeight: '600', color: '#1e293b' }}>
                                            {partner.contact_name || 'Đang cập nhật'}
                                        </td>
                                        <td style={{ padding: '12px 14px', color: '#334155', whiteSpace: 'nowrap' }}>
                                            {partner.phone || 'Đang cập nhật'}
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
                                                {isActive ? '● Hoạt động' : '● Tạm ngưng'}
                                            </span>
                                        </td>
                                        <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                            <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); onEdit(partner); }}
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
                                                    onClick={(e) => { e.stopPropagation(); handleDelete(partner.partner_id); }}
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
                    {filteredPartners.map(partner => {
                        const typeMeta = getTypeMeta(partner.partner_type);
                        const isActive = partner.status === 'Active';
                        return (
                            <div
                                key={partner.partner_id}
                                onClick={() => onEdit(partner)}
                                title="Nhấn để xem / chỉnh sửa thông tin đối tác"
                                style={{
                                    background: '#ffffff',
                                    borderRadius: '14px',
                                    border: '1px solid #e2e8f0',
                                    borderTop: `4px solid ${typeMeta.color}`,
                                    padding: '18px 20px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '14px',
                                    cursor: 'pointer',
                                    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
                                }}
                            >
                                {/* Top Row: Type & Status */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                    <span style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        padding: '4px 10px',
                                        borderRadius: '999px',
                                        background: typeMeta.bg,
                                        color: typeMeta.color,
                                        fontSize: '12px',
                                        fontWeight: '700',
                                        whiteSpace: 'nowrap'
                                    }}>
                                        <Briefcase size={13} />
                                        {typeMeta.label}
                                    </span>

                                    <span style={{
                                        padding: '4px 10px',
                                        borderRadius: '999px',
                                        fontSize: '11px',
                                        fontWeight: '700',
                                        whiteSpace: 'nowrap',
                                        background: isActive ? '#dcfce7' : '#fee2e2',
                                        color: isActive ? '#15803d' : '#b91c1c'
                                    }}>
                                        {isActive ? '● Hoạt động' : '● Tạm ngưng'}
                                    </span>
                                </div>

                                {/* Partner Name & Address */}
                                <div>
                                    <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#0f172a', margin: '0 0 6px 0', lineHeight: '1.4' }}>
                                        {partner.partner_name}
                                    </h3>
                                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', color: '#64748b', fontSize: '13px', lineHeight: '1.4' }}>
                                        <MapPin size={15} style={{ flexShrink: 0, marginTop: '2px', color: '#94a3b8' }} />
                                        <span>{partner.address || 'Chưa cập nhật địa chỉ'}</span>
                                    </div>
                                </div>

                                {/* Contact Info Box */}
                                <div style={{
                                    background: '#f8fafc',
                                    border: '1px solid #f1f5f9',
                                    borderRadius: '10px',
                                    padding: '12px 14px',
                                    marginTop: 'auto',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '6px'
                                }}>
                                    <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                                        Liên hệ đối tác
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13px', fontWeight: '600', color: '#1e293b' }}>
                                        <User size={14} color="#64748b" />
                                        <span>{partner.contact_name || 'Đang cập nhật'}</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13px', color: '#334155' }}>
                                        <Phone size={14} color="#64748b" />
                                        <span>{partner.phone || 'Đang cập nhật'}</span>
                                    </div>
                                </div>

                                {/* Footer Actions */}
                                <div style={{
                                    display: 'flex',
                                    justifyContent: 'flex-end',
                                    gap: '8px',
                                    paddingTop: '10px',
                                    borderTop: '1px solid #f1f5f9'
                                }}>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); onEdit(partner); }}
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
                                        onClick={(e) => { e.stopPropagation(); handleDelete(partner.partner_id); }}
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
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default PartnerManagement;
