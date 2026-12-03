import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import axios from 'axios';
import CustomerFooter from './CustomerFooter';
import CustomerNavbar from './CustomerNavbar';
import { formatVehicleDisplayName } from '../utils/vehicleDisplayHelper';
import { extractTourId, createTourSlug } from '../utils/slugify';
import { getImageUrl } from '../utils/imageUrl';
import TourReviewModal from './TourReviewModal';
import {
    Star,
    Image as ImageIcon,
    Camera,
    ThumbsUp,
    ShieldCheck,
    X,
    MapPin,
    Clock,
    Calendar,
    Users,
    CheckCircle2,
    XCircle,
    AlertTriangle,
    ChevronRight,
    ChevronDown,
    Utensils,
    Car,
    Tag,
    PhoneCall,
    Edit3,
    Lock,
    Sparkles,
    ArrowLeft
} from 'lucide-react';
import '../index.css';


const DayItem = ({ day, isOldFormat, index, getDestString, tour, parsedDesign, destinations, bgImage }) => {
    const [isExpanded, setIsExpanded] = React.useState(index === 0);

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
    const mealStr = meals.join(', ');

    // Tiêu đề tuyến
    let title = '';
    if (isOldFormat) {
        title = day.title || '';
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
        ['morning', 'noon', 'evening'].forEach(slot => {
            if (day.slots && day.slots[slot]) {
                day.slots[slot].forEach(item => {
                    activities.push(item);
                });
            }
        });
    } else {
        activities = day.activities || [];
    }

    let img = parsedDesign?.dayImages?.[day.dayIndex];
    if (img && !img.startsWith('http')) {
        let path = img;
        if (path.startsWith('/uploads/')) path = path.replace('/uploads/', '');
        if (!path.startsWith('uploads/')) path = 'uploads/' + path;
        img = 'http://localhost:5000/' + path;
    }
    img = img || bgImage;

    return (
        <div style={{ position: 'relative', marginBottom: isExpanded ? '28px' : '14px' }}>
            {/* Timeline marker */}
            <div style={{
                position: 'absolute', left: '-34px', top: isExpanded ? '34px' : '30px',
                width: '16px', height: '16px', borderRadius: '50%',
                background: isExpanded ? '#168BEB' : '#102A43',
                border: '3px solid #ffffff', zIndex: 2, transform: 'translateY(-50%)',
                boxShadow: '0 0 0 2px #D9E2EC'
            }} />

            {isExpanded ? (
                <div className="tt-card" style={{ borderRadius: '16px', overflow: 'hidden' }}>
                    <div
                        onClick={() => setIsExpanded(false)}
                        style={{ display: 'flex', background: '#F3F8FE', cursor: 'pointer', minHeight: '140px', flexWrap: 'wrap' }}
                    >
                        <div style={{ flex: 1, minWidth: '240px', padding: '24px 28px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                                <span className="tt-badge tt-badge-primary" style={{ fontSize: '13px', padding: '5px 12px' }}>
                                    Ngày {day.dayIndex}
                                </span>
                                <ChevronDown size={20} color="#168BEB" />
                            </div>
                            <strong style={{ fontSize: '17.5px', color: '#102A43', display: 'block', marginBottom: '10px', lineHeight: '1.45' }}>
                                {title || `Khám phá ngày ${day.dayIndex}`}
                            </strong>
                            <span style={{ color: '#486581', fontSize: '13.5px', display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: '600' }}>
                                <Utensils size={14} color="#FF9852" /> {mealStr}
                            </span>
                        </div>
                        <div style={{ width: '40%', minWidth: '200px', minHeight: '140px', backgroundImage: `url(${img})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
                    </div>

                    <div style={{ background: '#ffffff', padding: '24px 28px', borderTop: '1px solid #EBF2F7' }}>
                        <strong style={{ fontSize: '15.5px', color: '#102A43', marginBottom: '14px', display: 'block' }}>
                            Hoạt động chính trong ngày
                        </strong>
                        <ul style={{ paddingLeft: '20px', margin: 0, color: '#334E68', fontSize: '14.5px', lineHeight: '1.85' }}>
                            {activities.map((act, idx) => (
                                <li key={idx} style={{ marginBottom: '8px' }}>
                                    <strong style={{ color: '#102A43' }}>{act.name}</strong> {act.type ? <span style={{ color: '#486581' }}>— {act.type}</span> : ''}
                                </li>
                            ))}
                            {activities.length === 0 && <li>Tự do tham quan và nghỉ ngơi theo lịch trình.</li>}
                        </ul>
                    </div>
                </div>
            ) : (
                <div
                    onClick={() => setIsExpanded(true)}
                    className="tt-card"
                    style={{ padding: '18px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', borderRadius: '14px' }}
                >
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                            <span className="tt-badge tt-badge-primary">Ngày {day.dayIndex}</span>
                            <strong style={{ fontSize: '15.5px', color: '#102A43' }}>{title || `Khám phá ngày ${day.dayIndex}`}</strong>
                        </div>
                        <span style={{ color: '#486581', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <Utensils size={13} color="#FF9852" /> {mealStr}
                        </span>
                    </div>
                    <ChevronRight size={20} color="#829AB1" />
                </div>
            )}
        </div>
    );
};

const TourDetail = () => {
    const { id } = useParams();
    const tourId = extractTourId(id);
    const navigate = useNavigate();
    const location = useLocation();
    const [tour, setTour] = useState(null);
    const [destinations, setDestinations] = useState([]);
    const [selectedDeparture, setSelectedDeparture] = useState('');
    const [numPeople, setNumPeople] = useState(1);
    const [selectedMonthTab, setSelectedMonthTab] = useState('');
    const [reviewStats, setReviewStats] = useState(null);
    const [reviewsList, setReviewsList] = useState([]);
    const [loadingReviews, setLoadingReviews] = useState(false);
    const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
    const [selectedImageModal, setSelectedImageModal] = useState(null);
    const [canReview, setCanReview] = useState(false);
    const [userReviewed, setUserReviewed] = useState(false);
    const [reviewBookingId, setReviewBookingId] = useState(null);
    const [errorMessage, setErrorMessage] = useState('');

    // Tự động cuộn đến phần đánh giá nếu URL có hash #reviews
    useEffect(() => {
        if (location.hash === '#reviews' || window.location.hash === '#reviews') {
            const scrollToReviews = () => {
                const el = document.getElementById('reviews') || document.querySelector('.tour-reviews-section');
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            };
            const t1 = setTimeout(scrollToReviews, 400);
            const t2 = setTimeout(scrollToReviews, 900);
            return () => {
                clearTimeout(t1);
                clearTimeout(t2);
            };
        }
    }, [location.hash, tourId, tour]);

    const fetchReviews = async () => {
        try {
            setLoadingReviews(true);
            const res = await axios.get(`http://localhost:5000/api/tours/${tourId}/reviews`);
            if (res.data.success) {
                setReviewStats(res.data.data);
                setReviewsList(res.data.data.reviews || []);
            }
        } catch (e) {
            console.error('Lỗi khi tải đánh giá tour:', e);
        } finally {
            setLoadingReviews(false);
        }
    };

    const checkReviewEligibility = async () => {
        const token = localStorage.getItem('token');
        if (!token) {
            setCanReview(false);
            setUserReviewed(false);
            setReviewBookingId(null);
            return;
        }
        try {
            const res = await axios.get(`http://localhost:5000/api/tours/${tourId}/my-review`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data.success) {
                // Chỉ cho phép review nếu tài khoản ĐÃ ĐẶT VÀ HOÀN THÀNH TOUR (isEligible = true)
                setCanReview(Boolean(res.data.isEligible));
                setUserReviewed(Boolean(res.data.hasReviewed));
                setReviewBookingId(res.data.bookingId || null);
            } else {
                setCanReview(false);
                setUserReviewed(false);
                setReviewBookingId(null);
            }
        } catch (e) {
            setCanReview(false);
            setUserReviewed(false);
            setReviewBookingId(null);
        }
    };

    const fetchTourDetail = async () => {
        try {
            setErrorMessage('');
            const token = localStorage.getItem('token');
            const authHeader = token ? { Authorization: `Bearer ${token}` } : {};

            const [tourRes, destRes] = await Promise.all([
                axios.get(`http://localhost:5000/api/tours/${tourId}`, { headers: authHeader }),
                axios.get(`http://localhost:5000/api/destinations`)
            ]);
            
            if (destRes.data.success) {
                setDestinations(destRes.data.data);
            }

            if (tourRes.data.success) {
                let data = tourRes.data.data;
                while (Array.isArray(data)) data = data[0];
                setTour(data);

                // Tự động chuẩn hóa URL sang SEO slug mã hóa nếu URL hiện tại đang lộ ID (vd: /tour/50 hoặc /tour/...-50)
                if (data && id) {
                    const slug = createTourSlug(data);
                    if (slug && slug !== id && (id.endsWith(`-${data.tour_id}`) || /^\d+$/.test(String(id).trim()))) {
                        navigate(`/tour/${slug}${location.hash || ''}`, { replace: true });
                    }
                }
            }
        } catch (error) {
            console.error('Lỗi tải tour:', error);
            const msg = error.response?.data?.message || 'Tour không khả dụng hoặc bạn không có quyền xem.';
            setErrorMessage(msg);
        }
    };

    useEffect(() => {
        if (tourId) {
            fetchTourDetail();
            fetchReviews();
            checkReviewEligibility();
        }
    }, [tourId]);

    const getDestString = (tourObj, design) => {
        try {
            if (!design || !design.days) return tourObj.destination;
            const startOriginId = design.days[0]?.start_destination_id;
            const rawIds = [...new Set(design.days.map(d => d.end_destination_id).filter(Boolean))];
            const ids = rawIds.filter(id => String(id) !== String(startOriginId));
            const names = ids.map(idx => {
                const dest = destinations.find(x => String(x.destination_id) === String(idx));
                return dest ? dest.destination_name : '';
            }).filter(Boolean);
            return names.length > 0 ? names.join(' - ') : tourObj.destination;
        } catch(e) {
            return tourObj.destination;
        }
    };

    // Hàm kiểm tra thời hạn đặt tour (Hạn chót đóng nhận khách trước ngày khởi hành 30 ngày)
    const checkDepartureCutoff = (depDateStr, status) => {
        if (!depDateStr) return { isClosed: false, daysLeft: 999 };
        const depDate = new Date(depDateStr);
        const now = new Date();
        depDate.setHours(0, 0, 0, 0);
        now.setHours(0, 0, 0, 0);
        const diffTime = depDate.getTime() - now.getTime();
        const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        const isClosed = daysLeft < 30 || status === 'Closed';
        return { isClosed, daysLeft };
    };

    // Hàm chuyển hướng sang trang điền form Checkout (Bước 1 & Bước 2 của Use Case Đặt tour có sẵn)
    const handleGoToBooking = () => {
        if (!selectedDeparture) {
            return alert('Vui lòng lựa chọn đợt khởi hành mong muốn!');
        }

        const selDep = tour.departures?.find(d => String(d.departure_id) === String(selectedDeparture));
        // Luồng sự kiện thay thế 2.1: Tour hoặc đợt khởi hành không còn hoạt động kinh doanh
        if (!tour || tour.status === 'Inactive' || tour.status === 'Closed' || !selDep || selDep.status === 'Closed' || selDep.status === 'Cancelled' || selDep.status === 'Inactive') {
            return alert('Tour hoặc đợt khởi hành hiện không khả dụng, vui lòng lựa chọn tour khác');
        }

        // Luồng sự kiện thay thế 2.2: Đợt khởi hành đã hết chỗ
        if (Number(selDep.available_slots) <= 0) {
            return alert('Đợt khởi hành này đã hết chỗ, vui lòng lựa chọn đợt khởi hành khác');
        }

        // Bước 2: Kiểm tra điều kiện đặt trước tối thiểu 30 ngày
        const { isClosed, daysLeft } = checkDepartureCutoff(selDep.departure_date, selDep.status);
        if (isClosed) {
            return alert(`🔒 Đợt khởi hành này đã đóng nhận khách (chỉ nhận đặt trước tối thiểu 30 ngày để chốt dịch vụ khách sạn & nhà hàng với nhà cung cấp). Hiện chỉ còn ${daysLeft > 0 ? daysLeft : 0} ngày đến ngày đi. Vui lòng chọn ngày khởi hành khác!`);
        }

        // Tiền điều kiện: Khách hàng đã đăng nhập vào hệ thống
        const token = localStorage.getItem('token');
        if (!token) {
            alert('Bạn cần đăng nhập vào hệ thống để đặt tour!');
            return navigate('/login');
        }

        const totalAmount = tour.base_price * numPeople;

        navigate('/booking-form', {
            state: {
                tour: tour,
                departureId: selectedDeparture,
                numPeople: numPeople,
                totalAmount: totalAmount
            }
        });
    };

    if (!tour) {
        if (errorMessage) {
            return (
                <div className="tt-page">
                    <CustomerNavbar activeTab="explore" />
                    <div className="tt-container" style={{ padding: '80px 24px', textAlign: 'center' }}>
                        <div style={{ maxWidth: '520px', margin: '0 auto', background: '#ffffff', borderRadius: '24px', padding: '40px 32px', boxShadow: '0 10px 30px rgba(15,23,42,0.08)', border: '1px solid #e2e8f0' }}>
                            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: '#fee2e2', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px auto' }}>
                                <AlertTriangle size={32} />
                            </div>
                            <h2 style={{ fontSize: '20px', fontWeight: '800', color: '#102A43', marginBottom: '12px' }}>Không tìm thấy tour</h2>
                            <p style={{ color: '#627D98', fontSize: '15px', lineHeight: '1.6', marginBottom: '28px' }}>
                                {errorMessage}
                            </p>
                            <button
                                onClick={() => navigate('/tours')}
                                style={{
                                    background: '#168BEB',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: '12px',
                                    padding: '12px 28px',
                                    fontSize: '15px',
                                    fontWeight: '700',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s ease'
                                }}
                            >
                                Quay lại danh sách tour
                            </button>
                        </div>
                    </div>
                    <CustomerFooter />
                </div>
            );
        }

        return (
            <div className="tt-page">
                <CustomerNavbar activeTab="explore" />
                <div className="tt-container" style={{ padding: '40px 24px' }}>
                    <div className="tt-skeleton" style={{ height: '320px', borderRadius: '18px', marginBottom: '28px' }} />
                    <div className="tour-detail-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: '28px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            <div className="tt-skeleton" style={{ height: '120px' }} />
                            <div className="tt-skeleton" style={{ height: '240px' }} />
                        </div>
                        <div className="tt-skeleton" style={{ height: '280px' }} />
                    </div>
                </div>
                <CustomerFooter />
            </div>
        );
    }

    // ==========================================
    // LOGIC XỬ LÝ ẢNH THÔNG MINH
    // ==========================================
    const bgImage = getImageUrl(tour.image_url || tour.images);

    // ==========================================
    // GIẢI MÃ DỮ LIỆU THIẾT KẾ (KÉO THẢ)
    // ==========================================
    let parsedDesign = null;
    if (tour.design_data) {
        try {
            parsedDesign = typeof tour.design_data === 'string' ? JSON.parse(tour.design_data) : tour.design_data;
        } catch (e) {
            console.error("Lỗi parse design_data", e);
        }
    }

    const durationCount = parsedDesign?.days?.length || parsedDesign?.itineraryDays?.length || tour.itineraries?.length || 0;
    const totalAmount = tour.base_price * numPeople;

    return (
        <div className="tt-page">
            <CustomerNavbar activeTab="explore" />

            {/* HERO BANNER */}
            <div style={{
                position: 'relative',
                minHeight: '380px',
                display: 'flex',
                alignItems: 'flex-end',
                backgroundImage: `linear-gradient(180deg, rgba(16, 42, 67, 0.35) 0%, rgba(16, 42, 67, 0.88) 100%), url(${bgImage})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                color: '#ffffff',
                padding: '48px 0 40px 0'
            }}>
                <div className="tt-container">
                    <Link
                        to="/tours"
                        style={{
                            display: 'inline-flex', alignItems: 'center', gap: '6px',
                            color: '#D9E2EC', textDecoration: 'none', fontSize: '13.5px', fontWeight: '600',
                            marginBottom: '18px', background: 'rgba(16, 42, 67, 0.55)', padding: '6px 14px',
                            borderRadius: '999px', border: '1px solid rgba(255,255,255,0.2)', backdropFilter: 'blur(6px)'
                        }}
                    >
                        <ArrowLeft size={14} /> Quay lại danh sách tour
                    </Link>

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                        <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: '6px',
                            background: '#168BEB', color: '#ffffff', padding: '5px 14px',
                            borderRadius: '999px', fontSize: '13px', fontWeight: '700'
                        }}>
                            <MapPin size={14} /> {getDestString(tour, parsedDesign)}
                        </span>
                        <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: '6px',
                            background: 'rgba(255,255,255,0.18)', backdropFilter: 'blur(6px)',
                            color: '#ffffff', padding: '5px 14px', borderRadius: '999px', fontSize: '13px', fontWeight: '700'
                        }}>
                            <Clock size={14} /> {tour.duration_days} Ngày {Math.max(0, tour.duration_days - 1)} Đêm
                        </span>
                        {(reviewStats?.review_count || tour.review_count) > 0 && (
                            <span style={{
                                display: 'inline-flex', alignItems: 'center', gap: '6px',
                                background: 'rgba(16, 42, 67, 0.65)', backdropFilter: 'blur(6px)',
                                padding: '5px 14px', borderRadius: '999px', fontSize: '13px', fontWeight: '700', color: '#FDE68A'
                            }}>
                                <Star size={14} fill="#F59E0B" color="#F59E0B" />
                                {reviewStats?.average_rating ? Number(reviewStats.average_rating).toFixed(1) : Number(tour.average_rating || 0).toFixed(1)} / 5
                                <span style={{ color: '#D9E2EC', fontWeight: '500' }}>({reviewStats?.review_count || tour.review_count} đánh giá)</span>
                            </span>
                        )}
                    </div>

                    <h1 style={{ fontSize: '34px', fontWeight: '900', color: '#ffffff', lineHeight: '1.25', margin: 0, maxWidth: '880px' }}>
                        {tour.tour_name}
                    </h1>
                </div>
            </div>

            <div className="tt-detail-layout">
                <div style={{ minWidth: 0 }}>
                    {(parsedDesign?.categories?.length > 0 || parsedDesign?.highlights) && (
                        <div className="tt-card" style={{ marginBottom: '28px', background: '#ffffff', padding: '24px', borderRadius: '16px' }}>
                            {Array.isArray(parsedDesign.categories) && parsedDesign.categories.length > 0 && (
                                <div style={{ marginBottom: parsedDesign.highlights ? '16px' : '0' }}>
                                    <strong style={{ fontSize: '14.5px', color: '#102A43', display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
                                        <Tag size={16} color="#168BEB" /> Phân loại Tour
                                    </strong>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                        {parsedDesign.categories.map(c => (
                                            <span key={c} className="tt-badge tt-badge-primary" style={{ padding: '6px 14px', fontSize: '13px' }}>{c}</span>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {parsedDesign.highlights && (
                                <div style={{ borderTop: (Array.isArray(parsedDesign.categories) && parsedDesign.categories.length > 0) ? '1px dashed #D9E2EC' : 'none', paddingTop: (Array.isArray(parsedDesign.categories) && parsedDesign.categories.length > 0) ? '16px' : '0' }}>
                                    <strong style={{ fontSize: '14.5px', color: '#102A43', display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '8px' }}>
                                        <Sparkles size={16} color="#FF9852" /> Điểm nhấn hành trình
                                    </strong>
                                    <p style={{ margin: 0, fontSize: '14.5px', color: '#334E68', whiteSpace: 'pre-wrap', lineHeight: '1.65' }}>{parsedDesign.highlights}</p>
                                </div>
                            )}
                        </div>
                    )}
                    

                    {/* KHỐI LỊCH TRÌNH KHỞI HÀNH (MỚI) */}
                    <div id="lich-trinh-khoi-hanh" style={{ marginBottom: '40px' }}>
                        <h2 style={{ marginBottom: '20px', color: '#0f172a' }}>Lịch trình khởi hành</h2>
                        
                        {(() => {
                            // 1. Tạo 6 tháng tới
                            const monthKeys = [];
                            const now = new Date();
                            for (let i = 0; i < 6; i++) {
                                const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
                                monthKeys.push({
                                    key: `Tháng ${d.getMonth() + 1}_${d.getFullYear()}`,
                                    labelMonth: `Tháng ${d.getMonth() + 1}`,
                                    labelYear: `${d.getFullYear()}`
                                });
                            }
                            
                            const grouped = {};
                            const deps = (tour.departures || []).filter(dep => {
                                const { isClosed } = checkDepartureCutoff(dep.departure_date, dep.status);
                                return !isClosed && dep.status !== 'Cancelled' && Number(dep.available_slots) > 0;
                            });
                            deps.forEach(dep => {
                                const d = new Date(dep.departure_date);
                                const k = `Tháng ${d.getMonth() + 1}_${d.getFullYear()}`;
                                if (!grouped[k]) grouped[k] = [];
                                grouped[k].push(dep);
                            });
                            
                            // Nếu chưa có tab nào thì set default
                            if (!selectedMonthTab) {
                                setTimeout(() => setSelectedMonthTab(monthKeys[0].key), 0);
                            }

                            const activeDeps = grouped[selectedMonthTab] || [];
                            
                            // Tính toán giá
                            const adultPrice = tour.base_price || 0;
                            const ageMult = parsedDesign?.costConfig?.ageMultiplier || {};
                            
                            const getPrice = (type) => {
                                const s = ageMult[type] || { percent: 100, fixed_surcharge: 0 };
                                return (adultPrice * (s.percent / 100)) + Number(s.fixed_surcharge);
                            };
                            
                            const childPrice = getPrice('child');
                            const toddlerPrice = getPrice('toddler');
                            const infantPrice = getPrice('infant');
                            const singleSupp = parsedDesign?.costConfig?.variable?.singleSupplement || 0;
                            
                            const formatM = (v) => new Intl.NumberFormat('vi-VN').format(Math.round(v)) + 'đ';

                            const getDestNameHelper = (id, dayObj, isEnd = false) => {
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
                                if (tour) {
                                    if (!isEnd && (tour.start_destination || tour.start_location || tour.departure_location)) {
                                        return tour.start_destination || tour.start_location || tour.departure_location;
                                    }
                                    if (isEnd && (tour.destination || tour.destination_name || tour.end_destination)) {
                                        return tour.destination || tour.destination_name || tour.end_destination;
                                    }
                                }
                                return isEnd ? 'Điểm đến' : 'Điểm đi';
                            };

                            const getTransportNameHelper = (costCfg, parsedDsg, tourObj) => {
                                const st = costCfg?.selectedTransport;
                                if (st) {
                                    return formatVehicleDisplayName(st);
                                }
                                if (parsedDsg?.fixedServices?.transport && Array.isArray(parsedDsg.fixedServices.transport)) {
                                    const ft = parsedDsg.fixedServices.transport[0];
                                    if (ft) {
                                        return formatVehicleDisplayName(ft);
                                    }
                                }
                                if (tourObj) {
                                    const tName = tourObj.transport_name || tourObj.transport || tourObj.vehicle_name || tourObj.vehicle_type;
                                    if (tName) return formatVehicleDisplayName(tName);
                                }
                                return 'Xe du lịch chất lượng cao';
                            };

                            const firstDay = parsedDesign?.days?.[0];
                            const lastDay = parsedDesign?.days?.[parsedDesign?.days?.length - 1];
                            const startDay1Name = getDestNameHelper(firstDay?.start_destination_id, firstDay, false);
                            const endDay1Name = getDestNameHelper(firstDay?.end_destination_id, firstDay, true);
                            let startLastDayName = getDestNameHelper(lastDay?.start_destination_id, lastDay, false);
                            let endLastDayName = getDestNameHelper(lastDay?.end_destination_id, lastDay, true);
                            if (startLastDayName === 'Điểm đi' && endDay1Name && endDay1Name !== 'Điểm đến') startLastDayName = endDay1Name;
                            if (endLastDayName === 'Điểm đến' && startDay1Name && startDay1Name !== 'Điểm đi') endLastDayName = startDay1Name;

                            const transLocs = parsedDesign?.costConfig?.transportLocations || {};
                            const finalStartDay1Name = transLocs.startD || startDay1Name;
                            const finalEndDay1Name = transLocs.endD || endDay1Name;
                            const finalStartLastDayName = transLocs.startR || ((startLastDayName && startLastDayName !== startDay1Name) ? startLastDayName : endDay1Name);
                            const finalEndLastDayName = transLocs.endR || endLastDayName;

                            const transportVehName = getTransportNameHelper(parsedDesign?.costConfig, parsedDesign, tour);

                            return (
                                <div>
                                    {/* Tabs Tháng */}
                                    <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', overflowX: 'auto', paddingBottom: '6px' }} className="hide-scrollbar">
                                        {monthKeys.map(mObj => {
                                            const isActive = mObj.key === selectedMonthTab;
                                            return (
                                                <button
                                                    key={mObj.key}
                                                    onClick={() => setSelectedMonthTab(mObj.key)}
                                                    style={{
                                                        padding: '10px 20px',
                                                        borderRadius: '12px',
                                                        border: isActive ? '1.5px solid #168BEB' : '1.5px solid #D9E2EC',
                                                        background: isActive ? '#168BEB' : '#ffffff',
                                                        color: isActive ? '#ffffff' : '#486581',
                                                        fontWeight: '700',
                                                        fontSize: '14px',
                                                        cursor: 'pointer',
                                                        whiteSpace: 'nowrap',
                                                        display: 'flex',
                                                        flexDirection: 'column',
                                                        alignItems: 'center',
                                                        gap: '2px',
                                                        minWidth: '96px',
                                                        transition: 'all 0.2s'
                                                    }}
                                                >
                                                    <span>{mObj.labelMonth}</span>
                                                    <span style={{ fontSize: '12.5px', fontWeight: '600', opacity: isActive ? 0.92 : 0.8 }}>{mObj.labelYear}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                    
                                    {/* Danh sách ngày */}
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                                        {activeDeps.length === 0 ? (
                                            <div className="tt-empty-state" style={{ padding: '32px 20px' }}>
                                                <Calendar size={26} color="#829AB1" />
                                                <div style={{ fontSize: '14.5px', color: '#486581', fontWeight: '600' }}>
                                                    Hiện chưa có lịch khởi hành nào trong {selectedMonthTab ? selectedMonthTab.replace('_', ' năm ') : 'tháng này'}.
                                                </div>
                                            </div>
                                        ) : activeDeps.map(dep => {
                                            const isSelected = selectedDeparture === dep.departure_id;
                                            const d = new Date(dep.departure_date);
                                            const dayOfWeek = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getDay()];
                                            const dateStr = d.toLocaleDateString('vi-VN');
                                            const { isClosed, daysLeft } = checkDepartureCutoff(dep.departure_date, dep.status);
                                            const isPromoDep = !isClosed && Number(dep.available_slots) > 0 && daysLeft >= 30 && daysLeft <= 45;
                                            const depAdultPrice = isPromoDep ? Math.round(adultPrice * 0.9) : adultPrice;
                                            
                                            return (
                                                <div key={dep.departure_id} onClick={() => setSelectedDeparture(dep.departure_id)} className="tt-card" style={{ padding: '20px', borderRadius: '16px', border: isSelected ? (isClosed ? '2px solid #EF4444' : '2px solid #168BEB') : '1px solid #D9E2EC', background: isClosed ? '#FEF2F2' : '#ffffff', cursor: 'pointer', boxShadow: isSelected ? (isClosed ? '0 8px 20px rgba(239, 68, 68, 0.12)' : '0 8px 24px rgba(22, 139, 235, 0.14)') : undefined }}>
                                                    {/* Header Card */}
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                                            <span style={{ background: isClosed ? '#FEE2E2' : '#F3F8FE', padding: '7px 14px', borderRadius: '10px', fontWeight: '800', color: isClosed ? '#B91C1C' : '#102A43', fontSize: '14.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                                                <Calendar size={15} color={isClosed ? '#B91C1C' : '#168BEB'} /> {dayOfWeek}, {dateStr}
                                                            </span>
                                                            <span style={{ color: '#486581', fontSize: '13.5px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                                <Tag size={14} color="#829AB1" /> {tour.tour_code || (tour.tour_id ? `TOUR-${String(tour.tour_id).padStart(3, '0')}` : '')}
                                                            </span>
                                                            {Number(dep.available_slots) <= 0 ? (
                                                                <span className="tt-badge tt-badge-danger">Hết chỗ (0 chỗ)</span>
                                                            ) : isClosed ? (
                                                                <span className="tt-badge tt-badge-danger">
                                                                    <Lock size={12} /> Đóng đặt chỗ (Trước 30 ngày)
                                                                </span>
                                                            ) : (
                                                                <span className="tt-badge tt-badge-success">
                                                                    Còn {dep.available_slots} chỗ • {daysLeft} ngày nữa
                                                                </span>
                                                            )}
                                                            {isPromoDep && (
                                                                <span style={{ background: '#fee2e2', color: '#dc2626', fontSize: '11.5px', fontWeight: '800', padding: '4px 9px', borderRadius: '999px' }}>
                                                                    🔥 Ưu đãi -10%
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                                                            <div style={{ textAlign: 'right' }}>
                                                                {isPromoDep && (
                                                                    <div style={{ fontSize: '12px', color: '#94a3b8', textDecoration: 'line-through' }}>
                                                                        {formatM(adultPrice)}
                                                                    </div>
                                                                )}
                                                                <strong style={{ fontSize: '19px', color: isPromoDep ? '#ef4444' : '#168BEB', fontWeight: '800' }}>{formatM(depAdultPrice)}</strong>
                                                            </div>
                                                            <button className={`tt-btn ${isSelected ? (isClosed ? 'tt-btn-outline' : 'tt-btn-primary') : 'tt-btn-ghost'}`} style={{ padding: '8px 18px', borderRadius: '999px', fontSize: '13.5px', borderColor: isClosed && isSelected ? '#EF4444' : undefined, color: isClosed && isSelected ? '#EF4444' : undefined }}>
                                                                {isSelected ? (isClosed ? 'Đang xem' : 'Đang chọn') : (isClosed ? 'Đã khóa' : 'Chọn')}
                                                            </button>
                                                        </div>
                                                    </div>
                                                    
                                                    {/* Chi tiết mở rộng khi Selected */}
                                                    {isSelected && (
                                                        <div style={{ marginTop: '24px', paddingTop: '24px', borderTop: '1px dashed #cbd5e1' }}>
                                                            {/* Phương tiện */}
                                                            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                                                                <strong style={{ fontSize: '15px', color: '#1e293b' }}>Phương tiện di chuyển</strong>
                                                            </div>
                                                            <div className="dep-split-row" style={{ display: 'flex', gap: '40px', marginBottom: '32px' }}>
                                                                <div className="dep-split-col-left" style={{ flex: 1, borderRight: '1px solid #e2e8f0', paddingRight: '40px', minWidth: 0 }}>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
                                                                        <span style={{ color: '#64748b', fontSize: '14px' }}>Ngày đi: <strong style={{color: '#0f172a'}}>{dateStr}</strong></span>
                                                                        <span style={{ color: '#ea580c', fontWeight: 'bold', fontSize: '14px' }}>
                                                                            🚗 {transportVehName}
                                                                        </span>
                                                                    </div>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px' }}>
                                                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                                                                            <strong style={{ fontSize: '18px', color: '#1e293b' }}>{parsedDesign?.costConfig?.transportTimes?.startD || '05:30'}</strong>
                                                                            <span style={{ fontWeight: '600', fontSize: '14px', color: '#64748b', marginTop: '4px' }}>
                                                                                {finalStartDay1Name}
                                                                            </span>
                                                                        </div>
                                                                        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 20px' }}>
                                                                            <div style={{ flex: 1, height: '1px', background: '#cbd5e1', position: 'relative' }}>
                                                                                <div style={{position: 'absolute', right: '-4px', top: '-4px', width: '8px', height: '8px', borderRadius: '50%', border: '2px solid #0f172a', background: '#fff'}}></div>
                                                                                <div style={{position: 'absolute', left: '-4px', top: '-4px', width: '8px', height: '8px', borderRadius: '50%', background: '#0f172a'}}></div>
                                                                            </div>
                                                                        </div>
                                                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                                                                            <strong style={{ fontSize: '18px', color: '#1e293b' }}>{parsedDesign?.costConfig?.transportTimes?.endD || '12:00'}</strong>
                                                                            <span style={{ fontWeight: '600', fontSize: '14px', color: '#64748b', marginTop: '4px' }}>
                                                                                {finalEndDay1Name}
                                                                            </span>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                
                                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
                                                                        <span style={{ color: '#64748b', fontSize: '14px' }}>Ngày về: <strong style={{color: '#0f172a'}}>{new Date(dep.return_date || new Date(d.getTime() + (tour.duration_days - 1) * 86400000)).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}</strong></span>
                                                                        <span style={{ color: '#ea580c', fontWeight: 'bold', fontSize: '14px' }}>
                                                                            🚗 {transportVehName}
                                                                        </span>
                                                                    </div>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px' }}>
                                                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                                                                            <strong style={{ fontSize: '18px', color: '#1e293b' }}>{parsedDesign?.costConfig?.transportTimes?.startR || '12:00'}</strong>
                                                                            <span style={{ fontWeight: '600', fontSize: '14px', color: '#64748b', marginTop: '4px' }}>
                                                                                {finalStartLastDayName}
                                                                            </span>
                                                                        </div>
                                                                        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 20px' }}>
                                                                            <div style={{ flex: 1, height: '1px', background: '#cbd5e1', position: 'relative' }}>
                                                                                <div style={{position: 'absolute', right: '-4px', top: '-4px', width: '8px', height: '8px', borderRadius: '50%', border: '2px solid #0f172a', background: '#fff'}}></div>
                                                                                <div style={{position: 'absolute', left: '-4px', top: '-4px', width: '8px', height: '8px', borderRadius: '50%', background: '#0f172a'}}></div>
                                                                            </div>
                                                                        </div>
                                                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                                                                            <strong style={{ fontSize: '18px', color: '#1e293b' }}>{parsedDesign?.costConfig?.transportTimes?.endR || '17:30'}</strong>
                                                                            <span style={{ fontWeight: '600', fontSize: '14px', color: '#64748b', marginTop: '4px' }}>
                                                                                {finalEndLastDayName}
                                                                            </span>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            
                                                            <div style={{ borderTop: '1px dashed #cbd5e1', marginBottom: '24px' }}></div>
                                                            
                                                            {/* Giá chuyến đi */}
                                                            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                                                                <strong style={{ fontSize: '15px', color: '#1e293b' }}>Giá chuyến đi</strong>
                                                            </div>
                                                            <div className="dep-split-row" style={{ display: 'flex', gap: '40px' }}>
                                                                <div className="dep-split-col-left" style={{ flex: 1, borderRight: '1px solid #e2e8f0', paddingRight: '40px', display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                        <div><strong style={{ display: 'block', fontSize: '15px', color: '#0f172a' }}>Người lớn</strong><span style={{ fontSize: '13px', color: '#64748b' }}>(Từ 12 tuổi trở lên)</span></div>
                                                                        <strong style={{ color: '#dc2626', fontSize: '16px' }}>{formatM(adultPrice)}</strong>
                                                                    </div>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                        <div><strong style={{ display: 'block', fontSize: '15px', color: '#0f172a' }}>Trẻ em</strong><span style={{ fontSize: '13px', color: '#64748b' }}>(Từ 5 đến 11 tuổi)</span></div>
                                                                        <strong style={{ color: '#dc2626', fontSize: '16px' }}>{formatM(childPrice)}</strong>
                                                                    </div>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                        <div><strong style={{ display: 'block', fontSize: '15px', color: '#0f172a' }}>Trẻ nhỏ</strong><span style={{ fontSize: '13px', color: '#64748b' }}>(Từ 2 - 4 tuổi)</span></div>
                                                                        <strong style={{ color: '#dc2626', fontSize: '16px' }}>{formatM(toddlerPrice)}</strong>
                                                                    </div>
                                                                </div>
                                                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                        <div><strong style={{ display: 'block', fontSize: '15px', color: '#0f172a' }}>Em bé</strong><span style={{ fontSize: '13px', color: '#64748b' }}>(Dưới 2 tuổi)</span></div>
                                                                        <strong style={{ color: '#dc2626', fontSize: '16px' }}>{formatM(infantPrice)}</strong>
                                                                    </div>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                        <div><strong style={{ display: 'block', fontSize: '15px', color: '#0f172a' }}>Phụ thu phòng đơn</strong></div>
                                                                        <strong style={{ color: '#dc2626', fontSize: '16px' }}>{formatM(singleSupp)}</strong>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            
                                                            <div style={{ marginTop: '32px', background: '#fff1f2', color: '#e11d48', padding: '16px', borderRadius: '12px', textAlign: 'center', fontSize: '15px', fontWeight: '500' }}>
                                                                Cần thêm thông tin vui lòng liên hệ Tổng đài 1800-646-888 HOÀN TOÀN MIỄN PHÍ cho khách hàng
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })()}
                    </div>

                    <h2>Tổng quan chuyến đi</h2>
                    <p className="tour-desc" style={{ whiteSpace: 'pre-line', lineHeight: '1.8', color: '#475569' }}>
                        {tour.description || "Hãy cùng chúng tôi khám phá những trải nghiệm tuyệt vời nhất trong chuyến đi này!"}
                    </p>

                    <h2 className="mt-4" style={{ marginBottom: '20px' }}>Lịch trình chi tiết ({durationCount} ngày)</h2>

                    {/* HIỂN THỊ LỊCH TRÌNH */}
                    {parsedDesign ? (
                        <div className="modern-itinerary">
                            {/* Lịch trình từng ngày theo timeline */}
                            <div style={{ paddingLeft: '24px', marginLeft: '12px', borderLeft: '2px solid #cbd5e1', marginTop: '30px' }}>
                                {parsedDesign.itineraryDays ? 
                                    parsedDesign.itineraryDays.map((day, idx) => (
                                        <DayItem key={day.dayIndex} day={day} isOldFormat={true} index={idx} getDestString={getDestString} tour={tour} parsedDesign={parsedDesign} destinations={destinations} bgImage={bgImage} />
                                    ))
                                : parsedDesign.days ? 
                                    parsedDesign.days.map((day, idx) => (
                                        <DayItem key={day.dayIndex} day={day} isOldFormat={false} index={idx} getDestString={getDestString} tour={tour} parsedDesign={parsedDesign} destinations={destinations} bgImage={bgImage} />
                                    ))
                                : null}
                            </div>
                        </div>
                    ) : (
                        /* FALLBACK CHO CÁC TOUR CŨ NHẬP BẰNG TAY (VD: Tour Phú Quốc) */
                        <div className="itinerary-list">
                            {tour.itineraries?.length > 0 ? tour.itineraries.map((it) => (
                                <div className="itinerary-item" key={it.itinerary_id}>
                                    <div className="day-badge">Ngày {it.day_number}</div>
                                    <div className="day-content">
                                        <h3 style={{ fontSize: '16px', fontWeight: 'bold' }}>{it.title}</h3>
                                        <p style={{ color: '#475569', lineHeight: '1.6' }}>{it.description}</p>
                                    </div>
                                </div>
                            )) : <p style={{ color: '#64748b' }}>Lịch trình đang được cập nhật...</p>}
                        </div>
                    )}

                    {/* THÔNG TIN CHUYẾN ĐI & CHÍNH SÁCH */}
                    <div className="tour-policies" style={{ marginTop: '40px', background: '#fff', borderRadius: '20px', padding: '30px', boxShadow: '0 4px 20px rgba(0,0,0,0.05)', border: '1px solid #e2e8f0' }}>
                        <h2 style={{ marginBottom: '24px', fontSize: '22px', borderBottom: '2px solid #f1f5f9', paddingBottom: '12px' }}>Thông tin cần biết</h2>
                        
                        <div style={{ display: 'flex', gap: '30px', flexWrap: 'wrap', marginBottom: '30px' }}>
                            <div style={{ flex: 1, minWidth: '280px' }}>
                                <h3 style={{ color: '#059669', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', marginBottom: '16px' }}>
                                    <span style={{ background: '#d1fae5', padding: '6px', borderRadius: '8px', fontSize: '12px' }}>✅</span> Giá tour bao gồm
                                </h3>
                                <ul style={{ listStyle: 'none', padding: 0, margin: 0, color: '#475569', lineHeight: '1.8', fontSize: '15px' }}>
                                    <li style={{ marginBottom: '8px', display: 'flex', gap: '8px' }}><span style={{ color: '#10b981' }}>✓</span> Khách sạn tiêu chuẩn 3-4 sao (2 khách/phòng)</li>
                                    <li style={{ marginBottom: '8px', display: 'flex', gap: '8px' }}><span style={{ color: '#10b981' }}>✓</span> Xe du lịch máy lạnh đời mới đưa đón theo lịch trình</li>
                                    <li style={{ marginBottom: '8px', display: 'flex', gap: '8px' }}><span style={{ color: '#10b981' }}>✓</span> Các bữa ăn theo tiêu chuẩn chương trình</li>
                                    <li style={{ marginBottom: '8px', display: 'flex', gap: '8px' }}><span style={{ color: '#10b981' }}>✓</span> Vé tham quan các điểm du lịch theo lịch trình</li>
                                    <li style={{ marginBottom: '8px', display: 'flex', gap: '8px' }}><span style={{ color: '#10b981' }}>✓</span> Bảo hiểm du lịch với mức bồi thường 50.000.000đ</li>
                                    <li style={{ marginBottom: '8px', display: 'flex', gap: '8px' }}><span style={{ color: '#10b981' }}>✓</span> Hướng dẫn viên chuyên nghiệp, nhiệt tình</li>
                                </ul>
                            </div>
                            
                            <div style={{ flex: 1, minWidth: '280px' }}>
                                <h3 style={{ color: '#dc2626', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', marginBottom: '16px' }}>
                                    <span style={{ background: '#fee2e2', padding: '6px', borderRadius: '8px', fontSize: '12px' }}>❌</span> Giá tour không bao gồm
                                </h3>
                                <ul style={{ listStyle: 'none', padding: 0, margin: 0, color: '#475569', lineHeight: '1.8', fontSize: '15px' }}>
                                    <li style={{ marginBottom: '8px', display: 'flex', gap: '8px' }}><span style={{ color: '#ef4444' }}>✕</span> Phụ thu phòng đơn (nếu khách ở 1 mình)</li>
                                    <li style={{ marginBottom: '8px', display: 'flex', gap: '8px' }}><span style={{ color: '#ef4444' }}>✕</span> Chi phí cá nhân: giặt ủi, điện thoại, ăn ngoài</li>
                                    <li style={{ marginBottom: '8px', display: 'flex', gap: '8px' }}><span style={{ color: '#ef4444' }}>✕</span> Tiền bồi dưỡng (Tip) cho HDV và Tài xế</li>
                                    <li style={{ marginBottom: '8px', display: 'flex', gap: '8px' }}><span style={{ color: '#ef4444' }}>✕</span> Thuế VAT (nếu quý khách yêu cầu xuất hóa đơn)</li>
                                </ul>
                            </div>
                        </div>

                        <div style={{ background: '#f8fafc', padding: '24px', borderRadius: '16px', border: '1px dashed #cbd5e1' }}>
                            <h3 style={{ color: '#0f172a', fontSize: '16px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span>⚠️</span> Chính sách hủy tour (Tham khảo)
                            </h3>
                            <ul style={{ paddingLeft: '20px', margin: 0, color: '#475569', lineHeight: '1.8', fontSize: '14.5px' }}>
                                <li>Hủy trước 15 ngày khởi hành: Miễn phí hủy tour (Hoàn 100% tiền).</li>
                                <li>Hủy từ 07 - 14 ngày trước khởi hành: Phí hủy là 50% tổng giá trị.</li>
                                <li>Hủy từ 03 - 06 ngày trước khởi hành: Phí hủy là 70% tổng giá trị.</li>
                                <li>Hủy trong vòng 48 giờ trước khởi hành: Phí hủy là 100% tổng giá trị.</li>
                                <li><strong style={{ color: '#0f172a' }}>Lưu ý:</strong> Thời gian hủy tính theo ngày làm việc (trừ T7, CN & Lễ Tết).</li>
                            </ul>
                        </div>
                    </div>

                
                    {/* ========================================================================= */}
                    {/* HỆ THỐNG ĐÁNH GIÁ & NHẬN XÉT TỪ KHÁCH HÀNG (CUSTOMER REVIEWS & RATINGS) */}
                    {/* ========================================================================= */}
                    <div id="reviews" className="tour-reviews-section" style={{ marginTop: '40px', background: '#ffffff', borderRadius: '24px', padding: '36px', boxShadow: '0 4px 25px rgba(0,0,0,0.05)', border: '1px solid #e2e8f0' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '28px', borderBottom: '2px solid #f1f5f9', paddingBottom: '16px' }}>
                            <div>
                                <h2 style={{ margin: '0 0 6px 0', fontSize: '24px', fontWeight: '800', color: '#0f172a' }}>
                                    ⭐ Đánh giá & Nhận xét từ du khách
                                </h2>
                                <p style={{ margin: 0, color: '#64748b', fontSize: '14.5px' }}>
                                    Trải nghiệm và chia sẻ thực tế từ các khách hàng đã hoàn thành chuyến đi.
                                </p>
                            </div>

                            {canReview && (
                                <button
                                    onClick={() => {
                                        setIsReviewModalOpen(true);
                                    }}
                                    style={{
                                        padding: '12px 24px',
                                        background: userReviewed
                                            ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)'
                                            : 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                                        color: '#ffffff',
                                        border: 'none',
                                        borderRadius: '14px',
                                        fontWeight: '800',
                                        fontSize: '14.5px',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '8px',
                                        boxShadow: userReviewed
                                            ? '0 4px 15px rgba(2, 132, 199, 0.35)'
                                            : '0 4px 15px rgba(245, 158, 11, 0.35)',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    <Star size={18} fill="#ffffff" color="#ffffff" />
                                    <span>{userReviewed ? 'Chỉnh sửa đánh giá của bạn' : 'Viết đánh giá chuyến đi'}</span>
                                </button>
                            )}
                        </div>

                        {/* Tổng quan Điểm số & Tiêu chí chi tiết */}
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                            gap: '24px',
                            background: '#f8fafc',
                            borderRadius: '20px',
                            padding: '24px',
                            border: '1px solid #e2e8f0',
                            marginBottom: '32px'
                        }}>
                            {/* Cột 1: Điểm số trung bình tổng thể */}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '10px' }}>
                                <div style={{ fontSize: '54px', fontWeight: '900', color: '#0f172a', lineHeight: 1 }}>
                                    {reviewStats?.average_rating ? Number(reviewStats.average_rating).toFixed(1) : (tour.average_rating ? Number(tour.average_rating).toFixed(1) : '5.0')}
                                    <span style={{ fontSize: '24px', color: '#94a3b8', fontWeight: '600' }}>/5</span>
                                </div>
                                <div style={{ display: 'flex', gap: '4px', margin: '12px 0 6px 0' }}>
                                    {[1, 2, 3, 4, 5].map(st => {
                                        const avg = reviewStats?.average_rating || tour.average_rating || 5.0;
                                        return (
                                            <Star
                                                key={st}
                                                size={22}
                                                fill={st <= Math.round(avg) ? '#f59e0b' : 'none'}
                                                color={st <= Math.round(avg) ? '#f59e0b' : '#cbd5e1'}
                                            />
                                        );
                                    })}
                                </div>
                                <div style={{ fontSize: '13.5px', color: '#64748b', fontWeight: '600' }}>
                                    Dựa trên {reviewStats?.review_count || tour.review_count || 0} lượt đánh giá thực tế
                                </div>
                            </div>

                            {/* Cột 2: Điểm số chi tiết từng tiêu chí theo Đặc Tả */}
                            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '14px', borderLeft: '1px solid #e2e8f0', paddingLeft: '20px' }}>
                                <strong style={{ fontSize: '13px', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                    Điểm theo tiêu chí:
                                </strong>
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                                        <span style={{ color: '#334155', fontWeight: '600' }}>👨‍💼 Hướng dẫn viên:</span>
                                        <strong style={{ color: '#d97706' }}>{reviewStats?.criteria?.guide || 5.0} / 5 ⭐</strong>
                                    </div>
                                    <div style={{ height: '7px', background: '#e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
                                        <div style={{ width: `${((reviewStats?.criteria?.guide || 5.0) / 5) * 100}%`, height: '100%', background: '#f59e0b', borderRadius: '10px' }}></div>
                                    </div>
                                </div>

                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                                        <span style={{ color: '#334155', fontWeight: '600' }}>🚗 Phương tiện xe:</span>
                                        <strong style={{ color: '#d97706' }}>{reviewStats?.criteria?.vehicle || 5.0} / 5 ⭐</strong>
                                    </div>
                                    <div style={{ height: '7px', background: '#e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
                                        <div style={{ width: `${((reviewStats?.criteria?.vehicle || 5.0) / 5) * 100}%`, height: '100%', background: '#3b82f6', borderRadius: '10px' }}></div>
                                    </div>
                                </div>

                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                                        <span style={{ color: '#334155', fontWeight: '600' }}>🏨 Bữa ăn & Khách sạn:</span>
                                        <strong style={{ color: '#d97706' }}>{reviewStats?.criteria?.service || 5.0} / 5 ⭐</strong>
                                    </div>
                                    <div style={{ height: '7px', background: '#e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
                                        <div style={{ width: `${((reviewStats?.criteria?.service || 5.0) / 5) * 100}%`, height: '100%', background: '#10b981', borderRadius: '10px' }}></div>
                                    </div>
                                </div>
                            </div>

                            {/* Cột 3: Thanh phân bổ số sao */}
                            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '8px', borderLeft: '1px solid #e2e8f0', paddingLeft: '20px' }}>
                                <strong style={{ fontSize: '13px', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                    Phân bổ mức độ hài lòng:
                                </strong>
                                {[5, 4, 3, 2, 1].map(st => {
                                    const total = reviewStats?.review_count || 0;
                                    const cnt = reviewStats?.star_counts?.[st] || 0;
                                    const pct = total > 0 ? Math.round((cnt / total) * 100) : (st === 5 ? 100 : 0);
                                    return (
                                        <div key={st} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                                            <span style={{ width: '38px', color: '#475569', fontWeight: '700' }}>{st} sao</span>
                                            <div style={{ flex: 1, height: '6px', background: '#e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
                                                <div style={{ width: `${pct}%`, height: '100%', background: '#f59e0b', borderRadius: '10px' }}></div>
                                            </div>
                                            <span style={{ width: '28px', textAlign: 'right', color: '#64748b', fontWeight: '600' }}>{cnt}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Danh sách các Đánh giá */}
                        {loadingReviews ? (
                            <div style={{ textAlign: 'center', padding: '40px', color: '#0284c7', fontWeight: '700' }}>
                                ⏳ Đang tải nhận xét từ du khách...
                            </div>
                        ) : reviewsList.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '40px 24px', background: '#f8fafc', borderRadius: '20px', border: '1.5px dashed #cbd5e1' }}>
                                <div style={{ fontSize: '40px', marginBottom: '10px' }}>✨</div>
                                <h4 style={{ margin: '0 0 6px 0', fontSize: '17px', color: '#0f172a', fontWeight: '800' }}>
                                    Chưa có đánh giá nào cho chuyến đi này
                                </h4>
                                <p style={{ margin: '0 0 16px 0', color: '#64748b', fontSize: '14px' }}>
                                    Hãy là du khách đầu tiên chia sẻ cảm nhận và hình ảnh thực tế sau khi hoàn thành tour!
                                </p>
                                {canReview ? (
                                    <button
                                        onClick={() => setIsReviewModalOpen(true)}
                                        style={{
                                            padding: '10px 22px',
                                            background: userReviewed
                                                ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)'
                                                : '#0194f3',
                                            color: '#ffffff',
                                            border: 'none',
                                            borderRadius: '12px',
                                            fontWeight: '700',
                                            cursor: 'pointer',
                                            boxShadow: '0 4px 12px rgba(1, 148, 243, 0.3)'
                                        }}
                                    >
                                        ⭐ {userReviewed ? 'Chỉnh sửa đánh giá của bạn' : 'Viết đánh giá ngay'}
                                    </button>
                                ) : (
                                    <div style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '8px',
                                        padding: '10px 20px',
                                        background: '#ffffff',
                                        color: '#64748b',
                                        borderRadius: '12px',
                                        fontSize: '13.5px',
                                        fontWeight: '600',
                                        border: '1px solid #e2e8f0',
                                        marginTop: '4px'
                                    }}>
                                        <span>🔒</span>
                                        <span>Chức năng đánh giá chỉ dành cho tài khoản đã đặt và hoàn thành chuyến đi này.</span>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                                {reviewsList.map((rev) => (
                                    <div key={rev.review_id} style={{
                                        background: '#ffffff',
                                        border: '1px solid #e2e8f0',
                                        borderRadius: '20px',
                                        padding: '24px',
                                        boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
                                    }}>
                                        {/* Header người đánh giá */}
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
                                            <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
                                                <div style={{
                                                    width: '46px',
                                                    height: '46px',
                                                    borderRadius: '50%',
                                                    background: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)',
                                                    color: '#ffffff',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    fontWeight: '800',
                                                    fontSize: '18px',
                                                    overflow: 'hidden'
                                                }}>
                                                    {rev.customer_avatar ? (
                                                        <img src={rev.customer_avatar.startsWith('http') ? rev.customer_avatar : `http://localhost:5000${rev.customer_avatar}`} alt={rev.customer_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                    ) : (
                                                        (rev.customer_name || 'K').charAt(0).toUpperCase()
                                                    )}
                                                </div>
                                                <div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <strong style={{ fontSize: '15.5px', color: '#0f172a' }}>{rev.customer_name}</strong>
                                                        <span style={{
                                                            background: '#ecfdf5',
                                                            color: '#059669',
                                                            fontSize: '11px',
                                                            fontWeight: '700',
                                                            padding: '2px 8px',
                                                            borderRadius: '12px',
                                                            border: '1px solid #a7f3d0',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '3px'
                                                        }}>
                                                            <ShieldCheck size={13} /> Đã trải nghiệm chuyến đi
                                                        </span>
                                                    </div>
                                                    <span style={{ fontSize: '12.5px', color: '#94a3b8' }}>
                                                        {new Date(rev.created_at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Điểm sao */}
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                                                <div style={{ display: 'flex', gap: '3px' }}>
                                                    {[1, 2, 3, 4, 5].map(st => (
                                                        <Star
                                                            key={st}
                                                            size={18}
                                                            fill={st <= Number(rev.rating) ? '#f59e0b' : 'none'}
                                                            color={st <= Number(rev.rating) ? '#f59e0b' : '#cbd5e1'}
                                                        />
                                                    ))}
                                                </div>
                                                <span style={{ fontSize: '12.5px', fontWeight: '800', color: '#d97706', marginTop: '2px' }}>
                                                    {rev.rating}/5 sao
                                                </span>
                                            </div>
                                        </div>

                                        {/* Điểm từng tiêu chí chi tiết */}
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
                                            <span style={{ fontSize: '12px', background: '#f8fafc', padding: '4px 10px', borderRadius: '8px', border: '1px solid #e2e8f0', color: '#475569' }}>
                                                👨‍💼 HDV: <strong>{rev.rating_guide || rev.rating}/5★</strong>
                                            </span>
                                            <span style={{ fontSize: '12px', background: '#f8fafc', padding: '4px 10px', borderRadius: '8px', border: '1px solid #e2e8f0', color: '#475569' }}>
                                                🚗 Xe cộ: <strong>{rev.rating_vehicle || rev.rating}/5★</strong>
                                            </span>
                                            <span style={{ fontSize: '12px', background: '#f8fafc', padding: '4px 10px', borderRadius: '8px', border: '1px solid #e2e8f0', color: '#475569' }}>
                                                🏨 Bữa ăn & KS: <strong>{rev.rating_service || rev.rating}/5★</strong>
                                            </span>
                                        </div>

                                        {/* Nội dung nhận xét */}
                                        {rev.comment && (
                                            <p style={{ margin: '0 0 16px 0', fontSize: '14.5px', color: '#334155', lineHeight: '1.7', whiteSpace: 'pre-wrap' }}>
                                                {rev.comment}
                                            </p>
                                        )}

                                        {/* Thư viện ảnh thực tế chuyến đi */}
                                        {rev.images && rev.images.length > 0 && (
                                            <div style={{ marginTop: '12px' }}>
                                                <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#64748b', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                    <Camera size={14} /> Ảnh thực tế từ du khách ({rev.images.length}):
                                                </div>
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                                                    {rev.images.map((imgUrl, imgIdx) => {
                                                        const fullSrc = imgUrl.startsWith('http') ? imgUrl : `http://localhost:5000${imgUrl}`;
                                                        return (
                                                            <div
                                                                key={imgIdx}
                                                                onClick={() => setSelectedImageModal(fullSrc)}
                                                                style={{
                                                                    width: '90px',
                                                                    height: '90px',
                                                                    borderRadius: '12px',
                                                                    overflow: 'hidden',
                                                                    cursor: 'pointer',
                                                                    border: '1.5px solid #e2e8f0',
                                                                    boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
                                                                    transition: 'transform 0.2s ease'
                                                                }}
                                                                onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.05)'}
                                                                onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                                                            >
                                                                <img src={fullSrc} alt={`Review photo ${imgIdx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                </div>

                <div className="detail-sidebar">
                    {!selectedDeparture ? (
                        <div className="tt-card" style={{ padding: '24px', borderRadius: '16px', background: '#ffffff', position: 'sticky', top: '88px', boxShadow: '0 12px 32px rgba(16, 42, 67, 0.1)' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', color: '#486581' }}>
                                    <Tag size={16} color="#168BEB" />
                                    <span>Mã chương trình:</span>
                                    <strong style={{ color: '#102A43', marginLeft: 'auto' }}>{tour.tour_code || (tour.tour_id ? `TOUR-${String(tour.tour_id).padStart(3, '0')}` : '')}</strong>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', color: '#486581' }}>
                                    <Clock size={16} color="#168BEB" />
                                    <span>Thời gian:</span>
                                    <strong style={{ color: '#102A43', marginLeft: 'auto' }}>{tour.duration_days} ngày {Math.max(0, tour.duration_days - 1)} đêm</strong>
                                </div>
                                <div style={{ borderTop: '1px solid #EBF2F7', paddingTop: '14px', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                                    <span style={{ fontSize: '14px', color: '#486581', fontWeight: '600' }}>Giá từ:</span>
                                    <strong style={{ color: '#168BEB', fontSize: '24px', fontWeight: '900' }}>{new Intl.NumberFormat('vi-VN').format(tour.base_price)}đ</strong>
                                </div>
                                <button
                                    onClick={() => {
                                        const el = document.getElementById('lich-trinh-khoi-hanh');
                                        if (el) {
                                            window.scrollTo({ top: el.offsetTop - 88, behavior: 'smooth' });
                                        } else {
                                            alert('Vui lòng chọn lịch trình khởi hành ở phần bên trái!');
                                        }
                                    }}
                                    className="tt-btn tt-btn-accent"
                                    style={{ width: '100%', padding: '14px', borderRadius: '12px', fontSize: '15.5px', marginTop: '4px' }}
                                >
                                    <Calendar size={17} /> Chọn ngày khởi hành
                                </button>
                            </div>
                        </div>
                    ) : (
                        (() => {
                            const selDep = tour.departures?.find(d => String(d.departure_id) === String(selectedDeparture));
                            if (!selDep) return null;
                            const d = new Date(selDep.departure_date);
                            const dateStr = d.toLocaleDateString('vi-VN');
                            const dayOfWeek = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getDay()];
                            const { isClosed: selClosed, daysLeft: selDaysLeft } = checkDepartureCutoff(selDep.departure_date, selDep.status);
                            const isSelPromo = !selClosed && Number(selDep.available_slots) > 0 && selDaysLeft >= 30 && selDaysLeft <= 45;
                            const selAdultPrice = isSelPromo ? Math.round(Number(tour.base_price || 0) * 0.9) : Number(tour.base_price || 0);

                            return (
                                <div className="tt-card" style={{ padding: '24px', borderRadius: '16px', background: '#ffffff', position: 'sticky', top: '88px', boxShadow: '0 12px 32px rgba(16, 42, 67, 0.1)' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #EBF2F7', paddingBottom: '16px', marginBottom: '16px', gap: '10px' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                                            <span style={{ fontSize: '13px', color: '#486581', fontWeight: '600' }}>Giá người lớn:</span>
                                            {isSelPromo && (
                                                <span style={{ fontSize: '12px', color: '#94a3b8', textDecoration: 'line-through' }}>
                                                    {new Intl.NumberFormat('vi-VN').format(tour.base_price)}đ
                                                </span>
                                            )}
                                            <strong style={{ color: isSelPromo ? '#ef4444' : '#168BEB', fontSize: '24px', fontWeight: '900' }}>{new Intl.NumberFormat('vi-VN').format(selAdultPrice)}đ</strong>
                                            {isSelPromo && (
                                                <span style={{ fontSize: '11.5px', fontWeight: '800', color: '#dc2626', marginTop: '2px' }}>
                                                    🔥 Ưu đãi -10%
                                                </span>
                                            )}
                                        </div>
                                        <button
                                            onClick={() => setSelectedDeparture('')}
                                            className="tt-btn tt-btn-outline"
                                            style={{ padding: '7px 12px', borderRadius: '999px', fontSize: '12.5px' }}
                                        >
                                            {dayOfWeek}, {dateStr} <Edit3 size={13} />
                                        </button>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '13px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px' }}>
                                            <span style={{ color: '#486581', display: 'inline-flex', alignItems: 'center', gap: '6px' }}><Tag size={15} color="#168BEB" /> Mã tour:</span>
                                            <strong style={{ color: '#102A43' }}>{tour.tour_code || (tour.tour_id ? `TOUR-${String(tour.tour_id).padStart(3, '0')}` : '')}</strong>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px' }}>
                                            <span style={{ color: '#486581', display: 'inline-flex', alignItems: 'center', gap: '6px' }}><MapPin size={15} color="#168BEB" /> Khởi hành:</span>
                                            <strong style={{ color: '#102A43', textAlign: 'right' }}>
                                                {(() => {
                                                    const dName = destinations.find(x => String(x.destination_id) === String(parsedDesign?.days?.[0]?.start_destination_id))?.destination_name;
                                                    if (dName === 'Hồ Chí Minh') return 'TP.HCM';
                                                    return dName || 'Đang cập nhật';
                                                })()}
                                            </strong>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px' }}>
                                            <span style={{ color: '#486581', display: 'inline-flex', alignItems: 'center', gap: '6px' }}><Clock size={15} color="#168BEB" /> Thời gian:</span>
                                            <strong style={{ color: '#102A43' }}>{tour.duration_days} ngày {Math.max(0, tour.duration_days - 1)} đêm</strong>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px' }}>
                                            <span style={{ color: '#486581', display: 'inline-flex', alignItems: 'center', gap: '6px' }}><Users size={15} color="#168BEB" /> Số chỗ còn:</span>
                                            <strong style={{ color: Number(selDep.available_slots) > 0 ? '#059669' : '#DC2626' }}>Còn {selDep.available_slots} chỗ</strong>
                                        </div>

                                        {(() => {
                                            const { isClosed: selIsClosed, daysLeft: selDaysLeft } = checkDepartureCutoff(selDep.departure_date, selDep.status);
                                            if (selIsClosed) {
                                                return (
                                                    <div className="tt-alert tt-alert-error" style={{ marginTop: '6px', flexDirection: 'column', gap: '4px' }}>
                                                        <div style={{ fontWeight: '800', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                            <Lock size={14} /> ĐÃ ĐÓNG ĐẶT CHỖ
                                                        </div>
                                                        <span style={{ fontWeight: '500', fontSize: '12.5px' }}>
                                                            Đợt khởi hành này chỉ nhận đặt trước tối thiểu 30 ngày để chốt dịch vụ khách sạn & nhà hàng (hiện chỉ còn {selDaysLeft > 0 ? selDaysLeft : 0} ngày). Vui lòng chọn đợt khác!
                                                        </span>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        })()}

                                        {(() => {
                                            const { isClosed: selIsClosed } = checkDepartureCutoff(selDep.departure_date, selDep.status);
                                            const isSoldOut = Number(selDep.available_slots) <= 0;
                                            return (
                                                <button
                                                    onClick={handleGoToBooking}
                                                    className="tt-btn tt-btn-accent"
                                                    style={{
                                                        width: '100%',
                                                        background: (selIsClosed || isSoldOut) ? '#9FB3C8' : '#FF9852',
                                                        padding: '14px',
                                                        borderRadius: '12px',
                                                        fontSize: '15.5px',
                                                        marginTop: '10px',
                                                        boxShadow: (selIsClosed || isSoldOut) ? 'none' : undefined
                                                    }}
                                                    title={isSoldOut ? 'Đợt khởi hành này đã hết chỗ' : selIsClosed ? 'Đợt khởi hành này đã đóng nhận khách (trước 30 ngày)' : 'Đặt tour ngay'}
                                                >
                                                    Đặt tour ngay
                                                </button>
                                            );
                                        })()}
                                    </div>
                                </div>
                            );
                        })()
                    )}
                </div>
            </div>

            {/* THANH ĐẶT TOUR CỐ ĐỊNH TRÊN MOBILE (ẨN HOÀN TOÀN TRÊN DESKTOP) */}
            {(() => {
                const selDep = selectedDeparture ? tour.departures?.find(d => String(d.departure_id) === String(selectedDeparture)) : null;
                let priceVal = Number(tour.base_price || 0);
                let subInfo = `${tour.duration_days} ngày ${Math.max(0, tour.duration_days - 1)} đêm`;
                let isClosedOrFull = false;
                let isPromo = false;

                if (selDep) {
                    const d = new Date(selDep.departure_date);
                    const dateStr = d.toLocaleDateString('vi-VN');
                    const { isClosed, daysLeft } = checkDepartureCutoff(selDep.departure_date, selDep.status);
                    isPromo = !isClosed && Number(selDep.available_slots) > 0 && daysLeft >= 30 && daysLeft <= 45;
                    priceVal = isPromo ? Math.round(Number(tour.base_price || 0) * 0.9) : Number(tour.base_price || 0);
                    const isSoldOut = Number(selDep.available_slots) <= 0;
                    isClosedOrFull = isClosed || isSoldOut;
                    subInfo = isSoldOut ? `${dateStr} • Hết chỗ` : isClosed ? `${dateStr} • Đã đóng` : `${dateStr} • Còn ${selDep.available_slots} chỗ`;
                }

                return (
                    <div className="mobile-tour-sticky-bar">
                        <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {selDep ? subInfo : `Giá từ • ${subInfo}`}
                            </div>
                            <div style={{ fontSize: '17px', fontWeight: '900', color: isPromo ? '#ef4444' : '#168BEB', lineHeight: 1.2 }}>
                                {new Intl.NumberFormat('vi-VN').format(priceVal)}đ
                            </div>
                        </div>
                        {selDep ? (
                            <button
                                onClick={handleGoToBooking}
                                className="tt-btn tt-btn-accent"
                                style={{
                                    padding: '11px 18px',
                                    borderRadius: '10px',
                                    fontSize: '14px',
                                    fontWeight: '700',
                                    whiteSpace: 'nowrap',
                                    flexShrink: 0,
                                    background: isClosedOrFull ? '#9FB3C8' : '#FF9852',
                                    boxShadow: isClosedOrFull ? 'none' : undefined
                                }}
                            >
                                Đặt tour ngay
                            </button>
                        ) : (
                            <button
                                onClick={() => {
                                    const el = document.getElementById('lich-trinh-khoi-hanh');
                                    if (el) window.scrollTo({ top: el.offsetTop - 76, behavior: 'smooth' });
                                }}
                                className="tt-btn tt-btn-accent"
                                style={{
                                    padding: '11px 16px',
                                    borderRadius: '10px',
                                    fontSize: '13.5px',
                                    fontWeight: '700',
                                    whiteSpace: 'nowrap',
                                    flexShrink: 0
                                }}
                            >
                                <Calendar size={15} /> Chọn ngày đi
                            </button>
                        )}
                    </div>
                );
            })()}
            
            {/* MODAL ĐÁNH GIÁ CHUYẾN ĐI (TOUR REVIEW MODAL) */}
            <TourReviewModal
                isOpen={isReviewModalOpen}
                onClose={() => setIsReviewModalOpen(false)}
                tour={tour}
                booking={reviewBookingId ? { booking_id: reviewBookingId, tour_id: id } : null}
                onReviewSubmitted={() => {
                    fetchTourDetail();
                    fetchReviews();
                    checkReviewEligibility();
                }}
            />

            {/* LIGHTBOX PHÓNG TO ẢNH ĐÁNH GIÁ THỰC TẾ */}
            {selectedImageModal && (
                <div
                    onClick={() => setSelectedImageModal(null)}
                    style={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(0, 0, 0, 0.85)',
                        backdropFilter: 'blur(8px)',
                        zIndex: 100000,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '20px',
                        cursor: 'zoom-out'
                    }}
                >
                    <div style={{ position: 'relative', maxWidth: '90vw', maxHeight: '90vh' }} onClick={e => e.stopPropagation()}>
                        <img
                            src={selectedImageModal}
                            alt="Phóng to ảnh đánh giá"
                            style={{
                                maxWidth: '100%',
                                maxHeight: '85vh',
                                borderRadius: '16px',
                                boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
                                objectFit: 'contain'
                            }}
                        />
                        <button
                            onClick={() => setSelectedImageModal(null)}
                            style={{
                                position: 'absolute',
                                top: '-15px',
                                right: '-15px',
                                background: '#ffffff',
                                color: '#0f172a',
                                border: 'none',
                                borderRadius: '50%',
                                width: '36px',
                                height: '36px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                fontWeight: 'bold',
                                boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
                            }}
                        >
                            ✕
                        </button>
                    </div>
                </div>
            )}

            <CustomerFooter />
        </div>
    );
};

export default TourDetail;