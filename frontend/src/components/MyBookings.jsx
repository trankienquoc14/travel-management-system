import React, { useEffect, useState, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import html2pdf from 'html2pdf.js';
import CustomerNavbar from './CustomerNavbar';
import CustomerFooter from './CustomerFooter';
import SepayPaymentModal from './SepayPaymentModal';
import ReschedulePaymentModal from './ReschedulePaymentModal';
import TourReviewModal from './TourReviewModal';
import { Star } from 'lucide-react';
import { useRealtime } from '../services/realtimeService';
import { getBaseApiUrl, getImageUrl as resolveAppImageUrl } from '../utils/imageUrl';

const GATEWAY_URL = getBaseApiUrl();
const FALLBACK_BOOKING_IMAGE = 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?q=80&w=1000';
const PAYMENT_DEADLINE_SECONDS = 600; // Thời hạn thanh toán chuyển khoản: 10 phút (600 giây)

const getDaysLeftBeforeDeparture = (depDateStr) => {
    if (!depDateStr) return null;
    const depDate = new Date(depDateStr);
    if (isNaN(depDate.getTime())) return null;
    const today = new Date();
    depDate.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);
    const diff = depDate.getTime() - today.getTime();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
};

const isBookingCompleted = (booking) => {
    if (!booking) return false;
    if (booking.booking_status === 'Completed') return true;
    if (booking.booking_status === 'Cancelled') return false;
    
    // Kiểm tra ngày về return_date so với hiện tại
    if (booking.return_date) {
        const retDate = new Date(booking.return_date);
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        if (!isNaN(retDate.getTime()) && retDate < now) return true;
    }

    // Kiểm tra ngày khởi hành + số ngày tour
    if (booking.departure_date) {
        const depDate = new Date(booking.departure_date);
        const duration = Number(booking.duration_days || 1);
        const endDate = new Date(depDate.getTime() + duration * 24 * 60 * 60 * 1000);
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        if (!isNaN(endDate.getTime()) && endDate <= now) return true;
    }
    return false;
};

// Xác định trạng thái chuẩn xác của đơn hàng (nếu tour đã kết thúc và đã thanh toán thì hiển thị là Completed)
const getEffectiveBookingStatus = (booking) => {
    if (!booking) return 'Pending';
    if (booking.booking_status === 'Cancelled') return 'Cancelled';
    if (booking.booking_status === 'Completed' || (isBookingCompleted(booking) && booking.payment_status === 'Paid')) {
        return 'Completed';
    }
    return booking.booking_status || 'Pending';
};

const isBankTransferBooking = (booking) => {
    const method = String(booking?.payment_method || 'VNPAY_QR').trim().toLowerCase();
    return method !== 'cash' && method !== 'tiền mặt';
};

const getRemainingPaymentSeconds = (booking, fetchedAtMs, nowMs) => {
    if (!booking) return 0;
    const extraSec = Math.max(0, Math.floor((nowMs - fetchedAtMs) / 1000));
    if (booking.elapsed_seconds !== undefined && booking.elapsed_seconds !== null) {
        const totalElapsed = Number(booking.elapsed_seconds) + extraSec;
        return Math.max(0, PAYMENT_DEADLINE_SECONDS - totalElapsed);
    }
    const rawDate = booking.booking_date || booking.created_at;
    if (!rawDate) return PAYMENT_DEADLINE_SECONDS;
    const createdMs = new Date(rawDate).getTime();
    if (isNaN(createdMs)) return PAYMENT_DEADLINE_SECONDS;
    const elapsed = Math.floor((nowMs - createdMs) / 1000);
    return Math.max(0, PAYMENT_DEADLINE_SECONDS - elapsed);
};

const formatCountdown = (sec) => {
    const safeSec = Math.max(0, Number(sec || 0));
    const m = Math.floor(safeSec / 60).toString().padStart(2, '0');
    const s = (safeSec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
};

// Kiểm tra đơn tour còn trong thời gian cho phép Hủy / Đổi lịch hay không (trước ngày khởi hành >= 3 ngày và chưa hoàn thành/chưa hủy)
const canCancelOrRescheduleBooking = (booking, remainingPaySec = PAYMENT_DEADLINE_SECONDS) => {
    if (!booking) return false;
    if (booking.booking_status === 'Cancelled' || isBookingCompleted(booking)) return false;
    // Nếu là đơn CK chưa thanh toán nhưng đã hết hạn thanh toán -> sẽ tự hủy, không hiển thị nút Hủy/Đổi
    if (booking.payment_status === 'Unpaid' && isBankTransferBooking(booking) && remainingPaySec <= 0) {
        return false;
    }
    const daysLeft = getDaysLeftBeforeDeparture(booking.departure_date);
    // Theo chính sách hủy/đổi tour: chỉ những đơn còn từ 3 ngày trở lên trước ngày khởi hành mới còn thời gian hủy/đổi
    if (daysLeft !== null && daysLeft < 3) {
        return false;
    }
    return true;
};


const renderPaxSummary = (b) => {
    let p = null;
    try {
        if (b.breakdown) p = typeof b.breakdown === 'string' ? JSON.parse(b.breakdown) : b.breakdown;
        else if (b.requirements) {
            const r = typeof b.requirements === 'string' ? JSON.parse(b.requirements) : b.requirements;
            if (r.participantBreakdown) p = r.participantBreakdown;
        }
    } catch(e) {}
    if (p) {
        const parts = [];
        if (p.adults > 0) parts.push(`${p.adults} NL`);
        if (p.children > 0) parts.push(`${p.children} TE`);
        if (p.toddlers > 0) parts.push(`${p.toddlers} TN`);
        if (p.infants > 0) parts.push(`${p.infants} EB`);
        return parts.join(', ');
    }
    return `${b.num_people || 1} Khách`;
};
const parseBookingPassengers = (b) => {
    if (!b) return [];
    let parsedBreakdown = null;
    try {
        if (b.breakdown) {
            parsedBreakdown = typeof b.breakdown === 'string' ? JSON.parse(b.breakdown) : b.breakdown;
        }
    } catch (e) {}

    const formatBirthDate = (raw) => {
        if (!raw) return 'Chưa cập nhật';
        const s = String(raw).trim();
        if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
            const [y, m, d] = s.substring(0, 10).split('-');
            return `${d}/${m}/${y}`;
        }
        return s;
    };

    const mapGenderLabel = (g) => {
        const low = String(g || '').toLowerCase();
        if (low === 'male' || low === 'nam') return 'Nam';
        if (low === 'female' || low === 'nữ' || low === 'nu') return 'Nữ';
        return 'Khác';
    };

    const mapTypeLabel = (t) => {
        const up = String(t || 'ADULT').toUpperCase();
        if (up === 'CHILD') return 'Trẻ em (5–11 tuổi)';
        if (up === 'TODDLER') return 'Trẻ nhỏ (2–4 tuổi)';
        if (up === 'INFANT') return 'Em bé (< 2 tuổi)';
        return 'Người lớn';
    };

    // 1. Ưu tiên đọc từ parsedBreakdown.passengers nếu có đầy đủ thông tin
    if (parsedBreakdown && Array.isArray(parsedBreakdown.passengers) && parsedBreakdown.passengers.length > 0) {
        return parsedBreakdown.passengers.map((p, idx) => ({
            index: idx + 1,
            full_name: p.full_name || p.name || `Hành khách #${idx + 1}`,
            genderLabel: mapGenderLabel(p.gender),
            birthDateLabel: formatBirthDate(p.birth_date),
            phone: p.identity_number || p.phone || '',
            typeLabel: mapTypeLabel(p.passenger_type),
            singleRoom: !!p.single_room
        }));
    }

    // 2. Đọc từ chuỗi passengers_list của SQL (full_name::gender::birth_date::identity_number::passenger_type::single_room)
    if (b.passengers_list && typeof b.passengers_list === 'string') {
        if (b.passengers_list.startsWith('[')) {
            try {
                const arr = JSON.parse(b.passengers_list);
                return arr.map((p, idx) => ({
                    index: idx + 1,
                    full_name: p.full_name || p.name || `Hành khách #${idx + 1}`,
                    genderLabel: mapGenderLabel(p.gender),
                    birthDateLabel: formatBirthDate(p.birth_date),
                    phone: p.identity_number || p.phone || '',
                    typeLabel: mapTypeLabel(p.passenger_type),
                    singleRoom: !!p.single_room
                }));
            } catch (e) {}
        }
        const rawItems = b.passengers_list.split('||').filter(Boolean);
        if (rawItems.length > 0) {
            return rawItems.map((item, idx) => {
                const parts = item.split('::');
                return {
                    index: idx + 1,
                    full_name: parts[0] || `Hành khách #${idx + 1}`,
                    genderLabel: mapGenderLabel(parts[1]),
                    birthDateLabel: formatBirthDate(parts[2]),
                    phone: parts[3] || '',
                    typeLabel: mapTypeLabel(parts[4] || 'ADULT'),
                    singleRoom: parts[5] === '1' || parts[5] === 'true'
                };
            });
        }
    }

    return [];
};

const getBookingContactInfo = (b) => {
    if (!b) return { fullName: 'Khách hàng', phone: 'Chưa cập nhật', email: 'Chưa cập nhật', address: '' };
    let parsedBreakdown = null;
    try {
        if (b.breakdown) {
            parsedBreakdown = typeof b.breakdown === 'string' ? JSON.parse(b.breakdown) : b.breakdown;
        }
    } catch (e) {}

    const cInfo = parsedBreakdown?.contact_info || {};
    const paxList = parseBookingPassengers(b);
    const firstPaxPhone = paxList.find(p => p.phone)?.phone || '';

    return {
        fullName: b.contact_name || cInfo.fullName || b.customer_name || paxList[0]?.full_name || 'Khách hàng',
        phone: b.contact_phone || cInfo.phone || b.customer_phone || firstPaxPhone || 'Chưa cập nhật',
        email: b.contact_email || cInfo.email || b.customer_email || 'Chưa cập nhật',
        address: b.contact_address || cInfo.address || ''
    };
};

const getPassengerName = (b, idx) => {
    const paxList = parseBookingPassengers(b);
    if (paxList[idx]?.full_name) {
        return paxList[idx].full_name;
    }
    const contact = getBookingContactInfo(b);
    if (b.num_people > 1) {
        return idx === 0 ? `${contact.fullName} (Đại diện)` : `${contact.fullName} (Khách ${idx + 1})`;
    }
    return contact.fullName;
};

const calculatePolicyDetails = (booking, reqType) => {
    if (!booking) return null;
    const isPaid = booking.payment_status === 'Paid';
    const totalAmount = Number(booking.total_amount || 0);

    let daysLeft = null;
    if (booking.departure_date) {
        const depDate = new Date(booking.departure_date);
        const today = new Date();
        depDate.setHours(0, 0, 0, 0);
        today.setHours(0, 0, 0, 0);
        const diff = depDate.getTime() - today.getTime();
        daysLeft = Math.ceil(diff / (1000 * 60 * 60 * 24));
    }

    if (!isPaid) {
        return {
            daysLeft,
            isPaid: false,
            feePercentage: 0,
            feeAmount: 0,
            refundAmount: 0,
            tierLabel: 'Chưa thanh toán (Hủy miễn phí)',
            color: '#16a34a',
            bgColor: '#f0fdf4',
            borderColor: '#bbf7d0',
            description: 'Đơn hàng này chưa thanh toán. Bạn có thể hủy ngay lập tức mà không mất bất kỳ khoản phí nào.'
        };
    }

    const days = daysLeft !== null ? daysLeft : 0;
    let feePercentage = 0;
    let tierLabel = '';
    let color = '#16a34a';
    let bgColor = '#f0fdf4';
    let borderColor = '#bbf7d0';

    if (reqType === 'Cancel') {
        if (days >= 30) {
            feePercentage = 0;
            tierLabel = 'Trước ngày đi ≥ 30 ngày (Miễn phí 0% - Hoàn 100%)';
            color = '#15803d';
            bgColor = '#f0fdf4';
            borderColor = '#bbf7d0';
        } else if (days >= 15) {
            feePercentage = 30;
            tierLabel = 'Từ 15 – 30 ngày (Khấu trừ 30% - Hoàn 70%)';
            color = '#ca8a04';
            bgColor = '#fefce8';
            borderColor = '#fef08a';
        } else if (days >= 7) {
            feePercentage = 50;
            tierLabel = 'Từ 7 – 14 ngày (Khấu trừ 50% - Hoàn 50%)';
            color = '#d97706';
            bgColor = '#fffbeb';
            borderColor = '#fde68a';
        } else if (days >= 3) {
            feePercentage = 75;
            tierLabel = 'Từ 3 – 6 ngày (Khấu trừ 75% - Hoàn 25%)';
            color = '#ea580c';
            bgColor = '#fff7ed';
            borderColor = '#ffedd5';
        } else {
            feePercentage = 100;
            tierLabel = 'Dưới 3 ngày trước khởi hành (Không hoàn tiền - 100%)';
            color = '#dc2626';
            bgColor = '#fef2f2';
            borderColor = '#fecaca';
        }

        const feeAmount = Math.round(totalAmount * (feePercentage / 100));
        const refundAmount = Math.max(0, totalAmount - feeAmount);

        return {
            daysLeft,
            isPaid: true,
            feePercentage,
            feeAmount,
            refundAmount,
            tierLabel,
            color,
            bgColor,
            borderColor
        };
    } else {
        // Reschedule
        let canReschedule = true;
        if (days >= 30) {
            feePercentage = 0;
            tierLabel = 'Trước ngày đi ≥ 30 ngày (Miễn phí 0%)';
            color = '#15803d';
            bgColor = '#f0fdf4';
            borderColor = '#bbf7d0';
        } else if (days >= 15) {
            feePercentage = 15;
            tierLabel = 'Từ 15 – 30 ngày (Phí đổi 15%)';
            color = '#ca8a04';
            bgColor = '#fefce8';
            borderColor = '#fef08a';
        } else if (days >= 7) {
            feePercentage = 30;
            tierLabel = 'Từ 7 – 14 ngày (Phí đổi 30%)';
            color = '#d97706';
            bgColor = '#fffbeb';
            borderColor = '#fde68a';
        } else if (days >= 3) {
            feePercentage = 45;
            tierLabel = 'Từ 3 – 6 ngày (Phí đổi 45%)';
            color = '#ea580c';
            bgColor = '#fff7ed';
            borderColor = '#ffedd5';
        } else {
            feePercentage = 100;
            canReschedule = false;
            tierLabel = 'Dưới 3 ngày (Không hỗ trợ đổi ngày)';
            color = '#dc2626';
            bgColor = '#fef2f2';
            borderColor = '#fecaca';
        }

        const feeAmount = Math.round(totalAmount * (feePercentage / 100));

        return {
            daysLeft,
            isPaid: true,
            feePercentage,
            feeAmount,
            refundAmount: 0,
            tierLabel,
            color,
            bgColor,
            borderColor,
            canReschedule
        };
    }
};

const getMyBookingsCacheKey = () => {
    try {
        const token = localStorage.getItem('token');
        const rawUser = localStorage.getItem('user');
        if (!token || !rawUser) return null;
        const u = JSON.parse(rawUser);
        const uid = u?.id || u?.user_id || u?.userId;
        return uid ? `cached_my_bookings_${uid}` : null;
    } catch (e) {
        return null;
    }
};

const readMyBookingsCache = () => {
    try {
        const key = getMyBookingsCacheKey();
        if (!key) return null;
        // Dọn cache cũ nếu từng lưu ở localStorage
        localStorage.removeItem(key);
        const raw = sessionStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.data)) {
            return {
                data: parsed.data,
                fetchedAt: Number(parsed.fetchedAt) || Date.now()
            };
        }
        return null;
    } catch (e) {
        return null;
    }
};

const DISMISSED_EXPIRED_ALERTS_KEY = 'dismissed_expired_booking_alerts';

const getDismissedExpiredAlerts = () => {
    try {
        const raw = localStorage.getItem(DISMISSED_EXPIRED_ALERTS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? new Set(parsed) : new Set();
    } catch {
        return new Set();
    }
};

const markExpiredAlertDismissed = (alertKey) => {
    if (!alertKey) return;
    try {
        const set = getDismissedExpiredAlerts();
        set.add(alertKey);
        localStorage.setItem(DISMISSED_EXPIRED_ALERTS_KEY, JSON.stringify(Array.from(set).slice(-100)));
    } catch {}
};

const MyBookings = () => {
    const initialCacheRef = useRef(readMyBookingsCache());
    const [bookings, setBookings] = useState(() => initialCacheRef.current?.data || []);
    const [serviceBookings, setServiceBookings] = useState([]);
    const [loading, setLoading] = useState(() => !initialCacheRef.current);
    const hasLoadedOnceRef = useRef(Boolean(initialCacheRef.current));
    const isFetchingRef = useRef(false);
    const [filterStatus, setFilterStatus] = useState('All');
    const [searchQuery, setSearchQuery] = useState('');
    const [filterTourType, setFilterTourType] = useState('All'); // 'All' | 'Package' | 'Custom'
    const [filterPayment, setFilterPayment] = useState('All'); // 'All' | 'Paid' | 'Unpaid' | 'Refunded'
    const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'departure_asc' | 'price_desc' | 'price_asc'
    const [viewMode, setViewMode] = useState('Tour'); // 'Tour' hoặc 'Service'
    
    // Modal states
    const [detailBooking, setDetailBooking] = useState(null); // Modal Xem chi tiết
    const [ticketBooking, setTicketBooking] = useState(null);
    const [itineraryModalBooking, setItineraryModalBooking] = useState(null);
    const [remoteDays, setRemoteDays] = useState(null);
    const [loadingRemote, setLoadingRemote] = useState(false);
    const [destinations, setDestinations] = useState([]);
    const [reviewModalData, setReviewModalData] = useState(null); // Modal Đánh giá tour
    
    useEffect(() => {
        const fetchRemote = async () => {
            if (!itineraryModalBooking) return;
            if (destinations.length === 0) {
                axios.get('http://localhost:5000/api/destinations')
                    .then(r => { if (r.data?.success && Array.isArray(r.data.data)) setDestinations(r.data.data); })
                    .catch(() => {});
            }
            let localDays = [];
            try {
                if (itineraryModalBooking.design_data) {
                    const parsed = typeof itineraryModalBooking.design_data === 'string' ? JSON.parse(itineraryModalBooking.design_data) : itineraryModalBooking.design_data;
                    if (parsed.itineraryDays) {
                        localDays = parsed.itineraryDays;
                    } else if (parsed.days) {
                        localDays = parsed.days.map(d => ({
                            day: d.dayIndex,
                            title: d.route_title || `Ngày ${d.dayIndex}`,
                            description: d.activities ? d.activities.map(a => `• ${a.name}`).join('\n') : ''
                        }));
                    }
                } else if (itineraryModalBooking.requirements) {
                    const reqs = typeof itineraryModalBooking.requirements === 'string' ? JSON.parse(itineraryModalBooking.requirements) : itineraryModalBooking.requirements;
                    if (reqs.itinerary) localDays = reqs.itinerary;
                }
            } catch(e) {}
            if (localDays && localDays.length > 0) {
                setRemoteDays(localDays);
                setLoadingRemote(false);
                return;
            }
            setLoadingRemote(true);
            setRemoteDays(null);
            try {
                let tId = itineraryModalBooking.tour_id;
                if (!tId) {
                    const res1 = await axios.get(`${GATEWAY_URL}/api/tours`);
                    const matched = res1.data.data.find(t => t.tour_name === itineraryModalBooking.tour_name);
                    if (matched) tId = matched.tour_id;
                }
                if (tId) {
                    const res2 = await axios.get(`${GATEWAY_URL}/api/tours/${tId}`);
                    if (res2.data.success && res2.data.data.itineraries) {
                        const fetched = res2.data.data.itineraries.map(it => ({
                            day: it.day_number, title: it.title, description: it.description,
                            activities: it.activities ? (typeof it.activities === 'string' ? JSON.parse(it.activities) : it.activities) : [],
                            meals: it.meals ? (typeof it.meals === 'string' ? JSON.parse(it.meals) : it.meals) : [],
                            accommodation: it.accommodation
                        }));
                        setRemoteDays(fetched);
                    } else { setRemoteDays([]); }
                } else { setRemoteDays([]); }
            } catch(e) { setRemoteDays([]); } finally { setLoadingRemote(false); }
        };
        fetchRemote();
    }, [itineraryModalBooking]);

    const handleDownloadPDF = () => {
        const element = document.getElementById('ticket-content-to-pdf');
        if (!element) return;
        const opt = {
          margin: [0.5, 0.5, 0.5, 0.5], pagebreak: { mode: ['css', 'legacy'] },
          filename: `Ve_Dien_Tu_${ticketBooking.booking_id}.pdf`,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, scrollY: 0, y: 0, windowWidth: 900 },
          jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
        };
        html2pdf().set(opt).from(element).save();
    };

    const location = useLocation();
    const navigate = useNavigate();
    const [selectedBooking, setSelectedBooking] = useState(null);
    const [requestType, setRequestType] = useState('Cancel');
    const [resendingEmailId, setResendingEmailId] = useState(null);

    const handleResendEmail = async (bookingId) => {
        try {
            setResendingEmailId(bookingId);
            const token = localStorage.getItem('token');
            const res = await axios.post(`${GATEWAY_URL}/api/bookings/${bookingId}/resend-email?type=payment`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data.success) {
                setAlertMsg({ type: 'success', text: `✅ ${res.data.message || 'Đã gửi lại vé điện tử về email thành công!'}` });
            }
        } catch (err) {
            const errMsg = err.response?.data?.message || err.message;
            setAlertMsg({ type: 'error', text: `⚠️ Không thể gửi email: ${errMsg}. Vui lòng cấu hình API gửi thư (Brevo/Resend) trên máy chủ Cloud.` });
        } finally {
            setResendingEmailId(null);
        }
    };
    const [reason, setReason] = useState('');
    const [agreePolicy, setAgreePolicy] = useState(false);
    const [showPolicyTable, setShowPolicyTable] = useState(false);
    const [refundBankInfo, setRefundBankInfo] = useState({ bankName: '', accountNumber: '', accountHolder: '' });
    const [availableDepartures, setAvailableDepartures] = useState([]);
    const [selectedNewDepartureId, setSelectedNewDepartureId] = useState('');
    const [loadingDepartures, setLoadingDepartures] = useState(false);
    const [reschedulePayMethod, setReschedulePayMethod] = useState('QR'); // 'QR' hoặc 'Cash'
    const [rescheduleModalBookingId, setRescheduleModalBookingId] = useState(null);

    const loadDeparturesForBooking = async (booking) => {
        if (!booking || !booking.tour_id) return;
        setLoadingDepartures(true);
        setSelectedNewDepartureId('');
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${GATEWAY_URL}/api/tours/${booking.tour_id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data?.success && res.data.data?.departures) {
                const deps = res.data.data.departures.filter(d => 
                    String(d.departure_id) !== String(booking.departure_id) && 
                    d.status === 'Open' && 
                    new Date(d.departure_date) > new Date() &&
                    Number(d.available_slots || 0) >= Number(booking.num_people || 1)
                );
                setAvailableDepartures(deps);
            }
        } catch (e) {
            console.error("Lỗi tải departures cho đổi lịch:", e);
        } finally {
            setLoadingDepartures(false);
        }
    };
    const [submitting, setSubmitting] = useState(false);
    const [alertMsg, setAlertMsg] = useState({ type: '', text: '' });
    const [sepayModalData, setSepayModalData] = useState(null);
    const [fetchedAtMs, setFetchedAtMs] = useState(() => initialCacheRef.current?.fetchedAt || Date.now());
    const [nowMs, setNowMs] = useState(() => Date.now());
    const autoCancelledIdsRef = useRef(new Set());

    // Bộ đếm thời gian 1 giây cho các đơn chuyển khoản (CK) đang chờ thanh toán
    useEffect(() => {
        const timer = setInterval(() => {
            setNowMs(Date.now());
        }, 1000);
        return () => clearInterval(timer);
    }, []);

    // Tự động hủy đơn thanh toán chuyển khoản (CK) ngay khi hết hạn thanh toán (10 phút)
    useEffect(() => {
        if (!bookings || bookings.length === 0) return;

        bookings.forEach((bk) => {
            if (
                bk.payment_status === 'Unpaid' &&
                bk.booking_status !== 'Cancelled' &&
                bk.booking_status !== 'Completed' &&
                isBankTransferBooking(bk)
            ) {
                const remSec = getRemainingPaymentSeconds(bk, fetchedAtMs, nowMs);
                const alertKey = `tour_${bk.booking_id}`;
                if (remSec <= 0 && !autoCancelledIdsRef.current.has(alertKey)) {
                    autoCancelledIdsRef.current.add(alertKey);
                    // Cập nhật ngay trên giao diện sang trạng thái Đã hủy và đồng bộ lại cache
                    setBookings((prev) => {
                        const updated = prev.map((item) =>
                            item.booking_id === bk.booking_id
                                ? {
                                      ...item,
                                      booking_status: 'Cancelled',
                                      notes: `${item.notes || ''} [Tự động hủy: Hết thời gian thanh toán chuyển khoản 10 phút]`.trim()
                                  }
                                : item
                        );
                        try {
                            const cacheKey = getMyBookingsCacheKey();
                            if (cacheKey) {
                                sessionStorage.setItem(cacheKey, JSON.stringify({ data: updated, fetchedAt: fetchedAtMs }));
                            }
                        } catch {}
                        return updated;
                    });
                    setDetailBooking((prev) =>
                        prev && !prev.isService && prev.booking_id === bk.booking_id
                            ? { ...prev, booking_status: 'Cancelled' }
                            : prev
                    );
                    if (!getDismissedExpiredAlerts().has(alertKey)) {
                        setAlertMsg({
                            type: 'error',
                            dismissKey: alertKey,
                            text: `⏱️ Đơn hàng #BKG-${String(bk.booking_id).padStart(4, '0')} (${bk.tour_name}) đã tự động hủy do hết hạn thanh toán chuyển khoản (10 phút).`
                        });
                    }

                    // Gọi API Backend để chốt hủy đơn và hoàn trả chỗ trống
                    const token = localStorage.getItem('token');
                    axios
                        .put(
                            `${GATEWAY_URL}/api/bookings/${bk.booking_id}/cancel-expired?type=tour`,
                            {},
                            { headers: { Authorization: `Bearer ${token}` } }
                        )
                        .catch((err) => console.warn('Auto-cancel expired booking warning:', err.message));
                }
            }
        });
    }, [nowMs, bookings, fetchedAtMs]);

    useEffect(() => {
        fetchMyBookings(hasLoadedOnceRef.current);
        // fetchMyServices(); // Đã ẩn phần Dịch vụ riêng theo yêu cầu

        const params = new URLSearchParams(location.search);
        const payId = params.get('pay');
        const payType = params.get('type') === 'service' ? 'service' : 'tour';
        if (payId) {
            // if (payType === 'service') setViewMode('Service'); // Đã ẩn Dịch vụ riêng
            setSepayModalData({ bookingId: Number(payId), type: payType });
            // Xóa query param trên URL để khi F5 không tự bật lại nếu đã đóng
            navigate('/my-bookings', { replace: true });
        }
    }, []);

    useRealtime(['realtime:booking', 'realtime:payment'], () => {
        fetchMyBookings(true);
    });

    const fetchMyBookings = async (silent = false) => {
        if (isFetchingRef.current) return;
        isFetchingRef.current = true;
        const shouldShowLoading = !silent && !hasLoadedOnceRef.current;
        try {
            if (shouldShowLoading) {
                setLoading(true);
            }
            const token = localStorage.getItem('token');
            const response = await axios.get(`${GATEWAY_URL}/api/bookings/my-bookings`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (response.data && response.data.success) {
                const nowTime = Date.now();
                setFetchedAtMs(nowTime);
                setNowMs(nowTime);
                const list = response.data.data || [];
                setBookings(list);
                hasLoadedOnceRef.current = true;

                try {
                    const cacheKey = getMyBookingsCacheKey();
                    if (cacheKey) {
                        sessionStorage.setItem(cacheKey, JSON.stringify({ data: list, fetchedAt: nowTime }));
                    }
                } catch (e) {}

                // Tự động mở modal xem chi tiết đơn hàng nếu truy cập từ link email (?booking_id=... hoặc ?id=...)
                const searchParams = new URLSearchParams(window.location.search);
                const targetBookingId = searchParams.get('booking_id') || searchParams.get('id');
                if (targetBookingId) {
                    const found = list.find((b) => Number(b.booking_id) === Number(targetBookingId));
                    if (found) {
                        setDetailBooking(found);
                    }
                } else {
                    setDetailBooking((prev) => {
                        if (!prev) return prev;
                        return list.find((b) => Number(b.booking_id) === Number(prev.booking_id)) || prev;
                    });
                }
            }
        } catch (error) {
            console.error("Lỗi khi tải danh sách đơn hàng:", error);
        } finally {
            isFetchingRef.current = false;
            setLoading(false);
        }
    };

    const fetchMyServices = async () => {
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(`${GATEWAY_URL}/api/bookings/my-services`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (response.data && response.data.success) {
                setServiceBookings(response.data.data || []);
            }
        } catch (error) {
            console.error("Lỗi khi tải danh sách dịch vụ:", error);
        }
    };

    const handleSendChangeRequest = async (e) => {
        e.preventDefault();
        if (!selectedBooking) return;
        if (selectedBooking.payment_status === 'Paid' && !agreePolicy) {
            setAlertMsg({ type: 'error', text: 'Vui lòng tích chọn đồng ý với điều kiện tính phí trước khi gửi yêu cầu!' });
            return;
        }
        setSubmitting(true);
        try {
            const token = localStorage.getItem('token');
            let fullReason = reason.trim();
            if (requestType === 'Cancel' && selectedBooking.payment_status === 'Paid' && refundBankInfo.accountNumber) {
                fullReason += `\n[Tài khoản nhận hoàn tiền: ${refundBankInfo.bankName || 'Ngân hàng'} - STK: ${refundBankInfo.accountNumber} - Chủ TK: ${refundBankInfo.accountHolder || 'N/A'}]`;
            }
            if (requestType === 'Reschedule') {
                if (availableDepartures.length > 0 && !selectedNewDepartureId) {
                    setAlertMsg({ type: 'error', text: 'Vui lòng chọn đợt khởi hành mới bạn muốn chuyển sang!' });
                    setSubmitting(false);
                    return;
                }
            }

            const payload = {
                booking_id: selectedBooking.booking_id,
                request_type: requestType,
                reason: fullReason,
                new_departure_id: requestType === 'Reschedule' ? selectedNewDepartureId : null,
                payment_method: requestType === 'Reschedule' ? 'QR' : undefined
            };
            const res = await axios.post(`${GATEWAY_URL}/api/bookings/change-requests`, payload, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (res.data && res.data.success) {
                const bId = selectedBooking.booking_id;
                setSelectedBooking(null);
                setReason('');
                setAgreePolicy(false);
                setRefundBankInfo({ bankName: '', accountNumber: '', accountHolder: '' });
                setSelectedNewDepartureId('');
                setAvailableDepartures([]);

                if (requestType === 'Reschedule') {
                    if (res.data.auto_approved) {
                        setAlertMsg({ type: 'success', text: res.data.message || '🎉 Đã đổi lịch trình thành công (Miễn phí 100%)!' });
                        fetchMyBookings();
                    } else {
                        setAlertMsg({ type: 'info', text: 'Quý khách vui lòng quét mã VietQR để hệ thống tự động đổi lịch ngay lập tức!' });
                        setRescheduleModalBookingId(bId);
                        fetchMyBookings();
                    }
                } else {
                    setAlertMsg({ type: 'success', text: res.data.message || '🎉 Thao tác xử lý yêu cầu thành công!' });
                    fetchMyBookings();
                }
            }
        } catch (error) {
            console.error("Lỗi gửi yêu cầu hủy/đổi lịch:", error);
            setAlertMsg({ type: 'error', text: error.response?.data?.message || 'Không thể gửi yêu cầu! Vui lòng thử lại.' });
        } finally {
            setSubmitting(false);
        }
    };

    const formatCurrency = (amount) => {
        return Number(amount || 0).toLocaleString('vi-VN') + ' ₫';
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return 'N/A';
        return new Date(dateStr).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    };

    const getImageUrl = (url) => {
        if (!url || url === 'undefined' || url === 'null') return FALLBACK_BOOKING_IMAGE;
        return resolveAppImageUrl(url);
    };

    // Calculated KPI Summary
    const totalSpent = bookings
        .filter(b => b.payment_status === 'Paid')
        .reduce((sum, b) => sum + Number(b.total_amount || 0), 0);

    const upcomingBooking = bookings
        .filter(b => b.booking_status !== 'Cancelled' && new Date(b.departure_date) >= new Date())
        .sort((a, b) => new Date(a.departure_date) - new Date(b.departure_date))[0];

    // Đếm số lượng theo trạng thái đơn
    const statusCounts = bookings.reduce((acc, b) => {
        const eff = getEffectiveBookingStatus(b);
        acc.All += 1;
        if (eff === 'Completed') acc.Completed += 1;
        else if (eff === 'Confirmed') acc.Confirmed += 1;
        else if (eff === 'Pending') acc.Pending += 1;
        else if (eff === 'Cancelled') acc.Cancelled += 1;
        return acc;
    }, { All: 0, Completed: 0, Confirmed: 0, Pending: 0, Cancelled: 0 });

    const hasActiveFilters = Boolean(
        searchQuery.trim() || filterStatus !== 'All' || filterTourType !== 'All' || filterPayment !== 'All' || sortBy !== 'newest'
    );

    const resetFilters = () => {
        setSearchQuery('');
        setFilterStatus('All');
        setFilterTourType('All');
        setFilterPayment('All');
        setSortBy('newest');
    };

    // Filtered bookings list (Chuẩn hóa bộ lọc theo trạng thái + tìm kiếm + loại tour + thanh toán + sắp xếp)
    const filteredBookings = bookings
        .filter(b => {
            const effStatus = getEffectiveBookingStatus(b);
            if (filterStatus === 'Completed' && effStatus !== 'Completed') return false;
            if (filterStatus === 'Confirmed' && effStatus !== 'Confirmed') return false;
            if (filterStatus === 'Pending' && effStatus !== 'Pending') return false;
            if (filterStatus === 'Paid' && b.payment_status !== 'Paid') return false;
            if (filterStatus === 'Cancelled' && effStatus !== 'Cancelled') return false;

            const isCustom = Boolean(b.quote_id || b.is_custom);
            if (filterTourType === 'Custom' && !isCustom) return false;
            if (filterTourType === 'Package' && isCustom) return false;

            if (filterPayment !== 'All' && b.payment_status !== filterPayment) return false;

            if (searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
                const code = `#bkg-${String(b.booking_id || '').padStart(4, '0')}`;
                const rawId = String(b.booking_id || '');
                const name = String(b.tour_name || '').toLowerCase();
                const dest = String(b.destination || '').toLowerCase();
                if (!code.includes(q) && !rawId.includes(q) && !name.includes(q) && !dest.includes(q)) {
                    return false;
                }
            }
            return true;
        })
        .sort((a, b) => {
            if (sortBy === 'departure_asc') {
                return new Date(a.departure_date || 0) - new Date(b.departure_date || 0);
            }
            if (sortBy === 'price_desc') {
                return Number(b.total_amount || 0) - Number(a.total_amount || 0);
            }
            if (sortBy === 'price_asc') {
                return Number(a.total_amount || 0) - Number(b.total_amount || 0);
            }
            return Number(b.booking_id || 0) - Number(a.booking_id || 0);
        });

    const filteredServiceBookings = serviceBookings.filter(b => {
        if (filterStatus === 'All') return true;
        if (filterStatus === 'Completed') return b.status === 'Completed';
        if (filterStatus === 'Confirmed') return b.status === 'Confirmed' || b.status === 'Accepted';
        if (filterStatus === 'Pending') return b.status === 'Pending';
        if (filterStatus === 'Paid') return b.payment_status === 'Paid';
        if (filterStatus === 'Cancelled') return b.status === 'Cancelled' || b.status === 'Rejected';
        return true;
    });

    
const renderTimeline = (bookingStatus, paymentStatus, booking = null) => {
    let currentStep = 2; // Mặc định là đã xác nhận
    let isCancelled = bookingStatus === 'Cancelled';
    const isCompleted = bookingStatus === 'Completed' || (booking && getEffectiveBookingStatus(booking) === 'Completed');

    if (isCancelled) {
        // Special render for cancelled
        return (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 0', width: '100%' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#ef4444', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', boxShadow: '0 0 0 6px #fee2e2' }}>
                        <i className="fas fa-times"></i>
                    </div>
                    <span style={{ color: '#ef4444', fontWeight: '700', fontSize: '14px' }}>Đã hủy</span>
                </div>
            </div>
        );
    }
    if (paymentStatus === 'Paid') currentStep = 3;
    if (isCompleted) currentStep = 4;

    // Steps definition
    const steps = [
        { label: 'Đã đặt' },
        { label: 'Đã xác nhận' },
        { label: 'Đã thanh toán' },
        { label: 'Hoàn thành' }
    ];

    return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '32px 40px', width: '100%', boxSizing: 'border-box' }}>
            {steps.map((step, index) => {
                const stepNum = index + 1;
                const isStepActive = currentStep >= stepNum;
                const isPastCompleted = currentStep > stepNum;
                
                return (
                    <React.Fragment key={index}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', zIndex: 2, width: '80px' }}>
                            {isStepActive ? (
                                <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: '#588b6b', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', boxShadow: '0 0 0 6px #eefdf4' }}>
                                    ✓
                                </div>
                            ) : (
                                <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: '#cbd5e1', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', fontWeight: '700' }}>
                                    {stepNum}
                                </div>
                            )}
                            <span style={{ color: isStepActive ? '#588b6b' : '#94a3b8', fontWeight: '700', fontSize: '13px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                {step.label}
                            </span>
                        </div>
                        {index < steps.length - 1 && (
                            <div style={{ flex: 1, height: '2px', backgroundColor: isPastCompleted ? '#588b6b' : '#e2e8f0', margin: '0 8px', transform: 'translateY(-16px)' }}></div>
                        )}
                    </React.Fragment>
                );
            })}
        </div>
    );
};

    const renderStatusBadge = (status, booking = null) => {
        const finalStatus = booking ? getEffectiveBookingStatus(booking) : status;
        const baseBadgeStyle = {
            padding: '5px 12px',
            borderRadius: '999px',
            fontSize: '12.5px',
            fontWeight: '700',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            whiteSpace: 'nowrap',
            letterSpacing: '0.1px'
        };
        switch (finalStatus) {
            case 'Confirmed':
                return <span style={{ ...baseBadgeStyle, background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>✅ Đã xác nhận</span>;
            case 'Pending':
                return <span style={{ ...baseBadgeStyle, background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' }}>⏳ Chờ xử lý</span>;
            case 'Completed':
                return <span style={{ ...baseBadgeStyle, background: '#f0f9ff', color: '#0369a1', border: '1px solid #bae6fd' }}>🎉 Đã hoàn thành</span>;
            case 'Cancelled':
                return <span style={{ ...baseBadgeStyle, background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca' }}>❌ Đã hủy</span>;
            default:
                return <span style={{ ...baseBadgeStyle, background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0' }}>{finalStatus}</span>;
        }
    };

    const renderPaymentBadge = (status) => {
        const baseBadgeStyle = {
            padding: '5px 12px',
            borderRadius: '999px',
            fontSize: '12.5px',
            fontWeight: '700',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            whiteSpace: 'nowrap',
            letterSpacing: '0.1px'
        };
        switch (status) {
            case 'Paid':
                return <span style={{ ...baseBadgeStyle, background: '#dcfce7', color: '#15803d', border: '1px solid #86efac' }}>💵 Đã thanh toán</span>;
            case 'Unpaid':
                return <span style={{ ...baseBadgeStyle, background: '#fff1f2', color: '#be123c', border: '1px solid #fecdd3' }}>⏳ Chưa thanh toán</span>;
            default:
                return <span style={{ ...baseBadgeStyle, background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0' }}>{status}</span>;
        }
    };

    return (
        <div style={{ backgroundColor: '#f4f7fb', minHeight: '100vh', fontFamily: '"Outfit", "Inter", sans-serif' }}>
            <style>{`
                .mb-filter-bar {
                    scrollbar-width: none;
                    -ms-overflow-style: none;
                }
                .mb-filter-bar::-webkit-scrollbar {
                    display: none;
                }
                .mb-filter-tab {
                    transition: all 0.2s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .mb-filter-tab:hover {
                    transform: translateY(-1px);
                }
                .mb-kpi-card {
                    transition: transform 0.25s ease, background 0.25s ease, border-color 0.25s ease;
                }
                .mb-kpi-card:hover {
                    transform: translateY(-2px);
                    background: rgba(255, 255, 255, 0.14) !important;
                    border-color: rgba(255, 255, 255, 0.28) !important;
                }
                .my-booking-item-card {
                    transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease, border-color 0.25s ease;
                }
                .my-booking-item-card:hover {
                    transform: translateY(-3px);
                    box-shadow: 0 16px 36px rgba(15, 23, 42, 0.08) !important;
                    border-color: #cbd5e1 !important;
                }
                .my-booking-item-card:hover .mb-cover-photo {
                    transform: scale(1.05);
                }
                .mb-cover-photo {
                    transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .mb-meta-grid {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 12px;
                }
                .mb-meta-cell {
                    position: relative;
                    padding: 4px 8px;
                }
                .mb-meta-cell:not(:last-child)::after {
                    content: '';
                    position: absolute;
                    right: -6px;
                    top: 15%;
                    height: 70%;
                    width: 1px;
                    background: #e2e8f0;
                }
                .mb-action-btn {
                    transition: all 0.2s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .mb-action-btn:hover:not(:disabled) {
                    transform: translateY(-1px);
                    filter: brightness(1.04);
                }
                .mb-action-btn:active:not(:disabled) {
                    transform: translateY(0);
                }
                @media (max-width: 820px) {
                    .mb-meta-grid {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 12px 16px;
                    }
                    .mb-meta-cell::after {
                        display: none;
                    }
                    .mb-meta-cell {
                        padding: 2px 0;
                    }
                }
            `}</style>
            <div className="no-print"><CustomerNavbar activeTab="my-bookings" /></div>

            <div className="no-print my-bookings-page-wrapper" style={{ maxWidth: '1180px', margin: '0 auto', padding: '32px 20px 56px' }}>
                
                {/* 1. Header Banner & KPI Summary */}
                <div
                    className="my-bookings-hero-card"
                    style={{
                        position: 'relative',
                        overflow: 'hidden',
                        background: 'linear-gradient(135deg, #0b1f3a 0%, #0f3a6e 52%, #0284c7 100%)',
                        borderRadius: '24px',
                        padding: '32px 34px',
                        color: '#fff',
                        boxShadow: '0 16px 38px rgba(11, 31, 58, 0.18)',
                        marginBottom: '26px',
                        border: '1px solid rgba(255, 255, 255, 0.12)'
                    }}
                >
                    {/* Subtle decorative light orbs */}
                    <div style={{ position: 'absolute', top: '-70px', right: '-40px', width: '260px', height: '260px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(56, 189, 248, 0.28) 0%, transparent 70%)', pointerEvents: 'none' }} />
                    <div style={{ position: 'absolute', bottom: '-90px', left: '25%', width: '240px', height: '240px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(59, 130, 246, 0.22) 0%, transparent 70%)', pointerEvents: 'none' }} />

                    <div style={{ position: 'relative', zIndex: 1 }}>
                        <h2 style={{ margin: '0 0 8px 0', fontSize: '26px', fontWeight: '800', letterSpacing: '-0.4px', lineHeight: '1.25' }}>
                            📦 Đơn Hàng Tour Du Lịch Của Tôi
                        </h2>
                        <p style={{ margin: '0 0 26px 0', color: 'rgba(226, 232, 240, 0.9)', fontSize: '14.5px', maxWidth: '640px', lineHeight: '1.5' }}>
                            Quản lý toàn bộ vé điện tử, lịch trình di chuyển và trạng thái thanh toán chuyến đi.
                        </p>

                        <div className="my-bookings-stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '16px' }}>
                            <div className="mb-kpi-card" style={{ background: 'rgba(255, 255, 255, 0.1)', backdropFilter: 'blur(12px)', padding: '18px 22px', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.16)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12)' }}>
                                <div style={{ fontSize: '11.5px', color: 'rgba(226, 232, 240, 0.85)', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.6px', marginBottom: '6px' }}>TỔNG SỐ ĐƠN HÀNG</div>
                                <div style={{ fontSize: '24px', fontWeight: '800', color: '#7dd3fc', fontVariantNumeric: 'tabular-nums' }}>{bookings.length} Chuyến đi</div>
                            </div>

                            <div className="mb-kpi-card" style={{ background: 'rgba(255, 255, 255, 0.1)', backdropFilter: 'blur(12px)', padding: '18px 22px', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.16)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12)' }}>
                                <div style={{ fontSize: '11.5px', color: 'rgba(226, 232, 240, 0.85)', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.6px', marginBottom: '6px' }}>TỔNG TIỀN ĐÃ THANH TOÁN</div>
                                <div style={{ fontSize: '24px', fontWeight: '800', color: '#4ade80', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(totalSpent)}</div>
                            </div>

                            <div className="mb-kpi-card" style={{ background: 'rgba(255, 255, 255, 0.1)', backdropFilter: 'blur(12px)', padding: '18px 22px', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.16)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12)' }}>
                                <div style={{ fontSize: '11.5px', color: 'rgba(226, 232, 240, 0.85)', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.6px', marginBottom: '6px' }}>CHUYẾN ĐI SẮP TỚI</div>
                                <div style={{ fontSize: '22px', fontWeight: '800', color: '#fbbf24', fontVariantNumeric: 'tabular-nums' }}>
                                    {upcomingBooking ? formatDate(upcomingBooking.departure_date) : 'Chưa có lịch'}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {alertMsg.text && (
                    <div style={{
                        padding: '14px 18px',
                        borderRadius: '14px',
                        marginBottom: '22px',
                        fontSize: '14px',
                        fontWeight: '600',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        backgroundColor: alertMsg.type === 'success' ? '#f0fdf4' : (alertMsg.type === 'info' ? '#eff6ff' : '#fef2f2'),
                        color: alertMsg.type === 'success' ? '#15803d' : (alertMsg.type === 'info' ? '#1d4ed8' : '#b91c1c'),
                        border: `1px solid ${alertMsg.type === 'success' ? '#bbf7d0' : (alertMsg.type === 'info' ? '#bfdbfe' : '#fecaca')}`,
                        borderLeft: `4px solid ${alertMsg.type === 'success' ? '#16a34a' : (alertMsg.type === 'info' ? '#2563eb' : '#dc2626')}`,
                        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)'
                    }}>
                        <span>{alertMsg.text}</span>
                        <button
                            type="button"
                            onClick={() => {
                            if (alertMsg.dismissKey) markExpiredAlertDismissed(alertMsg.dismissKey);
                            setAlertMsg({ type: '', text: '' });
                        }}
                            aria-label="Đóng thông báo"
                            style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'inherit',
                                opacity: 0.7,
                                cursor: 'pointer',
                                fontSize: '16px',
                                fontWeight: '700',
                                padding: '2px 6px',
                                flexShrink: 0
                            }}
                        >
                            ✕
                        </button>
                    </div>
                )}

                {/* 2. Filter Tabs & ViewMode Toggle */}
                <div style={{
                    background: '#ffffff',
                    padding: '8px',
                    borderRadius: '18px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)',
                    marginBottom: '24px'
                }}>
                    {/* Hàng 1: Ô tìm kiếm + Bộ lọc phụ + Sắp xếp */}
                    <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '10px',
                        alignItems: 'center',
                        paddingBottom: '12px',
                        marginBottom: '10px',
                        borderBottom: '1px solid #f1f5f9'
                    }}>
                        <div style={{ position: 'relative', flex: '1 1 260px', minWidth: '220px' }}>
                            <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '14px', color: '#94a3b8', pointerEvents: 'none' }}>🔍</span>
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Tìm theo mã đơn (#BKG-...), tên tour hoặc điểm đến..."
                                style={{
                                    width: '100%',
                                    boxSizing: 'border-box',
                                    padding: '9px 32px 9px 36px',
                                    borderRadius: '10px',
                                    border: '1px solid #cbd5e1',
                                    fontSize: '13.5px',
                                    color: '#0f172a',
                                    outline: 'none',
                                    background: '#f8fafc'
                                }}
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    title="Xóa từ khóa"
                                    style={{
                                        position: 'absolute',
                                        right: '8px',
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        border: 'none',
                                        background: '#e2e8f0',
                                        color: '#475569',
                                        width: '20px',
                                        height: '20px',
                                        borderRadius: '50%',
                                        fontSize: '11px',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center'
                                    }}
                                >
                                    ✕
                                </button>
                            )}
                        </div>

                        <select
                            value={filterTourType}
                            onChange={(e) => setFilterTourType(e.target.value)}
                            style={{ padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '600', color: '#334155', background: '#fff', outline: 'none', cursor: 'pointer' }}
                        >
                            <option value="All">Tất cả loại tour</option>
                            <option value="Package">🗺️ Tour Trọn Gói</option>
                            <option value="Custom">✨ Tour Thiết Kế Riêng</option>
                        </select>

                        <select
                            value={filterPayment}
                            onChange={(e) => setFilterPayment(e.target.value)}
                            style={{ padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '600', color: '#334155', background: '#fff', outline: 'none', cursor: 'pointer' }}
                        >
                            <option value="All">Tất cả thanh toán</option>
                            <option value="Paid">💳 Đã thanh toán</option>
                            <option value="Unpaid">⏳ Chưa thanh toán</option>
                            <option value="Refunded">💸 Đã hoàn tiền</option>
                        </select>

                        <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            style={{ padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '600', color: '#334155', background: '#fff', outline: 'none', cursor: 'pointer' }}
                        >
                            <option value="newest">🕒 Mới đặt gần đây</option>
                            <option value="departure_asc">📅 Khởi hành sắp tới</option>
                            <option value="price_desc">💰 Tổng tiền: Cao → Thấp</option>
                            <option value="price_asc">💰 Tổng tiền: Thấp → Cao</option>
                        </select>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={resetFilters}
                                style={{
                                    padding: '9px 14px',
                                    borderRadius: '10px',
                                    border: '1px solid #cbd5e1',
                                    background: '#f1f5f9',
                                    color: '#475569',
                                    fontSize: '13px',
                                    fontWeight: '700',
                                    cursor: 'pointer'
                                }}
                            >
                                🔄 Đặt lại
                            </button>
                        )}
                    </div>

                    {/* Hàng 2: Tab Trạng thái đơn kèm số lượng */}
                    <div className="mb-filter-bar" style={{ display: 'flex', gap: '8px', overflowX: 'auto', alignItems: 'center' }}>
                        {[
                            { id: 'All', label: '📋 Tất cả', count: statusCounts.All },
                            { id: 'Pending', label: '⏳ Chờ xử lý', count: statusCounts.Pending },
                            { id: 'Confirmed', label: '✅ Đã xác nhận', count: statusCounts.Confirmed },
                            { id: 'Completed', label: '🎉 Đã hoàn thành', count: statusCounts.Completed },
                            { id: 'Cancelled', label: '❌ Đã hủy', count: statusCounts.Cancelled }
                        ].map(tab => {
                            const isActive = filterStatus === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    className="mb-filter-tab"
                                    onClick={() => setFilterStatus(tab.id)}
                                    style={{
                                        padding: '9px 16px',
                                        borderRadius: '12px',
                                        border: '1px solid transparent',
                                        background: isActive ? 'linear-gradient(135deg, #0194f3 0%, #0284c7 100%)' : 'transparent',
                                        color: isActive ? '#ffffff' : '#475569',
                                        fontWeight: '700',
                                        fontSize: '13.5px',
                                        cursor: 'pointer',
                                        whiteSpace: 'nowrap',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        boxShadow: isActive ? '0 4px 12px rgba(1, 148, 243, 0.28)' : 'none'
                                    }}
                                    onMouseEnter={(e) => {
                                        if (!isActive) {
                                            e.currentTarget.style.background = '#f1f5f9';
                                            e.currentTarget.style.color = '#0f172a';
                                        }
                                    }}
                                    onMouseLeave={(e) => {
                                        if (!isActive) {
                                            e.currentTarget.style.background = 'transparent';
                                            e.currentTarget.style.color = '#475569';
                                        }
                                    }}
                                >
                                    <span>{tab.label}</span>
                                    <span style={{
                                        fontSize: '11.5px',
                                        padding: '1px 7px',
                                        borderRadius: '999px',
                                        background: isActive ? 'rgba(255,255,255,0.22)' : '#e2e8f0',
                                        color: isActive ? '#ffffff' : '#475569',
                                        fontWeight: '800'
                                    }}>
                                        {tab.count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* 3. Bookings List Cards */}
                {loading ? (
                    <div style={{ textAlign: 'center', padding: '64px 24px', background: '#ffffff', borderRadius: '22px', border: '1px solid #e2e8f0', boxShadow: '0 4px 20px rgba(15,23,42,0.03)', fontSize: '15.5px', color: '#0194f3', fontWeight: '700' }}>
                        ⏳ Đang tải thông tin đơn hàng...
                    </div>
                ) : filteredBookings.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '64px 24px', background: '#ffffff', borderRadius: '22px', border: '1.5px dashed #cbd5e1', boxShadow: '0 4px 20px rgba(15,23,42,0.03)' }}>
                        <div style={{ width: '74px', height: '74px', borderRadius: '50%', background: '#f0f9ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '36px', margin: '0 auto 16px auto' }}>🏝️</div>
                        <h3 style={{ fontSize: '20px', color: '#0f172a', fontWeight: '800', margin: '0 0 8px 0' }}>Chưa tìm thấy đơn hàng nào</h3>
                        <p style={{ color: '#64748b', margin: '0 0 22px 0', fontSize: '14.5px' }}>Bạn chưa có đơn đặt tour trong danh mục này.</p>
                        <button
                            className="mb-action-btn"
                            onClick={() => window.location.href = '/home'}
                            style={{ padding: '12px 24px', background: 'linear-gradient(135deg, #0194f3 0%, #0284c7 100%)', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: 'pointer', boxShadow: '0 6px 16px rgba(1, 148, 243, 0.25)' }}
                        >
                            ✨ Khám phá các dịch vụ hấp dẫn
                        </button>
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
                        
                            {filteredBookings.map((booking) => {
                                const isCustom = Boolean(booking.quote_id);
                                const isTransfer = isBankTransferBooking(booking);
                                const isCash = !isTransfer;
                                const remainingPaySec = getRemainingPaymentSeconds(booking, fetchedAtMs, nowMs);
                                const daysLeft = getDaysLeftBeforeDeparture(booking.departure_date);
                                const allowCancelOrReschedule = canCancelOrRescheduleBooking(booking, remainingPaySec);
                                const showPayNowBtn =
                                    booking.payment_status === 'Unpaid' &&
                                    booking.booking_status !== 'Cancelled' &&
                                    !isBookingCompleted(booking) &&
                                    (isTransfer ? remainingPaySec > 0 : true);

                                return (
                                    <div
                                        key={booking.booking_id}
                                        className="my-booking-item-card"
                                        style={{
                                            display: 'flex',
                                            flexWrap: 'wrap',
                                            backgroundColor: '#ffffff',
                                            borderRadius: '22px',
                                            overflow: 'hidden',
                                            border: '1px solid #e2e8f0',
                                            boxShadow: '0 6px 24px rgba(15, 23, 42, 0.045)'
                                        }}
                                    >
                                        
                                        {/* Left Cover Image */}
                                        <div
                                            className="my-booking-cover-img"
                                            style={{
                                                width: '290px',
                                                minHeight: '235px',
                                                position: 'relative',
                                                overflow: 'hidden',
                                                backgroundColor: '#e2e8f0',
                                                flexShrink: 0
                                            }}
                                        >
                                            <img
                                                src={getImageUrl(booking.image_url)}
                                                alt={booking.tour_name || 'Tour'}
                                                className="mb-cover-photo"
                                                onError={(e) => {
                                                    e.currentTarget.onerror = null;
                                                    e.currentTarget.src = FALLBACK_BOOKING_IMAGE;
                                                }}
                                                style={{
                                                    width: '100%',
                                                    height: '100%',
                                                    objectFit: 'cover',
                                                    display: 'block',
                                                    position: 'absolute',
                                                    inset: 0
                                                }}
                                            />
                                            <div style={{
                                                position: 'absolute',
                                                inset: 0,
                                                background: 'linear-gradient(180deg, rgba(15,23,42,0.35) 0%, rgba(15,23,42,0) 45%, rgba(15,23,42,0.32) 100%)',
                                                pointerEvents: 'none'
                                            }} />
                                            <div style={{
                                                position: 'absolute',
                                                top: '14px',
                                                left: '14px',
                                                background: isCustom ? 'rgba(126, 34, 206, 0.88)' : 'rgba(2, 132, 199, 0.88)',
                                                backdropFilter: 'blur(8px)',
                                                color: '#ffffff',
                                                padding: '5px 12px',
                                                borderRadius: '10px',
                                                fontSize: '12px',
                                                fontWeight: '700',
                                                border: '1px solid rgba(255,255,255,0.22)',
                                                boxShadow: '0 4px 12px rgba(0,0,0,0.18)'
                                            }}>
                                                {isCustom ? '🛎️ Tour Thiết Kế Riêng' : '🗺️ Tour Trọn Gói'}
                                            </div>
                                        </div>

                                        {/* Content Info */}
                                        <div className="my-booking-content-info" style={{ flex: 1, padding: '22px 26px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minWidth: '300px', gap: '14px' }}>
                                            <div>
                                                {/* Header Row: Code + Title + Status Badges */}
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap', marginBottom: '12px' }}>
                                                    <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                                                        <span style={{
                                                            display: 'inline-block',
                                                            fontSize: '11.5px',
                                                            color: '#475569',
                                                            background: '#f1f5f9',
                                                            padding: '3px 10px',
                                                            borderRadius: '8px',
                                                            fontWeight: '800',
                                                            letterSpacing: '0.5px',
                                                            marginBottom: '6px'
                                                        }}>
                                                            MÃ ĐƠN: #BKG-{booking.booking_id.toString().padStart(4, '0')}
                                                        </span>
                                                        <h3 style={{ margin: 0, fontSize: '19.5px', fontWeight: '800', color: '#0f172a', lineHeight: '1.35', letterSpacing: '-0.2px' }}>
                                                            {booking.tour_name}
                                                        </h3>
                                                    </div>

                                                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', flexShrink: 0 }}>
                                                        {Number(booking.reschedule_count || 0) >= 1 && (
                                                            <span style={{
                                                                padding: '5px 11px', background: '#eff6ff', color: '#1d4ed8',
                                                                border: '1px solid #bfdbfe', borderRadius: '999px', fontSize: '12px', fontWeight: '800', whiteSpace: 'nowrap'
                                                            }}>
                                                                🔄 Đã đổi lịch (1/1 lần)
                                                            </span>
                                                        )}
                                                        {renderStatusBadge(booking.booking_status, booking)}
                                                        {renderPaymentBadge(booking.payment_status)}
                                                    </div>
                                                </div>

                                                {/* Thông báo đếm ngược hạn thanh toán chuyển khoản (CK) */}
                                                {isTransfer && showPayNowBtn && (
                                                    <div style={{
                                                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px',
                                                        padding: '10px 14px', marginBottom: '14px', borderRadius: '12px',
                                                        backgroundColor: remainingPaySec <= 120 ? '#fef2f2' : '#fffbeb',
                                                        border: `1px solid ${remainingPaySec <= 120 ? '#fecaca' : '#fde68a'}`,
                                                        borderLeft: `4px solid ${remainingPaySec <= 120 ? '#dc2626' : '#d97706'}`,
                                                        color: remainingPaySec <= 120 ? '#991b1b' : '#92400e',
                                                        fontSize: '13px', fontWeight: '600', lineHeight: '1.45'
                                                    }}>
                                                        <span style={{ flex: '1 1 280px' }}>
                                                            🏦 Đơn thanh toán Chuyển khoản (QR) • Vui lòng hoàn tất thanh toán trước khi hết hạn giữ chỗ
                                                        </span>
                                                        <span style={{
                                                            padding: '4px 12px', borderRadius: '999px',
                                                            backgroundColor: remainingPaySec <= 120 ? '#dc2626' : '#d97706',
                                                            color: '#ffffff', fontWeight: '800', fontSize: '12px',
                                                            whiteSpace: 'nowrap', flexShrink: 0, fontVariantNumeric: 'tabular-nums'
                                                        }}>
                                                            ⏱️ Còn {formatCountdown(remainingPaySec)}
                                                        </span>
                                                    </div>
                                                )}

                                                {/* Hướng dẫn cho đơn thanh toán tiền mặt có thể đổi sang chuyển khoản VietQR */}
                                                {isCash && booking.payment_status === 'Unpaid' && booking.booking_status !== 'Cancelled' && !isBookingCompleted(booking) && (
                                                    <div style={{
                                                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px',
                                                        padding: '10px 14px', marginBottom: '14px', borderRadius: '12px',
                                                        backgroundColor: '#f0f7ff',
                                                        border: '1px solid #bfdbfe',
                                                        borderLeft: '4px solid #2563eb',
                                                        color: '#1e40af',
                                                        fontSize: '13px', fontWeight: '500', lineHeight: '1.45'
                                                    }}>
                                                        <span style={{ flex: '1 1 280px' }}>
                                                            💵 Đơn đặt tiền mặt tại văn phòng • Bạn có thể bấm <strong>Chuyển Khoản Ngay (VietQR)</strong> để tự động xác nhận đơn tức thì.
                                                        </span>
                                                        <span style={{
                                                            padding: '4px 12px', borderRadius: '999px',
                                                            background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                                                            color: '#ffffff', fontWeight: '700', fontSize: '11.5px',
                                                            whiteSpace: 'nowrap', flexShrink: 0, boxShadow: '0 2px 6px rgba(37, 99, 235, 0.25)'
                                                        }}>
                                                            Hỗ trợ VietQR 24/7
                                                        </span>
                                                    </div>
                                                )}

                                                {/* Details Grid */}
                                                <div
                                                    className="mb-meta-grid"
                                                    style={{
                                                        background: '#f8fafc',
                                                        padding: '14px 16px',
                                                        borderRadius: '14px',
                                                        border: '1px solid #edf2f7',
                                                        fontSize: '14px'
                                                    }}
                                                >
                                                    <div className="mb-meta-cell">
                                                        <span style={{ color: '#64748b', display: 'block', fontSize: '11px', fontWeight: '700', letterSpacing: '0.4px', marginBottom: '4px' }}>📅 NGÀY KHỞI HÀNH</span>
                                                        <strong style={{ color: '#0f172a', fontSize: '14.5px', fontWeight: '700' }}>{formatDate(booking.departure_date)}</strong>
                                                    </div>
                                                    <div className="mb-meta-cell">
                                                        <span style={{ color: '#64748b', display: 'block', fontSize: '11px', fontWeight: '700', letterSpacing: '0.4px', marginBottom: '4px' }}>⏱️ THỜI GIAN</span>
                                                        <strong style={{ color: '#0f172a', fontSize: '14.5px', fontWeight: '700' }}>{booking.duration_days || 3} Ngày</strong>
                                                    </div>
                                                    <div className="mb-meta-cell">
                                                        <span style={{ color: '#64748b', display: 'block', fontSize: '11px', fontWeight: '700', letterSpacing: '0.4px', marginBottom: '4px' }}>👥 SỐ HÀNH KHÁCH</span>
                                                        <strong style={{ color: '#0f172a', fontSize: '14.5px', fontWeight: '700' }}>{booking.num_people} Người</strong>
                                                    </div>
                                                    <div className="mb-meta-cell">
                                                        <span style={{ color: '#64748b', display: 'block', fontSize: '11px', fontWeight: '700', letterSpacing: '0.4px', marginBottom: '4px' }}>📍 ĐIỂM ĐẾN</span>
                                                        <strong style={{ color: '#0f172a', fontSize: '14.5px', fontWeight: '700' }}>{booking.destination || 'Việt Nam'}</strong>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Bottom Action Footer */}
                                            <div style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                flexWrap: 'wrap',
                                                gap: '14px',
                                                paddingTop: '14px',
                                                borderTop: '1.5px dashed #e2e8f0'
                                            }}>
                                                <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
                                                    <span style={{ fontSize: '13px', color: '#64748b', fontWeight: '600' }}>Tổng thanh toán: </span>
                                                    <span style={{ fontSize: '22px', fontWeight: '800', color: '#059669', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.3px' }}>
                                                        {formatCurrency(booking.total_amount)}
                                                    </span>
                                                </div>

                                                <div style={{ display: 'flex', gap: '9px', flexWrap: 'wrap', alignItems: 'center' }}>
                                                    {/* Button Nút Xem Chi Tiết */}
                                                    <button
                                                        className="mb-action-btn"
                                                        onClick={() => setDetailBooking(booking)}
                                                        style={{
                                                            padding: '9px 16px',
                                                            background: 'linear-gradient(135deg, #0194f3 0%, #0284c7 100%)',
                                                            color: '#ffffff',
                                                            border: 'none',
                                                            borderRadius: '11px',
                                                            cursor: 'pointer',
                                                            fontWeight: '700',
                                                            fontSize: '13.5px',
                                                            boxShadow: '0 4px 12px rgba(1, 148, 243, 0.24)',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '6px'
                                                        }}
                                                    >
                                                        👁️ Xem Chi Tiết Đơn
                                                    </button>

                                                    {/* Nút Gửi lại vé về Email khi đơn đã thanh toán */}
                                                    {booking.payment_status === 'Paid' && (
                                                        <button
                                                            className="mb-action-btn"
                                                            onClick={() => handleResendEmail(booking.booking_id)}
                                                            disabled={resendingEmailId === booking.booking_id}
                                                            title="Gửi lại vé điện tử chính thức về địa chỉ email của bạn"
                                                            style={{
                                                                padding: '9px 14px',
                                                                backgroundColor: '#f0fdf4',
                                                                color: '#166534',
                                                                border: '1px solid #bbf7d0',
                                                                borderRadius: '11px',
                                                                cursor: resendingEmailId === booking.booking_id ? 'not-allowed' : 'pointer',
                                                                fontWeight: '700',
                                                                fontSize: '13px',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '6px'
                                                            }}
                                                        >
                                                            {resendingEmailId === booking.booking_id ? '⏳ Đang gửi mail...' : '📧 Gửi lại vé về Email'}
                                                        </button>
                                                    )}

                                                    {/* Luồng chính 1: Khách hàng chọn tour có trạng thái "Đã hoàn thành" và nhấn nút "Đánh giá chuyến đi" */}
                                                    {isBookingCompleted(booking) && booking.booking_status !== 'Cancelled' && (
                                                        <button
                                                            className="mb-action-btn"
                                                            onClick={() => setReviewModalData({ tour: booking, booking })}
                                                            style={{
                                                                padding: '9px 16px',
                                                                background: booking.reviewed_id
                                                                    ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)'
                                                                    : 'linear-gradient(135deg, #ff8c00 0%, #ea580c 100%)',
                                                                color: '#ffffff',
                                                                border: 'none',
                                                                borderRadius: '11px',
                                                                cursor: 'pointer',
                                                                fontWeight: '800',
                                                                fontSize: '13.5px',
                                                                boxShadow: '0 4px 14px rgba(234, 88, 12, 0.28)',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '6px'
                                                            }}
                                                        >
                                                            <Star size={15} fill="#ffffff" color="#ffffff" />
                                                            {booking.reviewed_id
                                                                ? `⭐ Đã đánh giá (${booking.user_rating || 5}★) - Cập nhật`
                                                                : '⭐ Đánh giá chuyến đi'}
                                                        </button>
                                                    )}

                                                    {/* Nút Hủy / Đổi Lịch: Chỉ hiển thị cho những đơn tour còn thời gian hủy/đổi (trước khởi hành >= 3 ngày và chưa hoàn thành/chưa hủy) */}
                                                    {allowCancelOrReschedule ? (
                                                        booking.change_request_status === 'Pending' ? (
                                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                                <span style={{ 
                                                                    padding: '8px 13px', 
                                                                    background: '#fffbeb', 
                                                                    color: '#b45309', 
                                                                    border: '1px solid #fde68a', 
                                                                    borderRadius: '11px', 
                                                                    fontWeight: '700', 
                                                                    fontSize: '12.5px',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '6px'
                                                                }}>
                                                                    ⏳ Chờ {booking.change_request_type === 'Cancel' ? 'quyết toán Hủy tour' : 'hoàn tất Đổi lịch'}
                                                                </span>
                                                                {booking.change_request_type === 'Reschedule' && Number(booking.change_request_fee_amount || 0) > 0 && (
                                                                    <button
                                                                        type="button"
                                                                        className="mb-action-btn"
                                                                        onClick={() => setRescheduleModalBookingId(booking.booking_id)}
                                                                        style={{
                                                                            padding: '8px 14px',
                                                                            background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                                                                            color: '#ffffff',
                                                                            borderRadius: '11px',
                                                                            border: 'none',
                                                                            fontWeight: '800',
                                                                            fontSize: '12.5px',
                                                                            cursor: 'pointer',
                                                                            display: 'inline-flex',
                                                                            alignItems: 'center',
                                                                            gap: '6px',
                                                                            boxShadow: '0 4px 12px rgba(37,99,235,0.25)'
                                                                        }}
                                                                    >
                                                                        <span>💳 Quét Mã QR Phí Đổi Lịch ({Number(booking.change_request_fee_amount).toLocaleString('vi-VN')} ₫)</span>
                                                                    </button>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <button
                                                                className="mb-action-btn"
                                                                onClick={() => {
                                                                    setSelectedBooking(booking);
                                                                    setRequestType('Cancel');
                                                                    setReason('');
                                                                    setAgreePolicy(false);
                                                                    setRefundBankInfo({ bankName: '', accountNumber: '', accountHolder: '' });
                                                                }}
                                                                title={daysLeft !== null ? `Còn ${daysLeft} ngày trước khởi hành (Đủ điều kiện Hủy / Đổi lịch)` : 'Gửi yêu cầu Hủy / Đổi lịch'}
                                                                style={{
                                                                    padding: '9px 15px',
                                                                    backgroundColor: '#ffffff',
                                                                    color: '#334155',
                                                                    border: '1px solid #cbd5e1',
                                                                    borderRadius: '11px',
                                                                    cursor: 'pointer',
                                                                    fontWeight: '700',
                                                                    fontSize: '13.5px',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '6px',
                                                                    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)'
                                                                }}
                                                            >
                                                                🔄 Hủy / Đổi Lịch
                                                            </button>
                                                        )
                                                    ) : (
                                                        booking.booking_status !== 'Cancelled' &&
                                                        !isBookingCompleted(booking) &&
                                                        daysLeft !== null &&
                                                        daysLeft < 3 && (
                                                            <span style={{
                                                                padding: '8px 13px',
                                                                background: '#f8fafc',
                                                                color: '#94a3b8',
                                                                border: '1px solid #e2e8f0',
                                                                borderRadius: '11px',
                                                                fontWeight: '600',
                                                                fontSize: '12.5px'
                                                            }}>
                                                                🔒 Đã hết hạn hủy/đổi
                                                            </span>
                                                        )
                                                    )}

                                                    {/* Nút Thanh Toán Ngay / Chuyển khoản VietQR */}
                                                    {showPayNowBtn && (
                                                        <button
                                                            className="mb-action-btn"
                                                            onClick={() => setSepayModalData({ bookingId: booking.booking_id, type: 'tour' })}
                                                            style={{
                                                                padding: '9px 18px',
                                                                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                                                color: '#ffffff',
                                                                border: 'none',
                                                                borderRadius: '11px',
                                                                cursor: 'pointer',
                                                                fontWeight: '800',
                                                                fontSize: '13.5px',
                                                                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.28)',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '6px'
                                                            }}
                                                        >
                                                            <span>
                                                                {isTransfer 
                                                                    ? `💳 Thanh Toán Ngay (${formatCountdown(remainingPaySec)})`
                                                                    : '💳 Chuyển Khoản Ngay (VietQR)'}
                                                            </span>
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                    </div>
                )}
            </div>

            {/* MODAL 1: XEM CHI TIẾT ĐƠN HÀNG TOÀN DIỆN */}
            {detailBooking && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.7)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '20px' }}>
                    <div style={{ backgroundColor: '#ffffff', borderRadius: '28px', maxWidth: '800px', width: '100%', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', position: 'relative' }}>
                        
                        {/* Detail Header Banner */}
                        <div style={{ position: 'relative', height: '180px', backgroundImage: `linear-gradient(to bottom, rgba(15,23,42,0.3), rgba(15,23,42,0.9)), url(${getImageUrl(detailBooking.image_url)})`, backgroundSize: 'cover', backgroundPosition: 'center', padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', color: '#fff', borderTopLeftRadius: '28px', borderTopRightRadius: '28px' }}>
                            <button 
                                onClick={() => setDetailBooking(null)}
                                style={{ position: 'absolute', top: '16px', right: '16px', border: 'none', background: 'rgba(255,255,255,0.25)', color: '#fff', width: '36px', height: '36px', borderRadius: '50%', fontSize: '18px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                            >
                                ✕
                            </button>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                                <div style={{ fontSize: '13px', fontWeight: '700', color: detailBooking.isService ? '#fde68a' : '#38bdf8', textTransform: 'uppercase' }}>
                                    MÃ ĐƠN HÀNG: #{detailBooking.isService ? 'SRV' : 'BKG'}-{detailBooking.booking_id.toString().padStart(4, '0')}
                                </div>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    {renderStatusBadge(detailBooking.isService ? detailBooking.status : detailBooking.booking_status, detailBooking.isService ? null : detailBooking)}
                                    {renderPaymentBadge(detailBooking.payment_status)}
                                </div>
                            </div>
                            <h3 style={{ margin: '6px 0 0 0', fontSize: '24px', fontWeight: '800' }}>
                                {detailBooking.isService ? detailBooking.service_name : detailBooking.tour_name}
                            </h3>
                        </div>

                        {/* Detail Modal Body */}
                        <div style={{ padding: '32px' }}>
                            
                            {/* Status Bar Timeline */}
                            <div style={{ background: '#ffffff', borderRadius: '16px', marginBottom: '24px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
                                {renderTimeline(detailBooking.isService ? detailBooking.status : detailBooking.booking_status, detailBooking.payment_status, detailBooking.isService ? null : detailBooking)}
                            </div>

                            {/* 2-Column Info Sections */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px', marginBottom: '24px' }}>
                                
                                {/* Column 1: Chuyến đi / Dịch vụ */}
                                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '20px', padding: '20px' }}>
                                    <h4 style={{ margin: '0 0 16px 0', fontSize: '16px', color: '#0f172a', fontWeight: '800', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
                                        {detailBooking.isService ? '🛎️ Thông Tin Dịch Vụ' : '🗺️ Thông Tin Lịch Trình'}
                                    </h4>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '14px' }}>
                                        {(() => {
                                            if (detailBooking.isService) {
                                                return (
                                                    <>
                                                        <div>
                                                            <span style={{ color: '#64748b', display: 'block', fontSize: '12px', textTransform: 'uppercase' }}>Loại dịch vụ</span>
                                                            <strong style={{ color: '#0f172a' }}>{detailBooking.service_type}</strong>
                                                        </div>
                                                        <div>
                                                            <span style={{ color: '#64748b', display: 'block', fontSize: '12px', textTransform: 'uppercase' }}>Ngày sử dụng</span>
                                                            <strong style={{ color: '#0284c7' }}>{formatDate(detailBooking.usage_date)}</strong>
                                                        </div>
                                                        <div>
                                                            <span style={{ color: '#64748b', display: 'block', fontSize: '12px', textTransform: 'uppercase' }}>Số lượng yêu cầu</span>
                                                            <strong style={{ color: '#0f172a' }}>{detailBooking.quantity} {detailBooking.unit}</strong>
                                                        </div>
                                                    </>
                                                );
                                            }

                                            let departureLocation = null;
                                            let departureTime = null;
                                            try {
                                                if (detailBooking.design_data) {
                                                    const d = typeof detailBooking.design_data === 'string' ? JSON.parse(detailBooking.design_data) : detailBooking.design_data;
                                                    if (d.departureCity) departureLocation = d.departureCity;
                                                    if (d.startTime) departureTime = d.startTime;
                                                } else if (detailBooking.requirements) {
                                                    const r = typeof detailBooking.requirements === 'string' ? JSON.parse(detailBooking.requirements) : detailBooking.requirements;
                                                    if (r.departureCity) departureLocation = r.departureCity;
                                                    if (r.startTime) departureTime = r.startTime;
                                                }
                                            } catch(e) {}
                                            
                                            // Fallbacks if backend doesn't have it, hardcode as requested
                                            if (!departureLocation) departureLocation = 'Hồ Chí Minh';
                                            if (!departureTime) departureTime = '06:00 AM';

                                            return (
                                                <>
                                                    <div>
                                                        <span style={{ color: '#64748b', display: 'block', fontSize: '12px', textTransform: 'uppercase' }}>Địa điểm xuất phát</span>
                                                        <strong style={{ color: '#1e293b' }}>{departureLocation}</strong>
                                                    </div>
                                                    <div>
                                                        <span style={{ color: '#64748b', display: 'block', fontSize: '12px', textTransform: 'uppercase' }}>Giờ khởi hành</span>
                                                        <strong style={{ color: '#1e293b' }}>{departureTime}</strong>
                                                    </div>
                                                    <div>
                                                        <span style={{ color: '#64748b', display: 'block', fontSize: '12px', textTransform: 'uppercase' }}>Điểm đến</span>
                                                        <strong style={{ color: '#1e293b' }}>{detailBooking.destination || 'Việt Nam'}</strong>
                                                    </div>
                                                    <div>
                                                        <span style={{ color: '#64748b', display: 'block', fontSize: '12px', textTransform: 'uppercase' }}>Ngày khởi hành</span>
                                                        <strong style={{ color: '#0284c7' }}>{formatDate(detailBooking.departure_date)}</strong>
                                                    </div>
                                                    <div>
                                                        <span style={{ color: '#64748b', display: 'block', fontSize: '12px', textTransform: 'uppercase' }}>Ngày kết thúc dự kiến</span>
                                                        <strong style={{ color: '#1e293b' }}>{formatDate(detailBooking.return_date)}</strong>
                                                    </div>
                                                    <div>
                                                        <span style={{ color: '#64748b', display: 'block', fontSize: '12px', textTransform: 'uppercase' }}>Số hành khách</span>
                                                        <strong style={{ color: '#1e293b' }}>{renderPaxSummary(detailBooking)}</strong>
                                                    </div>
                                                    
                                                    {detailBooking.departure_id && (
                                                        <div style={{ marginTop: '16px' }}>
                                                            <button 
                                                                onClick={(e) => {
                                                                    e.preventDefault();
                                                                    setItineraryModalBooking(detailBooking);
                                                                }}
                                                                style={{ display: 'inline-block', width: '100%', padding: '10px 0', textAlign: 'center', background: '#f8fafc', color: '#0284c7', borderRadius: '8px', fontWeight: '700', border: '1px solid #cbd5e1', cursor: 'pointer' }} 
                                                            >
                                                                <i className="fas fa-external-link-alt" style={{ marginRight: '6px' }}></i> Xem chi tiết lịch trình
                                                            </button>
                                                        </div>
                                                    )}
                                                </>
                                            );
                                        })()}
                                    </div>
                                </div>

                                {/* Column 2: Thanh toán & Khách hàng */}
                                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '20px', padding: '20px' }}>
                                    <h4 style={{ margin: '0 0 16px 0', fontSize: '16px', color: '#0f172a', fontWeight: '800', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
                                        💳 Chi Tiết Bảng Tính Tiền
                                    </h4>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '14px' }}>
                                        {(() => {
                                            if (detailBooking.isService) {
                                                return (
                                                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px', width: '100%' }}>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                                                            <span style={{ color: '#64748b' }}>Đơn giá ({detailBooking.unit}):</span>
                                                            <strong style={{ color: '#0f172a' }}>{formatCurrency(detailBooking.total_amount / (detailBooking.quantity || 1))}</strong>
                                                        </div>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                                                            <span style={{ color: '#64748b' }}>Số lượng:</span>
                                                            <strong style={{ color: '#0f172a' }}>x {detailBooking.quantity}</strong>
                                                        </div>
                                                        <div style={{ borderTop: '1px dashed #cbd5e1', margin: '16px 0' }}></div>
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                            <div style={{ textTransform: 'uppercase', fontWeight: '800', color: '#0f172a' }}>TỔNG THANH TOÁN</div>
                                                            <div style={{ fontSize: '18px', fontWeight: '800', color: '#10b981' }}>{formatCurrency(detailBooking.total_amount)}</div>
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            let adults = 1, children = 0, toddlers = 0, infants = 0;
                                            let p = null;
                                            if (detailBooking.breakdown) {
                                                p = typeof detailBooking.breakdown === 'string' ? JSON.parse(detailBooking.breakdown) : detailBooking.breakdown;
                                            } else if (detailBooking.requirements) {
                                                const reqs = typeof detailBooking.requirements === 'string' ? JSON.parse(detailBooking.requirements) : detailBooking.requirements;
                                                if (reqs.participantBreakdown) p = reqs.participantBreakdown;
                                            }
                                            if (p) {
                                                adults = p.adults || 0; children = p.children || 0; toddlers = p.toddlers || 0; infants = p.infants || 0;
                                            } else { adults = detailBooking.num_people || 1; }

                                            let adultPrice = 0, childPrice = 0, toddlerPrice = 0, infantPrice = 0;
                                            const basePr = Number(detailBooking.base_price) || 0;
                                            let itConfig = {};
                                            try {
                                                if (detailBooking.design_data) {
                                                    const parsed = typeof detailBooking.design_data === 'string' ? JSON.parse(detailBooking.design_data) : detailBooking.design_data;
                                                    if (parsed.costConfig) itConfig = parsed.costConfig;
                                                }
                                            } catch(e) {}
                                            
                                            const sC = itConfig.ageMultiplier?.child || { percent: 75, fixed_surcharge: 0 };
                                            const sT = itConfig.ageMultiplier?.toddler || { percent: 50, fixed_surcharge: 0 };
                                            const sI = itConfig.ageMultiplier?.infant || { percent: 0, fixed_surcharge: 0 };
                                            const singleSupp = Number(itConfig.variable?.singleSupplement || 0);
                                            const parsedPaxForRooms = parseBookingPassengers(detailBooking);
                                            const singleRoomCount = Number(
                                                detailBooking.single_room_count ??
                                                p?.singleRoomsCount ??
                                                parsedPaxForRooms.filter(px => px.singleRoom).length ??
                                                0
                                            );

                                            adultPrice = basePr;
                                            childPrice = (basePr * (sC.percent !== undefined ? sC.percent : 75) / 100) + Number(sC.fixed_surcharge || 0);
                                            toddlerPrice = (basePr * (sT.percent !== undefined ? sT.percent : 50) / 100) + Number(sT.fixed_surcharge || 0);
                                            infantPrice = (basePr * (sI.percent !== undefined ? sI.percent : 0) / 100) + Number(sI.fixed_surcharge || 0);

                                            const totalCalc = (adults * adultPrice) + (children * childPrice) + (toddlers * toddlerPrice) + (infants * infantPrice) + (singleRoomCount * singleSupp);
                                            let discount = detailBooking.discount_amount || 0;
                                            
                                            if (!detailBooking.discount_amount && totalCalc > detailBooking.total_amount) {
                                                discount = totalCalc - detailBooking.total_amount;
                                            }

                                            return (
                                                <div style={{ width: '100%' }}>
                                                    {adults > 0 && (
                                                        <div style={{ marginBottom: '16px' }}>
                                                            <div style={{ marginBottom: '4px', fontWeight: '700', color: '#0f172a' }}>Người lớn</div>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                                                                <span>{adults} × {formatCurrency(adultPrice)}</span>
                                                                <strong style={{ color: '#0f172a' }}>{formatCurrency(adults * adultPrice)}</strong>
                                                            </div>
                                                        </div>
                                                    )}
                                                    {children > 0 && (
                                                        <div style={{ marginBottom: '16px' }}>
                                                            <div style={{ marginBottom: '4px', fontWeight: '700', color: '#0f172a' }}>Trẻ em</div>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                                                                <span>{children} × {formatCurrency(childPrice)}</span>
                                                                <strong style={{ color: '#0f172a' }}>{formatCurrency(children * childPrice)}</strong>
                                                            </div>
                                                        </div>
                                                    )}
                                                    {toddlers > 0 && (
                                                        <div style={{ marginBottom: '16px' }}>
                                                            <div style={{ marginBottom: '4px', fontWeight: '700', color: '#0f172a' }}>Trẻ nhỏ</div>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                                                                <span>{toddlers} × {formatCurrency(toddlerPrice)}</span>
                                                                <strong style={{ color: '#0f172a' }}>{formatCurrency(toddlers * toddlerPrice)}</strong>
                                                            </div>
                                                        </div>
                                                    )}
                                                    {infants > 0 && (
                                                        <div style={{ marginBottom: '16px' }}>
                                                            <div style={{ marginBottom: '4px', fontWeight: '700', color: '#0f172a' }}>Em bé</div>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                                                                <span>{infants} × {formatCurrency(infantPrice)}</span>
                                                                <strong style={{ color: '#0f172a' }}>{formatCurrency(infants * infantPrice)}</strong>
                                                            </div>
                                                        </div>
                                                    )}
                                                    {singleRoomCount > 0 && (
                                                        <div style={{ marginBottom: '16px' }}>
                                                            <div style={{ marginBottom: '4px', fontWeight: '700', color: '#0f172a' }}>Phụ thu phòng đơn</div>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                                                                <span>{singleRoomCount} × {formatCurrency(singleSupp)}</span>
                                                                <strong style={{ color: '#0f172a' }}>{formatCurrency(singleRoomCount * singleSupp)}</strong>
                                                            </div>
                                                        </div>
                                                    )}
                                                    
                                                    <div style={{ borderTop: '1px dashed #cbd5e1', margin: '20px 0 16px 0' }}></div>
                                                    
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px', fontWeight: '600' }}>
                                                        <span style={{ color: '#0f172a' }}>Tiền tour</span>
                                                        <span style={{ color: '#0f172a' }}>{formatCurrency(totalCalc)}</span>
                                                    </div>
                                                    
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px', fontWeight: '600' }}>
                                                        <span style={{ color: '#0f172a' }}>Bảo hiểm</span>
                                                        <span style={{ color: '#0f172a' }}>Đã bao gồm</span>
                                                    </div>
                                                    
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px', fontWeight: '600' }}>
                                                        <span style={{ color: '#0f172a' }}>Khuyến mãi</span>
                                                        <span style={{ color: '#0f172a' }}>{discount > 0 ? `-${formatCurrency(discount)}` : '0 ₫'}</span>
                                                    </div>
                                                    
                                                    <div style={{ borderTop: '1px dashed #cbd5e1', margin: '16px 0' }}></div>
                                                    
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                        <div style={{ textTransform: 'uppercase', fontWeight: '800', color: '#0f172a' }}>TỔNG THANH TOÁN</div>
                                                        <div style={{ fontSize: '18px', fontWeight: '800', color: '#10b981' }}>{formatCurrency(detailBooking.total_amount)}</div>
                                                    </div>
                                                </div>
                                            );
                                        })()}
                                        
                                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 16px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', marginTop: '16px' }}>
                                            <span style={{ color: '#64748b' }}>Phương thức thanh toán:</span>
                                            <strong style={{ color: '#0f172a' }}>
                                                {(() => {
                                                    const m = String(detailBooking.payment_method || '').toLowerCase();
                                                    if (m === 'bank_transfer' || m === 'vnpay_qr' || m === 'sepay') return 'Chuyển khoản ngân hàng (VietQR / SePay)';
                                                    if (m === 'momo') return 'Ví MoMo';
                                                    if (m === 'cash' || m === 'tiền mặt') return 'Tiền mặt tại văn phòng';
                                                    if (m === 'vnpay') return 'VNPay';
                                                    return detailBooking.payment_method || (detailBooking.payment_status === 'Paid' ? 'Đã thanh toán' : 'Chuyển khoản ngân hàng');
                                                })()}
                                            </strong>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Thông Tin Liên Lạc & Danh Sách Hành Khách Đi Đoàn (Nhất quán với BookingForm) */}
                            {(() => {
                                const contact = getBookingContactInfo(detailBooking);
                                const paxList = parseBookingPassengers(detailBooking);

                                return (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                                        {/* 1. Thông tin liên lạc (Người đặt tour) */}
                                        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '20px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
                                            <h4 style={{ margin: 0, fontSize: '18px', color: '#1e293b', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1px solid #f1f5f9', paddingBottom: '14px' }}>
                                                <span style={{ fontSize: '20px', color: '#2563eb' }}>📞</span> Thông Tin Liên Lạc (Người Đặt Tour)
                                            </h4>
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '18px' }}>
                                                <div>
                                                    <div style={{ fontSize: '12px', color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>HỌ VÀ TÊN</div>
                                                    <div style={{ fontSize: '15px', color: '#0f172a', fontWeight: '700' }}>{contact.fullName}</div>
                                                </div>
                                                <div>
                                                    <div style={{ fontSize: '12px', color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>SỐ ĐIỆN THOẠI</div>
                                                    <div style={{ fontSize: '15px', color: '#0f172a', fontWeight: '700' }}>{contact.phone}</div>
                                                </div>
                                                <div>
                                                    <div style={{ fontSize: '12px', color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>EMAIL LIÊN HỆ</div>
                                                    <div style={{ fontSize: '15px', color: '#0f172a', fontWeight: '700', wordBreak: 'break-word' }}>{contact.email}</div>
                                                </div>
                                                <div>
                                                    <div style={{ fontSize: '12px', color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>ĐỊA CHỈ</div>
                                                    <div style={{ fontSize: '15px', color: '#0f172a', fontWeight: '600' }}>{contact.address || 'Chưa cập nhật'}</div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* 2. Danh sách thông tin từng hành khách */}
                                        {!detailBooking.isService && (
                                            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '20px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                                                    <h4 style={{ margin: 0, fontSize: '18px', color: '#1e293b', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                        <span style={{ fontSize: '20px', color: '#312e81' }}>👤</span> Thông Tin Hành Khách ({paxList.length || detailBooking.num_people || 1} khách)
                                                    </h4>
                                                    <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#2563eb', background: '#eff6ff', padding: '4px 12px', borderRadius: '12px' }}>
                                                        {renderPaxSummary(detailBooking)}
                                                    </span>
                                                </div>

                                                {paxList.length > 0 ? (
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                                        {paxList.map((px) => (
                                                            <div
                                                                key={px.index}
                                                                style={{
                                                                    background: '#f8fafc',
                                                                    border: '1px solid #e2e8f0',
                                                                    borderRadius: '14px',
                                                                    padding: '14px 18px',
                                                                    display: 'grid',
                                                                    gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
                                                                    gap: '12px',
                                                                    alignItems: 'center'
                                                                }}
                                                            >
                                                                <div>
                                                                    <div style={{ fontSize: '11.5px', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>
                                                                        HÀNH KHÁCH #{px.index} • {px.typeLabel}
                                                                    </div>
                                                                    <div style={{ fontSize: '15px', color: '#0f172a', fontWeight: '700' }}>{px.full_name}</div>
                                                                </div>
                                                                <div>
                                                                    <div style={{ fontSize: '11.5px', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>NGÀY SINH</div>
                                                                    <div style={{ fontSize: '14px', color: '#0f172a', fontWeight: '600' }}>{px.birthDateLabel}</div>
                                                                </div>
                                                                <div>
                                                                    <div style={{ fontSize: '11.5px', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>GIỚI TÍNH</div>
                                                                    <div style={{ fontSize: '14px', color: '#0f172a', fontWeight: '600' }}>{px.genderLabel}</div>
                                                                </div>
                                                                <div>
                                                                    <div style={{ fontSize: '11.5px', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>SỐ ĐIỆN THOẠI</div>
                                                                    <div style={{ fontSize: '14px', color: '#0f172a', fontWeight: '600' }}>{px.phone || '—'}</div>
                                                                </div>
                                                                <div>
                                                                    <div style={{ fontSize: '11.5px', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>LOẠI PHÒNG</div>
                                                                    <div style={{ fontSize: '13px', fontWeight: '700', color: px.singleRoom ? '#0284c7' : '#475569' }}>
                                                                        {px.singleRoom ? '🏨 Phòng đơn riêng' : 'Phòng tiêu chuẩn'}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <div style={{ fontSize: '14px', color: '#64748b' }}>
                                                        Hành khách đại diện: <strong style={{ color: '#0f172a' }}>{contact.fullName}</strong>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}

                        </div>

                        {/* Detail Modal Footer */}
                        <div style={{ padding: '20px 32px', background: '#f8fafc', borderBottomLeftRadius: '28px', borderBottomRightRadius: '28px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '12px', flexWrap: 'wrap' }}>
                            {!detailBooking.isService && (() => {
                                const detailRemSec = getRemainingPaymentSeconds(detailBooking, fetchedAtMs, nowMs);
                                const detailCanChange = canCancelOrRescheduleBooking(detailBooking, detailRemSec);
                                const detailIsTransfer = isBankTransferBooking(detailBooking);
                                const detailShowPayNow =
                                    detailBooking.payment_status === 'Unpaid' &&
                                    detailBooking.booking_status !== 'Cancelled' &&
                                    !isBookingCompleted(detailBooking) &&
                                    (detailIsTransfer ? detailRemSec > 0 : true);

                                return (
                                    <>
                                        {detailCanChange && detailBooking.change_request_status !== 'Pending' && (
                                            <button
                                                onClick={() => {
                                                    const bk = detailBooking;
                                                    setDetailBooking(null);
                                                    setSelectedBooking(bk);
                                                    setRequestType('Cancel');
                                                    setReason('');
                                                    setAgreePolicy(false);
                                                    setRefundBankInfo({ bankName: '', accountNumber: '', accountHolder: '' });
                                                }}
                                                style={{ padding: '10px 20px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '12px', cursor: 'pointer', fontWeight: '700', fontSize: '14px' }}
                                            >
                                                🔄 Hủy / Đổi Lịch
                                            </button>
                                        )}
                                        {detailShowPayNow && (
                                            <button
                                                onClick={() => {
                                                    const bId = detailBooking.booking_id;
                                                    setDetailBooking(null);
                                                    setSepayModalData({ bookingId: bId, type: 'tour' });
                                                }}
                                                style={{ padding: '10px 22px', background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: '800', fontSize: '14px', cursor: 'pointer', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.28)' }}
                                            >
                                                {detailIsTransfer
                                                    ? `💳 Thanh Toán Ngay (${formatCountdown(detailRemSec)})`
                                                    : '💳 Chuyển Khoản Ngay (VietQR)'}
                                            </button>
                                        )}
                                    </>
                                );
                            })()}
                            {!detailBooking.isService && isBookingCompleted(detailBooking) && detailBooking.booking_status !== 'Cancelled' && (
                                <button
                                    onClick={() => {
                                        setReviewModalData({ tour: detailBooking, booking: detailBooking });
                                    }}
                                    style={{
                                        padding: '10px 20px',
                                        background: detailBooking.reviewed_id
                                            ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)'
                                            : 'linear-gradient(135deg, #ff8c00 0%, #ea580c 100%)',
                                        color: '#fff',
                                        border: 'none',
                                        borderRadius: '12px',
                                        fontWeight: '700',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '8px',
                                        boxShadow: '0 4px 12px rgba(234, 88, 12, 0.25)'
                                    }}
                                >
                                    <Star size={16} fill="#ffffff" color="#ffffff" />
                                    {detailBooking.reviewed_id ? 'Cập nhật đánh giá' : 'Đánh giá chuyến đi'}
                                </button>
                            )}
                            {!detailBooking.isService && detailBooking.payment_status === 'Paid' && (
                                <>
                                    <button onClick={() => setTicketBooking(detailBooking)} style={{ padding: '10px 24px', background: detailBooking.booking_status === 'Cancelled' ? '#ef4444' : '#0f172a', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <i className="fas fa-print"></i> {detailBooking.booking_status === 'Cancelled' ? 'Xem Vé (Đã Hủy)' : 'In Vé Điện Tử'}
                                    </button>
                                    <button
                                        onClick={() => handleResendEmail(detailBooking.booking_id)}
                                        disabled={resendingEmailId === detailBooking.booking_id}
                                        style={{ padding: '10px 20px', background: '#0284c7', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        {resendingEmailId === detailBooking.booking_id ? '⏳ Đang gửi mail...' : '📧 Gửi lại vé về Email'}
                                    </button>
                                </>
                            )}
                            <button onClick={() => setDetailBooking(null)} style={{ padding: '10px 24px', background: '#ffffff', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '12px', fontWeight: '700', cursor: 'pointer' }}>
                                Đóng cửa sổ
                            </button>
                        </div>

                    </div>
                </div>
            )}

            {/* MODAL 3: XEM CHI TIẾT LỊCH TRÌNH */}
            {itineraryModalBooking && (
                <div className="printable-modal-wrapper" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999 }}>
                    <div className="printable-modal-content" style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '800px', maxWidth: '90%', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
                        <div className="no-print" style={{ padding: '24px 32px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ fontSize: '20px', fontWeight: '800', color: '#0f172a', margin: 0 }}>🗺️ Lịch trình</h3>
                            <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                                <button onClick={() => window.print()} style={{ padding: '8px 16px', background: '#f8fafc', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '8px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', transition: 'all 0.2s' }}>
                                    <i className="fas fa-print"></i> In
                                </button>
                                <button onClick={() => {
                                    const element = document.querySelector('.itinerary-print-area');
                                    if (!element) return;
                                    const opt = {
                                        margin: [10, 10, 10, 10],
                                        filename: `Lich-Trinh-${(itineraryModalBooking?.tour_name || 'Tour').replace(/[^a-zA-Z0-9_À-ỹ]/g, '-')}.pdf`,
                                        image: { type: 'jpeg', quality: 0.98 },
                                        html2canvas: { scale: 2, useCORS: true },
                                        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
                                        pagebreak: { mode: 'css', avoid: '.print-modal-day' }
                                    };
                                    html2pdf().set(opt).from(element).save();
                                }} style={{ padding: '8px 16px', background: '#ef4444', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', transition: 'all 0.2s' }}>
                                    <i className="fas fa-file-pdf"></i> Tải PDF
                                </button>
                                <button onClick={() => setItineraryModalBooking(null)} style={{ background: 'transparent', border: 'none', fontSize: '28px', color: '#64748b', cursor: 'pointer', fontWeight: 'bold' }}>&times;</button>
                            </div>
                        </div>
                        <div style={{ padding: '32px', overflowY: 'auto', flex: 1, backgroundColor: '#f8fafc' }}>
                            {(() => {
                                if (loadingRemote || remoteDays === null) return <div style={{ textAlign: 'center', padding: '40px' }}>⏳ Đang tải dữ liệu lịch trình...</div>;
                                const days = remoteDays;
                                if (!days || days.length === 0) return <div style={{ textAlign: 'center', color: '#64748b', padding: '40px 0' }}>Không tìm thấy chi tiết lịch trình.</div>;
                                
                                let depLoc = 'TP.HCM';
                                let depTime = '06:00 AM';
                                try {
                                    if (itineraryModalBooking.design_data) {
                                        const d = typeof itineraryModalBooking.design_data === 'string' ? JSON.parse(itineraryModalBooking.design_data) : itineraryModalBooking.design_data;
                                        if (d.departureCity) depLoc = d.departureCity;
                                        if (d.startTime) depTime = d.startTime;
                                        if (!d.departureCity && d.days && d.days[0]) {
                                            const fDay = d.days[0];
                                            const rTitle = (fDay.route_title || '').toLowerCase();
                                            const fAct = (fDay.activities?.[0]?.name || '').toLowerCase();
                                            if (rTitle.includes('tp.hcm') || rTitle.includes('hồ chí minh') || fAct.includes('tp.hcm') || fAct.includes('hồ chí minh')) {
                                                depLoc = 'TP.HCM';
                                            } else if (rTitle.includes('hà nội') || fAct.includes('hà nội')) {
                                                depLoc = 'Hà Nội';
                                            } else if (rTitle.includes('đà nẵng') || fAct.includes('đà nẵng')) {
                                                depLoc = 'Đà Nẵng';
                                            } else if (fDay.start_destination_id) {
                                                const foundD = (destinations || []).find(x => String(x.destination_id) === String(fDay.start_destination_id));
                                                if (foundD) depLoc = foundD.destination_name;
                                            }
                                        }
                                    } else if (itineraryModalBooking.requirements) {
                                        const r = typeof itineraryModalBooking.requirements === 'string' ? JSON.parse(itineraryModalBooking.requirements) : itineraryModalBooking.requirements;
                                        if (r.departureCity) depLoc = r.departureCity;
                                        if (r.startTime) depTime = r.startTime;
                                    }
                                } catch(e) {}
                                if (depLoc === 'Hồ Chí Minh') depLoc = 'TP.HCM';

                                return (
                                    <div className="itinerary-print-area" style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
                                        {/* Brand Header (Prints beautifully) */}
                                        <div style={{ textAlign: 'center', paddingBottom: '16px', borderBottom: '2px dashed #e2e8f0' }}>
                                            <h1 style={{ margin: '0', fontSize: '32px', fontWeight: '900', color: '#3b82f6', letterSpacing: '-1px' }}>Travel<span style={{ color: '#0f172a' }}>VN</span></h1>
                                            <p style={{ margin: '8px 0 0 0', color: '#64748b', fontSize: '14px', textTransform: 'uppercase', letterSpacing: '2px', fontWeight: '700' }}>Hành Trình Chi Tiết</p>
                                            <h2 style={{ margin: '16px 0 0 0', fontSize: '24px', fontWeight: '800', color: '#1e293b' }}>{itineraryModalBooking.tour_name}</h2>
                                        </div>
                                        {/* Overview Card */}
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', background: '#fff', padding: '24px', borderRadius: '24px', border: '1px solid #f1f5f9', boxShadow: '0 10px 30px rgba(0,0,0,0.03)' }}>
                                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                                                <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: '#eff6ff', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                                                    <i className="far fa-calendar-alt"></i>
                                                </div>
                                                <div>
                                                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', marginBottom: '2px' }}>Khởi hành</div>
                                                    <div style={{ fontSize: '15px', color: '#0f172a', fontWeight: '700', lineHeight: 1.4 }}>{depTime} <br/> <span style={{ color: '#3b82f6' }}>{formatDate(itineraryModalBooking.departure_date)}</span></div>
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                                                <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: '#fef2f2', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                                                    <i className="fas fa-map-marker-alt"></i>
                                                </div>
                                                <div>
                                                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', marginBottom: '2px' }}>Xuất phát</div>
                                                    <div style={{ fontSize: '15px', color: '#0f172a', fontWeight: '700', lineHeight: 1.4 }}>{depLoc}</div>
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                                                <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: '#f0fdf4', color: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                                                    <i className="far fa-clock"></i>
                                                </div>
                                                <div>
                                                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', marginBottom: '2px' }}>Thời lượng</div>
                                                    <div style={{ fontSize: '15px', color: '#0f172a', fontWeight: '700', lineHeight: 1.4 }}>{itineraryModalBooking.duration_days} ngày</div>
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                                                <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: '#fdf4ff', color: '#d946ef', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                                                    <i className="fas fa-route"></i>
                                                </div>
                                                <div>
                                                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', marginBottom: '2px' }}>Điểm đến</div>
                                                    <div style={{ fontSize: '15px', color: '#0f172a', fontWeight: '700', lineHeight: 1.4 }}>{itineraryModalBooking.destination || 'Nhiều điểm'}</div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Itinerary Cards (No vertical connecting lines for seamless printing) */}
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '32px', marginTop: '16px' }}>
                                            {days.map((day, idx) => {
                                                const cleanTitle = (day.title || `Ngày ${day.day}`).replace(new RegExp(`^Ngày ${day.day}:\\s*`), '').replace(new RegExp(`^Ngày ${day.day}\\s*`), '');
                                                return (
                                                    <div key={idx} className="print-modal-day" style={{ background: '#fff', borderRadius: '24px', border: '1px solid #e2e8f0', boxShadow: '0 10px 30px rgba(0,0,0,0.04)', position: 'relative', overflow: 'hidden' }}>
                                                        
                                                        {/* Header of the Card */}
                                                        <div style={{ background: 'linear-gradient(to right, #eff6ff, #ffffff)', padding: '24px 32px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
                                                            {/* Day Badge */}
                                                            <div style={{ background: '#3b82f6', color: '#fff', padding: '10px 24px', borderRadius: '14px', fontSize: '15px', fontWeight: '800', letterSpacing: '1px', boxShadow: '0 4px 12px rgba(59,130,246,0.3)' }}>
                                                                NGÀY {day.day}
                                                            </div>
                                                            
                                                            {/* Title */}
                                                            <h4 style={{ margin: 0, fontSize: '20px', color: '#0f172a', fontWeight: '800', flex: 1, minWidth: '200px' }}>
                                                                {cleanTitle}
                                                            </h4>

                                                            {/* Watermark */}
                                                            <div style={{ fontSize: '50px', fontWeight: '900', color: '#e2e8f0', lineHeight: 1, userSelect: 'none' }}>
                                                                {String(day.day).padStart(2, '0')}
                                                            </div>
                                                        </div>

                                                        {/* Content of the Card */}
                                                        <div style={{ padding: '32px' }}>
                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                                                                {day.description.split('\n').filter(line => line.trim() !== '').map((line, lIdx) => (
                                                                    <div key={lIdx} style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
                                                                        <div style={{ marginTop: '4px', minWidth: '28px', height: '28px', borderRadius: '50%', background: '#f8fafc', border: '2px solid #cbd5e1', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                                            <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#3b82f6' }}></div>
                                                                        </div>
                                                                        <div style={{ color: '#334155', fontSize: '16px', lineHeight: '1.6', paddingTop: '3px' }}>
                                                                            {line.replace(/^•\s*/, '').replace(/^-\s*/, '')}
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>

                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 4: E-TICKET DOWNLOAD MODAL */}
            {ticketBooking && (
                <div className="printable-modal-wrapper" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.85)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999 }}>
                    <div className="printable-modal-content" style={{ width: '100%', maxWidth: '900px', display: 'flex', flexDirection: 'column', alignItems: 'center', maxHeight: '100vh', overflowY: 'auto', padding: '20px' }}>
                        
                        <div id="ticket-content-to-pdf" style={{ display: 'block', width: '100%' }}>
                            {Array.from({ length: ticketBooking.num_people || 1 }).map((_, idx) => {
                                let depLoc = 'Hồ Chí Minh';
                                let depTime = '06:00 AM';
                                try {
                                    if (ticketBooking.design_data) {
                                        const d = typeof ticketBooking.design_data === 'string' ? JSON.parse(ticketBooking.design_data) : ticketBooking.design_data;
                                        if (d.departureCity) depLoc = d.departureCity;
                                        if (d.startTime) depTime = d.startTime;
                                    } else if (ticketBooking.requirements) {
                                        const r = typeof ticketBooking.requirements === 'string' ? JSON.parse(ticketBooking.requirements) : ticketBooking.requirements;
                                        if (r.departureCity) depLoc = r.departureCity;
                                        if (r.startTime) depTime = r.startTime;
                                    }
                                } catch(e) {}

                                const isCancelled = ticketBooking.booking_status === 'Cancelled';

                                return (
                                    <React.Fragment key={idx}>
                                        {idx > 0 && idx % 2 === 0 && <div className="html2pdf__page-break" style={{ pageBreakBefore: 'always', height: '0', margin: '0' }}></div>}
                                        <div className="print-modal" style={{ display: 'flex', background: '#fff', borderRadius: '20px', overflow: 'hidden', width: '100%', maxWidth: '800px', margin: '0 auto 32px auto', border: isCancelled ? '2px solid #f87171' : '2px solid #cbd5e1', boxShadow: '0 15px 35px rgba(0,0,0,0.1)', position: 'relative' }}>
                                        
                                        {/* CON DẤU THỦY ẤN VÉ ĐÃ HỦY */}
                                        {isCancelled && (
                                            <div style={{
                                                position: 'absolute', top: '50%', left: '40%',
                                                transform: 'translate(-50%, -50%) rotate(-20deg)',
                                                border: '4px solid #ef4444', color: '#b91c1c',
                                                padding: '12px 30px', borderRadius: '14px',
                                                fontSize: '28px', fontWeight: '900', letterSpacing: '3px',
                                                textTransform: 'uppercase', opacity: 0.9, pointerEvents: 'none',
                                                background: 'rgba(254, 242, 242, 0.95)', zIndex: 10,
                                                boxShadow: '0 8px 25px rgba(239, 68, 68, 0.25)'
                                            }}>
                                                🚫 VÉ ĐÃ HỦY / VOID
                                            </div>
                                        )}

                                        {/* Left Side */}
                                        <div style={{ width: '560px', padding: '32px 36px', display: 'flex', flexDirection: 'column', background: isCancelled ? '#fafafa' : '#ffffff', opacity: isCancelled ? 0.75 : 1 }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '32px' }}>
                                                <div>
                                                    <div style={{ fontSize: '30px', fontWeight: '900', color: isCancelled ? '#64748b' : '#3b82f6', letterSpacing: '-0.5px', lineHeight: 1 }}>TravelVN</div>
                                                    <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '600', letterSpacing: '1.2px', marginTop: '6px' }}>E-TICKET PASS</div>
                                                </div>
                                                <div style={{ textAlign: 'right' }}>
                                                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', marginBottom: '2px' }}>HẠNG VÉ / CLASS</div>
                                                    <div style={{ fontSize: '18px', color: isCancelled ? '#dc2626' : '#0f172a', fontWeight: '900' }}>
                                                        {isCancelled ? 'VOID (ĐÃ HỦY)' : 'STANDARD'}
                                                    </div>
                                                </div>
                                            </div>

                                            <div style={{ marginBottom: '28px' }}>
                                                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px' }}>HÀNH TRÌNH / JOURNEY</div>
                                                <div style={{ fontSize: '22px', color: '#0f172a', fontWeight: '800' }}>{ticketBooking.tour_name}</div>
                                            </div>

                                            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '20px', marginBottom: '28px' }}>
                                                <div>
                                                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px' }}>KHỞI HÀNH / DEPARTURE</div>
                                                    <div style={{ fontSize: '16px', color: '#3b82f6', fontWeight: '700', whiteSpace: 'nowrap' }}>{depTime} | {formatDate(ticketBooking.departure_date)}</div>
                                                </div>
                                                <div>
                                                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px' }}>XUẤT PHÁT TẠI / FROM</div>
                                                    <div style={{ fontSize: '16px', color: '#0f172a', fontWeight: '700', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{depLoc}</div>
                                                </div>
                                            </div>

                                            <div style={{ borderTop: '1px solid #f1f5f9', margin: '0 0 20px 0' }}></div>

                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                                                <div>
                                                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px' }}>HÀNH KHÁCH / PASSENGER</div>
                                                    <div style={{ fontSize: '19px', color: '#0f172a', fontWeight: '800' }}>{getPassengerName(ticketBooking, idx)}</div>
                                                </div>
                                                <div style={{ textAlign: 'right' }}>
                                                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px' }}>MÃ ĐƠN / ORDER ID</div>
                                                    <div style={{ fontSize: '19px', color: '#0f172a', fontWeight: '800' }}>#{ticketBooking.booking_id}</div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Dotted Divider */}
                                        <div style={{ width: '0', borderLeft: '3px dashed #cbd5e1' }}></div>

                                        {/* Right Side */}
                                        <div style={{ width: '240px', padding: '32px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: isCancelled ? '#fef2f2' : '#f8fafc', boxSizing: 'border-box' }}>
                                            <div style={{ background: '#fff', padding: '10px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', marginBottom: '16px', position: 'relative' }}>
                                                {isCancelled ? (
                                                    <div style={{
                                                        width: '130px', height: '130px', display: 'flex', flexDirection: 'column',
                                                        alignItems: 'center', justifyContent: 'center', background: '#fee2e2',
                                                        borderRadius: '8px', border: '2px dashed #f87171', padding: '10px', boxSizing: 'border-box'
                                                    }}>
                                                        <div style={{ fontSize: '32px', marginBottom: '4px' }}>🚫</div>
                                                        <div style={{ fontSize: '11px', color: '#b91c1c', fontWeight: '900', textAlign: 'center', lineHeight: 1.2 }}>
                                                            QR VÔ HIỆU HÓA
                                                        </div>
                                                        <div style={{ fontSize: '10px', color: '#ef4444', textAlign: 'center', marginTop: '4px', fontWeight: '600' }}>
                                                            Vé đã bị hủy
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <img src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=BKG-${ticketBooking.booking_id}-PAX-${idx}`} alt="QR Code" style={{ width: '130px', height: '130px', display: 'block' }} />
                                                )}
                                            </div>
                                            <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px' }}>MÃ ĐẶT CHỖ / PNR</div>
                                            <div style={{ fontSize: '28px', color: isCancelled ? '#94a3b8' : '#0f172a', textDecoration: isCancelled ? 'line-through' : 'none', fontWeight: '900', marginBottom: '16px' }}>#{ticketBooking.booking_id}-{idx + 1}</div>
                                            {isCancelled ? (
                                                <div style={{ padding: '6px 14px', background: '#fee2e2', color: '#b91c1c', borderRadius: '24px', fontSize: '11.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.5px', border: '1px solid #fca5a5' }}>
                                                    🚫 VÉ ĐÃ HỦY
                                                </div>
                                            ) : (
                                                <div style={{ padding: '6px 16px', background: '#dcfce7', color: '#166534', borderRadius: '24px', fontSize: '12px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                                    ĐÃ THANH TOÁN
                                                </div>
                                            )}
                                        </div>
                                    </div></React.Fragment>);})}
                        </div>

                        {/* Buttons Footer */}
                        <div className="no-print" style={{ display: 'flex', justifyContent: 'center', gap: '16px', marginTop: '32px' }}>
                            <button onClick={() => setTicketBooking(null)} style={{ padding: '12px 28px', background: '#ffffff', color: '#334155', border: 'none', borderRadius: '12px', fontWeight: '700', cursor: 'pointer', fontSize: '15px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}>
                                Đóng cửa sổ
                            </button>
                            <button onClick={() => window.print()} style={{ padding: '12px 28px', background: '#3b82f6', color: '#ffffff', border: 'none', borderRadius: '12px', fontWeight: '700', cursor: 'pointer', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 6px -1px rgba(59,130,246,0.3)' }}>
                                <i className="fas fa-print"></i> In vé
                            </button>
                            <button onClick={handleDownloadPDF} style={{ padding: '12px 28px', background: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontWeight: '700', cursor: 'pointer', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 6px -1px rgba(15,23,42,0.3)' }}>
                                <i className="fas fa-download"></i> Tải PDF
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 2: YÊU CẦU HỦY / ĐỔI LỊCH & BẢNG TÍNH TIỀN CẢNH BÁO */}
            {selectedBooking && (() => {
                const policy = calculatePolicyDetails(selectedBooking, requestType);
                return (
                    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' }}>
                        <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', padding: '32px', width: '640px', maxWidth: '100%', maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', position: 'relative' }}>
                            
                            {/* Close Button */}
                            <button
                                onClick={() => { setSelectedBooking(null); setAgreePolicy(false); }}
                                style={{ position: 'absolute', top: '20px', right: '20px', border: 'none', background: '#f1f5f9', color: '#64748b', width: '36px', height: '36px', borderRadius: '50%', fontSize: '16px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                            >
                                ✕
                            </button>

                            {/* Header */}
                            <div style={{ marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '16px' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', background: '#eff6ff', color: '#1d4ed8', borderRadius: '8px', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                                    🛡️ CHÍNH SÁCH BẢO VỆ KHÁCH HÀNG & MINH BẠCH TÀI CHÍNH
                                </div>
                                <h3 style={{ fontSize: '22px', fontWeight: '800', color: '#0f172a', margin: '4px 0 0 0' }}>
                                    {requestType === 'Cancel' ? '❌ Yêu Cầu Hủy Tour & Hoàn Tiền' : '🔄 Yêu Cầu Thay Đổi Lịch Khởi Hành'}
                                </h3>
                                <p style={{ margin: '6px 0 0 0', fontSize: '14px', color: '#64748b' }}>
                                    Đơn hàng <strong>#BKG-{selectedBooking.booking_id.toString().padStart(4, '0')}</strong> • {selectedBooking.tour_name}
                                </p>
                            </div>

                            {/* Tab chuyển Loại Yêu Cầu */}
                            {(() => {
                                const hasRescheduled = Number(selectedBooking.reschedule_count || 0) >= 1;
                                return (
                                    <>
                                        <div style={{ display: 'flex', gap: '12px', marginBottom: '14px' }}>
                                            <button
                                                type="button"
                                                onClick={() => { setRequestType('Cancel'); setAgreePolicy(false); }}
                                                style={{
                                                    flex: 1, padding: '12px', border: `2px solid ${requestType === 'Cancel' ? '#ef4444' : '#e2e8f0'}`,
                                                    borderRadius: '14px', cursor: 'pointer', textAlign: 'center', fontWeight: '800', fontSize: '14px',
                                                    color: requestType === 'Cancel' ? '#dc2626' : '#64748b',
                                                    backgroundColor: requestType === 'Cancel' ? '#fef2f2' : '#ffffff',
                                                    transition: 'all 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                                                }}
                                            >
                                                <span>❌ Xin Hủy Tour</span>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={hasRescheduled}
                                                onClick={() => {
                                                    if (hasRescheduled) return;
                                                    setRequestType('Reschedule');
                                                    setAgreePolicy(false);
                                                    loadDeparturesForBooking(selectedBooking);
                                                }}
                                                style={{
                                                    flex: 1, padding: '12px',
                                                    border: `2px solid ${hasRescheduled ? '#e2e8f0' : (requestType === 'Reschedule' ? '#2563eb' : '#e2e8f0')}`,
                                                    borderRadius: '14px',
                                                    cursor: hasRescheduled ? 'not-allowed' : 'pointer',
                                                    textAlign: 'center', fontWeight: '800', fontSize: '14px',
                                                    color: hasRescheduled ? '#94a3b8' : (requestType === 'Reschedule' ? '#2563eb' : '#64748b'),
                                                    backgroundColor: hasRescheduled ? '#f8fafc' : (requestType === 'Reschedule' ? '#eff6ff' : '#ffffff'),
                                                    opacity: hasRescheduled ? 0.6 : 1,
                                                    transition: 'all 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                                    flexDirection: 'column'
                                                }}
                                                title={hasRescheduled ? 'Đơn hàng này đã đổi lịch 1 lần. Theo quy định công ty, mỗi đơn chỉ được đổi lịch tối đa 1 lần duy nhất.' : ''}
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                    <span>🔄 Xin Đổi Ngày Đi</span>
                                                </div>
                                                {hasRescheduled && (
                                                    <span style={{ fontSize: '11px', color: '#dc2626', fontWeight: '700' }}>
                                                        (Đã dùng 1 lần duy nhất)
                                                    </span>
                                                )}
                                            </button>
                                        </div>

                                        {hasRescheduled && (
                                            <div style={{
                                                backgroundColor: '#fff1f2', border: '1.5px solid #fecdd3', borderRadius: '12px',
                                                padding: '12px 16px', marginBottom: '18px', color: '#be123c', fontSize: '13px',
                                                display: 'flex', alignItems: 'center', gap: '10px', lineHeight: 1.5
                                            }}>
                                                <span style={{ fontSize: '22px' }}>⚠️</span>
                                                <div>
                                                    <strong>Thông báo quy định:</strong> Đơn hàng này đã thực hiện đổi lịch 1 lần trước đó. Theo chính sách công ty, <strong>mỗi đơn tour chỉ được phép đổi lịch 1 lần duy nhất</strong>. Nếu quý khách không thể tham gia, vui lòng chọn <strong>"Xin Hủy Tour"</strong> để được xử lý hoàn tiền theo quy định.
                                                </div>
                                            </div>
                                        )}
                                    </>
                                );
                            })()}

                            {/* FORM TÍNH TIỀN & CẢNH BÁO TÀI CHÍNH TỰ ĐỘNG */}
                            <div style={{
                                backgroundColor: policy.bgColor,
                                border: `1.5px solid ${policy.borderColor}`,
                                borderRadius: '16px',
                                padding: '20px',
                                marginBottom: '20px',
                                boxShadow: '0 4px 12px rgba(0,0,0,0.03)'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
                                    <div>
                                        <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                            THỜI GIAN ĐẾN NGÀY KHỞI HÀNH
                                        </span>
                                        <div style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <span>📅 {formatDate(selectedBooking.departure_date)}</span>
                                            {policy.daysLeft !== null && (
                                                <span style={{
                                                    fontSize: '12.5px', padding: '3px 10px', borderRadius: '20px',
                                                    backgroundColor: policy.daysLeft >= 15 ? '#dcfce7' : (policy.daysLeft >= 7 ? '#fef3c7' : '#fee2e2'),
                                                    color: policy.daysLeft >= 15 ? '#15803d' : (policy.daysLeft >= 7 ? '#b45309' : '#b91c1c'),
                                                    fontWeight: '800'
                                                }}>
                                                    ⏱️ Còn {policy.daysLeft} ngày
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <div style={{
                                        padding: '6px 12px', borderRadius: '10px', fontSize: '12.5px', fontWeight: '800',
                                        backgroundColor: '#ffffff', color: policy.color, border: `1px solid ${policy.borderColor}`
                                    }}>
                                        {policy.tierLabel}
                                    </div>
                                </div>

                                {/* BẢNG TÍNH TIỀN QUYẾT TOÁN */}
                                <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', marginBottom: '12px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', fontSize: '14px' }}>
                                        <span style={{ color: '#64748b' }}>Tổng giá trị đơn hàng:</span>
                                        <strong style={{ color: '#0f172a', fontSize: '15px' }}>{formatCurrency(selectedBooking.total_amount)}</strong>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', fontSize: '14px', borderBottom: '1px dashed #e2e8f0', paddingBottom: '10px' }}>
                                        <span style={{ color: '#64748b' }}>
                                            Phí khấu trừ quy định ({policy.feePercentage}%):
                                        </span>
                                        <strong style={{ color: policy.feePercentage > 0 ? '#dc2626' : '#16a34a', fontSize: '15px' }}>
                                            {policy.feePercentage > 0 ? `-${formatCurrency(policy.feeAmount)}` : 'Miễn phí (0 ₫)'}
                                        </strong>
                                    </div>

                                    {/* KẾT QUẢ CUỐI CÙNG NỔI BẬT */}
                                    {requestType === 'Cancel' ? (
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '4px' }}>
                                            <div>
                                                <span style={{ fontSize: '12px', color: '#15803d', fontWeight: '800', textTransform: 'uppercase', display: 'block' }}>
                                                    💵 SỐ TIỀN DỰ KIẾN HOÀN LẠI:
                                                </span>
                                                <span style={{ fontSize: '11px', color: '#64748b' }}>
                                                    {selectedBooking.payment_status === 'Paid' ? '(Kế toán hoàn trả vào STK của bạn)' : '(Đơn chưa thanh toán - Miễn phí)'}
                                                </span>
                                            </div>
                                            <span style={{ fontSize: '24px', fontWeight: '900', color: '#16a34a', letterSpacing: '-0.5px' }}>
                                                {formatCurrency(policy.refundAmount)}
                                            </span>
                                        </div>
                                    ) : (
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '4px' }}>
                                            <div>
                                                <span style={{ fontSize: '12px', color: '#1d4ed8', fontWeight: '800', textTransform: 'uppercase', display: 'block' }}>
                                                    🔄 PHÍ PHỤ THU ĐỔI LỊCH:
                                                </span>
                                                <span style={{ fontSize: '11px', color: '#64748b' }}>
                                                    (Áp dụng khi chuyển sang ngày mới)
                                                </span>
                                            </div>
                                            <span style={{ fontSize: '22px', fontWeight: '900', color: policy.feeAmount > 0 ? '#2563eb' : '#16a34a' }}>
                                                {policy.feeAmount > 0 ? formatCurrency(policy.feeAmount) : 'MIỄN PHÍ (0 ₫)'}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                {/* LƯU Ý QUAN TRỌNG VỀ MÃ QR VÀ VÉ */}
                                {requestType === 'Cancel' && (
                                    <div style={{ fontSize: '12px', color: '#991b1b', lineHeight: 1.5, background: '#fee2e2', padding: '10px 12px', borderRadius: '8px' }}>
                                        ⚠️ <strong>Cảnh báo hủy vé:</strong> Sau khi đơn hủy được phê duyệt, vé điện tử và <strong>toàn bộ mã QR Check-in sẽ bị vô hiệu hóa hoàn toàn</strong>, không thể sử dụng để lên xe/máy bay.
                                    </div>
                                )}
                            </div>

                            {/* ACCORDION XEM TOÀN BỘ CHÍNH SÁCH */}
                            <div style={{ marginBottom: '20px' }}>
                                <button
                                    type="button"
                                    onClick={() => setShowPolicyTable(!showPolicyTable)}
                                    style={{
                                        width: '100%', padding: '10px 16px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0',
                                        borderRadius: '12px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between',
                                        alignItems: 'center', fontSize: '13px', fontWeight: '700', color: '#334155'
                                    }}
                                >
                                    <span>📖 Bảng chi tiết mốc quy định tính phí Hủy & Đổi Lịch Tour</span>
                                    <span>{showPolicyTable ? '▲ Thu gọn' : '▼ Xem chi tiết'}</span>
                                </button>

                                {showPolicyTable && (
                                    <div style={{ marginTop: '10px', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden', fontSize: '12.5px' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                                            <thead>
                                                <tr style={{ backgroundColor: '#f1f5f9', color: '#334155', fontWeight: '700' }}>
                                                    <th style={{ padding: '10px 12px' }}>Thời Điểm Gửi Yêu Cầu</th>
                                                    <th style={{ padding: '10px 12px', color: '#dc2626' }}>Phí Hủy Tour</th>
                                                    <th style={{ padding: '10px 12px', color: '#16a34a' }}>Tiền Hoàn Lại</th>
                                                    <th style={{ padding: '10px 12px', color: '#2563eb' }}>Phí Đổi Lịch</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                <tr style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: policy.daysLeft >= 30 ? '#f0fdf4' : '#fff' }}>
                                                    <td style={{ padding: '10px 12px', fontWeight: '600' }}>Trước ≥ 30 ngày</td>
                                                    <td style={{ padding: '10px 12px', color: '#16a34a', fontWeight: '700' }}>Free (0%)</td>
                                                    <td style={{ padding: '10px 12px', color: '#16a34a', fontWeight: '700' }}>Hoàn 100%</td>
                                                    <td style={{ padding: '10px 12px', color: '#16a34a', fontWeight: '700' }}>0 (Miễn phí)</td>
                                                </tr>
                                                <tr style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: (policy.daysLeft >= 15 && policy.daysLeft < 30) ? '#fefce8' : '#fafafa' }}>
                                                    <td style={{ padding: '10px 12px', fontWeight: '600' }}>Từ 15 – 30 ngày</td>
                                                    <td style={{ padding: '10px 12px', color: '#dc2626', fontWeight: '700' }}>30%</td>
                                                    <td style={{ padding: '10px 12px', color: '#16a34a', fontWeight: '700' }}>Hoàn 70%</td>
                                                    <td style={{ padding: '10px 12px', color: '#2563eb', fontWeight: '700' }}>15%</td>
                                                </tr>
                                                <tr style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: (policy.daysLeft >= 7 && policy.daysLeft < 15) ? '#fffbeb' : '#fff' }}>
                                                    <td style={{ padding: '10px 12px', fontWeight: '600' }}>Từ 7 – 14 ngày</td>
                                                    <td style={{ padding: '10px 12px', color: '#dc2626', fontWeight: '700' }}>50%</td>
                                                    <td style={{ padding: '10px 12px', color: '#16a34a', fontWeight: '700' }}>Hoàn 50%</td>
                                                    <td style={{ padding: '10px 12px', color: '#2563eb', fontWeight: '700' }}>30%</td>
                                                </tr>
                                                <tr style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: (policy.daysLeft >= 3 && policy.daysLeft < 7) ? '#fff7ed' : '#fafafa' }}>
                                                    <td style={{ padding: '10px 12px', fontWeight: '600' }}>Từ 3 – 6 ngày</td>
                                                    <td style={{ padding: '10px 12px', color: '#dc2626', fontWeight: '700' }}>75%</td>
                                                    <td style={{ padding: '10px 12px', color: '#16a34a', fontWeight: '700' }}>Hoàn 25%</td>
                                                    <td style={{ padding: '10px 12px', color: '#2563eb', fontWeight: '700' }}>45%</td>
                                                </tr>
                                                <tr style={{ backgroundColor: (policy.daysLeft !== null && policy.daysLeft < 3) ? '#fef2f2' : '#fff' }}>
                                                    <td style={{ padding: '10px 12px', fontWeight: '600' }}>Dưới 3 ngày (&lt; 72h)</td>
                                                    <td style={{ padding: '10px 12px', color: '#b91c1c', fontWeight: '800' }}>100%</td>
                                                    <td style={{ padding: '10px 12px', color: '#b91c1c', fontWeight: '800' }}>0% (Không hoàn)</td>
                                                    <td style={{ padding: '10px 12px', color: '#64748b', fontWeight: '700' }}>100 / Không hỗ trợ</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>

                            <form onSubmit={handleSendChangeRequest}>
                                {/* THÔNG TIN TÀI KHOẢN NHẬN TIỀN HOÀN (CHỈ HIỆN KHI HỦY & ĐÃ THANH TOÁN & CÓ TIỀN HOÀN) */}
                                {requestType === 'Cancel' && selectedBooking.payment_status === 'Paid' && policy.refundAmount > 0 && (
                                    <div style={{ backgroundColor: '#f8fafc', padding: '16px', borderRadius: '14px', border: '1px solid #e2e8f0', marginBottom: '20px' }}>
                                        <div style={{ fontSize: '13.5px', fontWeight: '800', color: '#0f172a', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            🏦 Thông Tin Tài Khoản Nhận Tiền Hoàn Lại
                                        </div>
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                                            <div>
                                                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#64748b', marginBottom: '4px' }}>Tên Ngân Hàng (VD: Vietcombank, MB...):</label>
                                                <input
                                                    type="text"
                                                    placeholder="VD: Vietcombank"
                                                    value={refundBankInfo.bankName}
                                                    onChange={(e) => setRefundBankInfo({ ...refundBankInfo, bankName: e.target.value })}
                                                    style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                                                />
                                            </div>
                                            <div>
                                                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#64748b', marginBottom: '4px' }}>Số Tài Khoản Nhận Tiền:</label>
                                                <input
                                                    type="text"
                                                    placeholder="VD: 1012345678"
                                                    value={refundBankInfo.accountNumber}
                                                    onChange={(e) => setRefundBankInfo({ ...refundBankInfo, accountNumber: e.target.value })}
                                                    style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#64748b', marginBottom: '4px' }}>Tên Chủ Tài Khoản (In hoa không dấu):</label>
                                            <input
                                                type="text"
                                                placeholder="VD: NGUYEN VAN A"
                                                value={refundBankInfo.accountHolder}
                                                onChange={(e) => setRefundBankInfo({ ...refundBankInfo, accountHolder: e.target.value.toUpperCase() })}
                                                style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                                            />
                                        </div>
                                    </div>
                                )}

                                {/* LỰA CHỌN ĐỢT KHỞI HÀNH MỚI (DÀNH CHO ĐỔI LỊCH) */}
                                {requestType === 'Reschedule' && (
                                    <div style={{ marginBottom: '20px' }}>
                                        <label style={{ display: 'block', fontWeight: '700', fontSize: '14px', color: '#1e293b', marginBottom: '8px' }}>
                                            📅 Chọn Đợt Khởi Hành Mới Muốn Chuyển Sang: *
                                        </label>
                                        {loadingDepartures ? (
                                            <div style={{ padding: '12px', fontSize: '13px', color: '#64748b', background: '#f8fafc', borderRadius: '10px' }}>
                                                Đang tải danh sách lịch khởi hành mở bán...
                                            </div>
                                        ) : availableDepartures.length === 0 ? (
                                            <div style={{ padding: '12px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', fontSize: '13px', color: '#b91c1c' }}>
                                                Hiện chưa có đợt khởi hành khác còn đủ chỗ ({selectedBooking.num_people} chỗ) cho tour này. Bạn có thể ghi rõ ngày mong muốn vào ô bên dưới để nhân viên kiểm tra lịch.
                                            </div>
                                        ) : (
                                            <select
                                                value={selectedNewDepartureId}
                                                onChange={(e) => setSelectedNewDepartureId(e.target.value)}
                                                style={{ width: '100%', padding: '12px 14px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px', outline: 'none', boxSizing: 'border-box' }}
                                                required={availableDepartures.length > 0}
                                            >
                                                <option value="">-- Nhấn để chọn ngày khởi hành mới --</option>
                                                {availableDepartures.map(dep => (
                                                    <option key={dep.departure_id} value={dep.departure_id}>
                                                        Khởi hành: {new Date(dep.departure_date).toLocaleDateString('vi-VN')} - Về: {dep.return_date ? new Date(dep.return_date).toLocaleDateString('vi-VN') : 'N/A'} (Còn {dep.available_slots} chỗ trống)
                                                    </option>
                                                ))}
                                            </select>
                                        )}
                                    </div>
                                )}

                                {/* HƯỚNG DẪN / PHƯƠNG THỨC THANH TOÁN CHO ĐỔI LỊCH */}
                                {requestType === 'Reschedule' && policy.feeAmount === 0 && (
                                    <div style={{
                                        backgroundColor: '#f0fdf4', border: '1.5px solid #bbf7d0', borderRadius: '14px',
                                        padding: '14px 18px', marginBottom: '20px', color: '#166534', fontSize: '13.5px', lineHeight: 1.5
                                    }}>
                                        ✨ <strong>Đổi lịch miễn phí 100%:</strong> Đơn hàng gửi yêu cầu trước ngày khởi hành ≥ 30 ngày nên hoàn toàn <strong>miễn phí phụ thu (0 ₫)</strong>. Sau khi xác nhận, hệ thống sẽ <strong>tự động đổi lịch ngay lập tức</strong> mà không cần nhân viên duyệt!
                                    </div>
                                )}

                                {requestType === 'Reschedule' && policy.feeAmount > 0 && (
                                    <div style={{
                                        backgroundColor: '#f0f9ff', border: '1.5px solid #bae6fd', borderRadius: '14px',
                                        padding: '16px 18px', marginBottom: '20px', fontSize: '13px', lineHeight: 1.6
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#0369a1', fontWeight: '800', fontSize: '14px', marginBottom: '8px' }}>
                                            <span>💳 Hình Thức Thanh Toán: Chuyển Khoản Qua Mã VietQR (Tự Động 24/7)</span>
                                        </div>
                                        <div style={{ color: '#334155' }}>
                                            • Phí phụ thu đổi lịch: <strong style={{ color: '#dc2626', fontSize: '14.5px' }}>{formatCurrency(policy.feeAmount)}</strong> ({policy.feePercentage}% giá trị tour).
                                            <br />
                                            • Sau khi nhấn xác nhận, hệ thống sẽ mở mã VietQR động để bạn quét chuyển khoản bằng ứng dụng ngân hàng.
                                            <br />
                                            • <strong>Hệ thống tự động đổi lịch ngay tức thì</strong> sau khi nhận được chuyển khoản mà không cần chờ nhân viên duyệt.
                                            <br />
                                            <div style={{ marginTop: '8px', padding: '8px 12px', background: '#fffbeb', border: '1px solid #fef08a', borderRadius: '8px', color: '#b45309', fontSize: '12.5px' }}>
                                                ⚠️ <em>Lưu ý: Hệ thống chỉ thực hiện đổi ngày khởi hành sau khi hoàn tất thanh toán chuyển khoản. Quý khách không thể thanh toán trực tuyến hoặc muốn hủy yêu cầu, vui lòng đến trực tiếp văn phòng công ty để nhờ nhân viên hỗ trợ xử lý.</em>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* LÝ DO CHI TIẾT */}
                                <div style={{ marginBottom: '20px' }}>
                                    <label style={{ display: 'block', fontWeight: '700', fontSize: '14px', color: '#334155', marginBottom: '8px' }}>
                                        {requestType === 'Cancel' ? 'Lý do hủy tour chi tiết:' : 'Ghi chú thêm về yêu cầu đổi lịch:'}
                                    </label>
                                    <textarea
                                        rows={3}
                                        required
                                        placeholder={requestType === 'Cancel' ? 'Nhập lý do bạn muốn hủy chuyến đi...' : 'Ví dụ: Tôi muốn dời lịch sang ngày mới do có việc bận đột xuất...'}
                                        value={reason}
                                        onChange={(e) => setReason(e.target.value)}
                                        style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                    />
                                </div>

                                {/* CHECKBOX CAM KẾT & ĐỒNG Ý CHÍNH SÁCH */}
                                {selectedBooking.payment_status === 'Paid' && (
                                    <div style={{ marginBottom: '20px', padding: '12px 16px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', fontSize: '13px', color: '#1e293b', lineHeight: 1.5 }}>
                                            <input
                                                type="checkbox"
                                                checked={agreePolicy}
                                                onChange={(e) => setAgreePolicy(e.target.checked)}
                                                style={{ marginTop: '3px', width: '18px', height: '18px', accentColor: '#0f172a', cursor: 'pointer' }}
                                            />
                                            <span>
                                                <strong>Tôi xác nhận đã đọc, hiểu rõ mức phí {policy.feePercentage}% ({formatCurrency(policy.feeAmount)})</strong> và đồng ý với chính sách xử lý của công ty du lịch.
                                            </span>
                                        </label>
                                    </div>
                                )}

                                {/* ACTION BUTTONS */}
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                                    <button
                                        type="button"
                                        onClick={() => { setSelectedBooking(null); setAgreePolicy(false); }}
                                        style={{ padding: '12px 20px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '12px', cursor: 'pointer', fontWeight: '700' }}
                                    >
                                        Đóng lại
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={submitting || (selectedBooking.payment_status === 'Paid' && !agreePolicy)}
                                        style={{
                                            padding: '12px 26px',
                                            backgroundColor: (selectedBooking.payment_status === 'Paid' && !agreePolicy) ? '#94a3b8' : (requestType === 'Cancel' ? '#dc2626' : '#2563eb'),
                                            color: '#fff', border: 'none', borderRadius: '12px',
                                            cursor: (selectedBooking.payment_status === 'Paid' && !agreePolicy) ? 'not-allowed' : 'pointer',
                                            fontWeight: '800', fontSize: '14px',
                                            boxShadow: (selectedBooking.payment_status === 'Paid' && !agreePolicy) ? 'none' : '0 4px 12px rgba(0,0,0,0.15)',
                                            display: 'flex', alignItems: 'center', gap: '6px'
                                        }}
                                    >
                                        {submitting ? 'Đang gửi...' : (
                                            requestType === 'Cancel'
                                                ? `Xác Nhận Hủy Tour ${policy.refundAmount > 0 ? `(Hoàn ${formatCurrency(policy.refundAmount)})` : ''}`
                                                : (policy.feeAmount === 0
                                                    ? '🚀 Xác Nhận Đổi Lịch Ngay (Miễn Phí 0 ₫)'
                                                    : `💳 Xác Nhận & Quét Mã QR Phí Đổi Lịch (${formatCurrency(policy.feeAmount)})`
                                                  )
                                        )}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                );
            })()}

            {/* MODAL 5: CỔNG THANH TOÁN REALTIME SEPAY */}
            {sepayModalData && (
                <SepayPaymentModal
                    bookingId={sepayModalData.bookingId}
                    type={sepayModalData.type}
                    onClose={() => {
                        setSepayModalData(null);
                        fetchMyBookings();
                        fetchMyServices();
                    }}
                    onSuccess={() => {
                        setAlertMsg({
                            type: 'success',
                            text: `🎉 Thanh toán thành công qua SePay Realtime! Đơn hàng #${sepayModalData.bookingId} đã được tự động xác nhận.`
                        });
                        fetchMyBookings();
                        fetchMyServices();
                    }}
                    onViewTicket={async (bId) => {
                        setSepayModalData(null);
                        try {
                            const token = localStorage.getItem('token');
                            const res = await axios.get(`${GATEWAY_URL}/api/bookings/my-bookings`, {
                                headers: { Authorization: `Bearer ${token}` }
                            });
                            const list = res.data?.data || [];
                            setBookings(list);
                            const found = list.find(b => Number(b.booking_id) === Number(bId));
                            if (found) setTicketBooking(found);
                        } catch (e) {
                            console.error('Lỗi mở vé điện tử:', e);
                        }
                    }}
                    onViewDetail={async (bId) => {
                        setSepayModalData(null);
                        try {
                            const token = localStorage.getItem('token');
                            if (sepayModalData.type === 'service') {
                                const res = await axios.get(`${GATEWAY_URL}/api/bookings/my-services`, {
                                    headers: { Authorization: `Bearer ${token}` }
                                });
                                const list = res.data?.data || [];
                                setServiceBookings(list);
                                const found = list.find(s => Number(s.booking_id) === Number(bId));
                                if (found) setDetailBooking({ ...found, isService: true });
                            } else {
                                const res = await axios.get(`${GATEWAY_URL}/api/bookings/my-bookings`, {
                                    headers: { Authorization: `Bearer ${token}` }
                                });
                                const list = res.data?.data || [];
                                setBookings(list);
                                const found = list.find(b => Number(b.booking_id) === Number(bId));
                                if (found) setDetailBooking(found);
                            }
                        } catch (e) {
                            console.error('Lỗi mở chi tiết đơn hàng:', e);
                        }
                    }}
                />
            )}

            {/* MODAL 6: CỔNG THANH TOÁN PHỤ THU ĐỔI LỊCH TOUR SEPAY VIETQR */}
            {rescheduleModalBookingId && (
                <ReschedulePaymentModal
                    bookingId={rescheduleModalBookingId}
                    onClose={() => {
                        setRescheduleModalBookingId(null);
                        fetchMyBookings();
                    }}
                    onSuccess={() => {
                        setAlertMsg({
                            type: 'success',
                            text: `🎉 Thanh toán phí đổi lịch thành công! Hệ thống đã tự động cập nhật ngày khởi hành mới cho đơn hàng #${rescheduleModalBookingId}.`
                        });
                        setRescheduleModalBookingId(null);
                        fetchMyBookings();
                    }}
                />
            )}

            {/* MODAL 4: ĐÁNH GIÁ CHUYẾN ĐI (TOUR REVIEW MODAL) */}
            <TourReviewModal
                isOpen={Boolean(reviewModalData)}
                onClose={() => setReviewModalData(null)}
                tour={reviewModalData?.tour}
                booking={reviewModalData?.booking}
                onReviewSubmitted={() => {
                    fetchMyBookings();
                }}
            />

            <CustomerFooter />
        </div>
    );
};

export default MyBookings;