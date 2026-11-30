import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { formatVehicleDisplayName } from '../utils/vehicleDisplayHelper';
import { getBaseApiUrl, getImageUrl } from '../utils/imageUrl';
import {
    Search,
    Filter,
    RotateCcw,
    LayoutGrid,
    List,
    ChevronLeft,
    ChevronRight,
    X,
    Eye,
    AlertCircle,
    CheckCircle2,
    Clock,
    User,
    Users,
    Calendar,
    DollarSign,
    MapPin,
    AlertTriangle,
    Layers,
    FileText,
    Check,
    Compass,
    FileCheck2,
    XCircle,
    TrendingUp,
    Car,
    Building2,
    Utensils,
    Info,
    ArrowRight
} from 'lucide-react';

const cleanHotelDisplayName = (name) => {
    if (!name || typeof name !== 'string') return '';
    let cleaned = name.trim();
    const parts = cleaned.split(' - ').map(p => p.trim());
    if (parts.length >= 2 && parts[0].toLowerCase() === parts[1].toLowerCase()) {
        parts.splice(1, 1);
        cleaned = parts.join(' - ');
    }
    return cleaned;
};

const formatMoney = (amount) => {
    if (isNaN(amount) || amount === null || amount === undefined) return '0';
    return Number(amount).toLocaleString('vi-VN');
};

const ManagerApproveTours = () => {
    const API_BASE = getBaseApiUrl();

    // 1. Quản lý Tab & View mode
    const [activeTab, setActiveTab] = useState('custom'); // 'custom' | 'fixed'
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'

    // 2. Dữ liệu danh sách
    const [allCustomTours, setAllCustomTours] = useState([]);
    const [allFixedTours, setAllFixedTours] = useState([]);
    const [loading, setLoading] = useState(true);
    const [destinations, setDestinations] = useState([]);

    // 3. Search, Filter, Sort, Pagination
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('Pending'); // 'Pending', 'Approved', 'Rejected', 'All'
    const [sortBy, setSortBy] = useState('latest'); // 'latest', 'oldest', 'price_desc', 'price_asc'
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 12;

    // 4. State cho Modal xem chi tiết & phê duyệt
    const [selectedTour, setSelectedTour] = useState(null); // Tour Riêng
    const [selectedFixedTour, setSelectedFixedTour] = useState(null); // Tour Cố Định
    const [feedback, setFeedback] = useState('');
    const [isRejecting, setIsRejecting] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);

    useEffect(() => {
        fetchData();
    }, []);

    // Reset trang khi đổi tab hoặc bộ lọc
    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab, statusFilter, searchTerm, sortBy]);

    // FETCH DỮ LIỆU TỪ SERVER
    const fetchData = async () => {
        try {
            setLoading(true);
            const token = localStorage.getItem('token');
            const headers = token ? { Authorization: `Bearer ${token}` } : {};

            const [resCustom, resFixed, resDest] = await Promise.all([
                axios.get(`${API_BASE}/api/custom-tours/requests`, { headers }).catch(() => ({ data: { success: false, data: [] } })),
                axios.get(`${API_BASE}/api/staff/tours`, { headers }).catch(() => ({ data: { success: false, data: [] } })),
                axios.get(`${API_BASE}/api/destinations`, { headers }).catch(() => ({ data: { success: false, data: [] } }))
            ]);

            if (resCustom.data && resCustom.data.success) {
                setAllCustomTours(resCustom.data.data || []);
            }
            if (resFixed.data && resFixed.data.success) {
                setAllFixedTours(resFixed.data.data || []);
            }
            if (resDest.data && resDest.data.success) {
                setDestinations(resDest.data.data || []);
            }
        } catch (error) {
            console.error('Lỗi tải danh sách tour chờ duyệt:', error);
        } finally {
            setLoading(false);
        }
    };

    // Helper trích xuất tên hành trình từ JSON design_data
    const getDestString = (tour) => {
        try {
            const dd = typeof tour.design_data === 'string' ? JSON.parse(tour.design_data) : tour.design_data;
            if (!dd || !dd.days) return tour.destination || 'Chưa xác định';
            const startOriginId = dd.days[0]?.start_destination_id;
            const rawIds = [...new Set(dd.days.map(d => d.end_destination_id).filter(Boolean))];
            const ids = rawIds.filter(id => String(id) !== String(startOriginId));
            const names = ids.map(id => {
                const dest = destinations.find(x => String(x.destination_id) === String(id));
                return dest ? dest.destination_name : '';
            }).filter(Boolean);
            return names.length > 0 ? names.join(' - ') : (tour.destination || 'Chưa xác định');
        } catch (e) {
            return tour.destination || 'Chưa xác định';
        }
    };

    const getDestName = (id, dayObj, isEnd = false, mainTour = null) => {
        if (id !== undefined && id !== null && id !== '') {
            const dest = destinations.find(x => String(x.destination_id) === String(id));
            if (dest) return dest.destination_name;
            if (typeof id === 'string' && isNaN(Number(id))) return id;
        }
        if (dayObj) {
            const targetVal = isEnd 
                ? (dayObj.end_destination_id || dayObj.end_destination || dayObj.end_location)
                : (dayObj.start_destination_id || dayObj.start_destination || dayObj.start_location);
            if (targetVal !== undefined && targetVal !== null && targetVal !== '') {
                const dest = destinations.find(x => String(x.destination_id) === String(targetVal));
                if (dest) return dest.destination_name;
                if (typeof targetVal === 'string' && isNaN(Number(targetVal))) return targetVal;
            }
            if (dayObj.route_title && typeof dayObj.route_title === 'string') {
                const cleanTitle = dayObj.route_title.replace(/^NGÀY\s*\d+\s*[-:]?\s*/i, '').trim();
                if (cleanTitle.includes('-')) {
                    const parts = cleanTitle.split('-').map(s => s.trim());
                    if (!isEnd && parts[0]) return parts[0];
                    if (isEnd && parts[parts.length - 1]) return parts[parts.length - 1];
                }
            }
        }
        if (mainTour) {
            if (!isEnd && (mainTour.start_destination || mainTour.start_location || mainTour.departure_location)) {
                return mainTour.start_destination || mainTour.start_location || mainTour.departure_location;
            }
            if (isEnd && (mainTour.destination || mainTour.destination_name || mainTour.end_destination)) {
                return mainTour.destination || mainTour.destination_name || mainTour.end_destination;
            }
        }
        return isEnd ? 'Điểm đến' : 'Điểm xuất phát';
    };

    const getTransportName = (costCfg, parsedDsg, tourObj) => {
        const st = costCfg?.selectedTransport;
        if (st) return formatVehicleDisplayName(st);
        if (parsedDsg?.fixedServices?.transport && Array.isArray(parsedDsg.fixedServices.transport)) {
            const ft = parsedDsg.fixedServices.transport[0];
            if (ft) return formatVehicleDisplayName(ft);
        }
        if (parsedDsg?.days && Array.isArray(parsedDsg.days)) {
            for (const day of parsedDsg.days) {
                if (day.activities && Array.isArray(day.activities)) {
                    const tAct = day.activities.find(a => a.type === 'Transport' || a.activity_type === 'Transport' || (a.name && (a.name.includes('Di chuyển') || a.name.includes('Xe'))));
                    if (tAct && tAct.name) return formatVehicleDisplayName(tAct.name);
                }
            }
        }
        if (tourObj) {
            const tName = tourObj.transport_name || tourObj.transport || tourObj.vehicle_name || tourObj.vehicle_type;
            if (tName) return formatVehicleDisplayName(tName);
        }
        return 'Xe du lịch chất lượng cao';
    };

    // Helper trạng thái cho Tour Thiết kế riêng
    const getCustomStatusInfo = (tour) => {
        const isPending = tour.status === 'Pending_Manager_Approval' || tour.approval_status === 'Pending_Approval';
        const isCompleted = tour.status === 'Completed';
        const isRejected = tour.approval_status === 'Manager_Rejected' || tour.status === 'Rejected' || tour.approval_status === 'Rejected';
        const isApproved = tour.approval_status === 'Customer_Review' || tour.approval_status === 'Customer_Accepted' || tour.approval_status === 'Approved';

        if (isPending) {
            return {
                label: 'Đợi quản lý duyệt',
                bg: '#fffbeb',
                color: '#b45309',
                border: '#fde68a',
                dotColor: '#f59e0b'
            };
        }
        if (isCompleted) {
            return {
                label: 'Đã hoàn thành',
                bg: '#f0fdf4',
                color: '#15803d',
                border: '#bbf7d0',
                dotColor: '#22c55e'
            };
        }
        if (isRejected) {
            return {
                label: 'Yêu cầu chỉnh sửa',
                bg: '#fef2f2',
                color: '#b91c1c',
                border: '#fecaca',
                dotColor: '#ef4444'
            };
        }
        if (isApproved) {
            return {
                label: 'Đã phê duyệt',
                bg: '#eff6ff',
                color: '#1d4ed8',
                border: '#bfdbfe',
                dotColor: '#3b82f6'
            };
        }
        return {
            label: 'Đang xử lý',
            bg: '#f8fafc',
            color: '#475569',
            border: '#e2e8f0',
            dotColor: '#94a3b8'
        };
    };

    // Helper trạng thái cho Tour Cố định
    const getFixedStatusInfo = (tour) => {
        const isPending = tour.status === 'Pending';
        const isRejected = tour.status === 'Rejected';
        const isActive = tour.status === 'Active';
        const isApproved = tour.status === 'Approved';

        if (isPending) {
            return {
                label: 'Đợi quản lý duyệt',
                bg: '#fffbeb',
                color: '#b45309',
                border: '#fde68a',
                dotColor: '#f59e0b'
            };
        }
        if (isActive) {
            return {
                label: 'Đã mở bán',
                bg: '#ecfdf5',
                color: '#047857',
                border: '#a7f3d0',
                dotColor: '#10b981'
            };
        }
        if (isApproved) {
            return {
                label: 'Đã phê duyệt',
                bg: '#eff6ff',
                color: '#1d4ed8',
                border: '#bfdbfe',
                dotColor: '#3b82f6'
            };
        }
        if (isRejected) {
            return {
                label: 'Đã từ chối',
                bg: '#fef2f2',
                color: '#b91c1c',
                border: '#fecaca',
                dotColor: '#ef4444'
            };
        }
        return {
            label: tour.status || 'Chưa xác định',
            bg: '#f8fafc',
            color: '#475569',
            border: '#e2e8f0',
            dotColor: '#94a3b8'
        };
    };

    // Thống kê KPI thực tế
    const customStats = useMemo(() => {
        const total = allCustomTours.length;
        const pending = allCustomTours.filter(t => t.status === 'Pending_Manager_Approval' || t.approval_status === 'Pending_Approval').length;
        const approved = allCustomTours.filter(t => t.approval_status === 'Customer_Review' || t.approval_status === 'Customer_Accepted' || t.approval_status === 'Approved').length;
        const rejected = allCustomTours.filter(t => t.approval_status === 'Manager_Rejected' || t.status === 'Rejected' || t.approval_status === 'Rejected').length;
        return { total, pending, approved, rejected };
    }, [allCustomTours]);

    const fixedStats = useMemo(() => {
        const total = allFixedTours.length;
        const pending = allFixedTours.filter(t => t.status === 'Pending').length;
        const active = allFixedTours.filter(t => t.status === 'Active' || t.status === 'Approved').length;
        const rejected = allFixedTours.filter(t => t.status === 'Rejected').length;
        return { total, pending, active, rejected };
    }, [allFixedTours]);

    const totalActualPending = customStats.pending + fixedStats.pending;

    // Lọc và tìm kiếm danh sách hiển thị
    const filteredTours = useMemo(() => {
        const list = activeTab === 'custom' ? allCustomTours : allFixedTours;

        return list.filter(item => {
            // Lọc trạng thái
            if (statusFilter !== 'All') {
                if (activeTab === 'custom') {
                    const isPending = item.status === 'Pending_Manager_Approval' || item.approval_status === 'Pending_Approval';
                    const isApproved = item.approval_status === 'Customer_Review' || item.approval_status === 'Customer_Accepted' || item.approval_status === 'Approved';
                    const isRejected = item.approval_status === 'Manager_Rejected' || item.status === 'Rejected' || item.approval_status === 'Rejected';

                    if (statusFilter === 'Pending' && !isPending) return false;
                    if (statusFilter === 'Approved' && !isApproved) return false;
                    if (statusFilter === 'Rejected' && !isRejected) return false;
                } else {
                    const isPending = item.status === 'Pending';
                    const isApproved = item.status === 'Approved' || item.status === 'Active';
                    const isRejected = item.status === 'Rejected';

                    if (statusFilter === 'Pending' && !isPending) return false;
                    if (statusFilter === 'Approved' && !isApproved) return false;
                    if (statusFilter === 'Rejected' && !isRejected) return false;
                }
            }

            // Tìm kiếm
            if (searchTerm.trim()) {
                const term = searchTerm.toLowerCase().trim();
                if (activeTab === 'custom') {
                    const idStr = String(item.request_id || '');
                    const dest = (item.destination || '').toLowerCase();
                    const cust = (item.customer_name || '').toLowerCase();
                    const phone = (item.customer_phone || item.phone || '').toLowerCase();
                    const match = idStr.includes(term) || dest.includes(term) || cust.includes(term) || phone.includes(term);
                    if (!match) return false;
                } else {
                    const idStr = String(item.tour_id || '');
                    const name = (item.tour_name || '').toLowerCase();
                    const dest = (item.destination || '').toLowerCase();
                    const match = idStr.includes(term) || name.includes(term) || dest.includes(term);
                    if (!match) return false;
                }
            }

            return true;
        }).sort((a, b) => {
            if (sortBy === 'price_desc') {
                const pA = activeTab === 'custom' ? Number(a.quoted_price || 0) : Number(a.base_price || 0);
                const pB = activeTab === 'custom' ? Number(b.quoted_price || 0) : Number(b.base_price || 0);
                return pB - pA;
            }
            if (sortBy === 'price_asc') {
                const pA = activeTab === 'custom' ? Number(a.quoted_price || 0) : Number(a.base_price || 0);
                const pB = activeTab === 'custom' ? Number(b.quoted_price || 0) : Number(b.base_price || 0);
                return pA - pB;
            }
            if (sortBy === 'oldest') {
                const idA = activeTab === 'custom' ? Number(a.request_id || 0) : Number(a.tour_id || 0);
                const idB = activeTab === 'custom' ? Number(b.request_id || 0) : Number(b.tour_id || 0);
                return idA - idB;
            }
            // Mặc định: latest
            const idA = activeTab === 'custom' ? Number(a.request_id || 0) : Number(a.tour_id || 0);
            const idB = activeTab === 'custom' ? Number(b.request_id || 0) : Number(b.tour_id || 0);
            return idB - idA;
        });
    }, [activeTab, allCustomTours, allFixedTours, statusFilter, searchTerm, sortBy]);

    // Phân trang
    const totalPages = Math.ceil(filteredTours.length / pageSize) || 1;
    const paginatedTours = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return filteredTours.slice(start, start + pageSize);
    }, [filteredTours, currentPage, pageSize]);

    // ==========================================================
    // CÁC HÀM XỬ LÝ PHÊ DUYỆT / TỪ CHỐI
    // ==========================================================
    const handleApproveCustom = async (quoteId) => {
        if (!window.confirm('Bạn có chắc chắn muốn phê duyệt bản thiết kế này?')) return;
        try {
            setActionLoading(true);
            const token = localStorage.getItem('token');
            await axios.post(`${API_BASE}/api/custom-tours/quotes/${quoteId}/manager-review`, {
                action: 'approve'
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            alert('✅ Đã phê duyệt bản thiết kế thành công!');
            setSelectedTour(null);
            fetchData();
        } catch (error) {
            console.error(error);
            alert('❌ Có lỗi xảy ra khi phê duyệt.');
        } finally {
            setActionLoading(false);
        }
    };

    const handleRejectCustom = async (quoteId) => {
        if (!feedback.trim()) return alert('Vui lòng nhập lý do / yêu cầu chỉnh sửa cho nhân viên!');
        try {
            setActionLoading(true);
            const token = localStorage.getItem('token');
            await axios.post(`${API_BASE}/api/custom-tours/quotes/${quoteId}/manager-review`, {
                action: 'reject',
                manager_note: feedback
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            alert('⚠️ Đã gửi yêu cầu chỉnh sửa lại cho nhân viên!');
            setSelectedTour(null);
            setFeedback('');
            setIsRejecting(false);
            fetchData();
        } catch (error) {
            console.error(error);
            alert('❌ Có lỗi xảy ra khi gửi yêu cầu chỉnh sửa.');
        } finally {
            setActionLoading(false);
        }
    };

    const handleViewFixedDetail = async (tourInfo) => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API_BASE}/api/staff/tours/${tourInfo.tour_id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (res.data && res.data.success) {
                let tourData = res.data.data;
                while (Array.isArray(tourData)) {
                    tourData = tourData[0];
                }
                if (tourData) {
                    setSelectedFixedTour(tourData);
                    setFeedback('');
                    setIsRejecting(false);
                }
            }
        } catch (error) {
            console.error(error);
            alert('Lỗi tải chi tiết tour cố định!');
        }
    };

    const handleUpdateFixedStatus = async (id, status) => {
        const actionName = status === 'Approved' ? 'PHÊ DUYỆT' : 'TỪ CHỐI';
        if (status === 'Rejected' && !feedback.trim()) {
            return alert('Vui lòng nhập lý do từ chối để nhân viên biết và chỉnh sửa!');
        }
        if (!window.confirm(`Bạn chắc chắn muốn ${actionName} tour này chứ?`)) return;
        setActionLoading(true);
        try {
            const token = localStorage.getItem('token');
            await axios.put(`${API_BASE}/api/tours/admin/status/${id}`, {
                status,
                rejection_reason: feedback
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            alert(`✅ Đã ${status === 'Approved' ? 'phê duyệt bản thiết kế' : 'từ chối'} tour cố định thành công!`);
            setSelectedFixedTour(null);
            setFeedback('');
            setIsRejecting(false);
            fetchData();
        } catch (error) {
            console.error(error);
            alert('Lỗi khi cập nhật trạng thái tour cố định!');
        } finally {
            setActionLoading(false);
        }
    };

    return (
        <div style={{
            padding: '24px',
            backgroundColor: '#f8fafc',
            minHeight: 'calc(100vh - 80px)',
            fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
            color: '#0f172a'
        }}>
            {/* 1. HEADER SECTION */}
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '16px',
                marginBottom: '20px'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div style={{
                        width: '46px',
                        height: '46px',
                        borderRadius: '12px',
                        background: 'linear-gradient(135deg, #0194f3 0%, #0070ba 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#fff',
                        boxShadow: '0 4px 12px rgba(1, 148, 243, 0.25)'
                    }}>
                        <FileCheck2 size={24} />
                    </div>
                    <div>
                        <h1 style={{
                            margin: 0,
                            fontSize: '22px',
                            fontWeight: '800',
                            color: '#0f172a',
                            letterSpacing: '-0.3px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px'
                        }}>
                            Phê duyệt Thiết kế Tour
                        </h1>
                        <p style={{ margin: '4px 0 0 0', fontSize: '13.5px', color: '#64748b' }}>
                            Xem xét, thẩm định bảng kê chi phí và phê duyệt các bản thiết kế tour từ đội ngũ nhân viên.
                        </p>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <button
                        onClick={fetchData}
                        disabled={loading}
                        title="Tải lại dữ liệu"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '8px 14px',
                            background: '#fff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '10px',
                            fontSize: '13px',
                            fontWeight: '600',
                            color: '#475569',
                            cursor: 'pointer',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                            transition: 'all 0.15s ease'
                        }}
                    >
                        <RotateCcw size={15} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
                        <span>Làm mới</span>
                    </button>

                    <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: totalActualPending > 0 ? '#fff1f2' : '#ecfdf5',
                        border: totalActualPending > 0 ? '1px solid #fecdd3' : '1px solid #a7f3d0',
                        color: totalActualPending > 0 ? '#be123c' : '#047857',
                        padding: '8px 16px',
                        borderRadius: '10px',
                        fontWeight: '700',
                        fontSize: '13px'
                    }}>
                        <Clock size={16} />
                        <span>Cần duyệt: {totalActualPending} tour</span>
                    </div>
                </div>
            </div>

            {/* 2. STATS KPI CARDS */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '14px',
                marginBottom: '20px'
            }}>
                {activeTab === 'custom' ? (
                    <>
                        <div style={{ background: '#fff', padding: '16px 20px', borderRadius: '14px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <FileText size={20} />
                            </div>
                            <div>
                                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Tổng Hồ Sơ Riêng</div>
                                <div style={{ fontSize: '20px', fontWeight: '800', color: '#0f172a', marginTop: '2px' }}>{customStats.total}</div>
                            </div>
                        </div>

                        <div style={{ background: '#fffbeb', padding: '16px 20px', borderRadius: '14px', border: '1px solid #fde68a', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 2px 4px rgba(245, 158, 11, 0.05)' }}>
                            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <Clock size={20} />
                            </div>
                            <div>
                                <div style={{ fontSize: '12px', color: '#b45309', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Chờ Quản Lý Duyệt</div>
                                <div style={{ fontSize: '20px', fontWeight: '800', color: '#92400e', marginTop: '2px' }}>{customStats.pending}</div>
                            </div>
                        </div>

                        <div style={{ background: '#fff', padding: '16px 20px', borderRadius: '14px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <CheckCircle2 size={20} />
                            </div>
                            <div>
                                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Đã Duyệt / Gửi Khách</div>
                                <div style={{ fontSize: '20px', fontWeight: '800', color: '#047857', marginTop: '2px' }}>{customStats.approved}</div>
                            </div>
                        </div>

                        <div style={{ background: '#fff', padding: '16px 20px', borderRadius: '14px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#fef2f2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <AlertTriangle size={20} />
                            </div>
                            <div>
                                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Yêu Cầu Chỉnh Sửa</div>
                                <div style={{ fontSize: '20px', fontWeight: '800', color: '#b91c1c', marginTop: '2px' }}>{customStats.rejected}</div>
                            </div>
                        </div>
                    </>
                ) : (
                    <>
                        <div style={{ background: '#fff', padding: '16px 20px', borderRadius: '14px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <Layers size={20} />
                            </div>
                            <div>
                                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Tổng Tour Cố Định</div>
                                <div style={{ fontSize: '20px', fontWeight: '800', color: '#0f172a', marginTop: '2px' }}>{fixedStats.total}</div>
                            </div>
                        </div>

                        <div style={{ background: '#fffbeb', padding: '16px 20px', borderRadius: '14px', border: '1px solid #fde68a', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 2px 4px rgba(245, 158, 11, 0.05)' }}>
                            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <Clock size={20} />
                            </div>
                            <div>
                                <div style={{ fontSize: '12px', color: '#b45309', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Chờ Quản Lý Duyệt</div>
                                <div style={{ fontSize: '20px', fontWeight: '800', color: '#92400e', marginTop: '2px' }}>{fixedStats.pending}</div>
                            </div>
                        </div>

                        <div style={{ background: '#fff', padding: '16px 20px', borderRadius: '14px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <CheckCircle2 size={20} />
                            </div>
                            <div>
                                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Đang Mở Bán / Đã Duyệt</div>
                                <div style={{ fontSize: '20px', fontWeight: '800', color: '#047857', marginTop: '2px' }}>{fixedStats.active}</div>
                            </div>
                        </div>

                        <div style={{ background: '#fff', padding: '16px 20px', borderRadius: '14px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#fef2f2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <XCircle size={20} />
                            </div>
                            <div>
                                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Từ Chối Phê Duyệt</div>
                                <div style={{ fontSize: '20px', fontWeight: '800', color: '#b91c1c', marginTop: '2px' }}>{fixedStats.rejected}</div>
                            </div>
                        </div>
                    </>
                )}
            </div>

            {/* 3. CONTROLS BAR: TAB SWITCHER & FILTER & SEARCH */}
            <div style={{
                background: '#fff',
                padding: '14px 18px',
                borderRadius: '14px',
                border: '1px solid #e2e8f0',
                marginBottom: '20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '14px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
            }}>
                {/* Segmented Tab Switcher */}
                <div style={{
                    display: 'inline-flex',
                    background: '#f1f5f9',
                    padding: '3px',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0'
                }}>
                    <button
                        onClick={() => { setActiveTab('custom'); setStatusFilter('Pending'); }}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '8px 16px',
                            borderRadius: '8px',
                            border: 'none',
                            background: activeTab === 'custom' ? '#0194f3' : 'transparent',
                            color: activeTab === 'custom' ? '#fff' : '#64748b',
                            fontWeight: '700',
                            fontSize: '13px',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                        }}
                    >
                        <FileText size={15} />
                        <span>Yêu Cầu Thiết Kế Riêng</span>
                        <span style={{
                            background: activeTab === 'custom' ? 'rgba(255,255,255,0.25)' : '#e2e8f0',
                            color: activeTab === 'custom' ? '#fff' : '#475569',
                            padding: '1px 7px',
                            borderRadius: '10px',
                            fontSize: '11px',
                            fontWeight: '800'
                        }}>
                            {customStats.pending > 0 ? `${customStats.pending} chờ` : allCustomTours.length}
                        </span>
                    </button>

                    <button
                        onClick={() => { setActiveTab('fixed'); setStatusFilter('Pending'); }}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '8px 16px',
                            borderRadius: '8px',
                            border: 'none',
                            background: activeTab === 'fixed' ? '#0194f3' : 'transparent',
                            color: activeTab === 'fixed' ? '#fff' : '#64748b',
                            fontWeight: '700',
                            fontSize: '13px',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                        }}
                    >
                        <Layers size={15} />
                        <span>Sản Phẩm Tour Cố Định</span>
                        <span style={{
                            background: activeTab === 'fixed' ? 'rgba(255,255,255,0.25)' : '#e2e8f0',
                            color: activeTab === 'fixed' ? '#fff' : '#475569',
                            padding: '1px 7px',
                            borderRadius: '10px',
                            fontSize: '11px',
                            fontWeight: '800'
                        }}>
                            {fixedStats.pending > 0 ? `${fixedStats.pending} chờ` : allFixedTours.length}
                        </span>
                    </button>
                </div>

                {/* Filter & Search & View controls */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    {/* Search box */}
                    <div style={{
                        position: 'relative',
                        display: 'flex',
                        alignItems: 'center'
                    }}>
                        <Search size={15} style={{ position: 'absolute', left: '12px', color: '#94a3b8' }} />
                        <input
                            type="text"
                            placeholder={activeTab === 'custom' ? "Tìm theo khách, điểm đến, mã..." : "Tìm theo tên tour, điểm đến..."}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            style={{
                                padding: '8px 32px 8px 34px',
                                border: '1px solid #cbd5e1',
                                borderRadius: '10px',
                                fontSize: '13px',
                                width: '220px',
                                outline: 'none',
                                background: '#f8fafc',
                                transition: 'all 0.15s ease'
                            }}
                        />
                        {searchTerm && (
                            <button
                                onClick={() => setSearchTerm('')}
                                style={{
                                    position: 'absolute',
                                    right: '8px',
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#94a3b8',
                                    cursor: 'pointer',
                                    padding: '2px'
                                }}
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {/* Status Filter */}
                    <div style={{ display: 'flex', alignItems: 'center', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '6px 12px' }}>
                        <Filter size={14} style={{ color: '#64748b', marginRight: '6px' }} />
                        <span style={{ fontSize: '12.5px', color: '#64748b', fontWeight: '600', marginRight: '6px' }}>Lọc:</span>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            style={{
                                border: 'none',
                                background: 'transparent',
                                outline: 'none',
                                fontSize: '13px',
                                fontWeight: '700',
                                color: '#0f172a',
                                cursor: 'pointer',
                                paddingRight: '8px'
                            }}
                        >
                            <option value="Pending">⏳ Cần duyệt ({activeTab === 'custom' ? customStats.pending : fixedStats.pending})</option>
                            <option value="Approved">✅ Đã phê duyệt</option>
                            <option value="Rejected">❌ Đã từ chối / Cần sửa</option>
                            <option value="All">Tất cả trạng thái</option>
                        </select>
                    </div>

                    {/* Sort */}
                    <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        style={{
                            padding: '8px 12px',
                            border: '1px solid #cbd5e1',
                            borderRadius: '10px',
                            fontSize: '13px',
                            fontWeight: '600',
                            color: '#334155',
                            background: '#f8fafc',
                            outline: 'none',
                            cursor: 'pointer'
                        }}
                    >
                        <option value="latest">Mới nhất</option>
                        <option value="oldest">Cũ nhất</option>
                        <option value="price_desc">Giá cao nhất</option>
                        <option value="price_asc">Giá thấp nhất</option>
                    </select>

                    {/* View Mode Toggle */}
                    <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: '3px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                        <button
                            onClick={() => setViewMode('grid')}
                            title="Dạng lưới"
                            style={{
                                padding: '6px 10px',
                                borderRadius: '7px',
                                border: 'none',
                                background: viewMode === 'grid' ? '#fff' : 'transparent',
                                color: viewMode === 'grid' ? '#0194f3' : '#64748b',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                boxShadow: viewMode === 'grid' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
                            }}
                        >
                            <LayoutGrid size={16} />
                        </button>
                        <button
                            onClick={() => setViewMode('table')}
                            title="Dạng bảng ERP"
                            style={{
                                padding: '6px 10px',
                                borderRadius: '7px',
                                border: 'none',
                                background: viewMode === 'table' ? '#fff' : 'transparent',
                                color: viewMode === 'table' ? '#0194f3' : '#64748b',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                boxShadow: viewMode === 'table' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
                            }}
                        >
                            <List size={16} />
                        </button>
                    </div>
                </div>
            </div>

            {/* 4. CONTENT AREA: GRID HOẶC TABLE */}
            {loading ? (
                <div style={{
                    background: '#fff',
                    borderRadius: '14px',
                    padding: '60px 20px',
                    textAlign: 'center',
                    border: '1px solid #e2e8f0',
                    color: '#64748b'
                }}>
                    <RotateCcw size={28} style={{ animation: 'spin 1s linear infinite', color: '#0194f3', marginBottom: '12px' }} />
                    <div style={{ fontSize: '15px', fontWeight: '600' }}>Đang tải danh sách thiết kế tour...</div>
                </div>
            ) : filteredTours.length === 0 ? (
                <div style={{
                    background: '#fff',
                    borderRadius: '14px',
                    padding: '60px 20px',
                    textAlign: 'center',
                    border: '1px dashed #cbd5e1',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                }}>
                    <div style={{
                        width: '64px',
                        height: '64px',
                        borderRadius: '50%',
                        background: '#f0fdf4',
                        color: '#16a34a',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 16px auto'
                    }}>
                        <CheckCircle2 size={32} />
                    </div>
                    <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: '800', color: '#1e293b' }}>
                        Tuyệt vời, không có bản thiết kế nào tồn đọng!
                    </h3>
                    <p style={{ margin: 0, fontSize: '14px', color: '#64748b', maxWidth: '460px', marginLeft: 'auto', marginRight: 'auto' }}>
                        Tất cả các bản thiết kế trong mục này đã được xử lý hoặc không có kết quả phù hợp với bộ lọc hiện tại.
                    </p>
                </div>
            ) : viewMode === 'grid' ? (
                /* ================= DẠNG LƯỚI (GRID VIEW) ================= */
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
                    gap: '20px'
                }}>
                    {activeTab === 'custom' ? (
                        paginatedTours.map((tour) => {
                            const statusInfo = getCustomStatusInfo(tour);
                            const isPending = tour.status === 'Pending_Manager_Approval' || tour.approval_status === 'Pending_Approval';
                            const depDate = tour.departure_date ? new Date(tour.departure_date).toLocaleDateString('vi-VN') : 'Linh hoạt';

                            return (
                                <div
                                    key={tour.request_id}
                                    style={{
                                        background: '#fff',
                                        borderRadius: '16px',
                                        border: isPending ? '1.5px solid #fde68a' : '1px solid #e2e8f0',
                                        padding: '20px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        boxShadow: isPending ? '0 4px 16px rgba(245, 158, 11, 0.08)' : '0 2px 8px rgba(0,0,0,0.03)',
                                        transition: 'all 0.2s ease',
                                        position: 'relative'
                                    }}
                                >
                                    {/* Card Header: Tag & Status */}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                                        <div style={{
                                            background: '#f1f5f9',
                                            color: '#475569',
                                            padding: '4px 10px',
                                            borderRadius: '8px',
                                            fontSize: '12px',
                                            fontWeight: '700',
                                            letterSpacing: '0.3px'
                                        }}>
                                            #REQ-{tour.request_id}
                                        </div>

                                        <div style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '6px',
                                            background: statusInfo.bg,
                                            color: statusInfo.color,
                                            border: `1px solid ${statusInfo.border}`,
                                            padding: '4px 10px',
                                            borderRadius: '20px',
                                            fontSize: '12px',
                                            fontWeight: '700'
                                        }}>
                                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: statusInfo.dotColor }} />
                                            <span>{statusInfo.label}</span>
                                        </div>
                                    </div>

                                    {/* Destination Title */}
                                    <h3 style={{
                                        margin: '0 0 12px 0',
                                        fontSize: '18px',
                                        fontWeight: '800',
                                        color: '#0f172a',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px'
                                    }}>
                                        <MapPin size={18} style={{ color: '#0194f3', flexShrink: 0 }} />
                                        <span>{tour.destination || 'Tour Thiết Kế Riêng'}</span>
                                    </h3>

                                    {/* Metadata Details */}
                                    <div style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '9px',
                                        fontSize: '13.5px',
                                        color: '#475569',
                                        flex: 1,
                                        background: '#f8fafc',
                                        padding: '14px',
                                        borderRadius: '12px',
                                        border: '1px solid #f1f5f9',
                                        marginBottom: '16px'
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b' }}>
                                                <User size={14} /> Khách hàng:
                                            </span>
                                            <strong style={{ color: '#1e293b' }}>{tour.customer_name || 'Khách vãng lai'}</strong>
                                        </div>

                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b' }}>
                                                <Users size={14} /> Số lượng đoàn:
                                            </span>
                                            <strong style={{ color: '#1e293b' }}>{tour.people_count || 1} người</strong>
                                        </div>

                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b' }}>
                                                <Calendar size={14} /> Ngày khởi hành:
                                            </span>
                                            <strong style={{ color: '#1e293b' }}>{depDate}</strong>
                                        </div>

                                        <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '8px', marginTop: '2px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b' }}>
                                                <DollarSign size={14} /> Giá đề xuất:
                                            </span>
                                            <strong style={{ fontSize: '15px', color: '#16a34a', fontWeight: '800' }}>
                                                {formatMoney(tour.quoted_price || 0)} đ
                                            </strong>
                                        </div>
                                    </div>

                                    {/* Footer Button */}
                                    <button
                                        onClick={() => { setSelectedTour(tour); setFeedback(''); setIsRejecting(false); }}
                                        style={{
                                            width: '100%',
                                            padding: '11px 16px',
                                            borderRadius: '10px',
                                            border: 'none',
                                            background: isPending ? 'linear-gradient(135deg, #0194f3 0%, #0070ba 100%)' : '#1e293b',
                                            color: '#fff',
                                            fontWeight: '700',
                                            fontSize: '13.5px',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '8px',
                                            boxShadow: isPending ? '0 3px 10px rgba(1, 148, 243, 0.2)' : 'none',
                                            transition: 'all 0.15s ease'
                                        }}
                                    >
                                        {isPending ? (
                                            <>
                                                <FileCheck2 size={16} />
                                                <span>Thẩm định & Phê duyệt</span>
                                            </>
                                        ) : (
                                            <>
                                                <Eye size={16} />
                                                <span>Xem chi tiết hồ sơ</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            );
                        })
                    ) : (
                        paginatedTours.map((tour) => {
                            const statusInfo = getFixedStatusInfo(tour);
                            const isPending = tour.status === 'Pending';
                            const coverImg = getImageUrl(tour.image_url);

                            return (
                                <div
                                    key={tour.tour_id}
                                    style={{
                                        background: '#fff',
                                        borderRadius: '16px',
                                        border: isPending ? '1.5px solid #fde68a' : '1px solid #e2e8f0',
                                        overflow: 'hidden',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        boxShadow: isPending ? '0 4px 16px rgba(245, 158, 11, 0.08)' : '0 2px 8px rgba(0,0,0,0.03)',
                                        transition: 'all 0.2s ease'
                                    }}
                                >
                                    {/* Cover Image & Duration badge */}
                                    <div style={{ height: '150px', width: '100%', position: 'relative', overflow: 'hidden' }}>
                                        <img
                                            src={coverImg}
                                            alt={tour.tour_name}
                                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                        />
                                        <div style={{ position: 'absolute', top: '12px', left: '12px' }}>
                                            <span style={{
                                                background: 'rgba(15, 23, 42, 0.75)',
                                                backdropFilter: 'blur(4px)',
                                                color: '#fff',
                                                padding: '4px 10px',
                                                borderRadius: '8px',
                                                fontSize: '11px',
                                                fontWeight: '700',
                                                letterSpacing: '0.3px'
                                            }}>
                                                #TOUR-{tour.tour_id}
                                            </span>
                                        </div>

                                        <div style={{ position: 'absolute', top: '12px', right: '12px' }}>
                                            <span style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '5px',
                                                background: statusInfo.bg,
                                                color: statusInfo.color,
                                                border: `1px solid ${statusInfo.border}`,
                                                padding: '4px 10px',
                                                borderRadius: '20px',
                                                fontSize: '11px',
                                                fontWeight: '800'
                                            }}>
                                                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: statusInfo.dotColor }} />
                                                <span>{statusInfo.label}</span>
                                            </span>
                                        </div>

                                        <div style={{
                                            position: 'absolute',
                                            bottom: '10px',
                                            left: '12px',
                                            background: 'rgba(0, 0, 0, 0.65)',
                                            backdropFilter: 'blur(4px)',
                                            color: '#fff',
                                            padding: '3px 8px',
                                            borderRadius: '6px',
                                            fontSize: '11.5px',
                                            fontWeight: '600'
                                        }}>
                                            ⏱️ {tour.duration_days || 1}N{Math.max(0, (tour.duration_days || 1) - 1)}Đ
                                        </div>
                                    </div>

                                    {/* Body */}
                                    <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                                        <h3 style={{
                                            margin: '0 0 10px 0',
                                            fontSize: '17px',
                                            fontWeight: '800',
                                            color: '#0f172a',
                                            lineHeight: '1.35',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            display: '-webkit-box',
                                            WebkitLineClamp: 2,
                                            WebkitBoxOrient: 'vertical'
                                        }}>
                                            {tour.tour_name}
                                        </h3>

                                        <div style={{
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '8px',
                                            fontSize: '13px',
                                            color: '#475569',
                                            flex: 1,
                                            marginBottom: '16px'
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <Compass size={14} style={{ color: '#0194f3', flexShrink: 0 }} />
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    <strong>Tuyến:</strong> {getDestString(tour)}
                                                </span>
                                            </div>

                                            <div style={{
                                                fontSize: '12.5px',
                                                color: '#64748b',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                                display: '-webkit-box',
                                                WebkitLineClamp: 2,
                                                WebkitBoxOrient: 'vertical',
                                                lineHeight: '1.4'
                                            }}>
                                                {tour.description || 'Chưa có thông tin mô tả chi tiết'}
                                            </div>

                                            <div style={{
                                                marginTop: 'auto',
                                                paddingTop: '10px',
                                                borderTop: '1px solid #f1f5f9',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between'
                                            }}>
                                                <span style={{ fontSize: '12px', color: '#64748b' }}>Giá bán công bố:</span>
                                                <strong style={{ fontSize: '16px', color: '#ea580c', fontWeight: '800' }}>
                                                    {formatMoney(tour.base_price || 0)} đ
                                                </strong>
                                            </div>
                                        </div>

                                        <button
                                            onClick={() => handleViewFixedDetail(tour)}
                                            style={{
                                                width: '100%',
                                                padding: '11px 16px',
                                                borderRadius: '10px',
                                                border: 'none',
                                                background: isPending ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : '#1e293b',
                                                color: '#fff',
                                                fontWeight: '700',
                                                fontSize: '13.5px',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: '8px',
                                                boxShadow: isPending ? '0 3px 10px rgba(16, 185, 129, 0.2)' : 'none',
                                                transition: 'all 0.15s ease'
                                            }}
                                        >
                                            {isPending ? (
                                                <>
                                                    <FileCheck2 size={16} />
                                                    <span>Thẩm định Sản phẩm</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Eye size={16} />
                                                    <span>Xem chi tiết thiết kế</span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            ) : (
                /* ================= DẠNG BẢNG ERP (TABLE VIEW) ================= */
                <div style={{
                    background: '#fff',
                    borderRadius: '14px',
                    border: '1px solid #e2e8f0',
                    overflow: 'hidden',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                }}>
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
                            <thead>
                                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                                    <th style={{ padding: '12px 16px', fontWeight: '700' }}>Mã</th>
                                    <th style={{ padding: '12px 16px', fontWeight: '700' }}>
                                        {activeTab === 'custom' ? 'Điểm đến / Khách hàng' : 'Tên tour & Tuyến hành trình'}
                                    </th>
                                    <th style={{ padding: '12px 16px', fontWeight: '700' }}>
                                        {activeTab === 'custom' ? 'Số khách & Ngày đi' : 'Thời lượng'}
                                    </th>
                                    <th style={{ padding: '12px 16px', fontWeight: '700', textAlign: 'right' }}>
                                        {activeTab === 'custom' ? 'Giá đề xuất' : 'Giá công bố'}
                                    </th>
                                    <th style={{ padding: '12px 16px', fontWeight: '700', textAlign: 'center' }}>Trạng thái</th>
                                    <th style={{ padding: '12px 16px', fontWeight: '700', textAlign: 'center' }}>Thao tác</th>
                                </tr>
                            </thead>
                            <tbody>
                                {activeTab === 'custom' ? (
                                    paginatedTours.map((tour) => {
                                        const statusInfo = getCustomStatusInfo(tour);
                                        const isPending = tour.status === 'Pending_Manager_Approval' || tour.approval_status === 'Pending_Approval';
                                        const depDate = tour.departure_date ? new Date(tour.departure_date).toLocaleDateString('vi-VN') : 'Linh hoạt';

                                        return (
                                            <tr
                                                key={tour.request_id}
                                                style={{
                                                    borderBottom: '1px solid #f1f5f9',
                                                    transition: 'background 0.15s ease',
                                                    background: isPending ? '#fffdf7' : 'transparent'
                                                }}
                                            >
                                                <td style={{ padding: '14px 16px', fontWeight: '700', color: '#0194f3' }}>
                                                    #REQ-{tour.request_id}
                                                </td>
                                                <td style={{ padding: '14px 16px' }}>
                                                    <div style={{ fontWeight: '700', color: '#0f172a' }}>{tour.destination}</div>
                                                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                                                        Khách: <strong>{tour.customer_name || 'Khách vãng lai'}</strong>
                                                    </div>
                                                </td>
                                                <td style={{ padding: '14px 16px' }}>
                                                    <div style={{ color: '#334155' }}><strong>{tour.people_count || 1}</strong> người</div>
                                                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>Khởi hành: {depDate}</div>
                                                </td>
                                                <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: '800', color: '#16a34a' }}>
                                                    {formatMoney(tour.quoted_price || 0)} đ
                                                </td>
                                                <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                                                    <span style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '5px',
                                                        background: statusInfo.bg,
                                                        color: statusInfo.color,
                                                        border: `1px solid ${statusInfo.border}`,
                                                        padding: '3px 9px',
                                                        borderRadius: '20px',
                                                        fontSize: '12px',
                                                        fontWeight: '700'
                                                    }}>
                                                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: statusInfo.dotColor }} />
                                                        <span>{statusInfo.label}</span>
                                                    </span>
                                                </td>
                                                <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                                                    <button
                                                        onClick={() => { setSelectedTour(tour); setFeedback(''); setIsRejecting(false); }}
                                                        style={{
                                                            padding: '6px 12px',
                                                            borderRadius: '8px',
                                                            border: 'none',
                                                            background: isPending ? '#0194f3' : '#1e293b',
                                                            color: '#fff',
                                                            fontSize: '12.5px',
                                                            fontWeight: '700',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '5px'
                                                        }}
                                                    >
                                                        {isPending ? <FileCheck2 size={13} /> : <Eye size={13} />}
                                                        <span>{isPending ? 'Phê duyệt' : 'Xem'}</span>
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    paginatedTours.map((tour) => {
                                        const statusInfo = getFixedStatusInfo(tour);
                                        const isPending = tour.status === 'Pending';

                                        return (
                                            <tr
                                                key={tour.tour_id}
                                                style={{
                                                    borderBottom: '1px solid #f1f5f9',
                                                    transition: 'background 0.15s ease',
                                                    background: isPending ? '#fffdf7' : 'transparent'
                                                }}
                                            >
                                                <td style={{ padding: '14px 16px', fontWeight: '700', color: '#047857' }}>
                                                    #TOUR-{tour.tour_id}
                                                </td>
                                                <td style={{ padding: '14px 16px' }}>
                                                    <div style={{ fontWeight: '700', color: '#0f172a' }}>{tour.tour_name}</div>
                                                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                                                        {getDestString(tour)}
                                                    </div>
                                                </td>
                                                <td style={{ padding: '14px 16px', color: '#334155' }}>
                                                    <strong>{tour.duration_days || 1} Ngày {Math.max(0, (tour.duration_days || 1) - 1)} Đêm</strong>
                                                </td>
                                                <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: '800', color: '#ea580c' }}>
                                                    {formatMoney(tour.base_price || 0)} đ
                                                </td>
                                                <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                                                    <span style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '5px',
                                                        background: statusInfo.bg,
                                                        color: statusInfo.color,
                                                        border: `1px solid ${statusInfo.border}`,
                                                        padding: '3px 9px',
                                                        borderRadius: '20px',
                                                        fontSize: '12px',
                                                        fontWeight: '700'
                                                    }}>
                                                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: statusInfo.dotColor }} />
                                                        <span>{statusInfo.label}</span>
                                                    </span>
                                                </td>
                                                <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                                                    <button
                                                        onClick={() => handleViewFixedDetail(tour)}
                                                        style={{
                                                            padding: '6px 12px',
                                                            borderRadius: '8px',
                                                            border: 'none',
                                                            background: isPending ? '#10b981' : '#1e293b',
                                                            color: '#fff',
                                                            fontSize: '12.5px',
                                                            fontWeight: '700',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '5px'
                                                        }}
                                                    >
                                                        {isPending ? <FileCheck2 size={13} /> : <Eye size={13} />}
                                                        <span>{isPending ? 'Thẩm định' : 'Xem'}</span>
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* 5. PHÂN TRANG HIỆN ĐẠI */}
            {filteredTours.length > pageSize && (
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: '20px',
                    padding: '12px 18px',
                    background: '#fff',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    flexWrap: 'wrap',
                    gap: '12px'
                }}>
                    <span style={{ fontSize: '13px', color: '#64748b' }}>
                        Hiển thị <strong>{(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, filteredTours.length)}</strong> trên tổng số <strong>{filteredTours.length}</strong> bản thiết kế
                    </span>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                            style={{
                                padding: '6px 10px',
                                borderRadius: '8px',
                                border: '1px solid #cbd5e1',
                                background: currentPage === 1 ? '#f8fafc' : '#fff',
                                color: currentPage === 1 ? '#94a3b8' : '#334155',
                                cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                                display: 'flex',
                                alignItems: 'center'
                            }}
                        >
                            <ChevronLeft size={16} />
                        </button>

                        {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                            <button
                                key={p}
                                onClick={() => setCurrentPage(p)}
                                style={{
                                    padding: '6px 12px',
                                    borderRadius: '8px',
                                    border: p === currentPage ? '1px solid #0194f3' : '1px solid #cbd5e1',
                                    background: p === currentPage ? '#0194f3' : '#fff',
                                    color: p === currentPage ? '#fff' : '#334155',
                                    fontWeight: p === currentPage ? '700' : '500',
                                    fontSize: '13px',
                                    cursor: 'pointer'
                                }}
                            >
                                {p}
                            </button>
                        ))}

                        <button
                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                            disabled={currentPage === totalPages}
                            style={{
                                padding: '6px 10px',
                                borderRadius: '8px',
                                border: '1px solid #cbd5e1',
                                background: currentPage === totalPages ? '#f8fafc' : '#fff',
                                color: currentPage === totalPages ? '#94a3b8' : '#334155',
                                cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                                display: 'flex',
                                alignItems: 'center'
                            }}
                        >
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
            )}

            {/* ========================================================= */}
            {/* MODAL XEM CHI TIẾT & DUYỆT TOUR RIÊNG                    */}
            {/* ========================================================= */}
            {selectedTour && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.65)',
                    backdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 1000,
                    padding: '20px'
                }}>
                    <div style={{
                        background: '#fff',
                        borderRadius: '18px',
                        width: '100%',
                        maxWidth: '1200px',
                        maxHeight: '92vh',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        overflow: 'hidden'
                    }}>
                        {/* Modal Header */}
                        <div style={{
                            padding: '18px 24px',
                            borderBottom: '1px solid #e2e8f0',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            background: '#f8fafc'
                        }}>
                            <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <h3 style={{ margin: 0, fontSize: '19px', fontWeight: '800', color: '#0f172a' }}>
                                        Thẩm định Bản thiết kế: {selectedTour.destination}
                                    </h3>
                                    <span style={{
                                        background: '#eff6ff',
                                        color: '#1d4ed8',
                                        padding: '3px 9px',
                                        borderRadius: '8px',
                                        fontSize: '12px',
                                        fontWeight: '700'
                                    }}>
                                        #REQ-{selectedTour.request_id}
                                    </span>
                                </div>
                                <p style={{ margin: '3px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                                    Kiểm tra lịch trình thực tế, chi phí cấu thành và xác nhận giá duyệt cho khách hàng.
                                </p>
                            </div>

                            <button
                                onClick={() => { setSelectedTour(null); setIsRejecting(false); }}
                                style={{
                                    border: 'none',
                                    background: '#e2e8f0',
                                    borderRadius: '50%',
                                    width: '32px',
                                    height: '32px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#475569',
                                    cursor: 'pointer'
                                }}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div style={{ overflowY: 'auto', padding: '24px', flex: 1 }}>
                            {(() => {
                                let prefs = {};
                                if (typeof selectedTour.preferences === 'string') {
                                    try { prefs = JSON.parse(selectedTour.preferences); } catch (e) {}
                                } else if (typeof selectedTour.preferences === 'object') {
                                    prefs = selectedTour.preferences || {};
                                }

                                const hotelReq = cleanHotelDisplayName(prefs.hotelName || prefs.accommodation || '');
                                const transportReq = prefs.transportName || prefs.transport || '';
                                const noteReq = prefs.notes || prefs.note || '';
                                const budget = selectedTour.budget || 0;

                                let parsedItinerary = null;
                                try {
                                    parsedItinerary = typeof selectedTour.proposed_itinerary === 'string'
                                        ? JSON.parse(selectedTour.proposed_itinerary)
                                        : selectedTour.proposed_itinerary;
                                } catch (e) {}

                                if (!parsedItinerary || !parsedItinerary.costConfig) {
                                    return <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>Không có dữ liệu thiết kế hợp lệ.</div>;
                                }

                                const costConfig = parsedItinerary.costConfig;
                                const pA = prefs.participantBreakdown?.adults || selectedTour.people_count || costConfig.minimumPax || 1;
                                const pC = prefs.participantBreakdown?.children || 0;
                                const pT = prefs.participantBreakdown?.toddlers || 0;
                                const pI = prefs.participantBreakdown?.infants || 0;

                                const sC = costConfig.ageMultiplier?.child || { percent: 0, fixed_surcharge: 0 };
                                const sT = costConfig.ageMultiplier?.toddler || { percent: 0, fixed_surcharge: 0 };
                                const sI = costConfig.ageMultiplier?.infant || { percent: 0, fixed_surcharge: 0 };

                                const prA = selectedTour.quoted_price || 0;
                                const prC = (prA * (sC.percent || 0) / 100) + Number(sC.fixed_surcharge || 0);
                                const prT = (prA * (sT.percent || 0) / 100) + Number(sT.fixed_surcharge || 0);
                                const prI = (prA * (sI.percent || 0) / 100) + Number(sI.fixed_surcharge || 0);

                                const totalA = pA * prA;
                                const totalC = pC * prC;
                                const totalT = pT * prT;
                                const totalI = pI * prI;
                                const grandTotalRevenue = totalA + totalC + totalT + totalI;

                                const costA = selectedTour.base_cost || 0;
                                const costC = costA * (sC.percent || 0) / 100;
                                const costT = costA * (sT.percent || 0) / 100;
                                const costI = costA * (sI.percent || 0) / 100;
                                const grandTotalCost = (pA * costA) + (pC * costC) + (pT * costT) + (pI * costI);
                                const grandTotalProfit = grandTotalRevenue - grandTotalCost;

                                const days = parsedItinerary.days || [];
                                const totalDays = days.length || 1;
                                let autoAccommodationCost = 0;
                                let autoTicketsCost = 0;
                                let includedBreakfast = 0;
                                let includedLunch = 0;
                                let includedDinner = 0;

                                days.forEach(day => {
                                    if (day.accommodation && day.accommodation.price) autoAccommodationCost += Number(day.accommodation.price);
                                    if (day.meals?.breakfast === true || day.meals?.breakfast === 'external') includedBreakfast++;
                                    if (day.meals?.lunch === true || day.meals?.lunch === 'external') includedLunch++;
                                    if (day.meals?.dinner === true || day.meals?.dinner === 'external') includedDinner++;
                                    if (Array.isArray(day.activities)) {
                                        day.activities.forEach(act => {
                                            if (act && act.price) autoTicketsCost += Number(act.price || 0);
                                        });
                                    }
                                });

                                const accommodationPerPax = autoAccommodationCost / 2;
                                const selectedTransport = costConfig.selectedTransport || parsedItinerary?.proposedServices?.transport;
                                let fixedTransport = Number(costConfig.fixed?.transport || 0);
                                if (!fixedTransport && selectedTransport) {
                                    const dailyRate = Number(
                                        selectedTransport.base_cost ||
                                        selectedTransport.price ||
                                        selectedTransport.pricePerDay ||
                                        selectedTransport.assignedVehicle?.base_cost ||
                                        selectedTransport.assignedVehicle?.price ||
                                        parsedItinerary?.adjTransportCost ||
                                        0
                                    );
                                    if (dailyRate > 0) fixedTransport = dailyRate * totalDays;
                                }
                                const variableTickets = autoTicketsCost + Number(costConfig.variable?.tickets || 0);
                                const countBreakfast = costConfig.variable?.countBreakfast !== undefined ? Number(costConfig.variable.countBreakfast) : includedBreakfast;
                                const countLunch = costConfig.variable?.countLunch !== undefined ? Number(costConfig.variable.countLunch) : includedLunch;
                                const countDinner = costConfig.variable?.countDinner !== undefined ? Number(costConfig.variable.countDinner) : includedDinner;

                                const firstDay = days[0] || {};
                                const lastDay = days[days.length - 1] || {};
                                const startDay1 = getDestName(firstDay.start_destination_id, firstDay, false, selectedTour);
                                const endDay1 = getDestName(firstDay.end_destination_id, firstDay, true, selectedTour);
                                let startLastDay = getDestName(lastDay.start_destination_id, lastDay, false, selectedTour);
                                let endLastDay = getDestName(lastDay.end_destination_id, lastDay, true, selectedTour);

                                if (startLastDay === 'Điểm xuất phát' && endDay1 && endDay1 !== 'Điểm đến') startLastDay = endDay1;
                                if (endLastDay === 'Điểm đến' && startDay1 && startDay1 !== 'Điểm xuất phát') endLastDay = startDay1;

                                const transLocs = costConfig.transportLocations || {};
                                const dispStartD = transLocs.startD || startDay1;
                                const dispEndD = transLocs.endD || endDay1;
                                const dispStartR = transLocs.startR || ((startLastDay && startLastDay !== startDay1) ? startLastDay : endDay1);
                                const dispEndR = transLocs.endR || endLastDay;

                                return (
                                    <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '24px' }}>
                                        {/* CỘT TRÁI: YÊU CẦU & LỊCH TRÌNH */}
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                                            {/* THÔNG TIN CHUNG */}
                                            <div style={{
                                                background: '#f8fafc',
                                                padding: '18px',
                                                borderRadius: '14px',
                                                border: '1px solid #e2e8f0',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: '14px'
                                            }}>
                                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
                                                    <div>
                                                        <span style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '2px' }}>Khách hàng</span>
                                                        <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>{selectedTour.customer_name || 'Khách vãng lai'}</strong>
                                                    </div>
                                                    <div>
                                                        <span style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '2px' }}>Khởi hành</span>
                                                        <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>{new Date(selectedTour.departure_date).toLocaleDateString('vi-VN')}</strong>
                                                    </div>
                                                    <div>
                                                        <span style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '2px' }}>Số khách</span>
                                                        <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>{selectedTour.people_count} người</strong>
                                                    </div>
                                                    <div>
                                                        <span style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '2px' }}>Ngân sách dự kiến</span>
                                                        <strong style={{ fontSize: '13.5px', color: '#ea580c' }}>{formatMoney(budget)} đ</strong>
                                                    </div>
                                                </div>

                                                <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '10px' }}>
                                                    <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                                                        Yêu cầu từ khách hàng:
                                                    </span>
                                                    <div style={{ fontSize: '13px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                                        {hotelReq && <div>🏨 <strong>Khách sạn:</strong> {cleanHotelDisplayName(hotelReq)}</div>}
                                                        {transportReq && <div>🚗 <strong>Phương tiện:</strong> {formatVehicleDisplayName(transportReq)}</div>}
                                                        {noteReq && <div>📝 <strong>Ghi chú:</strong> {noteReq}</div>}
                                                        {!hotelReq && !transportReq && !noteReq && <div style={{ color: '#94a3b8' }}>Không có yêu cầu đặc biệt</div>}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* LỊCH TRÌNH CHI TIẾT */}
                                            <h4 style={{ margin: '4px 0 0 0', fontSize: '16px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <Compass size={18} style={{ color: '#0194f3' }} />
                                                <span>Lịch trình thiết kế chi tiết ({days.length} ngày)</span>
                                            </h4>

                                            {parsedItinerary.tourName && (
                                                <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                                    <strong style={{ fontSize: '15px', color: '#0f172a', display: 'block', marginBottom: '4px' }}>
                                                        📌 {parsedItinerary.tourName}
                                                    </strong>
                                                    {parsedItinerary.tourDescription && (
                                                        <p style={{ fontSize: '13px', color: '#475569', margin: 0, whiteSpace: 'pre-line', lineHeight: '1.5' }}>
                                                            {parsedItinerary.tourDescription}
                                                        </p>
                                                    )}
                                                </div>
                                            )}

                                            {days.map((day) => {
                                                const userUploadedImg = parsedItinerary.dayImages?.[day.dayIndex];
                                                const dayDest = destinations.find(d => String(d.destination_id) === String(day.end_destination_id || day.start_destination_id));
                                                const defaultImg = 'https://images.unsplash.com/photo-1506197603052-3cc9c3a201bd?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80';
                                                const imageUrl = getImageUrl(userUploadedImg || dayDest?.image_url || defaultImg);

                                                return (
                                                    <div key={day.dayIndex} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
                                                        <div style={{ height: '120px', width: '100%', position: 'relative' }}>
                                                            <img src={imageUrl} alt={`Ngày ${day.dayIndex}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'linear-gradient(transparent, rgba(15,23,42,0.8))', padding: '16px 14px 10px 14px' }}>
                                                                <span style={{ fontWeight: '800', color: '#fff', fontSize: '14.5px' }}>
                                                                    NGÀY {day.dayIndex} {day.route_title ? `- ${day.route_title}` : ''}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                                            {Array.isArray(day.activities) && day.activities.length > 0 && (
                                                                <div>
                                                                    <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                                                                        🎯 Điểm tham quan / Hoạt động:
                                                                    </span>
                                                                    <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#334155' }}>
                                                                        {day.activities.map((act, i) => (
                                                                            <li key={i}>{act?.name} {act?.notes ? `(${act.notes})` : ''}</li>
                                                                        ))}
                                                                    </ul>
                                                                </div>
                                                            )}

                                                            {day.accommodation && day.accommodation.name && (
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#334155' }}>
                                                                    <Building2 size={15} style={{ color: '#0194f3' }} />
                                                                    <span><strong>Lưu trú:</strong> {cleanHotelDisplayName(day.accommodation.name)}</span>
                                                                </div>
                                                            )}

                                                            {day.meals && (
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#334155' }}>
                                                                    <Utensils size={15} style={{ color: '#ea580c' }} />
                                                                    <span><strong>Bữa ăn:</strong> {[
                                                                        day.meals.breakfast ? (day.meals.breakfast === 'external' ? 'Sáng (Tự túc)' : 'Sáng') : null,
                                                                        day.meals.lunch ? (day.meals.lunch === 'external' ? 'Trưa (Tự túc)' : 'Trưa') : null,
                                                                        day.meals.dinner ? (day.meals.dinner === 'external' ? 'Tối (Tự túc)' : 'Tối') : null
                                                                    ].filter(Boolean).join(', ') || 'Chưa định cấu hình'}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}

                                            {parsedItinerary.staffNote && (
                                                <div style={{ background: '#fffbeb', padding: '14px', borderRadius: '12px', border: '1px dashed #fde68a' }}>
                                                    <strong style={{ fontSize: '13px', color: '#b45309', display: 'block', marginBottom: '4px' }}>
                                                        Ghi chú từ Nhân viên thiết kế:
                                                    </strong>
                                                    <div style={{ fontSize: '13px', color: '#78350f', whiteSpace: 'pre-line' }}>{parsedItinerary.staffNote}</div>
                                                </div>
                                            )}
                                        </div>

                                        {/* CỘT PHẢI: BẢNG KÊ TÀI CHÍNH */}
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                            <h4 style={{ margin: '4px 0 0 0', fontSize: '16px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <TrendingUp size={18} style={{ color: '#16a34a' }} />
                                                <span>Bảng kê Thẩm định Tài chính</span>
                                            </h4>

                                            {/* Block Phương tiện */}
                                            <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                                <strong style={{ fontSize: '13px', color: '#0f172a', display: 'block', marginBottom: '10px' }}>
                                                    🚗 Phương tiện chính: {getTransportName(costConfig, parsedItinerary, selectedTour)}
                                                </strong>

                                                {costConfig.transportTimes && (
                                                    <div style={{ display: 'flex', gap: '16px', borderTop: '1px solid #cbd5e1', paddingTop: '12px' }}>
                                                        <div style={{ flex: 1 }}>
                                                            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', marginBottom: '6px' }}>Chuyến đi (Ngày đầu)</div>
                                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                                                <span style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '4px 8px', borderRadius: '6px', fontWeight: '700', fontSize: '12px' }}>{costConfig.transportTimes.startD || '00:00'}</span>
                                                                <ArrowRight size={13} style={{ color: '#94a3b8' }} />
                                                                <span style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '4px 8px', borderRadius: '6px', fontWeight: '700', fontSize: '12px' }}>{costConfig.transportTimes.endD || '00:00'}</span>
                                                            </div>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '11px', color: '#475569' }}>
                                                                <span>{dispStartD}</span>
                                                                <span>{dispEndD}</span>
                                                            </div>
                                                        </div>

                                                        <div style={{ width: '1px', background: '#e2e8f0' }} />

                                                        <div style={{ flex: 1 }}>
                                                            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', marginBottom: '6px' }}>Chuyến về (Ngày {totalDays})</div>
                                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                                                <span style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '4px 8px', borderRadius: '6px', fontWeight: '700', fontSize: '12px' }}>{costConfig.transportTimes.startR || '00:00'}</span>
                                                                <ArrowRight size={13} style={{ color: '#94a3b8' }} />
                                                                <span style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '4px 8px', borderRadius: '6px', fontWeight: '700', fontSize: '12px' }}>{costConfig.transportTimes.endR || '00:00'}</span>
                                                            </div>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '11px', color: '#475569' }}>
                                                                <span>{dispStartR}</span>
                                                                <span>{dispEndR}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Block Định phí */}
                                            <div style={{ background: '#fff', padding: '14px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.03)' }}>
                                                <strong style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                                                    🔒 Định phí (Cố định toàn tour)
                                                </strong>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px', color: '#475569' }}>
                                                    <span>Tiền xe nguyên chuyến:</span> <strong>{formatMoney(fixedTransport)} đ</strong>
                                                </div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px', color: '#475569' }}>
                                                    <span>Tiền Hướng dẫn viên:</span> <strong>{formatMoney((costConfig.fixed?.guidePerDay || 0) * totalDays)} đ</strong>
                                                </div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px', color: '#475569' }}>
                                                    <span>Phí cố định khác:</span> <strong>{formatMoney(costConfig.fixed?.otherFixed || 0)} đ</strong>
                                                </div>
                                                <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <span style={{ fontSize: '12px', color: '#64748b', fontStyle: 'italic' }}>Chia đều cho {pA} khách:</span>
                                                    <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>{formatMoney((fixedTransport + ((costConfig.fixed?.guidePerDay || 0) * totalDays) + Number(costConfig.fixed?.otherFixed || 0)) / Math.max(1, pA))} đ/khách</strong>
                                                </div>
                                            </div>

                                            {/* Block Biến phí */}
                                            <div style={{ background: '#fff', padding: '14px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.03)' }}>
                                                <strong style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                                                    👤 Biến phí (Chi phí / 1 khách)
                                                </strong>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px', color: '#475569' }}>
                                                    <span>Tiền Lưu trú (Chia 2):</span> <strong>{formatMoney(accommodationPerPax)} đ</strong>
                                                </div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '12.5px', color: '#475569' }}>
                                                    <span>Ăn uống ({countBreakfast + countLunch + countDinner} bữa):</span> <strong>{formatMoney((countBreakfast * (costConfig.variable?.breakfast || 0)) + (countLunch * (costConfig.variable?.lunch || 0)) + (countDinner * (costConfig.variable?.dinner || 0)))} đ</strong>
                                                </div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px', color: '#475569' }}>
                                                    <span>Vé tham quan, khác:</span> <strong>{formatMoney(variableTickets)} đ</strong>
                                                </div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px', color: '#475569' }}>
                                                    <span>Bảo hiểm & Phụ phí:</span> <strong>{formatMoney(costConfig.variable?.insurance || 0)} đ</strong>
                                                </div>
                                                <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <span style={{ fontSize: '12px', color: '#64748b', fontStyle: 'italic' }}>Tổng biến phí:</span>
                                                    <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>{formatMoney(accommodationPerPax + (countBreakfast * (costConfig.variable?.breakfast || 0)) + (countLunch * (costConfig.variable?.lunch || 0)) + (countDinner * (costConfig.variable?.dinner || 0)) + variableTickets + Number(costConfig.variable?.insurance || 0))} đ/khách</strong>
                                                </div>
                                            </div>

                                            {/* Tổng kết Giá & Lợi nhuận */}
                                            <div style={{ background: '#f0fdf4', padding: '16px', borderRadius: '14px', border: '1px solid #86efac', boxShadow: '0 2px 4px rgba(22, 163, 74, 0.05)' }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px', color: '#166534' }}>
                                                    <span>Giá vốn cơ bản / khách:</span> <strong>{formatMoney(costA)} đ</strong>
                                                </div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px', color: '#166534' }}>
                                                    <span>Biên lợi nhuận cấu hình:</span> <strong>{costConfig.margin || 18}%</strong>
                                                </div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px', color: '#166534' }}>
                                                    <span>Lợi nhuận toàn đoàn dự kiến:</span> <strong style={{ color: '#15803d' }}>+{formatMoney(grandTotalProfit)} đ</strong>
                                                </div>
                                                <div style={{ borderTop: '2px solid #bbf7d0', paddingTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <strong style={{ fontSize: '14.5px', color: '#14532d' }}>TỔNG GIÁ DUYỆT:</strong>
                                                    <strong style={{ fontSize: '20px', color: '#15803d', background: '#dcfce7', padding: '4px 10px', borderRadius: '8px' }}>
                                                        {formatMoney(grandTotalRevenue)} đ
                                                    </strong>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>

                        {/* GHI CHÚ TỪ CHỐI */}
                        {isRejecting && (
                            <div style={{ padding: '16px 24px', background: '#fef2f2', borderTop: '1px solid #fecaca' }}>
                                <label style={{ display: 'block', margin: '0 0 8px 0', fontSize: '13px', fontWeight: '700', color: '#dc2626' }}>
                                    Lý do yêu cầu chỉnh sửa (Bắt buộc gửi cho nhân viên thiết kế):
                                </label>
                                <textarea
                                    value={feedback}
                                    onChange={(e) => setFeedback(e.target.value)}
                                    placeholder="Ví dụ: Giá vốn xe quá cao, cần điều chỉnh lại lịch trình ngày 2 hợp lý hơn..."
                                    style={{
                                        width: '100%',
                                        padding: '12px',
                                        borderRadius: '10px',
                                        border: '1px solid #cbd5e1',
                                        minHeight: '80px',
                                        fontFamily: 'inherit',
                                        boxSizing: 'border-box',
                                        fontSize: '13.5px',
                                        outline: 'none'
                                    }}
                                    autoFocus
                                />
                            </div>
                        )}

                        {/* Modal Footer */}
                        <div style={{
                            padding: '16px 24px',
                            borderTop: '1px solid #e2e8f0',
                            background: '#f8fafc',
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: '12px'
                        }}>
                            {!isRejecting ? (
                                <>
                                    <button
                                        onClick={() => { setSelectedTour(null); setIsRejecting(false); }}
                                        disabled={actionLoading}
                                        style={{
                                            padding: '9px 18px',
                                            background: '#fff',
                                            border: '1px solid #cbd5e1',
                                            borderRadius: '10px',
                                            color: '#475569',
                                            fontWeight: '600',
                                            fontSize: '13.5px',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Đóng
                                    </button>

                                    {(selectedTour.status === 'Pending_Manager_Approval' || selectedTour.approval_status === 'Pending_Approval') && (
                                        <>
                                            <button
                                                onClick={() => setIsRejecting(true)}
                                                disabled={actionLoading}
                                                style={{
                                                    padding: '9px 18px',
                                                    background: '#fee2e2',
                                                    color: '#dc2626',
                                                    border: '1px solid #fecaca',
                                                    borderRadius: '10px',
                                                    fontWeight: '700',
                                                    fontSize: '13.5px',
                                                    cursor: 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '6px'
                                                }}
                                            >
                                                <AlertCircle size={15} />
                                                <span>Yêu cầu chỉnh sửa</span>
                                            </button>

                                            <button
                                                onClick={() => handleApproveCustom(selectedTour.quote_id)}
                                                disabled={actionLoading}
                                                style={{
                                                    padding: '9px 22px',
                                                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                                    color: '#fff',
                                                    border: 'none',
                                                    borderRadius: '10px',
                                                    fontWeight: '700',
                                                    fontSize: '13.5px',
                                                    cursor: 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '6px',
                                                    boxShadow: '0 3px 10px rgba(16, 185, 129, 0.25)'
                                                }}
                                            >
                                                <CheckCircle2 size={16} />
                                                <span>{actionLoading ? 'Đang xử lý...' : 'Phê duyệt Thiết kế'}</span>
                                            </button>
                                        </>
                                    )}
                                </>
                            ) : (
                                <>
                                    <button
                                        onClick={() => setIsRejecting(false)}
                                        disabled={actionLoading}
                                        style={{
                                            padding: '9px 16px',
                                            background: '#fff',
                                            border: '1px solid #cbd5e1',
                                            borderRadius: '10px',
                                            color: '#475569',
                                            fontWeight: '600',
                                            fontSize: '13.5px',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Hủy
                                    </button>

                                    <button
                                        onClick={() => handleRejectCustom(selectedTour.quote_id)}
                                        disabled={actionLoading}
                                        style={{
                                            padding: '9px 20px',
                                            background: '#dc2626',
                                            color: '#fff',
                                            border: 'none',
                                            borderRadius: '10px',
                                            fontWeight: '700',
                                            fontSize: '13.5px',
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '6px'
                                        }}
                                    >
                                        <AlertTriangle size={15} />
                                        <span>{actionLoading ? 'Đang gửi...' : 'Xác nhận Gửi yêu cầu sửa'}</span>
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================================= */}
            {/* MODAL XEM CHI TIẾT & DUYỆT TOUR CỐ ĐỊNH                 */}
            {/* ========================================================= */}
            {selectedFixedTour && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.65)',
                    backdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 1000,
                    padding: '20px'
                }}>
                    <div style={{
                        background: '#fff',
                        borderRadius: '18px',
                        width: '100%',
                        maxWidth: '1200px',
                        maxHeight: '92vh',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        overflow: 'hidden'
                    }}>
                        {/* Modal Header */}
                        <div style={{
                            padding: '18px 24px',
                            borderBottom: '1px solid #e2e8f0',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            background: '#f8fafc'
                        }}>
                            <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <h3 style={{ margin: 0, fontSize: '19px', fontWeight: '800', color: '#0f172a' }}>
                                        Thẩm định Sản phẩm: {selectedFixedTour.tour_name}
                                    </h3>
                                    <span style={{
                                        background: '#ecfdf5',
                                        color: '#047857',
                                        padding: '3px 9px',
                                        borderRadius: '8px',
                                        fontSize: '12px',
                                        fontWeight: '700'
                                    }}>
                                        #TOUR-{selectedFixedTour.tour_id}
                                    </span>
                                </div>
                                <p style={{ margin: '3px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                                    Kiểm định tính khả thi của lộ trình, giá bán công bố và chính sách giá cho sản phẩm tour cố định.
                                </p>
                            </div>

                            <button
                                onClick={() => { setSelectedFixedTour(null); setIsRejecting(false); }}
                                style={{
                                    border: 'none',
                                    background: '#e2e8f0',
                                    borderRadius: '50%',
                                    width: '32px',
                                    height: '32px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#475569',
                                    cursor: 'pointer'
                                }}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div style={{ overflowY: 'auto', padding: '24px', flex: 1 }}>
                            {selectedFixedTour.image_url && (
                                <div style={{ marginBottom: '18px', borderRadius: '12px', overflow: 'hidden', height: '180px' }}>
                                    <img
                                        src={getImageUrl(selectedFixedTour.image_url)}
                                        alt="Cover"
                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                    />
                                </div>
                            )}

                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 1fr',
                                gap: '16px',
                                marginBottom: '20px',
                                background: '#f8fafc',
                                padding: '16px',
                                borderRadius: '12px',
                                border: '1px solid #e2e8f0'
                            }}>
                                <div>
                                    <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '700', display: 'block', marginBottom: '2px' }}>📍 Tuyến điểm đến</span>
                                    <strong style={{ fontSize: '14.5px', color: '#0f172a' }}>{getDestString(selectedFixedTour)}</strong>
                                </div>
                                <div>
                                    <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '700', display: 'block', marginBottom: '2px' }}>⏱️ Thời lượng tour</span>
                                    <strong style={{ fontSize: '14.5px', color: '#0f172a' }}>
                                        {selectedFixedTour.duration_days || 1} Ngày {Math.max(0, (selectedFixedTour.duration_days || 1) - 1)} Đêm
                                    </strong>
                                </div>
                            </div>

                            {(() => {
                                if (!selectedFixedTour.design_data) return <span style={{ color: '#64748b' }}>Chưa có chi tiết lịch trình.</span>;
                                try {
                                    let parsedDesign = typeof selectedFixedTour.design_data === 'string' ? JSON.parse(selectedFixedTour.design_data) : selectedFixedTour.design_data;
                                    let rawDays = parsedDesign.days || parsedDesign.itineraryDays || parsedDesign.itinerary || selectedFixedTour.itineraries || [];

                                    let days = Array.isArray(rawDays) ? rawDays.map((d, idx) => {
                                        const dayIndex = d.dayIndex || d.day_number || d.day || (idx + 1);
                                        const route_title = d.route_title || d.title || d.dateString || `Ngày ${dayIndex}`;

                                        let activities = d.activities;
                                        if (!activities || !Array.isArray(activities)) {
                                            activities = [];
                                            if (d.slots) {
                                                ['morning', 'noon', 'evening'].forEach(slotKey => {
                                                    if (Array.isArray(d.slots[slotKey])) {
                                                        d.slots[slotKey].forEach(act => {
                                                            activities.push({
                                                                type: act.type || 'Tham quan',
                                                                name: act.name || act.title || 'Hoạt động',
                                                                price: Number(act.price || 0)
                                                            });
                                                        });
                                                    }
                                                });
                                            } else if (d.places && Array.isArray(d.places)) {
                                                d.places.forEach(p => {
                                                    activities.push({
                                                        type: 'Tham quan',
                                                        name: p.place_name || p.name || 'Điểm tham quan',
                                                        price: Number(p.price || 0)
                                                    });
                                                });
                                            } else if (d.description && typeof d.description === 'string') {
                                                activities.push({
                                                    type: 'Lịch trình',
                                                    name: d.description,
                                                    price: 0
                                                });
                                            }
                                        }

                                        let accommodation = d.accommodation;
                                        if (!accommodation && (d.hotel || d.hotel_name || d.lodging)) {
                                            const rawHotel = d.hotel || d.hotel_name || d.lodging;
                                            accommodation = {
                                                name: typeof rawHotel === 'object' ? (rawHotel.name || rawHotel.service_name || rawHotel.title) : rawHotel,
                                                price: Number(d.hotel_price || (typeof rawHotel === 'object' ? rawHotel.price : 0) || 0)
                                            };
                                        }

                                        return {
                                            ...d,
                                            dayIndex,
                                            route_title,
                                            activities,
                                            accommodation
                                        };
                                    }) : [];

                                    const costConfig = parsedDesign.costConfig || {
                                        minimumPax: 15, margin: 18,
                                        selectedTransport: parsedDesign.fixedServices?.transport?.[0] ? { name: parsedDesign.fixedServices.transport[0].name, price: parsedDesign.fixedServices.transport[0].price } : null,
                                        transportTimes: { startD: '07:00', endD: '11:30', startR: '13:00', endR: '18:00' },
                                        fixed: { guidePerDay: 500000 },
                                        variable: { breakfast: 100000, lunch: 150000, dinner: 200000 }
                                    };

                                    const computed = parsedDesign.computed || {
                                        netCost: Number(selectedFixedTour.base_cost || selectedFixedTour.net_cost || 3500000),
                                        sellingPrice: Number(selectedFixedTour.base_price || selectedFixedTour.price || 4200000),
                                        totalDays: days.length || selectedFixedTour.duration_days || 1,
                                        totalNights: Math.max(0, (days.length || selectedFixedTour.duration_days || 1) - 1)
                                    };

                                    const dayImages = parsedDesign.dayImages || {};
                                    const categories = parsedDesign.categories || [];
                                    const highlights = parsedDesign.highlights || '';

                                    if (!days || days.length === 0) return <span style={{ color: '#64748b' }}>Dữ liệu thiết kế không đầy đủ.</span>;

                                    let autoAccommodationCost = 0;
                                    days.forEach(day => {
                                        if (day.accommodation && day.accommodation.price) autoAccommodationCost += Number(day.accommodation.price);
                                    });
                                    const accommodationPerPax = autoAccommodationCost / 2;
                                    const fixedTransport = Number(costConfig.fixed?.transport || 0);
                                    const variableTransport = Number(costConfig.variable?.transportTicket || 0);

                                    const firstDay = days[0] || {};
                                    const lastDay = days[days.length - 1] || {};
                                    const startDay1 = getDestName(firstDay.start_destination_id, firstDay, false, selectedFixedTour);
                                    const endDay1 = getDestName(firstDay.end_destination_id, firstDay, true, selectedFixedTour);
                                    let startLastDay = getDestName(lastDay.start_destination_id, lastDay, false, selectedFixedTour);
                                    let endLastDay = getDestName(lastDay.end_destination_id, lastDay, true, selectedFixedTour);
                                    if (startLastDay === 'Điểm xuất phát' && endDay1 && endDay1 !== 'Điểm đến') startLastDay = endDay1;
                                    if (endLastDay === 'Điểm đến' && startDay1 && startDay1 !== 'Điểm xuất phát') endLastDay = startDay1;

                                    const transLocsFixed = costConfig.transportLocations || {};
                                    const dispStartDFixed = transLocsFixed.startD || startDay1;
                                    const dispEndDFixed = transLocsFixed.endD || endDay1;
                                    const dispStartRFixed = transLocsFixed.startR || ((startLastDay && startLastDay !== startDay1) ? startLastDay : endDay1);
                                    const dispEndRFixed = transLocsFixed.endR || endLastDay;

                                    return (
                                        <>
                                            {(categories?.length > 0 || highlights) && (
                                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px', background: '#fff', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.03)' }}>
                                                    <div>
                                                        <span style={{ fontSize: '12.5px', color: '#047857', fontWeight: '800', display: 'block', marginBottom: '8px' }}>🏷️ Phân loại / Chủ đề</span>
                                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                                            {categories && categories.length > 0 ? categories.map(c => (
                                                                <span key={c} style={{ background: '#ecfdf5', color: '#059669', padding: '4px 10px', borderRadius: '16px', fontSize: '12.5px', fontWeight: '700', border: '1px solid #a7f3d0' }}>
                                                                    {c}
                                                                </span>
                                                            )) : <span style={{ fontSize: '13px', color: '#64748b' }}>Chưa phân loại</span>}
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <span style={{ fontSize: '12.5px', color: '#ea580c', fontWeight: '800', display: 'block', marginBottom: '8px' }}>✨ Điểm nhấn Tour</span>
                                                        <p style={{ margin: 0, fontSize: '13px', color: '#334155', whiteSpace: 'pre-wrap', lineHeight: '1.5' }}>
                                                            {highlights || <span style={{ color: '#94a3b8' }}>Không có điểm nhấn nổi bật</span>}
                                                        </p>
                                                    </div>
                                                </div>
                                            )}

                                            <div style={{ marginBottom: '20px', background: '#fff', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.03)' }}>
                                                <span style={{ fontSize: '12.5px', color: '#0f172a', fontWeight: '800', display: 'block', marginBottom: '6px' }}>📝 Mô tả tổng quan</span>
                                                <p style={{ margin: 0, fontSize: '13px', color: '#334155', whiteSpace: 'pre-wrap', lineHeight: '1.6' }}>
                                                    {selectedFixedTour.description || <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Chưa có mô tả</span>}
                                                </p>
                                            </div>

                                            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '24px', alignItems: 'start' }}>
                                                {/* CỘT TRÁI: LỊCH TRÌNH */}
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                                    <h4 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <Compass size={18} style={{ color: '#047857' }} />
                                                        <span>Lịch trình chi tiết các ngày</span>
                                                    </h4>

                                                    {days.map((day) => (
                                                        <div key={day.dayIndex} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
                                                            <div style={{ background: '#ecfdf5', padding: '12px 16px', borderBottom: '1px solid #a7f3d0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                <span style={{ fontWeight: '800', color: '#047857', fontSize: '14.5px' }}>
                                                                    NGÀY {day.dayIndex} {day.route_title ? `- ${day.route_title}` : ''}
                                                                </span>
                                                            </div>

                                                            <div style={{ padding: '14px', display: 'flex', gap: '14px' }}>
                                                                {dayImages && dayImages[day.dayIndex] && (
                                                                    <div style={{ flexShrink: 0 }}>
                                                                        <img
                                                                            src={getImageUrl(dayImages[day.dayIndex])}
                                                                            alt="Ngày"
                                                                            style={{ width: '110px', height: '110px', objectFit: 'cover', borderRadius: '10px', border: '1px solid #e2e8f0' }}
                                                                        />
                                                                    </div>
                                                                )}
                                                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                                    <div style={{ background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
                                                                        {day.activities && day.activities.length > 0 ? day.activities.map((act, idx) => (
                                                                            <div key={idx} style={{ display: 'grid', gridTemplateColumns: '80px 1fr 90px', gap: '10px', padding: '8px 10px', borderBottom: idx !== day.activities.length - 1 ? '1px solid #e2e8f0' : 'none', alignItems: 'center' }}>
                                                                                <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: '700' }}>{act.type}</span>
                                                                                <strong style={{ fontSize: '12.5px', color: '#334155' }}>{act.name}</strong>
                                                                                <span style={{ fontSize: '12.5px', color: '#ef4444', fontWeight: '700', textAlign: 'right' }}>{act.price ? formatMoney(act.price) + ' đ' : '-'}</span>
                                                                            </div>
                                                                        )) : <div style={{ padding: '10px', fontSize: '12.5px', color: '#94a3b8' }}>Chưa có hoạt động</div>}
                                                                    </div>

                                                                    {day.accommodation && day.accommodation.name && (
                                                                        <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 90px', gap: '10px', background: '#eff6ff', padding: '8px 10px', borderRadius: '8px', border: '1px solid #bfdbfe', alignItems: 'center' }}>
                                                                            <span style={{ fontSize: '11.5px', color: '#2563eb', fontWeight: '700' }}>Lưu trú</span>
                                                                            <strong style={{ fontSize: '12.5px', color: '#1e3a8a' }}>{cleanHotelDisplayName(day.accommodation.name)}</strong>
                                                                            <span style={{ fontSize: '12.5px', color: '#ef4444', fontWeight: '700', textAlign: 'right' }}>{day.accommodation.price ? formatMoney(day.accommodation.price) + ' đ' : '-'}</span>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>

                                                {/* CỘT PHẢI: TÀI CHÍNH */}
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                                    <h4 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <TrendingUp size={18} style={{ color: '#047857' }} />
                                                        <span>Thẩm định Chi phí & Giá bán</span>
                                                    </h4>

                                                    {/* Phương tiện */}
                                                    <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                                        <strong style={{ fontSize: '13px', color: '#0f172a', display: 'block', marginBottom: '10px' }}>
                                                            🚗 Phương tiện chính: {getTransportName(costConfig, parsedDesign, selectedFixedTour)}
                                                        </strong>

                                                        {costConfig.transportTimes && (
                                                            <div style={{ display: 'flex', gap: '16px', borderTop: '1px solid #cbd5e1', paddingTop: '12px' }}>
                                                                <div style={{ flex: 1 }}>
                                                                    <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', marginBottom: '6px' }}>Chuyến đi</div>
                                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                                                        <span style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '4px 8px', borderRadius: '6px', fontWeight: '700', fontSize: '12px' }}>{costConfig.transportTimes.startD || '00:00'}</span>
                                                                        <ArrowRight size={13} style={{ color: '#94a3b8' }} />
                                                                        <span style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '4px 8px', borderRadius: '6px', fontWeight: '700', fontSize: '12px' }}>{costConfig.transportTimes.endD || '00:00'}</span>
                                                                    </div>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '11px', color: '#475569' }}>
                                                                        <span>{dispStartDFixed}</span>
                                                                        <span>{dispEndDFixed}</span>
                                                                    </div>
                                                                </div>

                                                                <div style={{ width: '1px', background: '#e2e8f0' }} />

                                                                <div style={{ flex: 1 }}>
                                                                    <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', marginBottom: '6px' }}>Chuyến về</div>
                                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                                                        <span style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '4px 8px', borderRadius: '6px', fontWeight: '700', fontSize: '12px' }}>{costConfig.transportTimes.startR || '00:00'}</span>
                                                                        <ArrowRight size={13} style={{ color: '#94a3b8' }} />
                                                                        <span style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '4px 8px', borderRadius: '6px', fontWeight: '700', fontSize: '12px' }}>{costConfig.transportTimes.endR || '00:00'}</span>
                                                                    </div>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '11px', color: '#475569' }}>
                                                                        <span>{dispStartRFixed}</span>
                                                                        <span>{dispEndRFixed}</span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>

                                                    {/* Định phí */}
                                                    <div style={{ background: '#fff', padding: '14px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.03)' }}>
                                                        <strong style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                                                            🔒 Định phí (Toàn tour)
                                                        </strong>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px', color: '#475569' }}>
                                                            <span>Tiền xe nguyên chuyến:</span> <strong>{formatMoney(fixedTransport)} đ</strong>
                                                        </div>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px', color: '#475569' }}>
                                                            <span>Tiền Hướng dẫn viên:</span> <strong>{formatMoney((costConfig.fixed?.guidePerDay || 0) * computed.totalDays)} đ</strong>
                                                        </div>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px', color: '#475569' }}>
                                                            <span>Phí cố định khác:</span> <strong>{formatMoney(costConfig.fixed?.otherFixed || 0)} đ</strong>
                                                        </div>
                                                        <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                            <span style={{ fontSize: '12px', color: '#64748b', fontStyle: 'italic' }}>Chia đều cho {costConfig.minimumPax} khách:</span>
                                                            <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>{formatMoney((fixedTransport + ((costConfig.fixed?.guidePerDay || 0) * computed.totalDays) + Number(costConfig.fixed?.otherFixed || 0)) / costConfig.minimumPax)} đ/khách</strong>
                                                        </div>
                                                    </div>

                                                    {/* Biến phí */}
                                                    <div style={{ background: '#fff', padding: '14px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.03)' }}>
                                                        <strong style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                                                            👤 Biến phí (Chi phí / 1 khách)
                                                        </strong>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px', color: '#475569' }}>
                                                            <span>Tiền Lưu trú (Chia 2):</span> <strong>{formatMoney(accommodationPerPax)} đ</strong>
                                                        </div>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px', color: '#475569' }}>
                                                            <span>Ăn uống & Vé:</span> <strong>{formatMoney((computed.totalMeals?.breakfast || 0) * (costConfig.variable?.breakfast || 0) + (computed.totalMeals?.lunch || 0) * (costConfig.variable?.lunch || 0) + (computed.totalMeals?.dinner || 0) * (costConfig.variable?.dinner || 0) + (computed.autoTicketsCost || 0) + variableTransport)} đ</strong>
                                                        </div>
                                                        <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                            <strong style={{ fontSize: '13px', color: '#0f172a' }}>Tổng biến phí / khách:</strong>
                                                            <strong style={{ fontSize: '13.5px', color: '#ef4444' }}>{formatMoney(accommodationPerPax + ((computed.totalMeals?.breakfast || 0) * (costConfig.variable?.breakfast || 0)) + ((computed.totalMeals?.lunch || 0) * (costConfig.variable?.lunch || 0)) + ((computed.totalMeals?.dinner || 0) * (costConfig.variable?.dinner || 0)) + (computed.autoTicketsCost || 0) + variableTransport + Number(costConfig.variable?.insurance || 0))} đ</strong>
                                                        </div>
                                                    </div>

                                                    {/* Tổng kết Giá Tour */}
                                                    <div style={{ background: '#ecfdf5', padding: '16px', borderRadius: '14px', border: '1px solid #a7f3d0', boxShadow: '0 2px 4px rgba(4, 120, 87, 0.05)' }}>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px', color: '#047857' }}>
                                                            <span>Giá vốn cơ bản (Net Cost):</span> <strong>{formatMoney(computed.netCost)} đ</strong>
                                                        </div>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px', color: '#047857' }}>
                                                            <span>Lợi nhuận mục tiêu:</span> <strong>{Math.round(Number(costConfig.margin || 0) * 10) / 10}%</strong>
                                                        </div>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px', color: '#047857' }}>
                                                            <span>Phụ thu phòng đơn:</span> <strong>{formatMoney(costConfig.variable?.singleSupplement || 0)} đ</strong>
                                                        </div>
                                                        <div style={{ borderTop: '2px solid #a7f3d0', paddingTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                            <strong style={{ fontSize: '15px', color: '#065f46' }}>GIÁ BÁN CÔNG BỐ:</strong>
                                                            <strong style={{ fontSize: '20px', color: '#047857', background: '#d1fae5', padding: '4px 10px', borderRadius: '8px' }}>
                                                                {formatMoney(computed.sellingPrice)} đ
                                                            </strong>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </>
                                    );
                                } catch (e) {
                                    return <span>Lỗi hiển thị lịch trình.</span>;
                                }
                            })()}
                        </div>

                        {/* GHI CHÚ TỪ CHỐI */}
                        {isRejecting && (
                            <div style={{ padding: '16px 24px', background: '#fef2f2', borderTop: '1px solid #fecaca' }}>
                                <label style={{ display: 'block', margin: '0 0 8px 0', fontSize: '13px', fontWeight: '700', color: '#dc2626' }}>
                                    Lý do từ chối (Bắt buộc gửi cho nhân viên phụ trách):
                                </label>
                                <textarea
                                    value={feedback}
                                    onChange={(e) => setFeedback(e.target.value)}
                                    placeholder="Ví dụ: Lịch trình ngày 3 quá dày đặc, cần đàm phán lại giá khách sạn..."
                                    style={{
                                        width: '100%',
                                        padding: '12px',
                                        borderRadius: '10px',
                                        border: '1px solid #cbd5e1',
                                        minHeight: '80px',
                                        fontFamily: 'inherit',
                                        boxSizing: 'border-box',
                                        fontSize: '13.5px',
                                        outline: 'none'
                                    }}
                                    autoFocus
                                />
                            </div>
                        )}

                        {/* Modal Footer */}
                        <div style={{
                            padding: '16px 24px',
                            borderTop: '1px solid #e2e8f0',
                            background: '#f8fafc',
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: '12px'
                        }}>
                            {!isRejecting ? (
                                <>
                                    <button
                                        onClick={() => { setSelectedFixedTour(null); setIsRejecting(false); }}
                                        disabled={actionLoading}
                                        style={{
                                            padding: '9px 18px',
                                            background: '#fff',
                                            border: '1px solid #cbd5e1',
                                            borderRadius: '10px',
                                            color: '#475569',
                                            fontWeight: '600',
                                            fontSize: '13.5px',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Đóng
                                    </button>

                                    {selectedFixedTour.status === 'Pending' && (
                                        <>
                                            <button
                                                onClick={() => setIsRejecting(true)}
                                                disabled={actionLoading}
                                                style={{
                                                    padding: '9px 18px',
                                                    background: '#fee2e2',
                                                    color: '#dc2626',
                                                    border: '1px solid #fecaca',
                                                    borderRadius: '10px',
                                                    fontWeight: '700',
                                                    fontSize: '13.5px',
                                                    cursor: 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '6px'
                                                }}
                                            >
                                                <XCircle size={15} />
                                                <span>Từ chối sản phẩm</span>
                                            </button>

                                            <button
                                                onClick={() => handleUpdateFixedStatus(selectedFixedTour.tour_id, 'Approved')}
                                                disabled={actionLoading}
                                                style={{
                                                    padding: '9px 22px',
                                                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                                    color: '#fff',
                                                    border: 'none',
                                                    borderRadius: '10px',
                                                    fontWeight: '700',
                                                    fontSize: '13.5px',
                                                    cursor: 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '6px',
                                                    boxShadow: '0 3px 10px rgba(16, 185, 129, 0.25)'
                                                }}
                                            >
                                                <CheckCircle2 size={16} />
                                                <span>{actionLoading ? 'Đang duyệt...' : 'Phê duyệt & Mở bán'}</span>
                                            </button>
                                        </>
                                    )}
                                </>
                            ) : (
                                <>
                                    <button
                                        onClick={() => setIsRejecting(false)}
                                        disabled={actionLoading}
                                        style={{
                                            padding: '9px 16px',
                                            background: '#fff',
                                            border: '1px solid #cbd5e1',
                                            borderRadius: '10px',
                                            color: '#475569',
                                            fontWeight: '600',
                                            fontSize: '13.5px',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Hủy
                                    </button>

                                    <button
                                        onClick={() => handleUpdateFixedStatus(selectedFixedTour.tour_id, 'Rejected')}
                                        disabled={actionLoading}
                                        style={{
                                            padding: '9px 20px',
                                            background: '#dc2626',
                                            color: '#fff',
                                            border: 'none',
                                            borderRadius: '10px',
                                            fontWeight: '700',
                                            fontSize: '13.5px',
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '6px'
                                        }}
                                    >
                                        <XCircle size={15} />
                                        <span>{actionLoading ? 'Đang gửi...' : 'Xác nhận Từ chối'}</span>
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ManagerApproveTours;
