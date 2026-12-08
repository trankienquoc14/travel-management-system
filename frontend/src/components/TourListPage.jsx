import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import axios from 'axios';
import CustomerNavbar from './CustomerNavbar';
import CustomerFooter from './CustomerFooter';
import { useRealtime } from '../services/realtimeService';
import {
    ChevronLeft,
    ChevronRight,
    Search,
    SlidersHorizontal,
    MapPin,
    Clock,
    Star,
    Calendar,
    ArrowRight,
    RotateCcw,
    Compass,
    Sparkles,
    Award,
    X,
    Wallet,
    ArrowUpDown,
    Check,
    ChevronDown,
    Sun,
    Mountain,
    Users,
    Heart,
    Utensils,
    Briefcase
} from 'lucide-react';
import TravelPreferenceFilter, { trackBehavior } from './TravelPreferenceFilter';
import TravelPreferenceSidebar from './TravelPreferenceSidebar';
import { createTourSlug } from '../utils/slugify';
import { getImageUrl } from '../utils/imageUrl';
import '../index.css';

const TourListPage = () => {
    const [user, setUser] = useState(null);
    const [tours, setTours] = useState(() => {
        try {
            const cached = localStorage.getItem('cached_tours_data');
            return cached ? JSON.parse(cached) : [];
        } catch (e) {
            return [];
        }
    });
    const [services, setServices] = useState(() => {
        try {
            const cached = localStorage.getItem('cached_services_data');
            return cached ? JSON.parse(cached) : [];
        } catch (e) {
            return [];
        }
    });
    const [loadingTours, setLoadingTours] = useState(() => {
        try {
            const cached = localStorage.getItem('cached_tours_data');
            return !cached || JSON.parse(cached).length === 0;
        } catch (e) {
            return true;
        }
    });
    const [loadingServices, setLoadingServices] = useState(() => {
        try {
            const cached = localStorage.getItem('cached_services_data');
            return !cached || JSON.parse(cached).length === 0;
        } catch (e) {
            return true;
        }
    });

    const [selectedCategory, setSelectedCategory] = useState('Tất cả');
    const [trendingTab, setTrendingTab] = useState('Tất cả');
    const [sortBy, setSortBy] = useState('recommended');
    const [activePopover, setActivePopover] = useState(null);
    const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const toursPerPage = 8;
    const filterBarRef = useRef(null);

    useEffect(() => {
        const handleOutsideClick = (e) => {
            if (filterBarRef.current && !filterBarRef.current.contains(e.target)) {
                setActivePopover(null);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    // Floating Travel Search Inputs
    const [searchLocation, setSearchLocation] = useState('');
    const [searchDate, setSearchDate] = useState('');
    const [searchGuests, setSearchGuests] = useState('All');

    // Structured travel preferences state (syncs with Top Bar & Left Sidebar)
    const [preferences, setPreferences] = useState(() => {
        const saved = localStorage.getItem('user_travel_preferences');
        if (saved) {
            try { return JSON.parse(saved); } catch (e) {}
        }
        return {
            destinations: [],
            duration: 'All',
            tripPurposes: [],
            companions: [],
            budgetRange: 'All',
            interests: [],
            pace: 'All',
            accommodationLevel: 'All',
            transportTypes: [],
            keyPriorities: [],
            searchTerm: '',
            departureDate: ''
        };
    });

    const tourSliderRef = useRef(null);
    const serviceSliderRef = useRef(null);
    const showcaseRef = useRef(null);
    const destSliderRef = useRef(null);
    const navigate = useNavigate();
    const location = useLocation();

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const searchQ = params.get('search');
        if (searchQ) {
            setSearchLocation(searchQ);
            setPreferences(prev => ({ ...prev, searchTerm: searchQ }));
        }
    }, [location.search]);

    useEffect(() => {
        const storedUser = localStorage.getItem('user');
        if (storedUser) setUser(JSON.parse(storedUser));
        fetchTours();
        fetchServices();

        const handleOnline = () => {
            fetchTours();
            fetchServices();
        };
        const handleOffline = () => {
            setLoadingTours(false);
            setLoadingServices(false);
        };
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    useRealtime('realtime:tour', () => {
        fetchTours();
    });

    const fetchTours = async () => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setLoadingTours(false);
            return;
        }

        if (tours.length === 0) {
            setLoadingTours(true);
        }

        try {
            const response = await axios.get('http://localhost:5000/api/tours', { timeout: 7000 });
            if (response.data && response.data.success && Array.isArray(response.data.data)) {
                setTours(response.data.data);
                try {
                    localStorage.setItem('cached_tours_data', JSON.stringify(response.data.data));
                } catch (e) {}
            }
        } catch (error) {
            console.warn('Lỗi khi tải danh sách tour (sử dụng cache nếu có):', error.message);
            try {
                const cached = localStorage.getItem('cached_tours_data');
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (parsed.length > 0) setTours(parsed);
                }
            } catch (e) {}
        } finally {
            setLoadingTours(false);
        }
    };

    const fetchServices = async () => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setLoadingServices(false);
            return;
        }

        if (services.length === 0) {
            setLoadingServices(true);
        }

        try {
            const res = await axios.get('http://localhost:5000/api/services', { timeout: 7000 });
            if (res.data && res.data.success && Array.isArray(res.data.data)) {
                const activeServices = res.data.data.filter(s => s.status === 'Active');
                setServices(activeServices);
                try {
                    localStorage.setItem('cached_services_data', JSON.stringify(activeServices));
                } catch (e) {}
            }
        } catch (error) {
            console.warn('Lỗi khi tải dịch vụ (sử dụng cache nếu có):', error.message);
            try {
                const cached = localStorage.getItem('cached_services_data');
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (parsed.length > 0) setServices(parsed);
                }
            } catch (e) {}
        } finally {
            setLoadingServices(false);
        }
    };

    const formatCurrency = (amount) => {
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
    };

    // 🚀 BỘ LỌC MATCHING SCORE CÁ NHÂN HÓA & TIÊU CHÍ SIDEBAR
    const checkPurposeMatch = (tour, purposes) => {
        if (!purposes || purposes.length === 0) return true;
        const text = `${tour.tour_name} ${tour.description || ''} ${tour.destination || ''}`.toLowerCase();
        return purposes.some(p => {
            if (p.includes('Biển')) return text.includes('biển') || text.includes('phú quốc') || text.includes('nha trang') || text.includes('quy nhơn') || text.includes('phú yên') || text.includes('hạ long') || text.includes('hồ tràm') || text.includes('vĩnh hy') || text.includes('phú quý');
            if (p.includes('Nghỉ dưỡng')) return text.includes('nghỉ dưỡng') || text.includes('thư giãn') || text.includes('resort') || text.includes('đà lạt') || text.includes('phú quốc') || text.includes('hồ tràm') || text.includes('sapa') || text.includes('vĩnh hy') || text.includes('5 sao');
            if (p.includes('Khám phá thiên nhiên')) return text.includes('khám phá') || text.includes('thiên nhiên') || text.includes('vịnh') || text.includes('hạ long') || text.includes('sapa') || text.includes('fansipan') || text.includes('hà giang') || text.includes('nho quế') || text.includes('tràng an') || text.includes('phong nha') || text.includes('đảo') || text.includes('tây nguyên') || text.includes('thác') || text.includes('bobla');
            if (p.includes('Văn hóa')) return text.includes('văn hóa') || text.includes('hội an') || text.includes('huế') || text.includes('cố đô') || text.includes('chùa') || text.includes('đền') || text.includes('tây ninh') || text.includes('miền tây') || text.includes('sa đéc') || text.includes('tam chúc') || text.includes('phố cổ') || text.includes('di sản') || text.includes('núi bà đen');
            if (p.includes('Sông nước')) return text.includes('sông nước') || text.includes('miền tây') || text.includes('cần thơ') || text.includes('bến tre') || text.includes('bạc liêu') || text.includes('cà mau') || text.includes('sa đéc') || text.includes('đồng tháp') || text.includes('chợ nổi') || text.includes('sông hậu');
            if (p.includes('Teambuilding')) return text.includes('teambuilding') || text.includes('doanh nghiệp') || text.includes('đoàn') || text.includes('hạ long') || text.includes('đà nẵng') || text.includes('phú quốc') || text.includes('nha trang');
            return true;
        });
    };

    const checkInterestMatch = (tour, interests) => {
        if (!interests || interests.length === 0) return true;
        const text = `${tour.tour_name} ${tour.description || ''} ${tour.destination || ''}`.toLowerCase();
        return interests.some(i => {
            if (i.includes('Tắm biển')) return text.includes('biển') || text.includes('phú quốc') || text.includes('nha trang') || text.includes('quy nhơn') || text.includes('phú yên') || text.includes('hạ long') || text.includes('hồ tràm') || text.includes('vĩnh hy') || text.includes('phú quý') || text.includes('san hô') || text.includes('kỳ co') || text.includes('eo gió');
            if (i.includes('Chinh phục')) return text.includes('fansipan') || text.includes('sapa') || text.includes('hà giang') || text.includes('núi') || text.includes('lũng cú') || text.includes('mã pí lèng') || text.includes('đỉnh') || text.includes('núi bà đen') || text.includes('săn mây') || text.includes('nho quế');
            if (i.includes('Check-in')) return text.includes('check-in') || text.includes('cầu vàng') || text.includes('hội an') || text.includes('săn mây') || text.includes('đà lạt') || text.includes('grand world') || text.includes('bà nà') || text.includes('làng hoa') || text.includes('gành đá đĩa') || text.includes('eo gió') || text.includes('kỳ co') || text.includes('vân sơn') || text.includes('trạm ký ức') || text.includes('fresh garden');
            if (i.includes('Du thuyền')) return text.includes('du thuyền') || text.includes('nho quế') || text.includes('tràng an') || text.includes('vịnh hạ long') || text.includes('cần thơ') || text.includes('sông hậu') || text.includes('thuyền');
            if (i.includes('Ẩm thực')) return text.includes('ẩm thực') || text.includes('chợ') || text.includes('đêm') || text.includes('lẩu') || text.includes('hải sản') || text.includes('miền tây') || text.includes('buffet') || text.includes('đặc sản') || text.includes('cơm cháy') || text.includes('gà lá é') || text.includes('ba toa');
            if (i.includes('Công viên')) return text.includes('vinwonders') || text.includes('safari') || text.includes('sun world') || text.includes('bà nà') || text.includes('núi bà đen') || text.includes('hòn thơm') || text.includes('cáp treo');
            return true;
        });
    };

    const checkCompanionMatch = (tour, companions) => {
        if (!companions || companions.length === 0) return true;
        const text = `${tour.tour_name} ${tour.description || ''} ${tour.destination || ''}`.toLowerCase();
        return companions.some(c => {
            if (c.includes('Đi một mình')) return tour.duration_days <= 4 || text.includes('sapa') || text.includes('hà giang') || text.includes('đà lạt') || text.includes('phú quý') || text.includes('tây ninh');
            if (c.includes('Cặp đôi')) return text.includes('đà lạt') || text.includes('phú quốc') || text.includes('du thuyền') || text.includes('quy nhơn') || text.includes('nha trang') || text.includes('hội an') || text.includes('hồ tràm');
            if (c.includes('Gia đình có trẻ nhỏ')) return text.includes('vinwonders') || text.includes('safari') || text.includes('grand world') || text.includes('cáp treo') || text.includes('biển') || text.includes('công viên') || tour.duration_days <= 4;
            if (c.includes('Gia đình người lớn tuổi')) return text.includes('chùa') || text.includes('nghỉ dưỡng') || text.includes('huế') || text.includes('miền tây') || text.includes('tam chúc') || text.includes('tràng an') || text.includes('tây ninh') || tour.duration_days <= 3;
            if (c.includes('Nhóm bạn trẻ')) return text.includes('săn mây') || text.includes('hà giang') || text.includes('kỳ co') || text.includes('eo gió') || text.includes('phú quý') || text.includes('sapa') || text.includes('đà lạt') || text.includes('tây nguyên');
            if (c.includes('Đoàn công ty')) return text.includes('teambuilding') || text.includes('du thuyền') || text.includes('đà nẵng') || text.includes('hạ long') || text.includes('phú quốc') || text.includes('nha trang');
            return true;
        });
    };

    const checkTransportMatch = (tour, transports) => {
        if (!transports || transports.length === 0) return true;
        const text = `${tour.tour_name} ${tour.description || ''} ${tour.destination || ''}`.toLowerCase();
        const price = Number(tour.base_price || 0);
        return transports.some(t => {
            if (t.includes('Máy bay')) return text.includes('máy bay') || text.includes('phú quốc') || text.includes('đà nẵng') || text.includes('xuyên việt') || text.includes('nha trang') || price >= 4000000;
            if (t.includes('Xe du lịch')) return text.includes('xe') || text.includes('limousine') || text.includes('giường nằm') || text.includes('đà lạt') || text.includes('sapa') || text.includes('hà giang') || text.includes('miền tây') || text.includes('tây ninh') || text.includes('hồ tràm') || tour.duration_days <= 4;
            if (t.includes('Du thuyền')) return text.includes('du thuyền') || text.includes('vịnh hạ long') || text.includes('nho quế') || text.includes('tràng an') || text.includes('cần thơ') || text.includes('thuyền');
            if (t.includes('Cáp treo')) return text.includes('cáp treo') || text.includes('fansipan') || text.includes('bà nà') || text.includes('núi bà đen') || text.includes('hòn thơm') || text.includes('sun world');
            return true;
        });
    };

    const checkDurationMatch = (tour, duration) => {
        if (!duration || duration === 'All') return true;
        const days = Number(tour.duration_days || 0);
        if (duration === '1D') return days === 1;
        if (duration === '2_3D') return days === 2 || days === 3;
        if (duration === '4_5D') return days === 4 || days === 5;
        if (duration === 'Long') return days > 5;
        return true;
    };

    const checkPriorityMatch = (tour, priorities) => {
        if (!priorities || priorities.length === 0) return true;
        const text = `${tour.tour_name} ${tour.description || ''}`.toLowerCase();
        const price = Number(tour.base_price || 0);
        return priorities.some(p => {
            if (p.includes('Giá ưu đãi')) return price <= 4000000;
            if (p.includes('Chất lượng cao')) return price >= 5000000 || text.includes('5 sao') || text.includes('cao cấp');
            if (p.includes('Lịch trình linh hoạt')) return tour.duration_days <= 4;
            if (p.includes('Khách sạn trung tâm')) return text.includes('trung tâm') || text.includes('phố') || text.includes('resort');
            if (p.includes('Trọn gói bữa ăn')) return text.includes('buffet') || text.includes('ẩm thực') || text.includes('lẩu') || text.includes('bữa ăn') || text.includes('hải sản');
            return true;
        });
    };

    const checkPaceMatch = (tour, pace) => {
        if (!pace || pace === 'All') return true;
        if (pace === 'Relaxed') return tour.duration_days <= 3 || tour.description?.toLowerCase().includes('nghỉ dưỡng');
        if (pace === 'Moderate') return tour.duration_days >= 3 && tour.duration_days <= 5;
        if (pace === 'Active') return tour.duration_days >= 4 || tour.tour_name?.toLowerCase().includes('chinh phục') || tour.tour_name?.toLowerCase().includes('xuyên việt');
        return true;
    };

    const checkAccommodationMatch = (tour, level) => {
        if (!level || level === 'All') return true;
        const price = Number(tour.base_price || 0);
        const text = `${tour.tour_name} ${tour.description || ''}`.toLowerCase();
        if (level === '3Star') return price <= 4500000;
        if (level === '4Star') return price >= 3500000 && price <= 8000000;
        if (level === '5Star') return price >= 6000000 || text.includes('5 sao') || text.includes('du thuyền') || text.includes('resort');
        if (level === 'Homestay') return text.includes('sapa') || text.includes('hà giang') || text.includes('đà lạt') || text.includes('bản');
        return true;
    };

    const calculateMatchScore = (tour, prefs) => {
        if (!prefs) return 90;
        let score = 75;

        if (prefs.destinations && prefs.destinations.length > 0) {
            const matchDest = prefs.destinations.some(d => tour.destination?.toLowerCase().includes(d.toLowerCase()) || tour.tour_name?.toLowerCase().includes(d.toLowerCase()));
            if (matchDest) score += 15;
        }

        if (prefs.budgetRange && prefs.budgetRange !== 'All') {
            const price = Number(tour.base_price || 0);
            if (prefs.budgetRange === 'Under3M' && price <= 3000000) score += 10;
            else if ((prefs.budgetRange === '3M_5M' || prefs.budgetRange === '3M_6M') && price >= 3000000 && price <= 5000000) score += 10;
            else if ((prefs.budgetRange === '5M_8M' || prefs.budgetRange === '6M_12M') && price >= 5000000 && price <= 8000000) score += 10;
            else if ((prefs.budgetRange === 'Above8M' || prefs.budgetRange === 'Above12M') && price >= 8000000) score += 10;
        }

        return Math.min(score, 99);
    };

    // Filter Tours
    const filteredTours = tours.filter(tour => {
        const currentSearch = preferences.searchTerm || searchLocation || '';

        const matchSearch = currentSearch === '' || 
            tour.destination?.toLowerCase().includes(currentSearch.toLowerCase()) ||
            tour.tour_name?.toLowerCase().includes(currentSearch.toLowerCase());

        const matchCat = selectedCategory === 'Tất cả' ||
            (selectedCategory === 'Nghỉ dưỡng' && checkPurposeMatch(tour, ['Nghỉ dưỡng'])) ||
            (selectedCategory === 'Khám phá' && checkPurposeMatch(tour, ['Khám phá thiên nhiên'])) ||
            (selectedCategory === 'Gia đình' && checkCompanionMatch(tour, ['Gia đình có trẻ nhỏ'])) ||
            (selectedCategory === 'Cặp đôi' && checkCompanionMatch(tour, ['Cặp đôi'])) ||
            (selectedCategory === 'Ẩm thực' && checkInterestMatch(tour, ['Ẩm thực'])) ||
            (selectedCategory === 'Trải nghiệm' && checkInterestMatch(tour, ['Chinh phục', 'Check-in'])) ||
            (selectedCategory === 'Team Building' && checkPurposeMatch(tour, ['Teambuilding']));

        let matchDestArr = true;
        if (preferences.destinations && preferences.destinations.length > 0) {
            matchDestArr = preferences.destinations.some(d => tour.destination?.toLowerCase().includes(d.toLowerCase()) || tour.tour_name?.toLowerCase().includes(d.toLowerCase()));
        }

        let matchDuration = checkDurationMatch(tour, preferences.duration);

        let matchBudget = true;
        if (preferences.budgetRange && preferences.budgetRange !== 'All') {
            const p = Number(tour.base_price || 0);
            if (preferences.budgetRange === 'Under3M') matchBudget = p <= 3000000;
            else if (preferences.budgetRange === '3M_5M' || preferences.budgetRange === '3M_6M') matchBudget = p >= 3000000 && p <= 5000000;
            else if (preferences.budgetRange === '5M_8M' || preferences.budgetRange === '6M_12M') matchBudget = p >= 5000000 && p <= 8000000;
            else if (preferences.budgetRange === 'Above8M' || preferences.budgetRange === 'Above12M') matchBudget = p >= 8000000;
        }

        const matchPurposes = checkPurposeMatch(tour, preferences.tripPurposes);
        const matchInterests = checkInterestMatch(tour, preferences.interests);
        const matchCompanions = checkCompanionMatch(tour, preferences.companions);
        const matchTransports = checkTransportMatch(tour, preferences.transportTypes);
        const matchPriorities = checkPriorityMatch(tour, preferences.keyPriorities);
        const matchPace = checkPaceMatch(tour, preferences.pace);
        const matchAccommodation = checkAccommodationMatch(tour, preferences.accommodationLevel);

        const matchPromoTab = !trendingTab.includes('Ưu đãi') || Number(tour.promo_discount_percent || 0) > 0 || Number(tour.base_price || 0) <= 4500000;

        return matchSearch && matchCat && matchDestArr && matchDuration && matchBudget && 
               matchPurposes && matchInterests && matchCompanions && 
               matchTransports && matchPriorities && matchPace && matchAccommodation && matchPromoTab;
    }).map(tour => ({
        ...tour,
        _aiMatchScore: calculateMatchScore(tour, preferences)
    })).sort((a, b) => {
        if (sortBy === 'price_asc') return Number(a.base_price || 0) - Number(b.base_price || 0);
        if (sortBy === 'price_desc') return Number(b.base_price || 0) - Number(a.base_price || 0);
        if (sortBy === 'earliest') {
            const da = a.next_departure_date ? new Date(a.next_departure_date).getTime() : Number.MAX_SAFE_INTEGER;
            const db = b.next_departure_date ? new Date(b.next_departure_date).getTime() : Number.MAX_SAFE_INTEGER;
            return da - db;
        }
        if (trendingTab === 'Bán chạy') return (b.tour_id || 0) - (a.tour_id || 0);
        if (trendingTab === 'Giá tốt' || trendingTab.includes('Ưu đãi')) return Number(a.base_price || 0) - Number(b.base_price || 0);
        return b._aiMatchScore - a._aiMatchScore;
    });

    // Pagination calculations
    const totalPages = Math.ceil(filteredTours.length / toursPerPage) || 1;
    const startIndex = (currentPage - 1) * toursPerPage;
    const displayedTours = filteredTours.slice(startIndex, startIndex + toursPerPage);

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= totalPages) {
            setCurrentPage(newPage);
            if (showcaseRef.current) {
                showcaseRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }
    };

    // Recommended Tours (Rule-Based)
    const recommendedTours = tours.slice().map(tour => ({
        ...tour,
        _aiMatchScore: calculateMatchScore(tour, preferences)
    })).sort((a, b) => b._aiMatchScore - a._aiMatchScore).slice(0, 6);

    // Compute Featured Destinations from DB tours dataset
    const featuredDestinations = React.useMemo(() => {
        const destMap = {};
        tours.forEach(tour => {
            const destName = tour.destination || 'Việt Nam';
            if (!destMap[destName]) {
                destMap[destName] = {
                    name: destName,
                    count: 0,
                    minPrice: Number(tour.base_price || 0),
                    image: tour.image_url
                };
            }
            destMap[destName].count += 1;
            if (Number(tour.base_price || 0) < destMap[destName].minPrice) {
                destMap[destName].minPrice = Number(tour.base_price || 0);
            }
        });
        return Object.values(destMap).sort((a, b) => b.count - a.count).slice(0, 8);
    }, [tours]);

    // Promos
    const promoTours = tours.filter(t => Number(t.base_price || 0) <= 4500000).slice(0, 4);

    // Filtered Transport Services
    const filteredServices = services.filter(s => {
        return s.service_type === 'Transport' || s.service_type === 'Xe vận chuyển' || s.service_type === 'Xe du lịch';
    });

    const scrollSlider = (ref, direction) => {
        if (ref.current) {
            const scrollAmount = 340;
            ref.current.scrollBy({ left: direction === 'left' ? -scrollAmount : scrollAmount, behavior: 'smooth' });
        }
    };

    const scrollToShowcase = () => {
        if (showcaseRef.current) {
            showcaseRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    };

    // Hero Banner Slides
    const heroSlides = [
        {
            id: 1,
            image: 'https://images.unsplash.com/photo-1540206395-68808572332f?q=80&w=2000',
            badge: '🌟 VietTravel ERP — Thương Hiệu Du Lịch Hàng Đầu 2026',
            title: 'Hành Trình Trong Mơ, Kỷ Niệm Vô Giá',
            subtitle: 'Trải nghiệm tour du lịch trọn gói cao cấp, tự thiết kế lịch trình và nhận ưu đãi độc bản.'
        },
        {
            id: 2,
            image: 'https://images.unsplash.com/photo-1528127269322-539801943592?q=80&w=2000',
            badge: '🛳️ Nghỉ dưỡng du thuyền 5 sao thượng hạng',
            title: 'Vịnh Hạ Long — Kỳ Quan Thiên Nhiên Thế Giới',
            subtitle: 'Thưởng ngoạn cảnh sắc kỳ vĩ trên du thuyền 5 sao cùng dịch vụ ẩm thực đẳng cấp.'
        },
        {
            id: 3,
            image: 'https://images.unsplash.com/photo-1542314831-c6a4d14d8373?q=80&w=2000',
            badge: '🏔️ Chinh phục đỉnh núi Fansipan mờ sương',
            title: 'Sapa Nóc Nhà Đông Dương — Bản Sắc Vùng Cao',
            subtitle: 'Tận hưởng không khí vùng cao trong lành, bản làng thanh bình và những mùa hoa rực rỡ.'
        },
        {
            id: 4,
            image: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?q=80&w=2000',
            badge: '🎆 Di sản thế giới UNESCO Miền Trung',
            title: 'Đà Nẵng & Phố Cổ Hội An Lung Linh Về Đêm',
            subtitle: 'Đón bình minh bãi biển Mỹ Khê, dạo bước qua rặng đèn lồng cổ kính và những cây cầu biểu tượng.'
        }
    ];

    const [currentSlide, setCurrentSlide] = useState(0);
    const [isHeroPaused, setIsHeroPaused] = useState(false);

    useEffect(() => {
        if (isHeroPaused) return;
        const timer = setInterval(() => {
            setCurrentSlide((prev) => (prev + 1) % heroSlides.length);
        }, 5500);
        return () => clearInterval(timer);
    }, [isHeroPaused, heroSlides.length]);

    const handleApplyFloatingSearch = () => {
        let companionFilter = [];
        if (searchGuests === '1') companionFilter = ['Đi một mình'];
        else if (searchGuests === '2') companionFilter = ['Cặp đôi'];
        else if (searchGuests === '4') companionFilter = ['Gia đình có trẻ nhỏ'];
        else if (searchGuests === '8') companionFilter = ['Đoàn công ty', 'Nhóm bạn trẻ'];

        setPreferences(prev => ({
            ...prev,
            searchTerm: searchLocation,
            departureDate: searchDate,
            companions: companionFilter
        }));
        setCurrentPage(1);
        trackBehavior('SEARCH', null, { location: searchLocation, date: searchDate, guests: searchGuests });
        scrollToShowcase();
    };

    const handleResetFilters = () => {
        setPreferences({
            destinations: [], duration: 'All', tripPurposes: [], companions: [], budgetRange: 'All',
            interests: [], pace: 'All', accommodationLevel: 'All', transportTypes: [],
            keyPriorities: [], searchTerm: '', departureDate: ''
        });
        setSearchLocation('');
        setSearchDate('');
        setSearchGuests('All');
        setSelectedCategory('Tất cả');
        setTrendingTab('Tất cả');
        setSortBy('recommended');
        setCurrentPage(1);
    };

    return (
        <div className="tt-page">
            {/* 1. HEADER */}
            <CustomerNavbar activeTab="explore" />

            {/* 2. PAGE HEADER BANNER + INLINE SEARCH */}
            <div style={{
                padding: '48px 20px 56px 20px',
                background: 'linear-gradient(135deg, rgba(16, 42, 67, 0.88) 0%, rgba(22, 139, 235, 0.78) 100%), url(https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=2000) center/cover no-repeat',
                marginBottom: '32px',
                position: 'relative'
            }}>
                <div className="tt-container" style={{ textAlign: 'center', color: '#ffffff' }}>
                    <span style={{
                        background: 'rgba(255,255,255,0.18)', backdropFilter: 'blur(8px)',
                        padding: '6px 14px', borderRadius: '999px', fontSize: '12.5px', fontWeight: '700',
                        display: 'inline-flex', alignItems: 'center', gap: '6px', marginBottom: '14px',
                        border: '1px solid rgba(255,255,255,0.3)',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }}>
                        <Compass size={14} color="#FF9852" /> Khám phá hành trình cùng TravelVN
                    </span>
                    <h1 style={{ fontSize: 'clamp(26px, 5vw, 38px)', fontWeight: '900', margin: '0 0 10px 0', letterSpacing: '-0.5px', color: '#ffffff', lineHeight: 1.25 }}>
                        Khám Phá Tất Cả Tour Du Lịch
                    </h1>
                    <p style={{ fontSize: 'clamp(13.5px, 2.5vw, 15.5px)', color: '#D9E2EC', margin: '0 auto 22px auto', maxWidth: '620px', lineHeight: 1.5 }}>
                        Tìm kiếm và lọc nhanh theo điểm đến, thời lượng, ngân sách và sở thích cá nhân hóa.
                    </p>

                    {/* INLINE SEARCH BAR */}
                    <div style={{ 
                        maxWidth: '720px', 
                        margin: '0 auto', 
                        background: '#ffffff', 
                        borderRadius: '16px', 
                        padding: '6px', 
                        display: 'flex', 
                        gap: '8px', 
                        boxShadow: '0 16px 36px rgba(16, 42, 67, 0.25)',
                        border: '1px solid rgba(255,255,255,0.4)'
                    }}>
                        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '10px', paddingLeft: '12px', minWidth: 0 }}>
                            <Search size={19} color="#829AB1" style={{ flexShrink: 0 }} />
                            <input
                                type="text"
                                placeholder="Tìm điểm đến, tên tour (Đà Nẵng, Phú Quốc, Sapa...)"
                                value={searchLocation}
                                onChange={(e) => {
                                    setSearchLocation(e.target.value);
                                    setPreferences(prev => ({ ...prev, searchTerm: e.target.value }));
                                }}
                                onKeyDown={(e) => e.key === 'Enter' && handleApplyFloatingSearch()}
                                style={{ border: 'none', outline: 'none', width: '100%', fontSize: '14px', color: '#102A43', fontWeight: '600' }}
                            />
                            {searchLocation && (
                                <button
                                    onClick={() => { setSearchLocation(''); setPreferences(prev => ({ ...prev, searchTerm: '' })); }}
                                    style={{ border: 'none', background: 'transparent', color: '#829AB1', cursor: 'pointer', padding: '6px', display: 'flex', alignItems: 'center' }}
                                    aria-label="Xóa tìm kiếm"
                                >
                                    <X size={16} />
                                </button>
                            )}
                        </div>
                        <button 
                            onClick={handleApplyFloatingSearch} 
                            className="tt-btn tt-btn-primary" 
                            style={{ 
                                borderRadius: '12px', 
                                padding: '10px 22px',
                                fontWeight: '700',
                                fontSize: '14px',
                                flexShrink: 0,
                                background: 'linear-gradient(135deg, #168BEB 0%, #0c6cbd 100%)',
                                boxShadow: '0 4px 12px rgba(22, 139, 235, 0.35)'
                            }}
                        >
                            Tìm kiếm
                        </button>
                    </div>

                    {/* QUICK DESTINATION PILLS */}
                    <div style={{ 
                        maxWidth: '720px', 
                        margin: '14px auto 0 auto', 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '8px', 
                        flexWrap: 'wrap', 
                        justifyContent: 'center',
                        fontSize: '12.5px' 
                    }}>
                        <span style={{ color: '#BAC7D5', fontWeight: '600' }}>Gợi ý:</span>
                        {[
                            { name: 'Đà Nẵng', label: '🌉 Đà Nẵng' },
                            { name: 'Phú Quốc', label: '🏝️ Phú Quốc' },
                            { name: 'Đà Lạt', label: '🌲 Đà Lạt' },
                            { name: 'Hạ Long', label: '🛳️ Hạ Long' },
                            { name: 'Sapa', label: '🏔️ Sapa' },
                            { name: 'Hà Nội', label: '⛩️ Hà Nội' }
                        ].map(dest => {
                            const isSelected = preferences.destinations?.includes(dest.name) || searchLocation.includes(dest.name);
                            return (
                                <button
                                    key={dest.name}
                                    onClick={() => {
                                        const current = preferences.destinations || [];
                                        const exists = current.includes(dest.name);
                                        const updated = exists ? current.filter(d => d !== dest.name) : [...current, dest.name];
                                        setPreferences(prev => ({ ...prev, destinations: updated }));
                                        setCurrentPage(1);
                                    }}
                                    style={{
                                        border: isSelected ? '1px solid #FF9852' : '1px solid rgba(255,255,255,0.25)',
                                        background: isSelected ? 'rgba(255, 152, 82, 0.25)' : 'rgba(255,255,255,0.12)',
                                        color: isSelected ? '#FF9852' : '#ffffff',
                                        padding: '4px 10px',
                                        borderRadius: '999px',
                                        cursor: 'pointer',
                                        fontSize: '12px',
                                        fontWeight: isSelected ? '700' : '500',
                                        backdropFilter: 'blur(4px)',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    {dest.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            <section ref={showcaseRef} className="tt-container" style={{ marginBottom: '40px' }}>
                {/* MODERN SEGMENTED FILTER BAR + POPOVERS + CATEGORY ICON RAIL */}
                {(() => {
                    const advancedFilterCount =
                        (preferences.tripPurposes?.length || 0) +
                        (preferences.companions?.length || 0) +
                        (preferences.interests?.length || 0) +
                        (preferences.transportTypes?.length || 0) +
                        (preferences.keyPriorities?.length || 0) +
                        (preferences.pace && preferences.pace !== 'All' ? 1 : 0) +
                        (preferences.accommodationLevel && preferences.accommodationLevel !== 'All' ? 1 : 0);

                    const totalActiveCount =
                        (preferences.searchTerm ? 1 : 0) +
                        (preferences.destinations?.length || 0) +
                        (preferences.duration !== 'All' ? 1 : 0) +
                        (preferences.budgetRange !== 'All' ? 1 : 0) +
                        (selectedCategory !== 'Tất cả' ? 1 : 0) +
                        (trendingTab !== 'Tất cả' ? 1 : 0) +
                        advancedFilterCount;

                    const durationOptions = [
                        { id: 'All', label: 'Mọi thời lượng' },
                        { id: '1D', label: 'Tour 1 Ngày' },
                        { id: '2_3D', label: '2 - 3 Ngày' },
                        { id: '4_5D', label: '4 - 5 Ngày' },
                        { id: 'Long', label: 'Trên 5 Ngày' }
                    ];
                    const budgetOptions = [
                        { id: 'All', label: 'Mọi mức giá' },
                        { id: 'Under3M', label: 'Dưới 3 triệu' },
                        { id: '3M_5M', label: '3 - 5 triệu' },
                        { id: '5M_8M', label: '5 - 8 triệu' },
                        { id: 'Above8M', label: 'Trên 8 triệu' }
                    ];
                    const sortOptions = [
                        { id: 'recommended', label: 'Phù hợp nhất' },
                        { id: 'price_asc', label: 'Giá thấp đến cao' },
                        { id: 'price_desc', label: 'Giá cao đến thấp' },
                        { id: 'earliest', label: 'Khởi hành sớm nhất' }
                    ];
                    const categoryRail = [
                        { id: 'Tất cả', label: 'Tất cả', Icon: Compass },
                        { id: 'Nghỉ dưỡng', label: 'Nghỉ dưỡng', Icon: Sun },
                        { id: 'Khám phá', label: 'Khám phá', Icon: Mountain },
                        { id: 'Gia đình', label: 'Gia đình', Icon: Users },
                        { id: 'Cặp đôi', label: 'Cặp đôi', Icon: Heart },
                        { id: 'Ẩm thực', label: 'Ẩm thực', Icon: Utensils },
                        { id: 'Trải nghiệm', label: 'Trải nghiệm', Icon: Sparkles },
                        { id: 'Team Building', label: 'Team Building', Icon: Briefcase }
                    ];

                    const durationLabels = Object.fromEntries(durationOptions.map(o => [o.id, o.label]));
                    const budgetLabels = Object.fromEntries(budgetOptions.map(o => [o.id, o.label]));
                    const sortLabels = Object.fromEntries(sortOptions.map(o => [o.id, o.label]));

                    const destSummary = preferences.destinations?.length > 0
                        ? (preferences.destinations.length === 1 ? preferences.destinations[0] : `${preferences.destinations.length} điểm đến`)
                        : 'Tất cả điểm đến';

                    return (
                        <div ref={filterBarRef} style={{ marginBottom: '24px' }}>
                            {/* SEGMENTED FLOATING BAR */}
                            <div style={{
                                background: '#ffffff',
                                borderRadius: '20px',
                                border: '1px solid #e2e8f0',
                                boxShadow: '0 10px 30px rgba(15, 23, 42, 0.06)',
                                padding: '8px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                flexWrap: 'wrap',
                                position: 'relative'
                            }}>
                                {/* Segment 1: Điểm đến */}
                                <div style={{ position: 'relative', flex: '1.2 1 190px', minWidth: '175px' }}>
                                    <button
                                        type="button"
                                        onClick={() => setActivePopover(activePopover === 'dest' ? null : 'dest')}
                                        style={{
                                            width: '100%',
                                            textAlign: 'left',
                                            padding: '10px 14px',
                                            borderRadius: '14px',
                                            border: 'none',
                                            background: activePopover === 'dest' ? '#f0f9ff' : 'transparent',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: '10px',
                                            transition: 'background 0.2s'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                            <div style={{ width: '34px', height: '34px', borderRadius: '10px', background: preferences.destinations?.length ? '#dbeafe' : '#f1f5f9', color: preferences.destinations?.length ? '#168BEB' : '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                <MapPin size={17} />
                                            </div>
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Điểm đến</div>
                                                <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{destSummary}</div>
                                            </div>
                                        </div>
                                        <ChevronDown size={15} color="#64748b" />
                                    </button>

                                    {activePopover === 'dest' && (
                                        <div style={{
                                            position: 'absolute',
                                            top: 'calc(100% + 10px)',
                                            left: 0,
                                            width: 'min(360px, 90vw)',
                                            background: '#ffffff',
                                            borderRadius: '18px',
                                            border: '1px solid #e2e8f0',
                                            boxShadow: '0 20px 45px rgba(15, 23, 42, 0.14)',
                                            padding: '16px',
                                            zIndex: 50
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                                                <span style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a' }}>Chọn điểm đến yêu thích</span>
                                                {preferences.destinations?.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreferences(prev => ({ ...prev, destinations: [] }))}
                                                        style={{ border: 'none', background: 'transparent', color: '#168BEB', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                                                    >
                                                        Bỏ chọn
                                                    </button>
                                                )}
                                            </div>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                                {['Đà Nẵng', 'Phú Quốc', 'Đà Lạt', 'Hạ Long', 'Sapa', 'Nha Trang', 'Hà Giang', 'Quy Nhơn', 'Phú Yên', 'Hà Nội', 'Tây Nguyên', 'Cần Thơ', 'Tây Ninh'].map(dest => {
                                                    const selected = preferences.destinations?.includes(dest);
                                                    return (
                                                        <button
                                                            key={dest}
                                                            type="button"
                                                            onClick={() => {
                                                                const cur = preferences.destinations || [];
                                                                const next = selected ? cur.filter(d => d !== dest) : [...cur, dest];
                                                                setPreferences(prev => ({ ...prev, destinations: next }));
                                                                setCurrentPage(1);
                                                            }}
                                                            style={{
                                                                padding: '7px 12px',
                                                                borderRadius: '999px',
                                                                border: selected ? '1.5px solid #168BEB' : '1px solid #e2e8f0',
                                                                background: selected ? '#e0f2fe' : '#f8fafc',
                                                                color: selected ? '#0369a1' : '#334155',
                                                                fontSize: '12.5px',
                                                                fontWeight: selected ? '700' : '600',
                                                                cursor: 'pointer'
                                                            }}
                                                        >
                                                            {dest}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Segment 2: Thời lượng */}
                                <div style={{ position: 'relative', flex: '1 1 165px', minWidth: '155px', borderLeft: '1px solid #f1f5f9' }}>
                                    <button
                                        type="button"
                                        onClick={() => setActivePopover(activePopover === 'duration' ? null : 'duration')}
                                        style={{
                                            width: '100%',
                                            textAlign: 'left',
                                            padding: '10px 14px',
                                            borderRadius: '14px',
                                            border: 'none',
                                            background: activePopover === 'duration' ? '#f0f9ff' : 'transparent',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: '10px',
                                            transition: 'background 0.2s'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                            <div style={{ width: '34px', height: '34px', borderRadius: '10px', background: preferences.duration !== 'All' ? '#dbeafe' : '#f1f5f9', color: preferences.duration !== 'All' ? '#168BEB' : '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                <Clock size={17} />
                                            </div>
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Thời lượng</div>
                                                <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {durationLabels[preferences.duration] || 'Mọi thời lượng'}
                                                </div>
                                            </div>
                                        </div>
                                        <ChevronDown size={15} color="#64748b" />
                                    </button>

                                    {activePopover === 'duration' && (
                                        <div style={{
                                            position: 'absolute',
                                            top: 'calc(100% + 10px)',
                                            left: 0,
                                            width: '230px',
                                            background: '#ffffff',
                                            borderRadius: '16px',
                                            border: '1px solid #e2e8f0',
                                            boxShadow: '0 20px 45px rgba(15, 23, 42, 0.14)',
                                            padding: '8px',
                                            zIndex: 50
                                        }}>
                                            {durationOptions.map(opt => {
                                                const active = preferences.duration === opt.id;
                                                return (
                                                    <button
                                                        key={opt.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setPreferences(prev => ({ ...prev, duration: opt.id }));
                                                            setCurrentPage(1);
                                                            setActivePopover(null);
                                                        }}
                                                        style={{
                                                            width: '100%',
                                                            textAlign: 'left',
                                                            padding: '9px 12px',
                                                            borderRadius: '10px',
                                                            border: 'none',
                                                            background: active ? '#f0f9ff' : 'transparent',
                                                            color: active ? '#0369a1' : '#334155',
                                                            fontSize: '13.5px',
                                                            fontWeight: active ? '700' : '600',
                                                            cursor: 'pointer',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'space-between'
                                                        }}
                                                    >
                                                        <span>{opt.label}</span>
                                                        {active && <Check size={15} color="#168BEB" />}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                {/* Segment 3: Ngân sách */}
                                <div style={{ position: 'relative', flex: '1 1 170px', minWidth: '160px', borderLeft: '1px solid #f1f5f9' }}>
                                    <button
                                        type="button"
                                        onClick={() => setActivePopover(activePopover === 'budget' ? null : 'budget')}
                                        style={{
                                            width: '100%',
                                            textAlign: 'left',
                                            padding: '10px 14px',
                                            borderRadius: '14px',
                                            border: 'none',
                                            background: activePopover === 'budget' ? '#f0f9ff' : 'transparent',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: '10px',
                                            transition: 'background 0.2s'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                            <div style={{ width: '34px', height: '34px', borderRadius: '10px', background: preferences.budgetRange !== 'All' ? '#dbeafe' : '#f1f5f9', color: preferences.budgetRange !== 'All' ? '#168BEB' : '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                <Wallet size={17} />
                                            </div>
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Ngân sách</div>
                                                <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {budgetLabels[preferences.budgetRange] || 'Mọi mức giá'}
                                                </div>
                                            </div>
                                        </div>
                                        <ChevronDown size={15} color="#64748b" />
                                    </button>

                                    {activePopover === 'budget' && (
                                        <div style={{
                                            position: 'absolute',
                                            top: 'calc(100% + 10px)',
                                            left: 0,
                                            width: '230px',
                                            background: '#ffffff',
                                            borderRadius: '16px',
                                            border: '1px solid #e2e8f0',
                                            boxShadow: '0 20px 45px rgba(15, 23, 42, 0.14)',
                                            padding: '8px',
                                            zIndex: 50
                                        }}>
                                            {budgetOptions.map(opt => {
                                                const active = preferences.budgetRange === opt.id;
                                                return (
                                                    <button
                                                        key={opt.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setPreferences(prev => ({ ...prev, budgetRange: opt.id }));
                                                            setCurrentPage(1);
                                                            setActivePopover(null);
                                                        }}
                                                        style={{
                                                            width: '100%',
                                                            textAlign: 'left',
                                                            padding: '9px 12px',
                                                            borderRadius: '10px',
                                                            border: 'none',
                                                            background: active ? '#f0f9ff' : 'transparent',
                                                            color: active ? '#0369a1' : '#334155',
                                                            fontSize: '13.5px',
                                                            fontWeight: active ? '700' : '600',
                                                            cursor: 'pointer',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'space-between'
                                                        }}
                                                    >
                                                        <span>{opt.label}</span>
                                                        {active && <Check size={15} color="#168BEB" />}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                {/* Segment 4: Sắp xếp */}
                                <div style={{ position: 'relative', flex: '1 1 165px', minWidth: '155px', borderLeft: '1px solid #f1f5f9' }}>
                                    <button
                                        type="button"
                                        onClick={() => setActivePopover(activePopover === 'sort' ? null : 'sort')}
                                        style={{
                                            width: '100%',
                                            textAlign: 'left',
                                            padding: '10px 14px',
                                            borderRadius: '14px',
                                            border: 'none',
                                            background: activePopover === 'sort' ? '#f0f9ff' : 'transparent',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: '10px',
                                            transition: 'background 0.2s'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                            <div style={{ width: '34px', height: '34px', borderRadius: '10px', background: sortBy !== 'recommended' ? '#dbeafe' : '#f1f5f9', color: sortBy !== 'recommended' ? '#168BEB' : '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                <ArrowUpDown size={17} />
                                            </div>
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Sắp xếp</div>
                                                <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {sortLabels[sortBy] || 'Phù hợp nhất'}
                                                </div>
                                            </div>
                                        </div>
                                        <ChevronDown size={15} color="#64748b" />
                                    </button>

                                    {activePopover === 'sort' && (
                                        <div style={{
                                            position: 'absolute',
                                            top: 'calc(100% + 10px)',
                                            right: 0,
                                            width: '220px',
                                            background: '#ffffff',
                                            borderRadius: '16px',
                                            border: '1px solid #e2e8f0',
                                            boxShadow: '0 20px 45px rgba(15, 23, 42, 0.14)',
                                            padding: '8px',
                                            zIndex: 50
                                        }}>
                                            {sortOptions.map(opt => {
                                                const active = sortBy === opt.id;
                                                return (
                                                    <button
                                                        key={opt.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setSortBy(opt.id);
                                                            setCurrentPage(1);
                                                            setActivePopover(null);
                                                        }}
                                                        style={{
                                                            width: '100%',
                                                            textAlign: 'left',
                                                            padding: '9px 12px',
                                                            borderRadius: '10px',
                                                            border: 'none',
                                                            background: active ? '#f0f9ff' : 'transparent',
                                                            color: active ? '#0369a1' : '#334155',
                                                            fontSize: '13.5px',
                                                            fontWeight: active ? '700' : '600',
                                                            cursor: 'pointer',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'space-between'
                                                        }}
                                                    >
                                                        <span>{opt.label}</span>
                                                        {active && <Check size={15} color="#168BEB" />}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                {/* Actions: Bộ lọc nâng cao + Đặt lại */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingLeft: '6px' }}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setActivePopover(null);
                                            setMobileFilterOpen(true);
                                        }}
                                        style={{
                                            padding: '11px 16px',
                                            borderRadius: '14px',
                                            border: advancedFilterCount > 0 ? '1.5px solid #168BEB' : '1px solid #e2e8f0',
                                            background: advancedFilterCount > 0 ? '#eff6ff' : '#f8fafc',
                                            color: advancedFilterCount > 0 ? '#0369a1' : '#0f172a',
                                            fontSize: '13.5px',
                                            fontWeight: '700',
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '7px',
                                            whiteSpace: 'nowrap'
                                        }}
                                    >
                                        <SlidersHorizontal size={15} />
                                        Bộ lọc
                                        {advancedFilterCount > 0 && (
                                            <span style={{
                                                background: '#168BEB',
                                                color: '#ffffff',
                                                fontSize: '11px',
                                                fontWeight: '800',
                                                padding: '1px 7px',
                                                borderRadius: '999px'
                                            }}>
                                                {advancedFilterCount}
                                            </span>
                                        )}
                                    </button>

                                    {totalActiveCount > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleResetFilters}
                                            title="Đặt lại tất cả bộ lọc"
                                            style={{
                                                width: '40px',
                                                height: '40px',
                                                borderRadius: '12px',
                                                border: '1px solid #fecdd3',
                                                background: '#fff1f2',
                                                color: '#be123c',
                                                cursor: 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center'
                                            }}
                                        >
                                            <RotateCcw size={15} />
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* AIRBNB-STYLE CATEGORY ICON RAIL */}
                            <div
                                className="hide-scrollbar"
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '24px',
                                    overflowX: 'auto',
                                    borderBottom: '1px solid #e2e8f0',
                                    marginTop: '18px',
                                    paddingBottom: '2px'
                                }}
                            >
                                {categoryRail.map(({ id, label, Icon }) => {
                                    const isActive = selectedCategory === id;
                                    return (
                                        <button
                                            key={id}
                                            type="button"
                                            onClick={() => {
                                                setSelectedCategory(id);
                                                setCurrentPage(1);
                                            }}
                                            style={{
                                                border: 'none',
                                                background: 'transparent',
                                                padding: '10px 4px',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'center',
                                                gap: '6px',
                                                color: isActive ? '#0f172a' : '#64748b',
                                                borderBottom: isActive ? '2.5px solid #168BEB' : '2.5px solid transparent',
                                                transition: 'all 0.2s',
                                                flexShrink: 0
                                            }}
                                        >
                                            <Icon size={20} strokeWidth={isActive ? 2.3 : 1.8} color={isActive ? '#168BEB' : '#64748b'} />
                                            <span style={{ fontSize: '12.5px', fontWeight: isActive ? '800' : '600', whiteSpace: 'nowrap' }}>
                                                {label}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* ACTIVE FILTER CHIPS */}
                            {totalActiveCount > 0 && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '14px' }}>
                                    <span style={{ fontSize: '12.5px', color: '#64748b', fontWeight: '600' }}>Đang lọc:</span>
                                    {preferences.searchTerm && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#eff6ff', color: '#1d4ed8', padding: '5px 11px', borderRadius: '999px', fontSize: '12px', fontWeight: '700' }}>
                                            Tìm: "{preferences.searchTerm}"
                                            <X size={13} style={{ cursor: 'pointer' }} onClick={() => { setSearchLocation(''); setPreferences(prev => ({ ...prev, searchTerm: '' })); }} />
                                        </span>
                                    )}
                                    {(preferences.destinations || []).map(dest => (
                                        <span key={dest} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#eff6ff', color: '#1d4ed8', padding: '5px 11px', borderRadius: '999px', fontSize: '12px', fontWeight: '700' }}>
                                            {dest}
                                            <X size={13} style={{ cursor: 'pointer' }} onClick={() => setPreferences(prev => ({ ...prev, destinations: prev.destinations.filter(d => d !== dest) }))} />
                                        </span>
                                    ))}
                                    {preferences.duration !== 'All' && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#fef3c7', color: '#b45309', padding: '5px 11px', borderRadius: '999px', fontSize: '12px', fontWeight: '700' }}>
                                            {durationLabels[preferences.duration] || preferences.duration}
                                            <X size={13} style={{ cursor: 'pointer' }} onClick={() => setPreferences(prev => ({ ...prev, duration: 'All' }))} />
                                        </span>
                                    )}
                                    {preferences.budgetRange !== 'All' && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#dcfce7', color: '#166534', padding: '5px 11px', borderRadius: '999px', fontSize: '12px', fontWeight: '700' }}>
                                            {budgetLabels[preferences.budgetRange] || preferences.budgetRange}
                                            <X size={13} style={{ cursor: 'pointer' }} onClick={() => setPreferences(prev => ({ ...prev, budgetRange: 'All' }))} />
                                        </span>
                                    )}
                                    {selectedCategory !== 'Tất cả' && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#f1f5f9', color: '#0f172a', padding: '5px 11px', borderRadius: '999px', fontSize: '12px', fontWeight: '700' }}>
                                            {selectedCategory}
                                            <X size={13} style={{ cursor: 'pointer' }} onClick={() => setSelectedCategory('Tất cả')} />
                                        </span>
                                    )}
                                    {trendingTab !== 'Tất cả' && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#ede9fe', color: '#6d28d9', padding: '5px 11px', borderRadius: '999px', fontSize: '12px', fontWeight: '700' }}>
                                            {trendingTab}
                                            <X size={13} style={{ cursor: 'pointer' }} onClick={() => setTrendingTab('Tất cả')} />
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })()}

                {/* ADVANCED FILTER DRAWER / MODAL (DESKTOP & MOBILE) */}
                {mobileFilterOpen && (
                    <div style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 9999,
                        background: 'rgba(15, 23, 42, 0.65)',
                        backdropFilter: 'blur(4px)',
                        display: 'flex',
                        justifyContent: 'flex-end',
                        animation: 'fadeIn 0.2s ease-out'
                    }}>
                        {/* Backdrop Click */}
                        <div 
                            style={{ flex: 1 }} 
                            onClick={() => setMobileFilterOpen(false)}
                        />

                        {/* Drawer Content */}
                        <div style={{
                            background: '#ffffff',
                            width: 'min(420px, 100vw)',
                            height: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '-10px 0 40px rgba(0, 0, 0, 0.22)',
                            overflow: 'hidden'
                        }}>
                            {/* Drawer Header */}
                            <div style={{
                                padding: '16px 20px',
                                borderBottom: '1.5px solid #f1f5f9',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: '#ffffff'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{ fontSize: '20px' }}>🎛️</span>
                                    <div>
                                        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>Bộ Lọc Nâng Cao</h3>
                                        <span style={{ fontSize: '12px', color: '#64748b' }}>Tìm chuyến đi chuẩn gu bạn</span>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <button
                                        onClick={handleResetFilters}
                                        style={{
                                            border: 'none',
                                            background: '#fef2f2',
                                            color: '#ef4444',
                                            fontSize: '12px',
                                            fontWeight: '700',
                                            padding: '6px 10px',
                                            borderRadius: '8px',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Đặt lại
                                    </button>
                                    <button
                                        onClick={() => setMobileFilterOpen(false)}
                                        style={{
                                            border: 'none',
                                            background: '#f1f5f9',
                                            color: '#475569',
                                            borderRadius: '50%',
                                            width: '32px',
                                            height: '32px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer'
                                        }}
                                        aria-label="Đóng bộ lọc"
                                    >
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>

                            {/* Drawer Body - Scrollable */}
                            <div style={{
                                padding: '16px 20px',
                                overflowY: 'auto',
                                flex: 1,
                                WebkitOverflowScrolling: 'touch'
                            }}>
                                <TravelPreferenceSidebar
                                    preferences={preferences}
                                    onPreferenceChange={(newPrefs) => {
                                        setPreferences(newPrefs);
                                        setCurrentPage(1);
                                    }}
                                    isDrawer={true}
                                />
                            </div>

                            {/* Drawer Footer - Sticky Action */}
                            <div style={{
                                padding: '14px 20px',
                                borderTop: '1.5px solid #f1f5f9',
                                background: '#ffffff',
                                display: 'flex',
                                gap: '12px',
                                boxShadow: '0 -4px 12px rgba(0, 0, 0, 0.04)'
                            }}>
                                <button
                                    onClick={() => setMobileFilterOpen(false)}
                                    className="tt-btn tt-btn-primary"
                                    style={{
                                        width: '100%',
                                        justifyContent: 'center',
                                        padding: '13px',
                                        fontSize: '15px',
                                        fontWeight: '800',
                                        borderRadius: '12px',
                                        background: 'linear-gradient(135deg, #168BEB 0%, #0c6cbd 100%)',
                                        boxShadow: '0 4px 14px rgba(22, 139, 235, 0.35)'
                                    }}
                                >
                                    Xem {filteredTours.length} chuyến đi phù hợp
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* MAIN TOURS DISPLAY (FULL-WIDTH GRID) */}
                <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                            <div>
                                <h2 className="tt-section-title" style={{ fontSize: '22px' }}>
                                    Danh sách Tour Trọn Gói
                                </h2>
                                <p className="tt-section-subtitle">
                                    Hiển thị <strong>{filteredTours.length > 0 ? `${startIndex + 1} - ${Math.min(startIndex + toursPerPage, filteredTours.length)}` : 0}</strong> trong <strong>{filteredTours.length}</strong> chuyến đi phù hợp
                                </p>
                            </div>

                            {/* TAB SORTING */}
                            <div className="tour-sort-tabs-container" style={{ 
                                display: 'flex', 
                                gap: '6px', 
                                background: '#ffffff', 
                                padding: '5px', 
                                borderRadius: '12px', 
                                border: '1px solid #D9E2EC', 
                                overflowX: 'auto',
                                WebkitOverflowScrolling: 'touch',
                                maxWidth: '100%'
                            }}>
                                {['Tất cả', 'Ưu đãi đặc quyền', 'Bán chạy', 'Giá tốt'].map(tab => (
                                    <button
                                        key={tab}
                                        onClick={() => {
                                            setTrendingTab(tab);
                                            setCurrentPage(1);
                                        }}
                                        style={{
                                            padding: '8px 16px', borderRadius: '8px', border: 'none',
                                            background: trendingTab === tab ? '#168BEB' : 'transparent',
                                            color: trendingTab === tab ? '#ffffff' : '#486581',
                                            fontWeight: trendingTab === tab ? '700' : '600', fontSize: '13px',
                                            cursor: 'pointer', transition: 'all 0.2s',
                                            whiteSpace: 'nowrap',
                                            flexShrink: 0
                                        }}
                                    >
                                        {tab}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* TOUR GRID */}
                        {loadingTours ? (
                            <div className="tt-tour-grid">
                                {Array(6).fill(0).map((_, i) => (
                                    <div key={i} className="tt-tour-card" style={{ padding: '16px', gap: '12px' }}>
                                        <div className="tt-skeleton" style={{ height: '165px' }} />
                                        <div className="tt-skeleton" style={{ height: '16px', width: '55%' }} />
                                        <div className="tt-skeleton" style={{ height: '22px', width: '92%' }} />
                                        <div className="tt-skeleton" style={{ height: '32px', width: '100%', marginTop: '8px' }} />
                                    </div>
                                ))}
                            </div>
                        ) : tours.length === 0 ? (
                            <div className="tt-empty-state">
                                <div className="tt-empty-icon"><Compass size={28} /></div>
                                <h3 style={{ fontSize: '18px', color: '#102A43', fontWeight: '800', margin: 0 }}>Hiện chưa có tour nào được mở bán</h3>
                                <p style={{ fontSize: '14px', color: '#486581', maxWidth: '460px', margin: 0 }}>
                                    Hệ thống đang cập nhật lịch khởi hành mới. Bạn có thể tự thiết kế lịch trình riêng theo yêu cầu.
                                </p>
                                <button onClick={() => navigate('/build-tour')} className="tt-btn tt-btn-primary" style={{ marginTop: '6px' }}>
                                    <Sparkles size={16} /> Tự thiết kế Tour ngay
                                </button>
                            </div>
                        ) : filteredTours.length === 0 ? (
                            <div className="tt-empty-state">
                                <div className="tt-empty-icon"><Search size={28} /></div>
                                <h3 style={{ fontSize: '18px', color: '#102A43', fontWeight: '800', margin: 0 }}>Không tìm thấy tour phù hợp</h3>
                                <p style={{ fontSize: '14px', color: '#486581', maxWidth: '480px', margin: 0 }}>
                                    Không có chuyến đi nào thỏa mãn toàn bộ tiêu chí lọc hiện tại. Vui lòng đặt lại bộ lọc để xem thêm lựa chọn.
                                </p>
                                <button onClick={handleResetFilters} className="tt-btn tt-btn-primary" style={{ marginTop: '6px' }}>
                                    <RotateCcw size={16} /> Đặt lại tất cả bộ lọc
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className="tt-tour-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(275px, 1fr))', gap: '22px' }}>
                                    {displayedTours.map(tour => {
                                        const reviewCount = Number(tour.review_count || 0);
                                        const avgRating = tour.average_rating ? Number(tour.average_rating).toFixed(1) : null;
                                        const nextDep = tour.next_departure_date || tour.departure_date || null;

                                        return (
                                            <div
                                                key={tour.tour_id}
                                                onClick={() => {
                                                    trackBehavior('CLICK_TOUR', tour.tour_id, { tour_name: tour.tour_name });
                                                    navigate(`/tour/${createTourSlug(tour)}`);
                                                }}
                                                className="tt-tour-card"
                                            >
                                                <div className="tt-tour-card-media">
                                                    <div
                                                        className="tt-tour-card-img"
                                                        style={{ backgroundImage: `url(${getImageUrl(tour.image_url || tour.images)})` }}
                                                    />
                                                    {Number(tour.promo_discount_percent || 0) > 0 ? (
                                                        <span style={{ position: 'absolute', top: '12px', left: '12px', background: '#ef4444', color: '#ffffff', fontSize: '11.5px', fontWeight: '800', padding: '4px 10px', borderRadius: '999px' }}>
                                                            🔥 Ưu đãi -{tour.promo_discount_percent}%
                                                        </span>
                                                    ) : Number(tour.base_price || 0) <= 4000000 && (
                                                        <span style={{ position: 'absolute', top: '12px', left: '12px', background: '#FF9852', color: '#ffffff', fontSize: '11.5px', fontWeight: '800', padding: '4px 10px', borderRadius: '999px' }}>
                                                            Giá tốt
                                                        </span>
                                                    )}
                                                    <span style={{ position: 'absolute', bottom: '12px', left: '12px', background: 'rgba(16, 42, 67, 0.8)', backdropFilter: 'blur(6px)', color: '#ffffff', fontSize: '11.5px', fontWeight: '700', padding: '5px 10px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                        <Clock size={13} /> {tour.duration_days} Ngày {Math.max(0, Number(tour.duration_days || 1) - 1)} Đêm
                                                    </span>
                                                </div>

                                                <div style={{ padding: '16px 18px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12.5px', marginBottom: '8px', gap: '8px' }}>
                                                        <span style={{ color: '#168BEB', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                            <MapPin size={13} /> {tour.destination}
                                                        </span>
                                                        {reviewCount > 0 && avgRating ? (
                                                            <span style={{ fontWeight: '700', color: '#F59E0B', display: 'inline-flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                                                                <Star size={13} fill="#F59E0B" color="#F59E0B" /> {avgRating} ({reviewCount})
                                                            </span>
                                                        ) : (
                                                            <span className="tt-badge tt-badge-primary" style={{ fontSize: '11px', padding: '2px 8px' }}>Mở bán</span>
                                                        )}
                                                    </div>

                                                    <h3 style={{ fontSize: '15.5px', fontWeight: '800', color: '#102A43', lineHeight: '1.4', margin: '0 0 10px 0', minHeight: '44px', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                                                        {tour.tour_name}
                                                    </h3>

                                                    {nextDep && (
                                                        <div style={{ fontSize: '12px', color: '#486581', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                                <Calendar size={13} color="#168BEB" />
                                                                Khởi hành: {new Date(nextDep).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                                                            </span>
                                                            {Number(tour.total_available_slots || 0) > 0 && (
                                                                <span style={{ background: '#f0fdf4', color: '#15803d', fontWeight: '700', padding: '2px 8px', borderRadius: '999px', fontSize: '11.5px' }}>
                                                                    Còn {tour.total_available_slots} chỗ
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}

                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #EBF2F7', paddingTop: '12px', marginTop: 'auto', gap: '8px' }}>
                                                        <div style={{ minWidth: 0 }}>
                                                            {Number(tour.promo_discount_percent || 0) > 0 ? (
                                                                <div>
                                                                    <span style={{ fontSize: '11px', color: '#94a3b8', textDecoration: 'line-through', display: 'block', lineHeight: '1.2' }}>
                                                                        {formatCurrency(tour.base_price)}
                                                                    </span>
                                                                    <strong style={{ fontSize: '16px', color: '#ef4444', fontWeight: '800', whiteSpace: 'nowrap' }}>
                                                                        {formatCurrency(Math.round(Number(tour.base_price || 0) * (1 - Number(tour.promo_discount_percent) / 100)))}
                                                                    </strong>
                                                                </div>
                                                            ) : (
                                                                <>
                                                                    <span style={{ fontSize: '11.5px', color: '#829AB1', display: 'block' }}>Giá từ</span>
                                                                    <strong style={{ fontSize: '17px', color: '#168BEB', fontWeight: '800', whiteSpace: 'nowrap' }}>{formatCurrency(tour.base_price)}</strong>
                                                                </>
                                                            )}
                                                        </div>
                                                        <button className="tt-btn tt-btn-primary" style={{ padding: '8px 12px', fontSize: '12.5px', borderRadius: '10px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                                                            Khám phá <ArrowRight size={14} />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* PAGINATION CONTROLS */}
                                {totalPages > 1 && (
                                    <div style={{
                                        display: 'flex',
                                        justifyContent: 'center',
                                        alignItems: 'center',
                                        gap: '8px',
                                        marginTop: '24px',
                                        flexWrap: 'wrap'
                                    }}>
                                        <button
                                            onClick={() => handlePageChange(currentPage - 1)}
                                            disabled={currentPage === 1}
                                            style={{
                                                border: '1.5px solid #e2e8f0',
                                                background: currentPage === 1 ? '#f8fafc' : '#ffffff',
                                                color: currentPage === 1 ? '#cbd5e1' : '#1e293b',
                                                borderRadius: '10px',
                                                padding: '8px 12px',
                                                fontSize: '13px',
                                                fontWeight: '700',
                                                cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                transition: 'all 0.2s'
                                            }}
                                        >
                                            <ChevronLeft size={16} /> Trước
                                        </button>

                                        {Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNumber => {
                                            const isActive = pageNumber === currentPage;
                                            return (
                                                <button
                                                    key={pageNumber}
                                                    onClick={() => handlePageChange(pageNumber)}
                                                    style={{
                                                        border: isActive ? 'none' : '1.5px solid #e2e8f0',
                                                        background: isActive ? 'linear-gradient(135deg, #168BEB 0%, #0c6cbd 100%)' : '#ffffff',
                                                        color: isActive ? '#ffffff' : '#334155',
                                                        width: '38px',
                                                        height: '38px',
                                                        borderRadius: '10px',
                                                        fontSize: '14px',
                                                        fontWeight: isActive ? '800' : '600',
                                                        cursor: 'pointer',
                                                        boxShadow: isActive ? '0 4px 12px rgba(22, 139, 235, 0.35)' : 'none',
                                                        transition: 'all 0.2s'
                                                    }}
                                                >
                                                    {pageNumber}
                                                </button>
                                            );
                                        })}

                                        <button
                                            onClick={() => handlePageChange(currentPage + 1)}
                                            disabled={currentPage === totalPages}
                                            style={{
                                                border: '1.5px solid #e2e8f0',
                                                background: currentPage === totalPages ? '#f8fafc' : '#ffffff',
                                                color: currentPage === totalPages ? '#cbd5e1' : '#1e293b',
                                                borderRadius: '10px',
                                                padding: '8px 12px',
                                                fontSize: '13px',
                                                fontWeight: '700',
                                                cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                transition: 'all 0.2s'
                                            }}
                                        >
                                            Sau <ChevronRight size={16} />
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                </div>
            </section>

            {/* SECTION TỰ THIẾT KẾ TOUR BANNER (ĐỒNG BỘ 100% VỚI TRANG CHỦ) */}
            <section className="tt-container" style={{ marginBottom: '48px' }}>
                <div className="custom-tour-banner" style={{
                    position: 'relative',
                    borderRadius: '24px',
                    overflow: 'hidden',
                    padding: '36px 40px',
                    background: 'linear-gradient(135deg, #ffffff 0%, #f0f9ff 55%, #e0f2fe 100%)',
                    border: '1.5px solid #bae6fd',
                    boxShadow: '0 12px 35px rgba(1, 148, 243, 0.08)',
                    display: 'grid',
                    gridTemplateColumns: '1.4fr 1fr',
                    gap: '36px',
                    alignItems: 'center',
                    boxSizing: 'border-box'
                }}>
                    {/* LEFT COLUMN: TITLE, HIGHLIGHTS & CTA */}
                    <div style={{ textAlign: 'left' }}>
                        <span style={{
                            background: '#e0f2fe',
                            border: '1px solid #bae6fd',
                            color: '#0284c7',
                            fontSize: '12px',
                            fontWeight: '800',
                            padding: '5px 14px',
                            borderRadius: '20px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            marginBottom: '14px',
                            letterSpacing: '0.3px'
                        }}>
                            ✨ DỊCH VỤ TOUR THEO YÊU CẦU
                        </span>

                        <h2 style={{ fontSize: '28px', fontWeight: '900', lineHeight: '1.35', marginBottom: '12px', letterSpacing: '-0.4px', color: '#0f172a' }}>
                            Tự Thiết Kế Chuyến Đi Của Riêng Bạn
                        </h2>

                        <p style={{ fontSize: '14.5px', color: '#475569', lineHeight: '1.65', marginBottom: '22px', maxWidth: '540px' }}>
                            Chủ động lựa chọn điểm đến, ngày khởi hành, tiêu chuẩn khách sạn 3★ - 5★ và xe đưa đón riêng. Đội ngũ TravelVN sẽ tối ưu lộ trình và gửi báo giá chi tiết trong 2 phút.
                        </p>

                        {/* KEY PERKS */}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '24px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', background: '#ffffff', padding: '7px 13px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 2px 5px rgba(0,0,0,0.03)' }}>
                                <span style={{ fontSize: '15px' }}>🏨</span>
                                <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>Khách sạn 3★ - 5★</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', background: '#ffffff', padding: '7px 13px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 2px 5px rgba(0,0,0,0.03)' }}>
                                <span style={{ fontSize: '15px' }}>🚗</span>
                                <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>Xe riêng đưa đón VIP</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', background: '#ffffff', padding: '7px 13px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 2px 5px rgba(0,0,0,0.03)' }}>
                                <span style={{ fontSize: '15px' }}>⚡</span>
                                <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>Báo giá tự động 2 phút</span>
                            </div>
                        </div>

                        <button
                            onClick={() => {
                                if (!user) {
                                    alert('Vui lòng đăng nhập để sử dụng tính năng Tự thiết kế Tour!');
                                    navigate('/login');
                                } else {
                                    navigate('/build-tour');
                                }
                            }}
                            style={{
                                padding: '12px 28px',
                                borderRadius: '24px',
                                border: 'none',
                                background: 'linear-gradient(135deg, #0194f3 0%, #0066cc 100%)',
                                color: '#ffffff',
                                fontWeight: '800',
                                fontSize: '14.5px',
                                cursor: 'pointer',
                                boxShadow: '0 6px 18px rgba(1, 148, 243, 0.35)',
                                transition: 'all 0.25s ease',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '8px'
                            }}
                            onMouseEnter={(e) => {
                                e.currentTarget.style.transform = 'translateY(-2px)';
                                e.currentTarget.style.boxShadow = '0 10px 22px rgba(1, 148, 243, 0.45)';
                            }}
                            onMouseLeave={(e) => {
                                e.currentTarget.style.transform = 'translateY(0)';
                                e.currentTarget.style.boxShadow = '0 6px 18px rgba(1, 148, 243, 0.35)';
                            }}
                        >
                            Tự Thiết Kế Tour Ngay ➔
                        </button>
                    </div>

                    {/* RIGHT COLUMN: TRAVEL REAL SHOWCASE (ẢNH BIỂN ĐẢO NGHỈ DƯỠNG CÂN ĐỐI) */}
                    <div className="custom-tour-visual-card" style={{
                        position: 'relative',
                        borderRadius: '20px',
                        overflow: 'hidden',
                        boxShadow: '0 10px 25px rgba(15, 23, 42, 0.1)',
                        border: '4px solid #ffffff',
                        height: '230px',
                        backgroundImage: 'url("https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=1200")',
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        padding: '16px'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                            <span style={{
                                background: 'rgba(15, 23, 42, 0.65)',
                                backdropFilter: 'blur(8px)',
                                WebkitBackdropFilter: 'blur(8px)',
                                color: '#ffffff',
                                fontSize: '11.5px',
                                fontWeight: '700',
                                padding: '5px 12px',
                                borderRadius: '16px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px'
                            }}>
                                🌴 Nghỉ dưỡng đẳng cấp theo ý bạn
                            </span>
                        </div>

                        <div style={{
                            background: '#ffffff',
                            borderRadius: '14px',
                            padding: '10px 16px',
                            boxShadow: '0 6px 16px rgba(0,0,0,0.08)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                        }}>
                            <div>
                                <div style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a' }}>
                                    Hơn 1.500+ Khách Hài Lòng
                                </div>
                                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '1px' }}>
                                    ⭐ 4.9/5 Đánh giá hành trình tùy chỉnh
                                </div>
                            </div>
                            <span style={{
                                background: '#f0f9ff',
                                color: '#0284c7',
                                fontSize: '11px',
                                fontWeight: '800',
                                padding: '4px 10px',
                                borderRadius: '8px',
                                border: '1px solid #bae6fd'
                            }}>
                                Độc Bản
                            </span>
                        </div>
                    </div>
                </div>
            </section>

            {/* FOOTER */}
            <CustomerFooter />
        </div>
    );
};

export default TourListPage;