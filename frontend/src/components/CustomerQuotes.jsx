import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import axios from 'axios';
import CustomerNavbar from './CustomerNavbar';
import CustomerFooter from './CustomerFooter';
import { formatVehicleDisplayName } from '../utils/vehicleDisplayHelper';
import { resolveAssetUrl } from '../utils/apiConfig';
import { useRealtime } from '../services/realtimeService';
import { clearChatSessionOnLogout } from '../utils/authSession';
import '../index.css';

const cleanHotelDisplayName = (name) => {
    if (!name || typeof name !== 'string') return '';
    let str = name.trim();
    const parts = str.split(' - ').map(p => p.trim());
    if (parts.length >= 2 && parts[0].toLowerCase() === parts[1].toLowerCase()) {
        parts.shift();
        str = parts.join(' - ');
    }
    return str;
};


const DayItem = ({ day, isOldFormat, index, parsedDesign, destinations }) => {
    const [isExpanded, ReactSetIsExpanded] = React.useState(index === 0);
    
    // Bữa ăn
    let meals = [];
    if (isOldFormat) {
        meals = ['Ăn sáng', 'trưa', 'chiều'];
    } else {
        if (day.meals?.breakfast) meals.push('Ăn sáng');
        if (day.meals?.lunch) meals.push('trưa');
        if (day.meals?.dinner) meals.push('chiều');
        if (meals.length === 0) meals = ['Ăn tự túc'];
    }
    const mealStr = `🍴 ${meals.join(', ')}`;
    
    // Tiêu đề tuyến
    let title = '';
    if (isOldFormat) {
        title = day.title || '';
        if (!title) {
            const getD = (id) => destinations.find(x => String(x.destination_id) === String(id))?.destination_name;
            title = [getD(day.start_destination_id), getD(day.end_destination_id)].filter(Boolean).join(' - ');
        }
    } else {
        title = day.route_title || '';
        if (!title) {
            const getD = (id) => destinations.find(x => String(x.destination_id) === String(id))?.destination_name;
            title = [getD(day.start_destination_id), getD(day.end_destination_id)].filter(Boolean).join(' - ');
        }
    }
    
    // Hoạt động
    let activities = [];
    if (isOldFormat) {
        activities = day.activities || [];
    } else {
        ['morning', 'noon', 'evening'].forEach(slot => {
            if(day.slots && day.slots[slot]) {
                day.slots[slot].forEach(item => {
                   activities.push(item);
                });
            }
        });
    }

    let img = parsedDesign?.dayImages?.[day.dayIndex];
    if (img && !img.startsWith('http')) {
        let path = img;
        if (path.startsWith('/uploads/')) path = path.replace('/uploads/', '');
        if (!path.startsWith('uploads/')) path = 'uploads/' + path;
        img = resolveAssetUrl(path);
    }
    img = img || 'https://images.unsplash.com/photo-1542314831-c6a4d14d8373?q=80&w=2000';

    return (
        <div style={{ position: 'relative',
                                                flexShrink: 0, marginBottom: isExpanded ? '40px' : '20px' }}>
            <div style={{ position: 'absolute', left: '-36px', top: isExpanded ? '60px' : '36px', width: '18px', height: '18px', borderRadius: '50%', background: '#0ea5e9', border: '4px solid #fff', zIndex: 2, transform: 'translateY(-50%)', transition: 'all 0.3s', boxShadow: '0 0 0 1px #cbd5e1' }}></div>
            
            {isExpanded ? (
                <div style={{ transition: 'all 0.3s' }}>
                    <div onClick={() => ReactSetIsExpanded(false)} style={{ display: 'flex', background: '#eff6ff', borderRadius: '20px', overflow: 'hidden',
                                                flexShrink: 0, cursor: 'pointer', boxShadow: '0 4px 15px rgba(0,0,0,0.05)', minHeight: '160px' }}>
                        <div style={{ flex: 1, padding: '32px' }}>
                            <h3 style={{ color: '#0ea5e9', fontSize: '24px', marginBottom: '12px', fontWeight: 'bold' }}>Ngày {day.dayIndex}</h3>
                            <strong style={{ fontSize: '18px', color: '#0f172a', display: 'block', marginBottom: '12px', lineHeight: '1.5' }}>{title || `Khám phá ngày ${day.dayIndex}`}</strong>
                            <span style={{ color: '#64748b', fontSize: '15px' }}>{mealStr}</span>
                        </div>
                        <div style={{ width: '45%', backgroundImage: `url("${img}")`, backgroundSize: 'cover', backgroundPosition: 'center' }}></div>
                    </div>
                    
                    <div style={{ background: '#fff', borderRadius: '20px', padding: '32px', marginTop: '20px', boxShadow: '0 4px 20px rgba(0,0,0,0.05)', border: '1px solid #e2e8f0' }}>
                        <strong style={{ fontSize: '17px', color: '#0f172a', marginBottom: '20px', display: 'block' }}>Hoạt động chính trong ngày:</strong>
                        <ul style={{ paddingLeft: '24px', color: '#1e293b', fontSize: '15.5px', lineHeight: '2' }}>
                            {activities.map((act, idx) => (
                                <li key={idx} style={{ marginBottom: '12px' }}>
                                    <strong style={{color: '#0f172a'}}>{act.name}</strong> {act.description && <div style={{marginTop: '4px', color: '#64748b', fontSize: '14px', lineHeight: '1.4'}}>{act.description}</div>}
                                </li>
                            ))}
                            {activities.length === 0 && <li>Tự do tham quan và nghỉ ngơi theo lịch trình.</li>}
                        </ul>
                    </div>
                </div>
            ) : (
                <div onClick={() => ReactSetIsExpanded(true)} style={{ background: '#fff', borderRadius: '20px', padding: '24px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 2px 10px rgba(0,0,0,0.03)', border: '1px solid #e2e8f0', cursor: 'pointer', transition: 'all 0.2s' }}
                     onMouseEnter={e => e.currentTarget.style.boxShadow = '0 8px 20px rgba(0,0,0,0.06)'}
                     onMouseLeave={e => e.currentTarget.style.boxShadow = '0 2px 10px rgba(0,0,0,0.03)'}>
                    <div>
                        <strong style={{ fontSize: '17px', color: '#0f172a', display: 'block', marginBottom: '8px' }}>Ngày {day.dayIndex}: {title || `Khám phá ngày ${day.dayIndex}`}</strong>
                        <span style={{ color: '#64748b', fontSize: '15px' }}>{mealStr}</span>
                    </div>
                    <span style={{ fontSize: '24px', color: '#94a3b8' }}>›</span>
                </div>
            )}
        </div>
    );
};

const renderFixedServices = (itineraryData) => {
    if (!itineraryData) return null;
    try {
        const parsedData = typeof itineraryData === 'string' ? JSON.parse(itineraryData) : itineraryData;
        let transports = [];
        if (parsedData.dragDropState?.fixedServices?.transport) {
            transports = parsedData.dragDropState.fixedServices.transport.map(t => formatVehicleDisplayName(t.name || t));
        } else if (parsedData.costConfig?.selectedTransport) {
            transports.push(formatVehicleDisplayName(parsedData.costConfig.selectedTransport));
        }
        let accommodations = [];
        if (parsedData.dragDropState?.fixedServices?.accommodation) {
            accommodations = parsedData.dragDropState.fixedServices.accommodation.map(a => a.name);
        } else if (parsedData.days) {
            parsedData.days.forEach(day => {
                if (day.accommodation && day.accommodation.name) {
                    if (!accommodations.includes(day.accommodation.name)) {
                        accommodations.push(day.accommodation.name);
                    }
                }
            });
        }
        if (transports.length === 0 && accommodations.length === 0) {
            return <p style={{ color: '#94a3b8', fontStyle: 'italic', padding: '10px' }}>Chưa có dịch vụ nào được chốt.</p>;
        }
        return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', padding: '10px 0' }}>
                {accommodations.length > 0 && (
                    <div style={{ background: '#f8fafc', padding: '15px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                        <h4 style={{ margin: '0 0 10px 0', color: '#0f172a', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px' }}>🏨 Dịch vụ lưu trú</h4>
                        {accommodations.map((name, idx) => (
                            <div key={'acc'+idx} style={{ color: '#334155', fontSize: '14px', marginLeft: '28px' }}>• {name}</div>
                        ))}
                    </div>
                )}
                {transports.length > 0 && (
                    <div style={{ background: '#f8fafc', padding: '15px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                        <h4 style={{ margin: '0 0 10px 0', color: '#0f172a', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px' }}>✈️ Phương tiện di chuyển</h4>
                        {transports.map((name, idx) => (
                            <div key={'trn'+idx} style={{ color: '#334155', fontSize: '14px', marginLeft: '28px' }}>• {name}</div>
                        ))}
                    </div>
                )}
            </div>
        );
    } catch (e) {
        return null;
    }
};

const CustomerQuotes = () => {
    const [user, setUser] = useState(null);
    const [quotes, setQuotes] = useState([]);
    const [selectedQuote, setSelectedQuote] = useState(null);
    const [destinations, setDestinations] = useState([]);

    // Quản lý trạng thái đóng/mở ô nhập ghi chú và dữ liệu ghi chú
    const [showRevisionInput, setShowRevisionInput] = useState(false);
    const [revisionNote, setRevisionNote] = useState('');

    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const lastAutoOpenedReqIdRef = useRef(null);

    // 1. LẤY THÔNG TIN USER KHI TRANG VỪA LOAD
    useEffect(() => {
        const fetchDestinations = async () => {
            try {
                const res = await axios.get('http://localhost:5000/api/destinations');
                if (res.data.success) {
                    setDestinations(res.data.data);
                }
            } catch (error) {}
        };
        fetchDestinations();

        const storedUserStr = localStorage.getItem('user');
        if (storedUserStr) {
            const storedUser = JSON.parse(storedUserStr);
            setUser(storedUser);
            const customerId = storedUser.user_id || storedUser.id || storedUser.userId;
            fetchMyQuotes(customerId);
        } else {
            navigate('/login');
        }
    }, [navigate]);

    useRealtime(['realtime:request', 'realtime:booking', 'realtime:notification'], () => {
        const storedUserStr = localStorage.getItem('user');
        if (storedUserStr) {
            try {
                const storedUser = JSON.parse(storedUserStr);
                const customerId = storedUser.user_id || storedUser.id || storedUser.userId;
                if (customerId) fetchMyQuotes(customerId);
            } catch (e) {}
        }
    });

    // Tự động mở đúng đơn khi điều hướng từ thông báo (/my-quotes?requestId=...)
    useEffect(() => {
        const targetReqId = searchParams.get('requestId');
        if (!targetReqId || quotes.length === 0) return;
        if (String(lastAutoOpenedReqIdRef.current) === String(targetReqId)) return;
        const matched = quotes.find(q => String(q.request_id) === String(targetReqId));
        if (matched) {
            setSelectedQuote(matched);
            lastAutoOpenedReqIdRef.current = String(targetReqId);
        }
    }, [quotes, searchParams]);

    // 2. HÀM LẤY DỮ LIỆU TỪ BACKEND (Backend đã LEFT JOIN lấy bản Quote mới nhất từ bảng custom_tour_quotes)
    const fetchMyQuotes = async (userId) => {
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(`http://localhost:5000/api/custom-tours/requests/customer/${userId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (response.data.success) {
                const list = response.data.data || [];
                setQuotes(list);
                setSelectedQuote(prev => {
                    if (!prev) return prev;
                    return list.find(q => String(q.request_id) === String(prev.request_id)) || prev;
                });
            }
        } catch (error) {
            console.error('Lỗi khi tải danh sách báo giá:', error);
            setQuotes([]);
        }
    };

    // 3. HÀM CẬP NHẬT TRẠNG THÁI KHÁCH HÀNG TƯƠNG TÁC
    const handleCustomerAction = async (newStatus, note = '') => {
        if (newStatus === 'Customer_Accepted') {
            if (!window.confirm("Bạn xác nhận đồng ý chốt tour này?")) return;
        } else if (newStatus === 'Customer_Revision') {
            if (!note) return;
        }

        try {
            const token = localStorage.getItem('token');
            const authHeader = token ? { Authorization: `Bearer ${token}` } : {};

            const response = await axios.put(`http://localhost:5000/api/custom-tours/requests/${selectedQuote.request_id}/customer-action`, {
                status: newStatus,
                customer_note: note
            }, {
                headers: authHeader
            });

            if (response.data.success) {
                let alertMsg = '';
                if (newStatus === 'Customer_Accepted') alertMsg = '🎉 Đã chốt tour thành công!';
                else if (newStatus === 'Initial_Accepted') alertMsg = '✅ Đã đồng ý mức giá sơ bộ! Chuyên viên sẽ tiến hành lên lịch trình chi tiết.';
                else alertMsg = 'Đã gửi yêu cầu chỉnh sửa!';
                
                alert(alertMsg);

                // Fetch fresh data from server to guarantee 100% sync
                const userStr = localStorage.getItem('user');
                if (userStr) {
                    const user = JSON.parse(userStr);
                    const userId = user.id || user.userId || user.user_id;
                    const fetchRes = await axios.get(`http://localhost:5000/api/custom-tours/requests/customer/${userId}`, {
                        headers: authHeader
                    });
                    if (fetchRes.data.success) {
                        const newQuotes = fetchRes.data.data || [];
                        setQuotes(newQuotes);
                        // Update selected quote
                        const updated = newQuotes.find(q => q.request_id === selectedQuote.request_id);
                        if (updated) setSelectedQuote(updated);
                    }
                }
                
                setShowRevisionInput(false);
            }
        } catch (error) {
            console.error("Lỗi cập nhật:", error);
            const msg = error.response?.data?.message || "Không thể cập nhật trạng thái. Vui lòng kiểm tra kết nối API.";
            alert(msg);
        }
    };
    // THÊM HÀM NÀY VÀO DƯỚI handleCustomerAction
    const handleBookCustomTour = () => {
        if (!selectedQuote) return;

        let grandTotal = 0;
        try {
            let pA=0, pC=0, pT=0, pI=0;
            const req = typeof selectedQuote.requirements === 'string' ? JSON.parse(selectedQuote.requirements) : (selectedQuote.requirements || {});
            const breakdown = req.participantBreakdown || { adults: 1, children: 0, toddlers: 0, infants: 0 };
            pA = breakdown.adults || 0;
            pC = breakdown.children || 0;
            pT = breakdown.toddlers || 0;
            pI = breakdown.infants || 0;

            let costConfig = {};
            let it = selectedQuote.proposed_itinerary || selectedQuote.itinerary;
            if (it) {
                const parsed = typeof it === 'string' ? JSON.parse(it) : it;
                costConfig = parsed.costConfig || {};
            }

            // Dùng đúng fallback của UI
            const sC = costConfig.ageMultiplier?.child || { percent: 0, fixed_surcharge: 0 };
            const sT = costConfig.ageMultiplier?.toddler || { percent: 0, fixed_surcharge: 0 };
            const sI = costConfig.ageMultiplier?.infant || { percent: 0, fixed_surcharge: 0 };

            const sellingPrice = selectedQuote.quoted_price || selectedQuote.quote_price || 0;
            const prA = sellingPrice;
            const prC = (sellingPrice * (sC.percent || 0) / 100) + Number(sC.fixed_surcharge || 0);
            const prT = (sellingPrice * (sT.percent || 0) / 100) + Number(sT.fixed_surcharge || 0);
            const prI = (sellingPrice * (sI.percent || 0) / 100) + Number(sI.fixed_surcharge || 0);

            grandTotal = (pA * prA) + (pC * prC) + (pT * prT) + (pI * prI);
        } catch (e) {
            console.error(e);
            grandTotal = selectedQuote.quoted_price || selectedQuote.quote_price || 0;
        }

        if (!window.confirm(`Xác nhận tiến hành đặt tour đi ${selectedQuote.destination} với tổng chi phí ${formatMoney(grandTotal)} đ?`)) {
            return;
        }

        // ✅ THAY BẰNG LỆNH CHUYỂN HƯỚNG SANG BOOKING FORM:
        navigate('/booking-form', {
            state: {
                isCustomTour: true,
                quoteData: selectedQuote
            }
        });
    };

    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        clearChatSessionOnLogout();
        navigate('/login');
    };

    const formatMoney = (amount) => Number(amount || 0).toLocaleString('vi-VN');
    const formatDate = (dateString) => new Date(dateString).toLocaleDateString('vi-VN');

    // HÀM RENDER HUY HIỆU TRẠNG THÁI (ĐỌC TỪ BẢNG QUOTES LÀ CHÍNH)
    const renderStatusForCustomer = (quote) => {
        // 1. Nếu có quote, xử lý theo approval_status
        if (quote.approval_status) {
            switch (quote.approval_status) {
                case 'Initial_Quoted':
                    return { text: 'Báo giá sơ bộ', color: '#0369a1', bg: '#e0f2fe', icon: '💰' };
                case 'Quote_Sent':
                    return { text: 'Đã có bản thiết kế', color: '#047857', bg: '#d1fae5', icon: '🎉' };
                case 'Customer_Revision':
                    return { text: 'Đang điều chỉnh', color: '#c2410c', bg: '#ffedd5', icon: '✍️' };
                case 'Customer_Accepted':
                    return { text: 'Đã chốt tour', color: '#15803d', bg: '#bbf7d0', icon: '✅' };
                default:
                    return { text: 'Chuyên viên đang xử lý', color: '#1d4ed8', bg: '#dbeafe', icon: '⚙️' };
            }
        }

        // 2. Fallback về status của requests
        switch (quote.status) {
            case 'Pending':
                return { text: 'Mới gửi yêu cầu', color: '#d97706', bg: '#fef3c7', icon: '📥' };
            case 'Designing':
                return { text: 'Đang thiết kế chi tiết', color: '#1d4ed8', bg: '#dbeafe', icon: '⚙️' };
            case 'Initial_Quoted':
                return { text: 'Đã báo giá sơ bộ', color: '#0369a1', bg: '#e0f2fe', icon: '💰' };
            case 'Completed':
                return { text: 'Đã chốt tour', color: '#15803d', bg: '#bbf7d0', icon: '✅' };
            default:
                return { text: 'Đang xử lý', color: '#1d4ed8', bg: '#dbeafe', icon: '⚙️' };
        }
    };

    // HÀM RENDER LỊCH TRÌNH TIMELINE HIỆN ĐẠI (Đọc từ itinerary của bảng Quotes)
    const renderModernItinerary = (itineraryData) => {
        if (!itineraryData) return <p style={{ color: '#94a3b8' }}>Chưa có chi tiết lịch trình.</p>;

        try {
            const parsedData = typeof itineraryData === 'string' ? JSON.parse(itineraryData) : itineraryData;

            if (parsedData.dragDropState && parsedData.dragDropState.itineraryDays) {
                const days = parsedData.dragDropState.itineraryDays;
                return (
                    <div style={{ display: 'flex', flexDirection: 'column', paddingLeft: '10px', marginTop: '20px', background: 'transparent' }}>
                        {days.map((day, idx) => (
                            <DayItem key={day.dayIndex} day={day} isOldFormat={false} index={idx} parsedDesign={parsedData} destinations={destinations} />
                        ))}
                    </div>
                );
            }
            if (parsedData.days) {
                const days = parsedData.days;
                return (
                    <div style={{ display: 'flex', flexDirection: 'column', paddingLeft: '10px', marginTop: '20px', background: 'transparent' }}>
                        {days.map((day, idx) => (
                            <DayItem key={day.dayIndex} day={day} isOldFormat={true} index={idx} parsedDesign={parsedData} destinations={destinations} />
                        ))}
                    </div>
                );
            }
            return <div style={{ whiteSpace: 'pre-wrap', lineHeight: '1.8', color: '#334155', fontSize: '15px' }}>{parsedData.textVersion || parsedData.staffNote || "Không có chi tiết lịch trình."}</div>;
        } catch (e) {
            return <div style={{ whiteSpace: 'pre-wrap', lineHeight: '1.8', color: '#334155', fontSize: '15px' }}>{itineraryData}</div>;
        }
    };

    return (
        <div className="homepage-container" style={{ backgroundColor: '#f1f5f9', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            {/* NAV BAR */}
            <CustomerNavbar activeTab="my-quotes" />

            {/* MAIN CONTENT */}
            <div className="customer-quotes-wrapper" style={{ flex: 1, padding: '40px 20px', backgroundColor: '#f4f7f6', boxSizing: 'border-box' }}>
                <div className="customer-quotes-layout" style={{ maxWidth: '1440px', width: '100%', margin: '0 auto', display: 'flex', gap: '28px', alignItems: 'flex-start' }}>
                    {/* CỘT TRÁI: DANH SÁCH YÊU CẦU */}
                    <div className="customer-quotes-sidebar" style={{ flex: '0 0 clamp(310px, 28%, 380px)', minWidth: 0, boxSizing: 'border-box', backgroundColor: '#ffffff', padding: '22px', borderRadius: '20px', boxShadow: '0 10px 40px -10px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', height: 'auto', maxHeight: 'calc(100vh - 116px)', position: 'sticky', top: '92px' }}>
                        <style>
                            {`
                                @keyframes slideRight {
                                    from { transform: translateX(0); }
                                    to { transform: translateX(4px); }
                                }
                                .custom-scrollbar::-webkit-scrollbar { width: 6px; }
                                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                                .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 10px; }
                                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
                            `}
                        </style>
                        <div style={{ display: 'flex', alignItems: 'center', marginBottom: '18px', gap: '12px', flexShrink: 0 }}>
                            <button onClick={() => navigate('/home')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '40px', height: '40px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#ffffff', cursor: 'pointer', color: '#475569', transition: 'all 0.3s ease', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }} onMouseOver={(e) => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.transform = 'translateY(-2px)' }} onMouseOut={(e) => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.transform = 'translateY(0)' }}>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                            </button>
                            <h3 style={{ margin: 0, fontSize: '21px', color: '#0f172a', fontWeight: '800', letterSpacing: '-0.5px' }}>Đơn thiết kế của tôi</h3>
                        </div>

                        {quotes.length === 0 ? (
                            <div style={{ padding: '48px 20px', borderRadius: '20px', textAlign: 'center', backgroundColor: '#f8fafc', color: '#64748b', border: '2px dashed #cbd5e1' }}>
                                <div style={{ fontSize: '44px', marginBottom: '12px', filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.1))' }}>🧳</div>
                                <div style={{ fontSize: '17px', fontWeight: '700', color: '#334155' }}>Chưa có chuyến đi nào</div>
                                <div style={{ fontSize: '14px', marginTop: '6px', lineHeight: '1.5' }}>Bạn chưa có yêu cầu thiết kế tour nào. Hãy bắt đầu trải nghiệm mới!</div>
                            </div>
                        ) : (
                            <div className="custom-scrollbar" style={{ display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', paddingRight: '6px', paddingBottom: '4px', flex: 1, minHeight: 0 }}>
                                {quotes.map((quote) => {
                                    const statusUI = renderStatusForCustomer(quote);
                                    const isSelected = selectedQuote?.request_id === quote.request_id;
                                    return (
                                        <div key={quote.request_id} onClick={() => { setSelectedQuote(quote); setShowRevisionInput(false); }}
                                            onMouseOver={(e) => { if (!isSelected) { e.currentTarget.style.transform = 'translateY(-3px)'; e.currentTarget.style.boxShadow = '0 10px 20px -5px rgba(0,0,0,0.06)'; e.currentTarget.style.borderColor = '#cbd5e1'; } }}
                                            onMouseOut={(e) => { if (!isSelected) { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.borderColor = '#f1f5f9'; } }}
                                            style={{
                                                padding: '16px 18px', border: '2px solid', borderRadius: '16px', cursor: 'pointer', transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                                                backgroundColor: isSelected ? '#ffffff' : '#f8fafc',
                                                borderColor: isSelected ? '#0ea5e9' : '#f1f5f9',
                                                boxShadow: isSelected ? '0 12px 24px -8px rgba(14, 165, 233, 0.25)' : 'none',
                                                position: 'relative',
                                                overflow: 'hidden',
                                                flexShrink: 0
                                            }}
                                        >
                                            {isSelected && (
                                                <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', background: 'linear-gradient(to bottom, #0ea5e9, #3b82f6)' }} />
                                            )}
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                                                <h4 style={{ margin: 0, color: '#0f172a', fontSize: '18px', fontWeight: '800', letterSpacing: '-0.3px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                    📍 {quote.destination || 'Chưa cập nhật'}
                                                </h4>
                                                <span style={{ background: '#f1f5f9', color: '#64748b', fontSize: '12px', fontWeight: '700', padding: '4px 10px', borderRadius: '12px', letterSpacing: '0.5px' }}>
                                                    #{quote.request_id}
                                                </span>
                                            </div>
                                            
                                            <div style={{ display: 'flex', gap: '16px', marginBottom: '20px', borderBottom: '1px solid #f1f5f9', paddingBottom: '16px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b', fontSize: '13px', fontWeight: '600' }}>
                                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                                                    {formatDate(quote.departure_date)}
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b', fontSize: '13px', fontWeight: '600' }}>
                                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                                                    {quote.people_count} khách
                                                </div>
                                            </div>

                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', color: statusUI.color, backgroundColor: statusUI.bg, padding: '6px 14px', borderRadius: '12px' }}>
                                                    <span style={{ fontSize: '14px' }}>{statusUI.icon}</span> {statusUI.text}
                                                </span>
                                                {isSelected && (
                                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0ea5e9" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: 'slideRight 1s infinite alternate' }}><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* CỘT PHẢI: CHI TIẾT BÁO GIÁ */}
                    <div className="customer-quotes-detail" style={{ flex: 1, minWidth: 0, boxSizing: 'border-box', backgroundColor: 'white', borderRadius: '20px', padding: '32px', boxShadow: '0 4px 20px -4px rgba(0,0,0,0.06)', height: 'auto' }}>
                        {selectedQuote ? (
                            <div style={{ width: '100%', animation: 'fadeIn 0.3s ease' }}>

                                {/* HEADER CHI TIẾT */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', borderBottom: '2px solid #f1f5f9', paddingBottom: '25px', marginBottom: '30px' }}>
                                    <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                                        <h2 style={{ margin: '0 0 15px 0', color: '#0f172a', fontSize: '26px', fontWeight: '800', wordBreak: 'break-word' }}>Hành trình khám phá {selectedQuote.destination}</h2>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', fontSize: '15px', color: '#475569', fontWeight: '500' }}>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><div style={{ padding: '6px', background: '#f1f5f9', borderRadius: '6px' }}>📅</div> {formatDate(selectedQuote.departure_date)} - {formatDate(selectedQuote.return_date)}</span>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><div style={{ padding: '6px', background: '#f1f5f9', borderRadius: '6px' }}>👥</div> {selectedQuote.people_count} Hành khách</span>
                                        </div>
                                    </div>
                                    <div style={{ textAlign: 'right', background: '#f8fafc', padding: '15px 25px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                        <div style={{ fontSize: '13px', color: '#64748b', marginBottom: '5px', textTransform: 'uppercase', fontWeight: 'bold', letterSpacing: '0.5px' }}>Ngân sách ban đầu</div>
                                        <div style={{ fontSize: '24px', fontWeight: '800', color: '#94a3b8', textDecoration: 'line-through' }}>{formatMoney(selectedQuote.budget)} đ</div>
                                    </div>
                                </div>

                                {/* CHÌA KHÓA LOGIC: KIỂM TRA TRẠNG THÁI CỦA BẢNG QUOTE (approval_status) */}
                                {selectedQuote.approval_status === 'Quote_Sent' || selectedQuote.approval_status === 'Customer_Accepted' || selectedQuote.approval_status === 'Manager_Approved' ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '25px' }}>

                                        {/* BANNER THÀNH CÔNG VỚI GIÁ TRỊ TỪ BẢNG QUOTES */}
                                        <div style={{
                                            backgroundColor: selectedQuote.approval_status === 'Customer_Accepted' ? '#dcfce7' : '#f0fdf4',
                                            border: '2px solid #34d399',
                                            padding: '26px',
                                            borderRadius: '16px',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            flexWrap: 'wrap',
                                            gap: '20px',
                                            boxShadow: '0 10px 15px -3px rgba(16, 185, 129, 0.1)'
                                        }}>
                                            <div style={{ flex: 1 }}>
                                                <h3 style={{ margin: '0 0 8px 0', color: '#065f46', fontSize: '22px', fontWeight: '800' }}>
                                                    {selectedQuote.approval_status === 'Customer_Accepted' ? 'TUYỆT VỜI! BẠN ĐÃ CHỐT TOUR NÀY.' : selectedQuote.approval_status === 'Manager_Approved' ? '✨ QUẢN LÝ ĐÃ PHÊ DUYỆT BẢN THIẾT KẾ!' : '✨ ĐÃ CÓ BẢN THIẾT KẾ & BÁO GIÁ MỚI!'}
                                                </h3>
                                                <span style={{ fontSize: '15px', color: '#047857', display: 'block' }}>
                                                    {selectedQuote.approval_status === 'Customer_Accepted'
                                                        ? 'Chúng tôi đang tiến hành thủ tục giữ chỗ và soạn hợp đồng. Hẹn gặp bạn sớm nhé!'
                                                        : 'Chúng tôi đã tối ưu lịch trình và chi phí tốt nhất cho bạn. Vui lòng xem chi tiết bên dưới.'}
                                                </span>
                                            </div>

                                            
                                            <div style={{
                                                textAlign: 'right', background: '#fff', padding: '15px 25px', borderRadius: '12px',
                                                boxShadow: '0 4px 6px rgba(0,0,0,0.05)', flexShrink: 0, minWidth: 'fit-content'
                                            }}>
                                                {(() => {
                                                    const costConfig = (typeof (selectedQuote.proposed_itinerary || selectedQuote.itinerary) === 'string' 
                                                        ? JSON.parse(selectedQuote.proposed_itinerary || selectedQuote.itinerary) 
                                                        : (selectedQuote.proposed_itinerary || selectedQuote.itinerary))?.costConfig;
                                                    
                                                    let prefs = {};
                                                    try { prefs = typeof selectedQuote.requirements === 'string' ? JSON.parse(selectedQuote.requirements) : selectedQuote.requirements || {}; } catch(e){}
                                                    
                                                    const pA = prefs.participantBreakdown?.adults || selectedQuote.people_count || 1;
                                                    const pC = prefs.participantBreakdown?.children || 0;
                                                    const pT = prefs.participantBreakdown?.toddlers || 0;
                                                    const pI = prefs.participantBreakdown?.infants || 0;

                                                    if (costConfig) {
                                                        const sC = costConfig.ageMultiplier?.child || { percent: 0, fixed_surcharge: 0 };
                                                        const sT = costConfig.ageMultiplier?.toddler || { percent: 0, fixed_surcharge: 0 };
                                                        const sI = costConfig.ageMultiplier?.infant || { percent: 0, fixed_surcharge: 0 };

                                                        const sellingPrice = selectedQuote.quoted_price || selectedQuote.quote_price || 0;
                                                        const prA = sellingPrice;
                                                        const prC = (sellingPrice * (sC.percent || 0) / 100) + Number(sC.fixed_surcharge || 0);
                                                        const prT = (sellingPrice * (sT.percent || 0) / 100) + Number(sT.fixed_surcharge || 0);
                                                        const prI = (sellingPrice * (sI.percent || 0) / 100) + Number(sI.fixed_surcharge || 0);

                                                        const grandTotal = (pA * prA) + (pC * prC) + (pT * prT) + (pI * prI);
                                                        return (
                                                            <>
                                                                <div style={{ fontSize: '12px', color: '#10b981', fontWeight: 'bold', marginBottom: '5px', whiteSpace: 'nowrap' }}>
                                                                    TỔNG CHI PHÍ TOÀN ĐOÀN
                                                                </div>
                                                                <div style={{ fontSize: '28px', color: '#059669', fontWeight: '800', whiteSpace: 'nowrap' }}>
                                                                    {new Intl.NumberFormat('vi-VN').format(grandTotal)} đ
                                                                </div>
                                                                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '5px' }}>
                                                                    ({pA} Lớn{pC > 0 ? `, ${pC} Trẻ em` : ''}{pT > 0 ? `, ${pT} Trẻ nhỏ` : ''}{pI > 0 ? `, ${pI} Em bé` : ''})
                                                                </div>
                                                            </>
                                                        );
                                                    } else {
                                                        // Fallback cho bản quote cũ không có costConfig
                                                        return (
                                                            <>
                                                                <div style={{ fontSize: '12px', color: '#10b981', fontWeight: 'bold', marginBottom: '5px', whiteSpace: 'nowrap' }}>
                                                                    CHI PHÍ / NGƯỜI LỚN
                                                                </div>
                                                                <div style={{ fontSize: '28px', color: '#059669', fontWeight: '800', whiteSpace: 'nowrap' }}>
                                                                    {formatMoney(selectedQuote.quoted_price || selectedQuote.quote_price)} đ
                                                                </div>
                                                            </>
                                                        );
                                                    }
                                                })()}
                                            </div>
                                        </div>

                                        {/* CHI TIẾT HÀNH TRÌNH VÀ DỊCH VỤ TỪ BẢNG QUOTE */}
                                        <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '0' }}>
                                            <div>
                                                <h3 style={{ fontSize: '20px', color: '#0f172a', paddingBottom: '15px', borderBottom: '1px solid #f1f5f9', marginBottom: '25px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                    <span style={{ fontSize: '24px' }}>🛎️</span> Dịch vụ đã chốt
                                                </h3>
                                                <div style={{ backgroundColor: '#fff', borderRadius: '12px' }}>
                                                    {renderFixedServices(selectedQuote.proposed_itinerary || selectedQuote.itinerary)}
                                                </div>
                                            </div>

                                            <div>
                                                <h3 style={{ fontSize: '20px', color: '#0f172a', paddingBottom: '15px', borderBottom: '1px solid #f1f5f9', marginBottom: '25px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                    <span style={{ fontSize: '24px' }}>🗺️</span> Chi tiết hành trình
                                                </h3>
                                                <div style={{ backgroundColor: '#fff', borderRadius: '12px' }}>
                                                    {renderModernItinerary(selectedQuote.proposed_itinerary || selectedQuote.itinerary)}
                                                </div>
                                            </div>

                                            <div style={{ width: '100%' }}>
                                                {/* BẢNG CHI PHÍ */}
                                            {(() => {
                                                const costConfig = (typeof (selectedQuote.proposed_itinerary || selectedQuote.itinerary) === 'string' 
                                                    ? JSON.parse(selectedQuote.proposed_itinerary || selectedQuote.itinerary) 
                                                    : (selectedQuote.proposed_itinerary || selectedQuote.itinerary))?.costConfig;
                                                
                                                let prefs = {};
                                                try { prefs = typeof selectedQuote.requirements === 'string' ? JSON.parse(selectedQuote.requirements) : selectedQuote.requirements || {}; } catch(e){}

                                                if(!costConfig) return null;
                                                
                                                const pA = prefs.participantBreakdown?.adults || selectedQuote.people_count || 1;
                                                const pC = prefs.participantBreakdown?.children || 0;
                                                const pT = prefs.participantBreakdown?.toddlers || 0;
                                                const pI = prefs.participantBreakdown?.infants || 0;

                                                const sC = costConfig.ageMultiplier?.child || { percent: 0, fixed_surcharge: 0 };
                                                const sT = costConfig.ageMultiplier?.toddler || { percent: 0, fixed_surcharge: 0 };
                                                const sI = costConfig.ageMultiplier?.infant || { percent: 0, fixed_surcharge: 0 };

                                                const sellingPrice = selectedQuote.quoted_price || selectedQuote.quote_price || 0;
                                                const prA = sellingPrice;
                                                const prC = (sellingPrice * (sC.percent || 0) / 100) + Number(sC.fixed_surcharge || 0);
                                                const prT = (sellingPrice * (sT.percent || 0) / 100) + Number(sT.fixed_surcharge || 0);
                                                const prI = (sellingPrice * (sI.percent || 0) / 100) + Number(sI.fixed_surcharge || 0);

                                                const totalA = pA * prA;
                                                const totalC = pC * prC;
                                                const totalT = pT * prT;
                                                const totalI = pI * prI;
                                                const grandTotal = totalA + totalC + totalT + totalI;

                                                return (
                                                    <div style={{ marginTop: '30px' }}>
                                                        <h3 style={{ fontSize: '20px', color: '#0f172a', paddingBottom: '15px', borderBottom: '1px solid #f1f5f9', marginBottom: '25px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                            <span style={{ fontSize: '24px' }}>💰</span> Tổng Kết Chi Phí Toàn Đoàn
                                                        </h3>
                                                        <div style={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden',
                                                flexShrink: 0 }}>
                                                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                                                                <thead>
                                                                    <tr style={{ background: '#f8fafc', color: '#475569', fontSize: '14px' }}>
                                                                        <th style={{ padding: '15px', borderBottom: '2px solid #e2e8f0' }}>Loại khách</th>
                                                                        <th style={{ padding: '15px', borderBottom: '2px solid #e2e8f0' }}>Số lượng</th>
                                                                        <th style={{ padding: '15px', borderBottom: '2px solid #e2e8f0', textAlign: 'right' }}>Đơn giá</th>
                                                                        <th style={{ padding: '15px', borderBottom: '2px solid #e2e8f0', textAlign: 'right' }}>Thành tiền</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody>
                                                                    {pA > 0 && <tr>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9' }}>Người lớn</td>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9' }}>{pA}</td>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9', textAlign: 'right' }}>{new Intl.NumberFormat('vi-VN').format(prA)} đ</td>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9', textAlign: 'right', fontWeight: 'bold' }}>{new Intl.NumberFormat('vi-VN').format(totalA)} đ</td>
                                                                    </tr>}
                                                                    {pC > 0 && <tr>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9' }}>Trẻ em (5-11t)</td>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9' }}>{pC}</td>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9', textAlign: 'right' }}>{new Intl.NumberFormat('vi-VN').format(prC)} đ</td>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9', textAlign: 'right', fontWeight: 'bold' }}>{new Intl.NumberFormat('vi-VN').format(totalC)} đ</td>
                                                                    </tr>}
                                                                    {pT > 0 && <tr>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9' }}>Trẻ nhỏ (2-4t)</td>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9' }}>{pT}</td>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9', textAlign: 'right' }}>{new Intl.NumberFormat('vi-VN').format(prT)} đ</td>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9', textAlign: 'right', fontWeight: 'bold' }}>{new Intl.NumberFormat('vi-VN').format(totalT)} đ</td>
                                                                    </tr>}
                                                                    {pI > 0 && <tr>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9' }}>Em bé (&lt;2t)</td>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9' }}>{pI}</td>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9', textAlign: 'right' }}>{new Intl.NumberFormat('vi-VN').format(prI)} đ</td>
                                                                        <td style={{ padding: '15px', borderBottom: '1px solid #f1f5f9', textAlign: 'right', fontWeight: 'bold' }}>{new Intl.NumberFormat('vi-VN').format(totalI)} đ</td>
                                                                    </tr>}
                                                                </tbody>
                                                                <tfoot>
                                                                    <tr style={{ background: '#f0fdf4' }}>
                                                                        <td colSpan="3" style={{ padding: '15px', fontWeight: 'bold', color: '#166534', textAlign: 'right' }}>TỔNG CHI PHÍ TOÀN ĐOÀN</td>
                                                                        <td style={{ padding: '15px', fontWeight: 'bold', color: '#15803d', textAlign: 'right', fontSize: '18px' }}>{new Intl.NumberFormat('vi-VN').format(grandTotal)} đ</td>
                                                                    </tr>
                                                                </tfoot>
                                                            </table>
                                                        </div>
                                                        {selectedQuote.staff_note && (
                                                            <div style={{ marginTop: '20px', backgroundColor: '#f8fafc', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                                                <h4 style={{ margin: '0 0 10px 0', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>💌 Lời nhắn từ chuyên viên thiết kế</h4>
                                                                <p style={{ margin: 0, color: '#334155', lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>{selectedQuote.staff_note}</p>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })()}

                                            </div>
                                        </div>

                                    </div>
                                ) : selectedQuote.approval_status === 'Initial_Quoted' || selectedQuote.status === 'Initial_Quoted' ? (
                                    (() => {
                                        // 1. Phân tích requirements & proposed_itinerary
                                        let reqs = {};
                                        try {
                                            reqs = typeof selectedQuote.requirements === 'string' ? JSON.parse(selectedQuote.requirements) : (selectedQuote.requirements || {});
                                        } catch (e) {
                                            reqs = {};
                                        }

                                        let planData = null;
                                        try {
                                            const rawIt = selectedQuote.proposed_itinerary || selectedQuote.itinerary;
                                            planData = typeof rawIt === 'string' ? JSON.parse(rawIt) : rawIt;
                                        } catch (e) {
                                            planData = null;
                                        }

                                        const proposedServices = planData?.proposedServices;
                                        const changesList = planData?.changes || [];

                                        // Breakdown giá theo đối tượng
                                        let breakdown = null;
                                        try {
                                            const rawBreakdown = selectedQuote.price_breakdown;
                                            breakdown = typeof rawBreakdown === 'string' ? JSON.parse(rawBreakdown) : rawBreakdown;
                                        } catch (e) {
                                            breakdown = null;
                                        }

                                        const breakdownData = [];
                                        if (reqs.participantBreakdown && breakdown) {
                                            const pb = reqs.participantBreakdown;
                                            if (pb.adults > 0) breakdownData.push({ type: 'Người lớn', count: pb.adults, price: breakdown.adult || 0, total: pb.adults * (breakdown.adult || 0) });
                                            if (pb.children > 0) breakdownData.push({ type: 'Trẻ em', count: pb.children, price: breakdown.child || 0, total: pb.children * (breakdown.child || 0) });
                                            if (pb.toddlers > 0) breakdownData.push({ type: 'Trẻ nhỏ', count: pb.toddlers, price: breakdown.toddler || 0, total: pb.toddlers * (breakdown.toddler || 0) });
                                            if (pb.infants > 0) breakdownData.push({ type: 'Em bé', count: pb.infants, price: breakdown.infant || 0, total: pb.infants * (breakdown.infant || 0) });
                                        } else {
                                            const fallbackPax = Number(selectedQuote.people_count || 1);
                                            const fallbackUnit = Number(breakdown?.adult || selectedQuote.quoted_price || selectedQuote.quote_price || 0);
                                            if (fallbackUnit > 0) {
                                                breakdownData.push({ type: 'Người lớn', count: fallbackPax, price: fallbackUnit, total: fallbackPax * fallbackUnit });
                                            }
                                        }
                                        const totalPassengers = breakdownData.reduce((sum, item) => sum + item.count, 0) || selectedQuote.people_count || 1;
                                        const computedBreakdownTotal = breakdownData.reduce((sum, item) => sum + Number(item.total || 0), 0);
                                        const grandTotal = computedBreakdownTotal > 0 ? computedBreakdownTotal : Number(selectedQuote.quoted_price || selectedQuote.quote_price || 0) * totalPassengers;
                                        const adultPrice = breakdown?.adult || (totalPassengers > 0 ? Math.round(grandTotal / totalPassengers) : grandTotal);
                                        const customerBudgetPerPax = Number(selectedQuote.budget || reqs.budget || 0);
                                        const totalGroupBudget = customerBudgetPerPax * totalPassengers;
                                        const isWithinGroupBudget = totalGroupBudget > 0 ? (grandTotal <= totalGroupBudget) : true;
                                        const groupBudgetRemaining = Math.max(0, totalGroupBudget - grandTotal);
                                        const groupBudgetOver = Math.max(0, grandTotal - totalGroupBudget);

                                        // Nhóm thay đổi theo 4 danh mục
                                        const getChangeGroup = (c) => {
                                            if (c.group) return c.group;
                                            if (['added', 'replaced', 'removed', 'adjusted'].includes(c.category)) return c.category;
                                            if (['added', 'replaced', 'removed', 'adjusted'].includes(c.type)) return c.type;
                                            return 'adjusted';
                                        };
                                        const groupedChanges = {
                                            added: changesList.filter(c => getChangeGroup(c) === 'added'),
                                            replaced: changesList.filter(c => getChangeGroup(c) === 'replaced'),
                                            removed: changesList.filter(c => getChangeGroup(c) === 'removed'),
                                            adjusted: changesList.filter(c => getChangeGroup(c) === 'adjusted')
                                        };
                                        const hasAnyChange = changesList.length > 0;

                                        return (
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                                                {/* 1. HERO BANNER BÁO GIÁ SƠ BỘ */}
                                                <div style={{
                                                    background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                                                    borderRadius: '16px',
                                                    padding: '24px 28px',
                                                    color: '#fff',
                                                    boxShadow: '0 10px 25px -5px rgba(2, 132, 199, 0.25)',
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    flexWrap: 'wrap',
                                                    gap: '16px'
                                                }}>
                                                    <div>
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(255,255,255,0.2)', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: '700', letterSpacing: '0.5px', marginBottom: '8px' }}>
                                                            ✨ BÁO GIÁ TOUR THIẾT KẾ RIÊNG
                                                        </div>
                                                        <h3 style={{ margin: '0 0 6px 0', fontSize: '22px', fontWeight: '800', color: '#fff' }}>
                                                            Phương án báo giá sơ bộ cho chuyến đi {selectedQuote.destination}
                                                        </h3>
                                                        <p style={{ margin: 0, fontSize: '14px', color: '#e0f2fe', lineHeight: '1.5' }}>
                                                            Chuyên viên của TravelVN đã cân đối các dịch vụ tốt nhất theo số lượng {totalPassengers} khách của bạn.
                                                        </p>
                                                    </div>
                                                    <div style={{ textAlign: 'right', background: 'rgba(255,255,255,0.15)', padding: '12px 20px', borderRadius: '12px', backdropFilter: 'blur(4px)' }}>
                                                        <div style={{ fontSize: '12px', color: '#e0f2fe', textTransform: 'uppercase', fontWeight: '600' }}>Tổng chi phí ước tính</div>
                                                        <div style={{ fontSize: '26px', fontWeight: '900', color: '#fff', letterSpacing: '-0.5px' }}>
                                                            {formatMoney(grandTotal)} <span style={{ fontSize: '16px', fontWeight: '600' }}>đ</span>
                                                        </div>
                                                        <div style={{ fontSize: '12.5px', color: '#f0f9ff' }}>
                                                            Đoàn {totalPassengers} hành khách
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* 2. KHU VỰC CHUYÊN BIỆT: NHỮNG THAY ĐỔI SO VỚI YÊU CẦU BAN ĐẦU (GIAI ĐOẠN 5) */}
                                                <div style={{
                                                    background: '#fff',
                                                    border: '1px solid #e2e8f0',
                                                    borderRadius: '16px',
                                                    padding: '24px',
                                                    boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                                                }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                                        <div>
                                                            <h4 style={{ margin: '0 0 4px 0', fontSize: '17px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                📋 Những thay đổi so với yêu cầu ban đầu
                                                            </h4>
                                                            <p style={{ margin: 0, fontSize: '13.5px', color: '#64748b' }}>
                                                                TravelVN luôn minh bạch mọi tinh chỉnh dịch vụ và cung cấp lý do chi tiết từ chuyên viên tư vấn.
                                                            </p>
                                                        </div>
                                                        <span style={{
                                                            fontSize: '12px',
                                                            fontWeight: '700',
                                                            padding: '4px 10px',
                                                            borderRadius: '20px',
                                                            background: hasAnyChange ? '#fef3c7' : '#dcfce7',
                                                            color: hasAnyChange ? '#92400e' : '#15803d',
                                                            border: hasAnyChange ? '1px solid #fde68a' : '1px solid #bbf7d0'
                                                        }}>
                                                            {hasAnyChange ? `${changesList.length} điều chỉnh` : 'Giữ nguyên 100% sở thích'}
                                                        </span>
                                                    </div>

                                                    {!hasAnyChange ? (
                                                        <div style={{
                                                            padding: '16px 20px',
                                                            background: '#f0fdf4',
                                                            border: '1px solid #bbf7d0',
                                                            borderRadius: '12px',
                                                            color: '#166534',
                                                            fontSize: '14px',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: '12px'
                                                        }}>
                                                            <span style={{ fontSize: '24px' }}>✅</span>
                                                            <div>
                                                                <strong>Phương án báo giá được giữ nguyên trọn vẹn theo đúng tất cả các sở thích bạn đã chọn ban đầu.</strong>
                                                                <div style={{ fontSize: '13px', color: '#15803d', marginTop: '2px' }}>
                                                                    Không có dịch vụ nào bị thay đổi, lược bỏ hay phát sinh ngoài ý muốn.
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                                            {/* NHÓM 1: BỔ SUNG */}
                                                            {groupedChanges.added.length > 0 && (
                                                                <div style={{ border: '1px solid #bbf7d0', borderRadius: '12px', overflow: 'hidden' }}>
                                                                    <div style={{ background: '#f0fdf4', padding: '10px 16px', fontWeight: '700', fontSize: '13.5px', color: '#166534', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                        <span>🟢 Dịch vụ được bổ sung ({groupedChanges.added.length})</span>
                                                                    </div>
                                                                    <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '10px', background: '#fff' }}>
                                                                        {groupedChanges.added.map((c, i) => (
                                                                            <div key={i} style={{ borderBottom: i < groupedChanges.added.length - 1 ? '1px solid #f1f5f9' : 'none', paddingBottom: i < groupedChanges.added.length - 1 ? '10px' : '0' }}>
                                                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                                                                    <div style={{ fontWeight: '700', fontSize: '14px', color: '#0f172a' }}>
                                                                                        {c.category || c.itemType || 'Dịch vụ'}: <span style={{ color: '#15803d' }}>{c.proposed}</span>
                                                                                    </div>
                                                                                </div>
                                                                                <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px', fontStyle: 'italic', background: '#f8fafc', padding: '6px 10px', borderRadius: '6px', borderLeft: '3px solid #10b981' }}>
                                                                                    💬 Lời giải thích từ chuyên viên: {c.reason || 'Bổ sung dịch vụ nâng cao trải nghiệm tour.'}
                                                                                </div>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {/* NHÓM 2: THAY THẾ */}
                                                            {groupedChanges.replaced.length > 0 && (
                                                                <div style={{ border: '1px solid #bfdbfe', borderRadius: '12px', overflow: 'hidden' }}>
                                                                    <div style={{ background: '#eff6ff', padding: '10px 16px', fontWeight: '700', fontSize: '13.5px', color: '#1e40af', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                        <span>🔄 Dịch vụ được thay thế ({groupedChanges.replaced.length})</span>
                                                                    </div>
                                                                    <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '10px', background: '#fff' }}>
                                                                        {groupedChanges.replaced.map((c, i) => (
                                                                            <div key={i} style={{ borderBottom: i < groupedChanges.replaced.length - 1 ? '1px solid #f1f5f9' : 'none', paddingBottom: i < groupedChanges.replaced.length - 1 ? '10px' : '0' }}>
                                                                                <div style={{ fontSize: '13.5px', color: '#0f172a' }}>
                                                                                    <span style={{ fontWeight: '700' }}>{c.category || c.itemType || 'Dịch vụ'}:</span> Thay vì <strong>{cleanHotelDisplayName(c.original)}</strong> ➔ Chuyển sang: <strong style={{ color: '#2563eb' }}>{cleanHotelDisplayName(c.proposed)}</strong>
                                                                                </div>
                                                                                <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px', fontStyle: 'italic', background: '#f8fafc', padding: '6px 10px', borderRadius: '6px', borderLeft: '3px solid #3b82f6' }}>
                                                                                    💬 Lời giải thích từ chuyên viên: {c.reason || 'Thay thế để phù hợp với quy mô đoàn hoặc ngân sách.'}
                                                                                </div>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {/* NHÓM 3: LƯỢC BỎ */}
                                                            {groupedChanges.removed.length > 0 && (
                                                                <div style={{ border: '1px solid #fecaca', borderRadius: '12px', overflow: 'hidden' }}>
                                                                    <div style={{ background: '#fef2f2', padding: '10px 16px', fontWeight: '700', fontSize: '13.5px', color: '#991b1b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                        <span>🔴 Dịch vụ được lược bỏ ({groupedChanges.removed.length})</span>
                                                                    </div>
                                                                    <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '10px', background: '#fff' }}>
                                                                        {groupedChanges.removed.map((c, i) => (
                                                                            <div key={i} style={{ borderBottom: i < groupedChanges.removed.length - 1 ? '1px solid #f1f5f9' : 'none', paddingBottom: i < groupedChanges.removed.length - 1 ? '10px' : '0' }}>
                                                                                <div style={{ fontSize: '13.5px', color: '#0f172a' }}>
                                                                                    <span style={{ fontWeight: '700' }}>{c.category || c.itemType || 'Dịch vụ'}:</span> Đã lược bỏ <span style={{ textDecoration: 'line-through', color: '#dc2626' }}>{c.original}</span>
                                                                                </div>
                                                                                <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px', fontStyle: 'italic', background: '#f8fafc', padding: '6px 10px', borderRadius: '6px', borderLeft: '3px solid #ef4444' }}>
                                                                                    💬 Lời giải thích từ chuyên viên: {c.reason || 'Lược bỏ theo yêu cầu tour tự do hoặc cắt giảm chi phí.'}
                                                                                </div>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {/* NHÓM 4: ĐIỀU CHỈNH THÔNG TIN */}
                                                            {groupedChanges.adjusted.length > 0 && (
                                                                <div style={{ border: '1px solid #fed7aa', borderRadius: '12px', overflow: 'hidden' }}>
                                                                    <div style={{ background: '#fff7ed', padding: '10px 16px', fontWeight: '700', fontSize: '13.5px', color: '#9a3412', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                        <span>⚙️ Thông tin dịch vụ được điều chỉnh ({groupedChanges.adjusted.length})</span>
                                                                    </div>
                                                                    <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '10px', background: '#fff' }}>
                                                                        {groupedChanges.adjusted.map((c, i) => (
                                                                            <div key={i} style={{ borderBottom: i < groupedChanges.adjusted.length - 1 ? '1px solid #f1f5f9' : 'none', paddingBottom: i < groupedChanges.adjusted.length - 1 ? '10px' : '0' }}>
                                                                                <div style={{ fontSize: '13.5px', color: '#0f172a' }}>
                                                                                    <span style={{ fontWeight: '700' }}>{c.category || c.itemType || 'Dịch vụ'}:</span> Ban đầu: {c.original} ➔ Điều chỉnh thành: <strong style={{ color: '#ea580c' }}>{c.proposed}</strong>
                                                                                </div>
                                                                                <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px', fontStyle: 'italic', background: '#f8fafc', padding: '6px 10px', borderRadius: '6px', borderLeft: '3px solid #f97316' }}>
                                                                                    💬 Lời giải thích từ chuyên viên: {c.reason || 'Tinh chỉnh cho thuận tiện cung đường di chuyển.'}
                                                                                </div>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>

                                                {/* 3. PHƯƠNG ÁN DỊCH VỤ TOÀN DIỆN ĐƯỢC ĐỀ XUẤT */}
                                                <div style={{
                                                    background: '#fff',
                                                    border: '1px solid #e2e8f0',
                                                    borderRadius: '16px',
                                                    padding: '24px',
                                                    boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                                                }}>
                                                    <h4 style={{ margin: '0 0 16px 0', fontSize: '17px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        🏨 Phương án dịch vụ chi tiết được xây dựng cho đoàn
                                                    </h4>

                                                    <div style={{
                                                        display: 'grid',
                                                        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                                                        gap: '16px'
                                                    }}>
                                                        {/* 1. Đón khách */}
                                                        <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                                            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>📍 Điểm đón & Khởi hành</div>
                                                            <div style={{ fontSize: '14.5px', fontWeight: '700', color: '#0f172a' }}>
                                                                {proposedServices?.pickup?.location || reqs.pickup_location || 'Khách tự túc tại điểm đến'}
                                                            </div>
                                                            <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
                                                                ⏰ Giờ xuất phát: <strong>{proposedServices?.pickup?.time || reqs.departure_time || 'Thỏa thuận sau'}</strong>
                                                            </div>
                                                        </div>

                                                        {/* 2. Phương tiện */}
                                                        <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                                            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>🚐 Phương tiện di chuyển</div>
                                                            <div style={{ fontSize: '14.5px', fontWeight: '700', color: '#0f172a' }}>
                                                                {proposedServices?.transport?.isSelfArranged
                                                                    ? 'Khách tự túc phương tiện di chuyển'
                                                                    : (proposedServices?.transport?.name || reqs.transportName || 'Xe du lịch đời mới theo đoàn')}
                                                            </div>
                                                            {proposedServices?.transport?.capacity && !proposedServices?.transport?.isSelfArranged && (
                                                                <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
                                                                    Quy chuẩn: <strong>{proposedServices.transport.capacity} chỗ ngồi thoải mái</strong>
                                                                </div>
                                                            )}
                                                        </div>

                                                        {/* 3. Lưu trú */}
                                                        <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                                            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>🏨 Cơ sở lưu trú</div>
                                                            <div style={{ fontSize: '14.5px', fontWeight: '700', color: '#0f172a' }}>
                                                                {proposedServices?.hotel?.isSelfArranged
                                                                    ? 'Khách tự túc nơi lưu trú'
                                                                    : cleanHotelDisplayName(proposedServices?.hotel?.name || reqs.hotelName || 'Khách sạn tiêu chuẩn')}
                                                            </div>
                                                            {proposedServices?.hotel?.star && !proposedServices?.hotel?.isSelfArranged && (
                                                                <div style={{ fontSize: '12.5px', color: '#eab308', marginTop: '4px', fontWeight: '600' }}>
                                                                    {'⭐'.repeat(proposedServices.hotel.star)} Tiêu chuẩn {proposedServices.hotel.star} sao
                                                                </div>
                                                            )}
                                                        </div>

                                                        {/* 4. Ăn uống */}
                                                        <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                                            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>🍽️ Chế độ ăn uống</div>
                                                            <div style={{ fontSize: '14.5px', fontWeight: '700', color: '#0f172a' }}>
                                                                {proposedServices?.meal
                                                                    ? ((proposedServices.meal.enabled ?? proposedServices.meal.isEnabled ?? true) ? (proposedServices.meal.name || 'Trọn gói theo chương trình') : 'Khách tự do thưởng thức ẩm thực')
                                                                    : (reqs.meal || 'Trọn gói các bữa theo đoàn')}
                                                            </div>
                                                            <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
                                                                {(proposedServices?.meal?.enabled ?? proposedServices?.meal?.isEnabled ?? true) ? 'Bao gồm bữa sáng, trưa và tối' : 'Tự do trải nghiệm món ngon địa phương'}
                                                            </div>
                                                        </div>

                                                        {/* 5. Hướng dẫn viên */}
                                                        <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                                            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>🗣️ Hướng dẫn viên</div>
                                                            <div style={{ fontSize: '14.5px', fontWeight: '700', color: '#0f172a' }}>
                                                                {proposedServices?.guide
                                                                    ? ((proposedServices.guide.enabled ?? proposedServices.guide.isEnabled ?? true) ? (proposedServices.guide.name || 'Có HDV suốt tuyến theo đoàn') : 'Tour tự do khám phá (Không có HDV)')
                                                                    : (reqs.guide || 'Có HDV suốt tuyến')}
                                                            </div>
                                                            <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
                                                                {(proposedServices?.guide?.enabled ?? proposedServices?.guide?.isEnabled ?? true) ? 'Thuyết minh, điều phối & chăm sóc đoàn' : 'Chủ động thời gian và lịch trình riêng'}
                                                            </div>
                                                        </div>

                                                        {/* 6. Điểm tham quan */}
                                                        <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0', gridColumn: 'span 2' }}>
                                                            <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '8px' }}>🎫 Danh sách điểm tham quan bao gồm</div>
                                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                                                {(() => {
                                                                    const placesList = (proposedServices?.selectedPlaces || proposedServices?.places || []).filter(p => !p.isRemoved);
                                                                    const placesToShow = placesList.length > 0 ? placesList : (reqs.selectedPlaces || []);
                                                                    if (placesToShow.length === 0) {
                                                                        return <div style={{ fontSize: '13px', color: '#94a3b8' }}>Chưa chọn điểm tham quan cố định (Tour tự do tham quan)</div>;
                                                                    }
                                                                    return placesToShow.map((p, pIdx) => (
                                                                        <span key={pIdx} style={{
                                                                            background: '#fff',
                                                                            border: '1px solid #cbd5e1',
                                                                            borderRadius: '8px',
                                                                            padding: '6px 12px',
                                                                            fontSize: '13px',
                                                                            fontWeight: '600',
                                                                            color: '#334155',
                                                                            display: 'inline-flex',
                                                                            alignItems: 'center',
                                                                            gap: '6px'
                                                                        }}>
                                                                            📍 {p.name || p.place_name}
                                                                        </span>
                                                                    ));
                                                                })()}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* 4. CHI TIẾT ƯỚC TÍNH CHI PHÍ THEO ĐỘ TUỔI & SO SÁNH NGÂN SÁCH */}
                                                <div style={{
                                                    background: '#fff',
                                                    border: '1px solid #bae6fd',
                                                    borderRadius: '16px',
                                                    padding: '24px',
                                                    boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                                                }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                                                        <div>
                                                            <h4 style={{ margin: '0 0 4px 0', fontSize: '17px', fontWeight: '800', color: '#0369a1' }}>
                                                                💰 Chi tiết phân bổ giá cho đoàn ({totalPassengers} khách)
                                                            </h4>
                                                            <div style={{ fontSize: '13.5px', color: '#64748b' }}>
                                                                Bảng giá được xây dựng dựa trên chính sách độ tuổi và các dịch vụ đoàn đã chọn.
                                                            </div>
                                                        </div>
                                                        {totalGroupBudget > 0 && (
                                                            <div style={{
                                                                padding: '6px 14px',
                                                                borderRadius: '20px',
                                                                fontSize: '13px',
                                                                fontWeight: '700',
                                                                background: isWithinGroupBudget ? '#dcfce7' : '#fee2e2',
                                                                color: isWithinGroupBudget ? '#15803d' : '#b91c1c',
                                                                border: isWithinGroupBudget ? '1px solid #bbf7d0' : '1px solid #fecaca'
                                                            }}>
                                                                {isWithinGroupBudget
                                                                    ? `🎉 Tiết kiệm ${formatMoney(groupBudgetRemaining)} đ cho đoàn so với ngân sách dự kiến!`
                                                                    : `Chênh lệch ~${formatMoney(groupBudgetOver)} đ so với ngân sách dự kiến của đoàn`}
                                                            </div>
                                                        )}
                                                    </div>

                                                    {breakdownData.length > 0 ? (
                                                        <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid #e0f2fe' }}>
                                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                                                                <thead>
                                                                    <tr style={{ backgroundColor: '#f0f9ff', borderBottom: '2px solid #bae6fd' }}>
                                                                        <th style={{ padding: '12px 14px', textAlign: 'left', color: '#0369a1', fontWeight: '700' }}>Nhóm hành khách</th>
                                                                        <th style={{ padding: '12px 14px', textAlign: 'center', color: '#0369a1', fontWeight: '700' }}>Số lượng</th>
                                                                        <th style={{ padding: '12px 14px', textAlign: 'right', color: '#0369a1', fontWeight: '700' }}>Đơn giá / Khách</th>
                                                                        <th style={{ padding: '12px 14px', textAlign: 'right', color: '#0369a1', fontWeight: '700' }}>Thành tiền</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody>
                                                                    {breakdownData.map((item, idx) => (
                                                                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', background: idx % 2 === 0 ? '#fff' : '#fcfdfe' }}>
                                                                            <td style={{ padding: '12px 14px', fontWeight: '600', color: '#334155' }}>{item.type}</td>
                                                                            <td style={{ padding: '12px 14px', textAlign: 'center', color: '#475569', fontWeight: '600' }}>{item.count}</td>
                                                                            <td style={{ padding: '12px 14px', textAlign: 'right', color: '#475569' }}>{formatMoney(item.price)} đ</td>
                                                                            <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>{formatMoney(item.total)} đ</td>
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                                <tfoot>
                                                                    <tr style={{ backgroundColor: '#f0f9ff', borderTop: '2px solid #bae6fd' }}>
                                                                        <td style={{ padding: '14px', fontWeight: '800', color: '#0369a1', fontSize: '15px' }}>TỔNG BÁO GIÁ CHO ĐOÀN</td>
                                                                        <td style={{ padding: '14px', textAlign: 'center', fontWeight: '800', color: '#0369a1', fontSize: '15px' }}>{totalPassengers} khách</td>
                                                                        <td colSpan="2" style={{ padding: '14px', textAlign: 'right', fontWeight: '900', color: '#0284c7', fontSize: '20px' }}>
                                                                            {formatMoney(grandTotal)} đ
                                                                        </td>
                                                                    </tr>
                                                                </tfoot>
                                                            </table>
                                                        </div>
                                                    ) : (
                                                        <div style={{ padding: '16px', background: '#f8fafc', borderRadius: '10px', textAlign: 'center' }}>
                                                            <span style={{ fontSize: '18px', fontWeight: '800', color: '#0284c7' }}>
                                                                Tổng báo giá tạm tính: {formatMoney(grandTotal)} đ
                                                            </span>
                                                        </div>
                                                    )}
                                                </div>

                                                {/* 5. LỜI NHẮN TỪ CHUYÊN VIÊN */}
                                                {selectedQuote.staff_note && (
                                                    <div style={{
                                                        backgroundColor: '#fff',
                                                        padding: '18px 22px',
                                                        borderRadius: '14px',
                                                        borderLeft: '5px solid #0ea5e9',
                                                        boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                                                        borderTop: '1px solid #f1f5f9',
                                                        borderRight: '1px solid #f1f5f9',
                                                        borderBottom: '1px solid #f1f5f9'
                                                    }}>
                                                        <div style={{ fontSize: '14px', fontWeight: '800', color: '#0369a1', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                            💌 Lời nhắn gửi từ chuyên viên tư vấn TravelVN:
                                                        </div>
                                                        <div style={{ fontSize: '14px', color: '#334155', lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>
                                                            {selectedQuote.staff_note}
                                                        </div>
                                                    </div>
                                                )}

                                                {/* 6. KHUNG HÀNH ĐỘNG CỦA KHÁCH */}
                                                <div style={{
                                                    backgroundColor: '#f8fafc',
                                                    border: '1px solid #e2e8f0',
                                                    borderRadius: '16px',
                                                    padding: '20px 24px',
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    gap: '20px',
                                                    flexWrap: 'wrap'
                                                }}>
                                                    <div>
                                                        <div style={{ fontSize: '14.5px', fontWeight: '700', color: '#0f172a' }}>
                                                            Bạn thấy phương án báo giá sơ bộ này như thế nào?
                                                        </div>
                                                        <div style={{ fontSize: '13px', color: '#64748b', marginTop: '2px' }}>
                                                            Đồng ý để chuyên viên lên lịch trình chi tiết theo từng ngày, hoặc gửi yêu cầu điều chỉnh lại các dịch vụ.
                                                        </div>
                                                    </div>
                                                    <div style={{ display: 'flex', gap: '12px', flexShrink: 0 }}>
                                                        <button
                                                            onClick={() => setShowRevisionInput(!showRevisionInput)}
                                                            style={{
                                                                padding: '12px 20px',
                                                                backgroundColor: '#fff',
                                                                color: '#f97316',
                                                                border: '2px solid #f97316',
                                                                borderRadius: '10px',
                                                                fontSize: '14px',
                                                                fontWeight: '700',
                                                                cursor: 'pointer',
                                                                transition: 'all 0.2s',
                                                                whiteSpace: 'nowrap'
                                                            }}
                                                        >
                                                            {showRevisionInput ? 'ĐÓNG FORM' : 'YÊU CẦU ĐIỀU CHỈNH'}
                                                        </button>
                                                        <button
                                                            onClick={() => handleCustomerAction('Initial_Accepted')}
                                                            style={{
                                                                padding: '12px 26px',
                                                                backgroundColor: '#0284c7',
                                                                color: '#fff',
                                                                border: 'none',
                                                                borderRadius: '10px',
                                                                fontSize: '14px',
                                                                fontWeight: '800',
                                                                cursor: 'pointer',
                                                                transition: 'all 0.2s',
                                                                whiteSpace: 'nowrap',
                                                                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)'
                                                            }}
                                                        >
                                                            ĐỒNG Ý MỨC GIÁ NÀY
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })()
                                ) : selectedQuote.approval_status === 'Customer_Revision' ? (
                                    <div style={{ backgroundColor: '#fff7ed', border: '1px solid #fed7aa', padding: '30px', borderRadius: '12px', color: '#c2410c', display: 'flex', alignItems: 'flex-start', gap: '20px' }}>
                                        <div style={{ fontSize: '40px' }}>✍️</div>
                                        <div>
                                            <strong style={{ display: 'block', marginBottom: '10px', fontSize: '20px' }}>Đang điều chỉnh theo yêu cầu của bạn</strong>
                                            <span style={{ fontSize: '15px', lineHeight: '1.6', display: 'block' }}>Chuyên viên đang tiến hành tinh chỉnh lại lịch trình và giá cả dựa trên những góp ý của bạn. Phiên bản tối ưu nhất sẽ sớm được gửi lại tại đây!</span>
                                        </div>
                                    </div>
                                ) : (
                                    <div style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '30px', borderRadius: '12px', color: '#1d4ed8', display: 'flex', alignItems: 'flex-start', gap: '20px' }}>
                                        <div style={{ fontSize: '40px' }}>⏳</div>
                                        <div>
                                            <strong style={{ display: 'block', marginBottom: '10px', fontSize: '20px' }}>Đang thiết kế & Lên phương án giá</strong>
                                            <span style={{ fontSize: '15px', lineHeight: '1.6', display: 'block' }}>Hệ thống đã ghi nhận các yêu cầu sở thích của bạn. Chuyên viên của TravelERP đang tiến hành ghép nối các dịch vụ để có mức giá tốt nhất. Nút chốt tour sẽ hiện ra khi có kết quả!</span>
                                        </div>
                                    </div>
                                )}

                                {/* THANH HÀNH ĐỘNG CHỈ HIỆN KHI BẢN QUOTE ĐANG Ở TRẠNG THÁI 'Quote_Sent' */}
                                {selectedQuote.approval_status === 'Quote_Sent' && (
                                    <div style={{ marginTop: '30px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '20px 25px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '20px' }}>
                                        <div style={{ color: '#475569', fontSize: '15px', fontWeight: '500' }}>
                                            Bạn có thể chọn đồng ý chốt phương án này hoặc gửi phản hồi yêu cầu điều chỉnh lại chi tiết hành trình.
                                        </div>
                                        <div style={{ display: 'flex', gap: '15px', flexShrink: 0 }}>
                                            <button onClick={() => setShowRevisionInput(!showRevisionInput)} style={{ padding: '14px 25px', backgroundColor: '#fff', color: '#f97316', border: '2px solid #f97316', borderRadius: '12px', fontSize: '15px', fontWeight: '700', cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap' }}>
                                                {showRevisionInput ? 'ĐÓNG FORM GHI CHÚ' : 'YÊU CẦU SỬA ĐỔI'}
                                            </button>
                                            <button onClick={handleBookCustomTour} style={{ padding: '14px 30px', backgroundColor: '#10b981', color: '#fff', border: 'none', borderRadius: '12px', fontSize: '15px', fontWeight: '700', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.2)', whiteSpace: 'nowrap' }}>
                                                ĐỒNG Ý & ĐẶT TOUR
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* FORM NHẬP YÊU CẦU ĐIỀU CHỈNH */}
                                {showRevisionInput && (
                                    <div style={{ marginTop: '20px', padding: '25px', backgroundColor: '#fff7ed', border: '1px solid #fed7aa', borderRadius: '16px', animation: 'fadeIn 0.3s ease' }}>
                                        <h4 style={{ margin: '0 0 12px 0', color: '#c2410c', fontSize: '16px', fontWeight: '700' }}>✍️ Nhập thông tin bạn muốn thay đổi:</h4>
                                        <textarea
                                            value={revisionNote}
                                            onChange={(e) => setRevisionNote(e.target.value)}
                                            placeholder="Ví dụ: Mình muốn đổi sang khách sạn 4 sao gần biển, đổi nhà hàng ngày đầu, hoặc thêm điểm tham quan ngày 2..."
                                            style={{ width: '100%', boxSizing: 'border-box', minHeight: '120px', padding: '15px', borderRadius: '10px', border: '1px solid #fdba74', fontSize: '14px', fontFamily: 'inherit', resize: 'vertical', marginBottom: '15px', outline: 'none' }}
                                        />
                                        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                                            <button onClick={() => setShowRevisionInput(false)} style={{ padding: '10px 20px', backgroundColor: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', color: '#64748b', fontWeight: '600' }}>Hủy bỏ</button>
                                            <button
                                                onClick={() => {
                                                    if (!revisionNote.trim()) {
                                                        alert("Vui lòng nhập nội dung chi tiết bạn muốn sửa đổi!");
                                                        return;
                                                    }
                                                    handleCustomerAction('Customer_Revision', revisionNote);
                                                }}
                                                style={{ padding: '10px 24px', backgroundColor: '#ea580c', border: 'none', borderRadius: '8px', cursor: 'pointer', color: '#fff', fontWeight: '600', boxShadow: '0 2px 4px rgba(234, 88, 12, 0.2)' }}
                                            >
                                                Gửi yêu cầu điều chỉnh
                                            </button>
                                        </div>
                                    </div>
                                )}

                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#94a3b8' }}>
                                <img src="https://cdn-icons-png.flaticon.com/512/7486/7486831.png" alt="Empty" style={{ width: '150px', opacity: 0.2, marginBottom: '20px' }} />
                                <h3 style={{ margin: '0 0 10px 0', color: '#64748b', fontSize: '22px' }}>Chưa chọn báo giá</h3>
                                <p style={{ fontSize: '15px' }}>Vui lòng chọn một chuyến đi ở danh sách bên trái để xem tiến trình thiết kế.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* FOOTER */}
            <CustomerFooter />
        </div>
    );
};

export default CustomerQuotes;