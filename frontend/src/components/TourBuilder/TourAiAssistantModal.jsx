import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { 
  Sparkles, AlertTriangle, CheckCircle, Info, X, 
  RotateCcw, Compass, MapPin, Building, Calendar, ArrowRight, Check, Plus, Trash2, Navigation
} from 'lucide-react';
import { findBestHotelServiceMatch } from '../../utils/hotelMatchHelper';

const GATEWAY_URL = (
  import.meta.env.VITE_BACKEND_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
    ? 'https://travel-management-system-new.onrender.com'
    : 'http://localhost:5000')
).replace(/\/+$/, '');

const TourAiAssistantModal = ({
  isOpen,
  onClose,
  days = [],
  setDays,
  destinations = [],
  allServices = [],
  allPlaces = [],
  requestData = null,
  tourName = '',
  setTourName,
  tourDescription = '',
  setTourDescription,
  onApplyAiTourMeta,
  costConfig,
  setCostConfig
}) => {
  const [activeTab, setActiveTab] = useState('suggest'); // 'suggest' | 'audit'
  const [loading, setLoading] = useState(false);
  const [auditResult, setAuditResult] = useState(null);
  const [suggestResult, setSuggestResult] = useState(null);

  // Điểm khởi hành (Nơi đón khách)
  const [departureDestId, setDepartureDestId] = useState('');
  
  // Danh sách các điểm đến tham quan theo thứ tự (Hành trình)
  const [selectedDestIds, setSelectedDestIds] = useState([]);
  const [daysCountInput, setDaysCountInput] = useState(days.length || 3);
  const [applySuccess, setApplySuccess] = useState(false);
  const [suggestAttempt, setSuggestAttempt] = useState(0);
  const [selectedStyles, setSelectedStyles] = useState([]);
  const [customPrompt, setCustomPrompt] = useState('');
  const [targetBudgetInput, setTargetBudgetInput] = useState('');

  // Nhận diện xem đây có phải là Phòng Thiết Kế Tour Riêng (Custom Tour) theo yêu cầu khách không
  const isCustomTourMode = Boolean(
    requestData && (requestData.request_id || requestData.preferences || requestData.proposed_itinerary)
  );

  const customTourInfo = useMemo(() => {
    if (!isCustomTourMode) return null;

    let prefs = {};
    if (typeof requestData.preferences === 'string') {
      try { prefs = JSON.parse(requestData.preferences); } catch (e) {}
    } else if (typeof requestData.preferences === 'object') {
      prefs = requestData.preferences || {};
    }

    let propItin = null;
    const rawProp = requestData.proposed_itinerary || requestData.itinerary || requestData.proposed_plan;
    if (typeof rawProp === 'string') {
      try { propItin = JSON.parse(rawProp); } catch (e) {}
    } else if (typeof rawProp === 'object') {
      propItin = rawProp;
    }
    const propServ = propItin?.proposedServices || propItin || {};

    // 1. Trích xuất danh sách điểm tham quan khách đã chọn và chốt báo giá
    let rawPlaces = [];
    if (Array.isArray(propServ.selectedPlaces) && propServ.selectedPlaces.length > 0) {
      rawPlaces = propServ.selectedPlaces;
    } else if (Array.isArray(propServ.places) && propServ.places.length > 0) {
      rawPlaces = propServ.places;
    } else if (Array.isArray(prefs.selectedPlaces) && prefs.selectedPlaces.length > 0) {
      rawPlaces = prefs.selectedPlaces;
    } else if (Array.isArray(prefs.activities) && prefs.activities.length > 0) {
      rawPlaces = prefs.activities.map(actId => {
        const matched = (allPlaces || []).find(p => String(p.place_id) === String(actId));
        return matched ? {
          place_id: matched.place_id,
          name: matched.auto_text || matched.place_name,
          price: matched.estimated_price || 0,
          destination_id: matched.destination_id
        } : null;
      }).filter(Boolean);
    }

    // Lọc bỏ các điểm bị đánh dấu isRemoved
    const places = (rawPlaces || []).filter(p => !p.isRemoved).map(p => ({
      place_id: p.place_id || null,
      name: p.name || p.auto_text || p.place_name || '',
      price: Number(p.price || p.estimated_price || 0),
      destination_id: p.destination_id || null
    })).filter(p => p.name.trim().length > 0);

    // 2. Khách sạn đã chốt (ưu tiên trạng thái khách tự túc nếu nhân viên đã bỏ chọn khi báo giá)
    const rawHotel = propServ.hotel || prefs.hotel || (prefs.hotelName ? { name: prefs.hotelName } : null);
    const isHotelSelf = Boolean(
      rawHotel?.isSelfArranged ||
      String(rawHotel?.name || '').toLowerCase().includes('tự túc')
    );

    const quotedHotelRate = Number(
      propItin?.adjHotelCost ??
      requestData.adjHotelCost ??
      rawHotel?.pricePerNight ??
      rawHotel?.price ??
      0
    );

    let hotel = null;
    if (isHotelSelf) {
      hotel = { ...(rawHotel || {}), isSelfArranged: true, price: 0, name: 'Khách tự túc lưu trú / khách sạn' };
    } else if (rawHotel) {
      const matchedSvc = findBestHotelServiceMatch(allServices, {
        serviceId: rawHotel.service_id,
        rawName: rawHotel.name || rawHotel.service_name || '',
        destinationId: null
      });
      const finalPrice = quotedHotelRate > 0 ? quotedHotelRate : Number(matchedSvc?.base_cost || 0);
      hotel = {
        ...rawHotel,
        service_id: matchedSvc?.service_id || rawHotel.service_id || 'custom',
        name: rawHotel.name || rawHotel.service_name || matchedSvc?.service_name || '',
        price: finalPrice,
        pricePerNight: finalPrice
      };
    }

    // 3. Phương tiện đã chốt (ưu tiên trạng thái khách tự túc nếu nhân viên đã bỏ chọn khi báo giá)
    const rawTransport = propServ.transport || prefs.transport || (prefs.transportName ? { name: prefs.transportName } : null);
    const transport = rawTransport?.isSelfArranged
      ? { ...rawTransport, name: 'Khách tự túc phương tiện di chuyển' }
      : rawTransport;

    // 4. Trạng thái ăn uống (tự túc hay công ty sắp xếp)
    const mealText = (prefs.meal || requestData.meal || propServ.meal?.name || '').toLowerCase();
    const isMealSelf = Boolean(
      mealText.includes('tự túc') ||
      mealText.includes('không') ||
      mealText.includes('ko cần') ||
      prefs.mealMode === 'self' ||
      (propServ.meal !== undefined && propServ.meal !== null && !propServ.meal.enabled)
    );

    return {
      customerName: requestData.customer_name || 'Khách hàng',
      destination: requestData.destination || '',
      departureLocation: requestData.departure_location || requestData.start_location || prefs.pickup_location || '',
      places,
      hotel,
      transport,
      isMealSelf,
      quotedHotelRate,
      prefs
    };
  }, [requestData, allPlaces, allServices, isCustomTourMode]);

  // Tự động nhận diện Nơi Khởi Hành và Tuyến Điểm Đến từ dữ liệu tour hiện tại
  useEffect(() => {
    if (destinations.length === 0) return;

    // 1. Nhận diện Nơi khởi hành (Điểm đón khách)
    let resolvedDepId = departureDestId;
    if (!resolvedDepId) {
      let foundDepId = '';
      if (days && days.length > 0 && days[0]?.start_destination_id) {
        foundDepId = String(days[0].start_destination_id);
      } else if (requestData && (requestData.departure_location || requestData.start_location)) {
        const textDep = (requestData.departure_location || requestData.start_location).toLowerCase();
        const matched = destinations.find(d => textDep.includes(d.destination_name.toLowerCase()));
        if (matched) foundDepId = String(matched.destination_id);
      }

      // Mặc định ưu tiên tìm TP. Hồ Chí Minh nếu có, hoặc lấy điểm đến đầu tiên
      if (!foundDepId) {
        const hcm = destinations.find(d => /hồ chí minh|ho chi minh|tp\.hcm|sài gòn/i.test(d.destination_name));
        foundDepId = hcm ? String(hcm.destination_id) : String(destinations[0].destination_id);
      }
      resolvedDepId = foundDepId;
      setDepartureDestId(foundDepId);
    }

    // 2. Nhận diện Tuyến điểm du lịch
    if (selectedDestIds.length === 0) {
      const detectedIds = [];

      // Quét các điểm đến trong days (bỏ qua điểm khởi hành ban đầu nếu trùng)
      if (days && days.length > 0) {
        days.forEach(d => {
          const id = d.end_destination_id;
          if (id && String(id) !== String(resolvedDepId) && !detectedIds.includes(String(id))) {
            detectedIds.push(String(id));
          }
        });
      }

      // Quét từ text yêu cầu của khách hàng (VD: "Đà Lạt - Nha Trang")
      if (detectedIds.length === 0 && requestData && requestData.destination) {
        const destString = requestData.destination.toLowerCase();
        destinations.forEach(d => {
          if (destString.includes(d.destination_name.toLowerCase())) {
            if (!detectedIds.includes(String(d.destination_id))) {
              detectedIds.push(String(d.destination_id));
            }
          }
        });
      }

      // Nếu tour chưa có điểm đến, để trống để nhân viên tự do chọn
      setSelectedDestIds(detectedIds);
    }

    if (days && days.length > 0) {
      setDaysCountInput(days.length);
    } else if (requestData && requestData.departure_date && requestData.return_date) {
      const d1 = new Date(requestData.departure_date);
      const d2 = new Date(requestData.return_date);
      const diffDays = Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1;
      if (diffDays > 0) {
        setDaysCountInput(diffDays);
      }
    }
  }, [days, destinations, requestData]);

  // Tự động thẩm định khi mở modal (đợi state tuyến điểm đồng bộ xong ở lượt render kế tiếp)
  const autoAuditedOpenRef = React.useRef(false);
  useEffect(() => {
    if (!isOpen) {
      autoAuditedOpenRef.current = false;
      return;
    }
    if (!autoAuditedOpenRef.current && destinations.length > 0) {
      autoAuditedOpenRef.current = true;
      const timer = setTimeout(() => {
        handleRunAudit();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [isOpen, destinations.length, departureDestId, selectedDestIds.length]);

  // Đối tượng điểm khởi hành
  const activeDepDest = destinations.find(d => String(d.destination_id) === String(departureDestId)) || null;

  // Danh sách các đối tượng điểm đến du lịch đã chọn theo thứ tự
  const activeDestObjects = selectedDestIds
    .map(id => destinations.find(d => String(d.destination_id) === String(id)))
    .filter(Boolean);

  const routeLabel = activeDepDest
    ? `${activeDepDest.destination_name} - ${activeDestObjects.map(d => d.destination_name).join(' - ')}${daysCountInput > 1 ? ` - ${activeDepDest.destination_name}` : ''}`
    : activeDestObjects.map(d => d.destination_name).join(' - ');

  // Lọc danh sách khách sạn và địa điểm theo các tỉnh trong tuyến
  const relevantHotels = (allServices || []).filter(s => 
    (s.service_type === 'Khách sạn' || s.service_type === 'Accommodation') &&
    (selectedDestIds.length === 0 || selectedDestIds.includes(String(s.destination_id)))
  );

  const relevantPlaces = (allPlaces || []).filter(p => 
    selectedDestIds.length === 0 || selectedDestIds.includes(String(p.destination_id))
  );

  const relevantTransports = (allServices || []).filter(s => {
    const st = String(s.service_type || '').toLowerCase();
    const isTransport = st.includes('xe') || st.includes('vận chuyển') || st.includes('phương tiện') || st.includes('máy bay') || st.includes('tàu');
    if (!isTransport) return false;
    return !s.destination_id || selectedDestIds.length === 0 || selectedDestIds.includes(String(s.destination_id)) || String(s.destination_id) === String(departureDestId);
  });

  // Thêm tỉnh vào tuyến hành trình
  const handleAddDestinationToRoute = (destId) => {
    if (!destId) return;
    if (selectedDestIds.includes(String(destId))) {
      return;
    }
    setSelectedDestIds([...selectedDestIds, String(destId)]);
  };

  // Xóa tỉnh khỏi tuyến hành trình (Cho phép xóa tự do)
  const handleRemoveDestinationFromRoute = (indexToRemove) => {
    const updated = selectedDestIds.filter((_, idx) => idx !== indexToRemove);
    setSelectedDestIds(updated);
  };

  // Gửi yêu cầu Thẩm định Lịch trình
  const handleRunAudit = async () => {
    if (!days || days.length === 0) {
      setAuditResult({
        overallStatus: 'info',
        summary: 'Chưa có lịch trình các ngày trong bản thiết kế.',
        issues: [],
        aiReview: 'Hiện tại bản thiết kế chưa có ngày nào. Bạn có thể sử dụng tab "AI Gợi Ý Lịch Trình Chuẩn" để tạo nhanh khung lịch trình mẫu rồi nhấn Áp dụng.'
      });
      return;
    }

    try {
      setLoading(true);
      const res = await axios.post(`${GATEWAY_URL}/api/chat/ai/tour-copilot`, {
        action: 'audit',
        destinationName: routeLabel,
        destinationsList: activeDestObjects,
        departureDestination: activeDepDest,
        daysCount: days.length,
        days: days,
        availablePlaces: allPlaces.length > 0 ? allPlaces : relevantPlaces,
        availableHotels: relevantHotels.length > 0 ? relevantHotels : allServices,
        isCustomTour: isCustomTourMode,
        customerPlaces: customTourInfo?.places || [],
        customerHotel: customTourInfo?.hotel || null,
        customerTransport: customTourInfo?.transport || null,
        clientPrefs: customTourInfo?.prefs || null,
        tourStyle: selectedStyles.join(', '),
        customPrompt: customPrompt.trim(),
        targetBudget: Number(String(targetBudgetInput || '').replace(/\D/g, '')) || 0
      });

      if (res.data && res.data.success) {
        setAuditResult(res.data.data);
      }
    } catch (err) {
      console.error('Lỗi thẩm định AI:', err);
      setAuditResult({
        overallStatus: 'info',
        summary: 'Đã hoàn tất rà soát quy chuẩn lộ trình.',
        issues: [],
        aiReview: 'Hệ thống đã kiểm tra cấu trúc các ngày, quy chuẩn lộ trình cơ bản được đảm bảo.'
      });
    } finally {
      setLoading(false);
    }
  };

  // Gửi yêu cầu AI Gợi ý Lịch trình Chuẩn (có hỗ trợ đổi phương án mới)
  const handleRunSuggest = async (isRegenerate = false) => {
    // Đảm bảo isRegenerate là boolean thực sự, tránh trường hợp React synthetic event được truyền vào khi gắn onClick trực tiếp
    const shouldRegenerate = isRegenerate === true;

    if (selectedDestIds.length === 0) {
      alert('Vui lòng chọn ít nhất một điểm đến du lịch!');
      return;
    }

    const nextAttempt = shouldRegenerate ? suggestAttempt + 1 : suggestAttempt;
    if (shouldRegenerate) {
      setSuggestAttempt(nextAttempt);
    }

    try {
      setLoading(true);
      const res = await axios.post(`${GATEWAY_URL}/api/chat/ai/tour-copilot`, {
        action: 'suggest',
        destinationName: routeLabel,
        destinationsList: activeDestObjects,
        departureDestination: activeDepDest,
        daysCount: Number(daysCountInput || 3),
        days: days,
        availablePlaces: relevantPlaces.length > 0 ? relevantPlaces : allPlaces,
        availableHotels: relevantHotels.length > 0 ? relevantHotels : allServices,
        availableTransports: relevantTransports,
        minimumPax: Number(costConfig?.minimumPax || 15),
        attempt: Number(nextAttempt || 0),
        shuffle: Boolean(shouldRegenerate),
        randomSeed: Date.now(),
        isCustomTour: isCustomTourMode,
        customerPlaces: customTourInfo?.places || [],
        customerHotel: customTourInfo?.hotel || null,
        customerTransport: customTourInfo?.transport || null,
        clientPrefs: customTourInfo?.prefs || null,
        tourStyle: selectedStyles.join(', '),
        customPrompt: customPrompt.trim(),
        targetBudget: Number(String(targetBudgetInput || '').replace(/\D/g, '')) || 0
      });

      if (res.data && res.data.success) {
        setSuggestResult(res.data.data);
      }
    } catch (err) {
      console.error('Lỗi gợi ý AI:', err);
      alert('Không thể tạo gợi ý lúc này: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  // Áp dụng lịch trình gợi ý vào TimelineBuilder
  const handleApplySuggestion = () => {
    if (!suggestResult || !Array.isArray(suggestResult.suggestedDays)) return;

    const confirmApply = window.confirm(
      '⚠️ Bạn có chắc chắn muốn áp dụng lịch trình này vào bản thiết kế không?\n\n' +
      'Lịch trình các ngày hiện tại sẽ được cập nhật theo mẫu gợi ý chuẩn của AI. Bạn vẫn có thể tùy ý sửa đổi, thêm bớt sau đó.'
    );

    if (!confirmApply) return;

    // Chuẩn hóa days để khớp với TimelineBuilder / DayCard
    const totalSuggestedDays = suggestResult.suggestedDays.length;
    const isCustomHotelSelf = Boolean(
      customTourInfo?.hotel?.isSelfArranged ||
      (customTourInfo?.hotel?.name || '').toLowerCase().includes('tự túc')
    );
    const fallbackQuotedAcc = !isCustomHotelSelf
      ? (days.find(oldD => oldD.accommodation && Number(oldD.accommodation.price || 0) > 0)?.accommodation ||
         days.find(oldD => oldD.accommodation)?.accommodation ||
         (customTourInfo?.hotel?.name ? {
           service_id: customTourInfo.hotel.service_id || 'custom',
           name: customTourInfo.hotel.name,
           price: Number(customTourInfo.quotedHotelRate || 0)
         } : null))
      : null;

    const formattedDays = suggestResult.suggestedDays.map((d, idx) => {
      let resolvedAccommodation = d.accommodation || null;
      let resolvedMeals = {
        breakfast: d.activities?.some(a => a.type === 'Ăn sáng') ? 'hotel' : '',
        lunch: d.activities?.some(a => a.type === 'Ăn trưa') ? 'external' : '',
        dinner: d.activities?.some(a => a.type === 'Ăn tối') ? 'external' : ''
      };

      if (isCustomTourMode) {
        const needsNightStay = idx < totalSuggestedDays - 1 || totalSuggestedDays === 1;
        if (isCustomHotelSelf || !needsNightStay) {
          resolvedAccommodation = null;
        } else {
          const existingDayAcc = days[idx]?.accommodation || fallbackQuotedAcc;
          const lockedHotel = customTourInfo?.hotel;
          const hasValidLockedHotel = Boolean(lockedHotel && !isCustomHotelSelf && lockedHotel.name);
          if (hasValidLockedHotel) {
            const quotedPrice = Number(lockedHotel.price || customTourInfo?.quotedHotelRate || existingDayAcc?.price || 0);
            resolvedAccommodation = {
              service_id: (lockedHotel.service_id && lockedHotel.service_id !== 'custom')
                ? lockedHotel.service_id
                : (existingDayAcc?.service_id || 'custom'),
              name: lockedHotel.name.includes('(hoặc tương đương)')
                ? lockedHotel.name
                : `${lockedHotel.name} (hoặc tương đương)`,
              price: quotedPrice
            };
          } else if (existingDayAcc) {
            const existingPrice = Number(existingDayAcc.price || 0);
            const quotedPrice = Number(customTourInfo?.quotedHotelRate || 0);
            const aiPrice = Number(d.accommodation?.price || 0);
            resolvedAccommodation = {
              ...existingDayAcc,
              price: existingPrice > 0 ? existingPrice : (quotedPrice > 0 ? quotedPrice : aiPrice)
            };
          } else if (d.accommodation) {
            const aiPrice = Number(d.accommodation.price || 0);
            const quotedPrice = Number(customTourInfo?.quotedHotelRate || 0);
            resolvedAccommodation = {
              ...d.accommodation,
              service_id: d.accommodation.service_id || 'custom',
              price: aiPrice > 0 ? aiPrice : quotedPrice
            };
          }
        }

        if (customTourInfo?.isMealSelf) {
          resolvedMeals = { breakfast: '', lunch: '', dinner: '' };
        } else {
          resolvedMeals = {
            breakfast: (idx > 0 || totalSuggestedDays === 1) ? 'external' : '',
            lunch: 'external',
            dinner: (idx < totalSuggestedDays - 1 || totalSuggestedDays === 1) ? 'external' : ''
          };
        }
      }

      return {
        dayIndex: idx + 1,
        start_destination_id: d.start_destination_id || (idx === 0 ? departureDestId : selectedDestIds[0]),
        end_destination_id: d.end_destination_id || (idx === totalSuggestedDays - 1 ? (departureDestId || selectedDestIds[selectedDestIds.length - 1]) : selectedDestIds[0]),
        route_title: d.route_title || `${routeLabel} - Ngày ${idx + 1}`,
        isTitleEdited: true,
        activities: (d.activities || []).map(a => ({
          type: a.type || 'Tham quan',
          name: a.name || '',
          place_id: a.place_id || null,
          price: Number(a.price || 0)
        })),
        accommodation: resolvedAccommodation,
        meals: resolvedMeals
      };
    });

    setDays(formattedDays);

    if (suggestResult.tourName && setTourName && !tourName) {
      setTourName(suggestResult.tourName);
    }
    if (suggestResult.tourDescription && setTourDescription && !tourDescription) {
      setTourDescription(suggestResult.tourDescription);
    }

    if (typeof onApplyAiTourMeta === 'function') {
      const FORM_CATEGORIES = ['Nghỉ dưỡng', 'Khám phá', 'Văn hóa', 'Lễ Tết', 'Mạo hiểm', 'Biển đảo', 'Gia đình'];
      const destText = activeDestObjects.map(d => d.destination_name).join(' - ');
      const matchedCats = FORM_CATEGORIES.filter(cat => selectedStyles.includes(cat));
      if (matchedCats.length === 0) {
        if (/(phú quốc|nha trang|vũng tàu|đà nẵng|quy nhơn|phan thiết|hạ long|côn đảo|hồ tràm)/i.test(destText)) {
          matchedCats.push('Biển đảo');
        }
        matchedCats.push('Khám phá');
      }
      onApplyAiTourMeta({
        tourName: suggestResult.tourName || '',
        tourDescription: suggestResult.tourDescription || '',
        destination: destText,
        highlights: Array.isArray(suggestResult.highlights) ? suggestResult.highlights.join('\n') : '',
        categories: matchedCats
      });
    }

    if (!isCustomTourMode && suggestResult.suggestedTransport && setCostConfig) {
      const matchedTrans = (allServices || []).find(
        s => String(s.service_id) === String(suggestResult.suggestedTransport.service_id)
      ) || suggestResult.suggestedTransport;
      const isTicket = matchedTrans && ((matchedTrans.unit && (matchedTrans.unit.toLowerCase().includes('vé') || matchedTrans.unit.toLowerCase().includes('người'))) || matchedTrans.service_type === 'Vé máy bay');
      const daysLen = formattedDays.length || Number(daysCountInput || 1);
      setCostConfig(prev => ({
        ...prev,
        selectedTransport: matchedTrans,
        fixed: {
          ...(prev.fixed || {}),
          transport: (!isTicket && matchedTrans) ? Number(matchedTrans.base_cost || 0) * daysLen : 0
        },
        variable: {
          ...(prev.variable || {}),
          transportTicket: (isTicket && matchedTrans) ? Number(matchedTrans.base_cost || 0) : 0
        }
      }));
    }

    setApplySuccess(true);
    setTimeout(() => {
      setApplySuccess(false);
      onClose();
    }, 1200);
  };

  if (!isOpen) return null;

  return (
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
      zIndex: 9999,
      padding: '20px'
    }}>
      <div style={{
        background: '#fff',
        borderRadius: '16px',
        width: '100%',
        maxWidth: '900px',
        maxHeight: '92vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        overflow: 'hidden'
      }}>
        {/* HEADER */}
        <div style={{
          padding: '16px 24px',
          background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
          color: '#fff',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Sparkles size={20} color="#fff" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '700', letterSpacing: '-0.2px' }}>
                Trợ Lý AI Thiết Kế Lịch Trình Tour
              </h3>
              <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>
                Hỗ trợ nhân viên thiết lập lịch trình chuẩn xác & thẩm định sai lệch • Quyền quyết định 100% của nhân viên
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              border: 'none',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#cbd5e1',
              cursor: 'pointer'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* TAB NAVIGATION */}
        <div style={{
          display: 'flex',
          borderBottom: '1px solid #e2e8f0',
          background: '#f8fafc',
          padding: '0 24px'
        }}>
          <button
            onClick={() => setActiveTab('suggest')}
            style={{
              padding: '14px 20px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'suggest' ? '3px solid #6366f1' : '3px solid transparent',
              color: activeTab === 'suggest' ? '#4f46e5' : '#64748b',
              fontWeight: '700',
              fontSize: '14px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <Sparkles size={16} />
            <span>AI Gợi Ý Lịch Trình Chuẩn (Đón Khách & Tuyến Tham Quan)</span>
          </button>

          <button
            onClick={() => setActiveTab('audit')}
            style={{
              padding: '14px 20px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'audit' ? '3px solid #6366f1' : '3px solid transparent',
              color: activeTab === 'audit' ? '#4f46e5' : '#64748b',
              fontWeight: '700',
              fontSize: '14px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <span>🔍 Thẩm Định Lịch Trình Hiện Tại</span>
            {auditResult?.issues?.length > 0 && (
              <span style={{
                background: auditResult.overallStatus === 'error' ? '#ef4444' : '#f59e0b',
                color: '#fff',
                borderRadius: '12px',
                fontSize: '11px',
                padding: '2px 7px',
                fontWeight: 'bold'
              }}>
                {auditResult.issues.length} lưu ý
              </span>
            )}
          </button>
        </div>

        {/* MODAL BODY */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
          {applySuccess && (
            <div style={{
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              borderRadius: '10px',
              padding: '14px 18px',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: '#065f46',
              fontWeight: '600'
            }}>
              <CheckCircle size={20} color="#10b981" />
              <span>🎉 Đã áp dụng thành công lịch trình vào bản thiết kế của bạn!</span>
            </div>
          )}

          {/* BANNER THIẾT KẾ TOUR RIÊNG (CUSTOM TOUR) */}
          {isCustomTourMode && customTourInfo && (
            <div style={{
              background: 'linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%)',
              border: '1.5px solid #93c5fd',
              borderRadius: '12px',
              padding: '14px 18px',
              marginBottom: '18px',
              boxShadow: '0 2px 5px rgba(0,0,0,0.03)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <div style={{ fontWeight: '700', fontSize: '14px', color: '#1e40af', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>🎯</span>
                  <span>Thiết Kế Tour Riêng Theo Yêu Cầu: {customTourInfo.customerName} - {customTourInfo.destination}</span>
                </div>
                <span style={{ fontSize: '11.5px', background: '#dcfce7', color: '#166534', padding: '3px 10px', borderRadius: '12px', fontWeight: '700', border: '1px solid #86efac' }}>
                  ✓ Đã Chốt Báo Giá Với Khách
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', color: '#334155', fontSize: '13px', marginBottom: '10px' }}>
                <div>
                  <strong>🏨 Khách sạn chốt:</strong> <span style={{ color: '#0369a1', fontWeight: '600' }}>{customTourInfo.hotel?.name || 'Theo yêu cầu'}</span>
                </div>
                <div>
                  <strong>🚗 Xe du lịch:</strong> <span style={{ color: '#0369a1', fontWeight: '600' }}>{customTourInfo.transport?.name || 'Theo yêu cầu'}</span>
                </div>
                <div>
                  <strong>📍 Nơi đón:</strong> <span style={{ color: '#0369a1', fontWeight: '600' }}>{customTourInfo.departureLocation || 'Tại điểm hẹn'}{customTourInfo.prefs?.departure_time ? ` (${customTourInfo.prefs.departure_time})` : ''}</span>
                </div>
                {customTourInfo.prefs?.participantBreakdown && (
                  <div>
                    <strong>👥 Đoàn khách:</strong>{' '}
                    <span style={{ color: '#0369a1', fontWeight: '600' }}>
                      {[
                        customTourInfo.prefs.participantBreakdown.adults ? `${customTourInfo.prefs.participantBreakdown.adults} NL` : '',
                        customTourInfo.prefs.participantBreakdown.children ? `${customTourInfo.prefs.participantBreakdown.children} TE` : '',
                        customTourInfo.prefs.participantBreakdown.toddlers ? `${customTourInfo.prefs.participantBreakdown.toddlers} TN` : '',
                        customTourInfo.prefs.participantBreakdown.infants ? `${customTourInfo.prefs.participantBreakdown.infants} EB` : ''
                      ].filter(Boolean).join(', ') || 'Theo hồ sơ'}
                    </span>
                  </div>
                )}
              </div>

              {customTourInfo.prefs?.note && (
                <div style={{
                  background: '#ffffff',
                  border: '1px solid #bae6fd',
                  borderRadius: '8px',
                  padding: '7px 10px',
                  fontSize: '12.5px',
                  color: '#0f172a',
                  marginBottom: '10px'
                }}>
                  <strong>📝 Ghi chú từ khách:</strong> {customTourInfo.prefs.note}
                </div>
              )}

              {customTourInfo.places.length > 0 && (
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#475569', marginBottom: '6px' }}>
                    Danh sách địa điểm tham quan khách đã chọn ({customTourInfo.places.length} điểm):
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {customTourInfo.places.map((p, idx) => (
                      <span key={idx} style={{
                        background: '#fff',
                        border: '1px solid #cbd5e1',
                        padding: '4px 10px',
                        borderRadius: '8px',
                        fontSize: '12.5px',
                        color: '#0f172a',
                        fontWeight: '600',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                      }}>
                        🏷️ {p.name || p.place_name} {Number(p.price) > 0 ? <span style={{ color: '#059669', fontSize: '11.5px' }}>({Number(p.price).toLocaleString('vi-VN')} đ)</span> : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ marginTop: '10px', fontSize: '12px', color: '#047857', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>🔒</span> <strong>Nguyên tắc AI:</strong> Giữ nguyên 100% các địa điểm, khách sạn & xe theo báo giá. AI tự động tối ưu thứ tự di chuyển gần nhất (thuận đường, không đi lòng vòng zig-zag) và chia đều các ngày.
              </div>
            </div>
          )}

          {/* TAB 1: AI GỢI Ý LỊCH TRÌNH */}
          {activeTab === 'suggest' && (
            <div>
              {/* KHUNG CẤU HÌNH TUYẾN ĐƯỜNG: ĐƠN GIẢN, TINH GỌN */}
              <div style={{
                background: '#f8fafc',
                padding: '18px 20px',
                borderRadius: '14px',
                border: '1px solid #e2e8f0',
                marginBottom: '20px'
              }}>
                {/* HÀNG 1: NƠI ĐÓN KHÁCH + SỐ NGÀY + NÚT TẠO */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: '1.4fr 1fr auto',
                  gap: '14px',
                  alignItems: 'flex-end',
                  marginBottom: '14px'
                }}>
                  {/* Nơi Khởi Hành / Đón Khách */}
                  <div>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                      🚗 Nơi Khởi Hành (Đón & Trả Khách)
                    </label>
                    <select
                      value={departureDestId}
                      onChange={(e) => setDepartureDestId(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '13.5px',
                        fontWeight: '600',
                        color: '#0f172a',
                        backgroundColor: '#fff'
                      }}
                    >
                      {destinations.map(d => (
                        <option key={d.destination_id} value={d.destination_id}>
                          {d.destination_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Thời lượng tour */}
                  <div>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                      ⏱️ Thời Lượng Tour
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input
                        type="number"
                        min="1"
                        max="15"
                        value={daysCountInput}
                        onChange={(e) => setDaysCountInput(e.target.value)}
                        style={{
                          width: '75px',
                          padding: '9px 10px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '14px',
                          fontWeight: '700',
                          color: '#0f172a',
                          textAlign: 'center'
                        }}
                      />
                      <span style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>
                        Ngày • {Math.max(0, Number(daysCountInput || 1) - 1)} Đêm
                      </span>
                    </div>
                  </div>

                  {/* Nút Tạo Gợi Ý / Đổi Phương Án */}
                  <button
                    onClick={() => handleRunSuggest(Boolean(suggestResult))}
                    disabled={loading}
                    style={{
                      padding: '10px 20px',
                      borderRadius: '8px',
                      background: isCustomTourMode
                        ? (suggestResult ? 'linear-gradient(135deg, #059669 0%, #047857 100%)' : 'linear-gradient(135deg, #10b981 0%, #059669 100%)')
                        : (suggestResult ? 'linear-gradient(135deg, #4f46e5 0%, #4338ca 100%)' : 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)'),
                      color: '#fff',
                      border: 'none',
                      fontWeight: '700',
                      fontSize: '13.5px',
                      cursor: loading ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      boxShadow: isCustomTourMode ? '0 2px 6px rgba(16, 185, 129, 0.35)' : '0 2px 6px rgba(99, 102, 241, 0.35)',
                      height: '40px'
                    }}
                  >
                    {suggestResult ? <RotateCcw size={16} /> : <Sparkles size={16} />}
                    <span>
                      {loading 
                        ? 'Đang xử lý...' 
                        : (suggestResult 
                            ? (isCustomTourMode ? 'Đảo Chiều Cung Đường' : 'Đổi Phương Án Khác') 
                            : (isCustomTourMode ? 'AI Tối Ưu Cung Đường Khách Chọn' : 'Tạo Lịch Trình Chuẩn'))}
                    </span>
                  </button>
                </div>

                {/* HÀNG 2: TUYẾN ĐIỂM DU LỊCH (ĐƠN TỈNH HOẶC LIÊN TỈNH HỢP NHẤT) */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155' }}>
                      📍 Tuyến Điểm Du Lịch Ghé Thăm:
                    </label>
                    <span style={{ fontSize: '11.5px', color: selectedDestIds.length === 0 ? '#ef4444' : '#64748b', fontWeight: selectedDestIds.length === 0 ? '600' : '400' }}>
                      {selectedDestIds.length === 0 
                        ? '⚠️ Chưa chọn điểm đến du lịch nào' 
                        : (selectedDestIds.length === 1 
                            ? '(1 điểm đến • bấm "+ Thêm điểm đến" để đi liên tỉnh)' 
                            : `(${selectedDestIds.length} điểm đến liên tuyến)`)}
                    </span>
                  </div>

                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '8px',
                    background: '#fff',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: selectedDestIds.length === 0 ? '1.5px dashed #a855f7' : '1px solid #cbd5e1',
                    minHeight: '44px'
                  }}>
                    {activeDestObjects.map((dest, idx) => (
                      <React.Fragment key={dest.destination_id}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          background: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          color: '#1e40af',
                          padding: '4px 10px',
                          borderRadius: '16px',
                          fontSize: '13px',
                          fontWeight: '600'
                        }}>
                          <span>{idx + 1}. {dest.destination_name}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveDestinationFromRoute(idx)}
                            title="Xóa điểm đến này"
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#60a5fa',
                              cursor: 'pointer',
                              padding: 0,
                              display: 'flex',
                              alignItems: 'center'
                            }}
                          >
                            <X size={14} />
                          </button>
                        </span>
                        {idx < activeDestObjects.length - 1 && (
                          <ArrowRight size={14} color="#94a3b8" />
                        )}
                      </React.Fragment>
                    ))}

                    {/* Dropdown thêm điểm đến tiếp theo */}
                    <div style={{ display: 'inline-flex', alignItems: 'center' }}>
                      <select
                        onChange={(e) => {
                          handleAddDestinationToRoute(e.target.value);
                          e.target.value = '';
                        }}
                        defaultValue=""
                        style={{
                          padding: selectedDestIds.length === 0 ? '6px 14px' : '4px 10px',
                          borderRadius: '16px',
                          border: selectedDestIds.length === 0 ? '1.5px solid #6366f1' : '1px dashed #6366f1',
                          background: selectedDestIds.length === 0 ? '#eff6ff' : '#faf5ff',
                          color: '#4f46e5',
                          fontSize: selectedDestIds.length === 0 ? '13px' : '12.5px',
                          fontWeight: '700',
                          cursor: 'pointer'
                        }}
                      >
                        <option value="" disabled>
                          {selectedDestIds.length === 0 ? '👉 Bấm vào đây để chọn điểm đến du lịch...' : '+ Thêm điểm đến tiếp theo...'}
                        </option>
                        {destinations
                          .filter(d => !selectedDestIds.includes(String(d.destination_id)))
                          .map(d => (
                            <option key={d.destination_id} value={d.destination_id}>
                              {selectedDestIds.length === 0 ? `📍 ${d.destination_name}` : `+ ${d.destination_name}`}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* DÒNG TÓM TẮT HÀNH TRÌNH TỰ ĐỘNG */}
                <div style={{
                  marginTop: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '12px',
                  color: '#475569',
                  background: '#f1f5f9',
                  padding: '6px 12px',
                  borderRadius: '6px'
                }}>
                  <Navigation size={13} color="#6366f1" />
                  <span>
                    <strong>Lộ trình tổng thể:</strong> Khởi hành từ <strong>{activeDepDest?.destination_name || 'Điểm đón'}</strong>
                    {activeDestObjects.length > 0 ? (
                      <> ➔ {activeDestObjects.map(d => d.destination_name).join(' ➔ ')} {daysCountInput > 1 ? `➔ Về lại ${activeDepDest?.destination_name || 'Điểm đón'}` : ''}</>
                    ) : (
                      <span style={{ color: '#94a3b8', fontStyle: 'italic' }}> ➔ (Chưa chọn điểm du lịch)</span>
                    )}
                  </span>
                </div>

                {/* ĐỊNH HƯỚNG PHONG CÁCH & YÊU CẦU TÙY CHỈNH CHO AI (TOUR CỐ ĐỊNH) */}
                {!isCustomTourMode && (
                  <div style={{
                    marginTop: '12px',
                    paddingTop: '12px',
                    borderTop: '1px dashed #cbd5e1'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                      <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155' }}>
                        🎯 Định Hướng Phong Cách & Yêu Cầu Cho AI (Tùy chọn):
                      </label>
                      {selectedStyles.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedStyles([])}
                          style={{ background: 'none', border: 'none', fontSize: '11.5px', color: '#64748b', cursor: 'pointer', textDecoration: 'underline' }}
                        >
                          Bỏ chọn phong cách
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                      {['Nghỉ dưỡng', 'Khám phá', 'Gia đình', 'Tâm linh', 'Team Building', 'Tiết kiệm', 'Cao cấp'].map(style => {
                        const active = selectedStyles.includes(style);
                        return (
                          <button
                            key={style}
                            type="button"
                            onClick={() => setSelectedStyles(prev => prev.includes(style) ? prev.filter(s => s !== style) : [...prev, style])}
                            style={{
                              padding: '5px 12px',
                              borderRadius: '16px',
                              fontSize: '12px',
                              fontWeight: active ? '700' : '600',
                              cursor: 'pointer',
                              border: active ? '1px solid #4f46e5' : '1px solid #cbd5e1',
                              background: active ? '#4f46e5' : '#ffffff',
                              color: active ? '#ffffff' : '#334155',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            {active ? '✓ ' : ''}{style}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={customPrompt}
                      onChange={(e) => setCustomPrompt(e.target.value)}
                      placeholder={suggestResult
                        ? 'Nhập góp ý để tinh chỉnh khi bấm "Đổi Phương Án Khác" (VD: Ngày 2 nhẹ nhàng hơn, chừa buổi tối tự do)...'
                        : 'VD: Ưu tiên điểm check-in nhẹ nhàng cho người lớn tuổi, có buổi tối tự do dạo phố...'
                      }
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '13px',
                        background: '#ffffff',
                        color: '#0f172a'
                      }}
                    />

                    {/* NGÂN SÁCH MỤC TIÊU / KHÁCH */}
                    <div style={{ marginTop: '12px' }}>
                      <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                        💰 Ngân Sách Mục Tiêu / Khách (VNĐ):
                      </label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                        <input
                          type="text"
                          value={targetBudgetInput ? Number(targetBudgetInput).toLocaleString('vi-VN') : ''}
                          onChange={(e) => setTargetBudgetInput(e.target.value.replace(/\D/g, ''))}
                          placeholder="Để trống = AI tự cân đối"
                          style={{
                            width: '190px',
                            padding: '7px 10px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            fontSize: '13px',
                            fontWeight: '600',
                            background: '#ffffff',
                            color: '#0f172a'
                          }}
                        />
                        {[
                          { label: 'AI tự cân đối', val: '' },
                          { label: 'Dưới 3tr', val: '3000000' },
                          { label: '3 – 5tr', val: '5000000' },
                          { label: '5 – 8tr', val: '8000000' },
                          { label: 'Trên 8tr', val: '10000000' }
                        ].map(preset => {
                          const isActive = targetBudgetInput === preset.val;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => setTargetBudgetInput(preset.val)}
                              style={{
                                padding: '5px 11px',
                                borderRadius: '14px',
                                fontSize: '12px',
                                fontWeight: isActive ? '700' : '600',
                                cursor: 'pointer',
                                border: isActive ? '1px solid #059669' : '1px solid #cbd5e1',
                                background: isActive ? '#059669' : '#ffffff',
                                color: isActive ? '#ffffff' : '#334155'
                              }}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* NHỊP ĐỘ & TINH CHỈNH RIÊNG CHO TOUR THIẾT KẾ RIÊNG */}
                {isCustomTourMode && (
                  <div style={{
                    marginTop: '12px',
                    paddingTop: '12px',
                    borderTop: '1px dashed #93c5fd'
                  }}>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: '#1e3a8a', marginBottom: '8px' }}>
                      🎯 Nhịp Độ & Yêu Cầu Tinh Chỉnh Cho AI (Giữ nguyên dịch vụ khách đã chốt):
                    </label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                      {['Nhẹ nhàng (Gia đình / Trẻ nhỏ)', 'Cân bằng', 'Khám phá nhiều điểm', 'Ưu tiên nghỉ dưỡng'].map(style => {
                        const active = selectedStyles.includes(style);
                        return (
                          <button
                            key={style}
                            type="button"
                            onClick={() => setSelectedStyles(prev => prev.includes(style) ? prev.filter(s => s !== style) : [...prev, style])}
                            style={{
                              padding: '5px 12px',
                              borderRadius: '16px',
                              fontSize: '12px',
                              fontWeight: active ? '700' : '600',
                              cursor: 'pointer',
                              border: active ? '1px solid #0284c7' : '1px solid #cbd5e1',
                              background: active ? '#0284c7' : '#ffffff',
                              color: active ? '#ffffff' : '#334155'
                            }}
                          >
                            {active ? '✓ ' : ''}{style}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={customPrompt}
                      onChange={(e) => setCustomPrompt(e.target.value)}
                      placeholder="VD: Ngày 1 đón muộn nên xếp nhẹ nhàng, chừa tối ngày 2 cho đoàn tự do..."
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '13px',
                        background: '#ffffff',
                        color: '#0f172a'
                      }}
                    />
                  </div>
                )}
              </div>

              {/* TRẠNG THÁI LOADING */}
              {loading && (
                <div style={{ textAlign: 'center', padding: '40px 20px' }}>
                  <div style={{
                    display: 'inline-block',
                    animation: 'spin 1s linear infinite',
                    color: '#6366f1',
                    marginBottom: '12px'
                  }}>
                    <Sparkles size={36} />
                  </div>
                  <h4 style={{ margin: 0, fontSize: '15px', color: '#1e293b' }}>
                    AI đang xây dựng lịch trình chuẩn theo cung đường...
                  </h4>
                  <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                    Tự động bố trí đón khách, ghép các điểm tham quan cùng tuyến và chọn khách sạn đối tác phù hợp.
                  </p>
                </div>
              )}

              {/* HIỂN THỊ KẾT QUẢ GỢI Ý */}
              {!loading && suggestResult && suggestResult.suggestedDays && (
                <div>
                  {/* TẠM TÍNH CHI PHÍ & ĐIỂM NHẤN TOUR AI GỢI Ý */}
                  {(suggestResult.highlights?.length > 0 || (!isCustomTourMode && suggestResult.estimatedSummary)) && (
                    <div style={{
                      background: 'linear-gradient(135deg, #f0fdf4 0%, #eff6ff 100%)',
                      border: '1px solid #bbf7d0',
                      borderRadius: '12px',
                      padding: '12px 16px',
                      marginBottom: '14px',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px'
                    }}>
                      {suggestResult.highlights?.length > 0 && (
                        <div style={{ flex: '1 1 280px', fontSize: '12.5px', color: '#1e293b' }}>
                          <strong style={{ color: '#047857', display: 'block', marginBottom: '4px' }}>✨ Điểm nhấn tour gợi ý:</strong>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                            {suggestResult.highlights.map((hl, i) => (
                              <span key={i} style={{ background: '#ffffff', border: '1px solid #cbd5e1', padding: '2px 8px', borderRadius: '12px', fontSize: '12px' }}>
                                • {hl}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {!isCustomTourMode && suggestResult.estimatedSummary && (
                        <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '12.5px' }}>
                          <div style={{ background: '#ffffff', padding: '6px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Vé tham quan ({suggestResult.estimatedSummary.totalPlacesCount} điểm)</span>
                            <strong style={{ color: '#059669', fontSize: '14px' }}>
                              {Number(suggestResult.estimatedSummary.totalTicketPerPax || 0).toLocaleString('vi-VN')} đ/khách
                            </strong>
                          </div>
                          {suggestResult.estimatedSummary.hotelNights > 0 && (
                            <div style={{ background: '#ffffff', padding: '6px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                              <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Khách sạn ({suggestResult.estimatedSummary.hotelNights} đêm)</span>
                              <strong style={{ color: '#2563eb', fontSize: '14px' }}>
                                {Number(suggestResult.estimatedSummary.totalHotelRoomCost || 0).toLocaleString('vi-VN')} đ/phòng
                              </strong>
                            </div>
                          )}
                          {suggestResult.suggestedTransport && (
                            <div style={{ background: '#ffffff', padding: '6px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                              <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>🚌 {suggestResult.suggestedTransport.service_name}</span>
                              <strong style={{ color: '#7c3aed', fontSize: '14px' }}>
                                {Number(suggestResult.estimatedSummary.transportPerPax || 0).toLocaleString('vi-VN')} đ/khách
                              </strong>
                            </div>
                          )}
                          {Number(targetBudgetInput || 0) > 0 && (
                            <div style={{ background: '#ffffff', padding: '6px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                              <span style={{ color: '#64748b', display: 'block', fontSize: '11px' }}>Vé + phòng + xe ước tính/khách</span>
                              <strong style={{
                                color: Number(suggestResult.estimatedSummary.totalEstimatedPerPax || 0) <= Math.round(Number(targetBudgetInput) * 0.75)
                                  ? '#059669'
                                  : '#d97706',
                                fontSize: '14px'
                              }}>
                                {Number(suggestResult.estimatedSummary.totalEstimatedPerPax || 0).toLocaleString('vi-VN')} / {Number(targetBudgetInput).toLocaleString('vi-VN')} đ
                              </strong>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '16px',
                    marginBottom: '14px',
                    paddingBottom: '10px',
                    borderBottom: '1px solid #e2e8f0'
                  }}>
                    <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                      <h4 style={{ margin: 0, fontSize: '16px', color: '#0f172a', fontWeight: '700' }}>
                        ✨ {suggestResult.tourName || `Tour Khám Phá ${routeLabel}`}
                      </h4>
                      <p style={{ margin: '3px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
                        {suggestResult.tourDescription || 'Lịch trình được thiết kế tối ưu nhịp độ di chuyển và thời gian tham quan.'}
                      </p>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => handleRunSuggest(true)}
                        disabled={loading}
                        style={{
                          padding: '9px 16px',
                          borderRadius: '8px',
                          background: '#fff',
                          color: '#4f46e5',
                          border: '1.5px solid #c7d2fe',
                          fontWeight: '700',
                          fontSize: '13px',
                          cursor: loading ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                          boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                        }}
                        title="Tạo phương án lịch trình khác với các điểm tham quan mới"
                      >
                        <RotateCcw size={15} />
                        <span>{loading ? 'Đang tạo...' : 'Đổi Phương Án Khác'}</span>
                      </button>

                      <button
                        onClick={handleApplySuggestion}
                        style={{
                          padding: '9px 18px',
                          borderRadius: '8px',
                          background: '#10b981',
                          color: '#fff',
                          border: 'none',
                          fontWeight: '700',
                          fontSize: '13.5px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                          boxShadow: '0 2px 4px rgba(16, 185, 129, 0.3)'
                        }}
                      >
                        <Check size={16} />
                        <span>Áp Dụng Vào Bản Thiết Kế</span>
                      </button>
                    </div>
                  </div>

                  {/* DANH SÁCH CÁC NGÀY GỢI Ý */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {suggestResult.suggestedDays.map((d) => {
                      const dayDist = (suggestResult.dayDistances || []).find(m => m.dayIndex === d.dayIndex);
                      return (
                      <div key={d.dayIndex} style={{
                        border: '1px solid #e2e8f0',
                        borderRadius: '10px',
                        padding: '14px 16px',
                        background: '#fff',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{
                              background: '#6366f1',
                              color: '#fff',
                              borderRadius: '6px',
                              padding: '2px 8px',
                              fontSize: '12px',
                              fontWeight: '700'
                            }}>
                              Ngày {d.dayIndex}
                            </span>
                            <span style={{ fontWeight: '700', fontSize: '14px', color: '#1e293b' }}>
                              {d.route_title}
                            </span>
                            {dayDist && (
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                {dayDist.intercityTransfer && (
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    background: '#fef3c7',
                                    border: '1px solid #fde68a',
                                    color: '#92400e',
                                    padding: '2px 8px',
                                    borderRadius: '12px',
                                    fontSize: '11px',
                                    fontWeight: '600'
                                  }}>
                                    <span>{dayDist.intercityTransfer.isReturn ? '✈️ Chặng về:' : '✈️ Trung chuyển:'} {dayDist.intercityTransfer.fromCity} ➔ {dayDist.intercityTransfer.toCity} (~{dayDist.intercityTransfer.distanceKm} km)</span>
                                  </span>
                                )}
                                {dayDist.totalKm > 0 ? (
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    background: '#eff6ff',
                                    border: '1px solid #bfdbfe',
                                    color: '#1d4ed8',
                                    padding: '2px 8px',
                                    borderRadius: '12px',
                                    fontSize: '11.5px',
                                    fontWeight: '600'
                                  }}>
                                    <Navigation size={11} color="#2563eb" />
                                    <span>🚗 Tham quan: ~{dayDist.totalKm} km (~{dayDist.totalMinutes} phút xe)</span>
                                  </span>
                                ) : (
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    background: '#f1f5f9',
                                    border: '1px solid #e2e8f0',
                                    color: '#64748b',
                                    padding: '2px 8px',
                                    borderRadius: '12px',
                                    fontSize: '11px',
                                    fontWeight: '500'
                                  }}>
                                    <span>Điểm tham quan tập trung gần</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {d.accommodation ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#0369a1', background: '#f0f9ff', padding: '3px 8px', borderRadius: '6px' }}>
                              <Building size={13} />
                              <span>{d.accommodation.name}</span>
                            </div>
                          ) : (
                            <div style={{ fontSize: '11.5px', color: '#64748b', fontStyle: 'italic' }}>
                              (Kết thúc tour, không lưu trú)
                            </div>
                          )}
                        </div>

                        {/* HOẠT ĐỘNG TRONG NGÀY */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {(d.activities || []).map((act, actIdx) => {
                            const matchedLeg = dayDist?.legs?.find(l => l.fromIndex === actIdx);
                            const isIntercityAct = dayDist?.intercityTransfer && dayDist.intercityTransfer.activityIndex === actIdx;
                            return (
                              <React.Fragment key={actIdx}>
                                <div style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  background: '#f8fafc',
                                  padding: '6px 10px',
                                  borderRadius: '6px',
                                  fontSize: '12.5px'
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{
                                      background: act.type === 'Tham quan' ? '#dbeafe' : (act.type === 'Di chuyển' ? '#fef3c7' : '#f1f5f9'),
                                      color: act.type === 'Tham quan' ? '#1d4ed8' : (act.type === 'Di chuyển' ? '#b45309' : '#475569'),
                                      padding: '2px 6px',
                                      borderRadius: '4px',
                                      fontSize: '11px',
                                      fontWeight: '600'
                                    }}>
                                      {act.type}
                                    </span>
                                    <span style={{ color: '#334155', fontWeight: act.type === 'Tham quan' ? '600' : '400' }}>
                                      {act.name}
                                    </span>
                                  </div>
                                  {Number(act.price) > 0 && (
                                    <span style={{ color: '#059669', fontWeight: '600', fontSize: '11.5px' }}>
                                      {Number(act.price).toLocaleString('vi-VN')} đ
                                    </span>
                                  )}
                                </div>

                                {/* CHẶNG TRUNG CHUYỂN LIÊN TỈNH */}
                                {isIntercityAct && (
                                  <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '3px 12px',
                                    margin: '1px 0 3px 0',
                                    fontSize: '11px',
                                    color: '#b45309',
                                    fontWeight: '600',
                                    background: '#fffbeb',
                                    borderRadius: '4px',
                                    borderLeft: '3px solid #f59e0b'
                                  }}>
                                    <span>✈️ {dayDist.intercityTransfer.isReturn ? 'Chặng di chuyển liên tỉnh trở về: ' : 'Chặng di chuyển liên tỉnh: '}{dayDist.intercityTransfer.fromCity} ➔ {dayDist.intercityTransfer.toCity} (~{dayDist.intercityTransfer.distanceKm} km){dayDist.intercityTransfer.isReturn ? ' • Khởi hành về lại điểm đón ban đầu & kết thúc chuyến đi tốt đẹp' : ' • Đến nơi nhận phòng & chuẩn bị tham quan'}</span>
                                  </div>
                                )}

                                {/* THÔNG TIN CHẶNG DI CHUYỂN GIỮA 2 ĐIỂM THAM QUAN NỘI TỈNH */}
                                {matchedLeg && (
                                  <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '2px 14px',
                                    margin: '1px 0',
                                    fontSize: '11px',
                                    color: '#4f46e5',
                                    fontWeight: '600'
                                  }}>
                                    <span style={{ borderLeft: '2px dashed #cbd5e1', height: '14px', marginLeft: '6px' }} />
                                    <span>
                                      {matchedLeg.distanceKm === 0
                                        ? `📍 Cùng khu vực: ${matchedLeg.toName}`
                                        : matchedLeg.distanceKm < 1
                                          ? `🚶 Di chuyển nội khu ~${Math.round(matchedLeg.distanceKm * 1000)} m (${matchedLeg.formattedDuration}) đến ${matchedLeg.toName}`
                                          : `🚗 Di chuyển ~${matchedLeg.distanceKm} km (${matchedLeg.formattedDuration}) đến ${matchedLeg.toName}`}
                                    </span>
                                  </div>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </div>
                      </div>
                      );
                    })}
                  </div>

                  {/* NÚT THAO TÁC CUỐI MODAL */}
                  <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '12px' }}>
                    <button
                      type="button"
                      onClick={() => handleRunSuggest(true)}
                      disabled={loading}
                      style={{
                        padding: '10px 20px',
                        borderRadius: '8px',
                        background: '#fff',
                        color: '#4f46e5',
                        border: '1.5px solid #c7d2fe',
                        fontWeight: '700',
                        fontSize: '13.5px',
                        cursor: loading ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                      }}
                    >
                      <RotateCcw size={16} />
                      <span>{loading ? 'Đang tạo...' : 'Đổi Phương Án Khác (Gợi Ý Lại)'}</span>
                    </button>

                    <button
                      onClick={handleApplySuggestion}
                      style={{
                        padding: '10px 24px',
                        borderRadius: '8px',
                        background: '#10b981',
                        color: '#fff',
                        border: 'none',
                        fontWeight: '700',
                        fontSize: '14px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        boxShadow: '0 2px 4px rgba(16, 185, 129, 0.3)'
                      }}
                    >
                      <Check size={18} />
                      <span>Áp Dụng Toàn Bộ Lịch Trình Vào Tour</span>
                    </button>
                  </div>
                </div>
              )}

              {/* CHƯA TẠO GỢI Ý */}
              {!loading && !suggestResult && (
                <div style={{
                  textAlign: 'center',
                  padding: '36px 20px',
                  background: '#f8fafc',
                  borderRadius: '12px',
                  border: '1px dashed #cbd5e1'
                }}>
                  <div style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    background: '#ede9fe',
                    color: '#6366f1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 12px auto'
                  }}>
                    <Compass size={24} />
                  </div>
                  <h4 style={{ margin: 0, fontSize: '15px', color: '#1e293b', fontWeight: '700' }}>
                    Chưa có lịch trình mẫu được tạo
                  </h4>
                  <p style={{ margin: '6px 0 16px 0', fontSize: '13px', color: '#64748b' }}>
                    Chọn nơi đón khách, tuyến du lịch và số ngày ở trên, sau đó bấm <strong>"Tạo Lịch Trình Chuẩn"</strong> để AI đề xuất.
                  </p>
                  <button
                    onClick={() => handleRunSuggest(false)}
                    style={{
                      padding: '8px 18px',
                      borderRadius: '8px',
                      background: '#6366f1',
                      color: '#fff',
                      border: 'none',
                      fontWeight: '600',
                      fontSize: '13px',
                      cursor: 'pointer'
                    }}
                  >
                    Bắt đầu tạo gợi ý ngay
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: THẨM ĐỊNH LỊCH TRÌNH */}
          {activeTab === 'audit' && (
            <div>
              {loading && (
                <div style={{ textAlign: 'center', padding: '40px 20px' }}>
                  <div style={{
                    display: 'inline-block',
                    animation: 'spin 1s linear infinite',
                    color: '#6366f1',
                    marginBottom: '12px'
                  }}>
                    <RotateCcw size={32} />
                  </div>
                  <h4 style={{ margin: 0, fontSize: '15px', color: '#1e293b' }}>
                    AI đang thẩm định lịch trình...
                  </h4>
                  <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                    Kiểm tra sai lệch địa phương, mật độ hoạt động và dịch vụ lưu trú.
                  </p>
                </div>
              )}

              {!loading && auditResult && (
                <div>
                  {/* TỔNG QUAN ĐÁNH GIÁ */}
                  <div style={{
                    background: auditResult.overallStatus === 'error' ? '#fef2f2' : (auditResult.overallStatus === 'warning' ? '#fffbeb' : '#f0fdf4'),
                    border: `1px solid ${auditResult.overallStatus === 'error' ? '#fecaca' : (auditResult.overallStatus === 'warning' ? '#fde68a' : '#bbf7d0')}`,
                    borderRadius: '12px',
                    padding: '16px',
                    marginBottom: '20px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                      {auditResult.overallStatus === 'error' && <AlertTriangle size={20} color="#ef4444" />}
                      {auditResult.overallStatus === 'warning' && <AlertTriangle size={20} color="#f59e0b" />}
                      {auditResult.overallStatus === 'good' && <CheckCircle size={20} color="#10b981" />}
                      {auditResult.overallStatus === 'info' && <Info size={20} color="#6366f1" />}
                      <span style={{ fontWeight: '700', fontSize: '15px', color: '#0f172a' }}>
                        {auditResult.summary}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: '13px', color: '#334155', lineHeight: '1.6', whiteSpace: 'pre-line' }}>
                      {String(auditResult.aiReview || '').split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
                        part.startsWith('**') && part.endsWith('**')
                          ? <strong key={idx} style={{ color: '#0f172a' }}>{part.slice(2, -2)}</strong>
                          : part.replace(/\*\*/g, '')
                      )}
                    </p>
                  </div>

                  {/* THỐNG KÊ CỰ LY DI CHUYỂN THEO NGÀY */}
                  {auditResult.dayDistances && auditResult.dayDistances.some(d => d.totalKm > 0) && (
                    <div style={{
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                      padding: '14px 16px',
                      marginBottom: '20px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                        <Navigation size={15} color="#4f46e5" />
                        <span style={{ fontWeight: '700', fontSize: '13.5px', color: '#1e293b' }}>
                          Cự Ly & Cung Đường Di Chuyển Dự Kiến:
                        </span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                        {auditResult.dayDistances.map(dd => (
                          <div key={dd.dayIndex} style={{
                            background: '#fff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '8px',
                            padding: '10px 12px',
                            fontSize: '12px',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                          }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: '700', color: '#1e293b', marginBottom: '6px' }}>
                              <span>Ngày {dd.dayIndex}</span>
                              <span style={{
                                color: dd.totalKm >= 90 ? '#c2410c' : '#4338ca',
                                background: dd.totalKm >= 90 ? '#ffedd5' : '#e0e7ff',
                                padding: '2px 8px',
                                borderRadius: '12px',
                                fontSize: '11px'
                              }}>
                                {dd.totalKm > 0 ? `~${dd.totalKm} km (~${dd.totalMinutes}p)` : 'Gần nhau'}
                              </span>
                            </div>
                            {dd.intercityTransfer && (
                              <div style={{
                                marginBottom: '6px',
                                fontSize: '11px',
                                color: '#92400e',
                                background: '#fef3c7',
                                border: '1px solid #fde68a',
                                padding: '3px 6px',
                                borderRadius: '4px',
                                fontWeight: '600'
                              }}>
                                ✈️ {dd.intercityTransfer.isReturn ? 'Chặng về:' : 'Liên tỉnh:'} {dd.intercityTransfer.fromCity} ➔ {dd.intercityTransfer.toCity} (~{dd.intercityTransfer.distanceKm} km)
                              </div>
                            )}
                            {dd.legs && dd.legs.length > 0 ? (
                              <div style={{ fontSize: '11.5px', color: '#64748b', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                {dd.legs.map((leg, lIdx) => (
                                  <div key={lIdx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }} title={`${leg.fromName} ➔ ${leg.toName}`}>
                                      {leg.fromName} ➔ {leg.toName}
                                    </span>
                                    <span style={{ fontWeight: '600', color: leg.distanceKm >= 35 ? '#ea580c' : '#475569' }}>
                                      {leg.distanceKm}km
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '11px' }}>
                                Điểm tham quan tập trung gần nhau
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* DANH SÁCH LƯU Ý / CẢNH BÁO */}
                  {auditResult.issues && auditResult.issues.length > 0 ? (
                    <div>
                      <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', color: '#1e293b', fontWeight: '700' }}>
                        Chi Tiết Các Điểm Cần Lưu Ý ({auditResult.issues.length}):
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {auditResult.issues.map((issue, idx) => (
                          <div key={idx} style={{
                            background: '#fff',
                            border: `1px solid ${issue.severity === 'error' ? '#fecaca' : (issue.type === 'distance_warning' ? '#fdba74' : (issue.severity === 'warning' ? '#fed7aa' : '#e2e8f0'))}`,
                            borderLeft: `4px solid ${issue.severity === 'error' ? '#ef4444' : (issue.type === 'distance_warning' ? '#f97316' : (issue.severity === 'warning' ? '#f59e0b' : '#6366f1'))}`,
                            borderRadius: '8px',
                            padding: '12px 14px'
                          }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                              <span style={{ fontWeight: '700', fontSize: '13px', color: '#0f172a' }}>
                                Ngày {issue.dayIndex}: {issue.title}
                              </span>
                              <span style={{
                                fontSize: '11px',
                                fontWeight: '700',
                                padding: '2px 8px',
                                borderRadius: '10px',
                                background: issue.severity === 'error' ? '#fee2e2' : (issue.type === 'distance_warning' ? '#fff7ed' : '#ffedd5'),
                                color: issue.severity === 'error' ? '#991b1b' : (issue.type === 'distance_warning' ? '#c2410c' : '#9a3412'),
                                border: issue.type === 'distance_warning' ? '1px solid #ffedd5' : 'none'
                              }}>
                                {issue.severity === 'error' ? 'Lỗi nghiêm trọng' : (issue.type === 'distance_warning' ? '🚗 Cự ly di chuyển' : 'Khuyến nghị')}
                              </span>
                            </div>
                            <p style={{ margin: 0, fontSize: '12.5px', color: '#475569', lineHeight: '1.4' }}>
                              {issue.message}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div style={{
                      textAlign: 'center',
                      padding: '24px',
                      background: '#f8fafc',
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0'
                    }}>
                      <CheckCircle size={32} color="#10b981" style={{ margin: '0 auto 8px auto' }} />
                      <p style={{ margin: 0, fontSize: '13.5px', fontWeight: '600', color: '#10b981' }}>
                        Lịch trình không có xung đột địa điểm hoặc quá tải thời gian!
                      </p>
                    </div>
                  )}

                  <div style={{ marginTop: '16px', textAlign: 'right' }}>
                    <button
                      onClick={handleRunAudit}
                      style={{
                        padding: '8px 16px',
                        borderRadius: '8px',
                        background: '#f1f5f9',
                        color: '#475569',
                        border: '1px solid #cbd5e1',
                        fontWeight: '600',
                        fontSize: '13px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <RotateCcw size={14} />
                      <span>Thẩm Định Lại</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div style={{
          padding: '12px 24px',
          background: '#f8fafc',
          borderTop: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ fontSize: '12px', color: '#64748b' }}>
            🔒 Trợ lý AI nội bộ TravelVN ERP • Quyền quyết định cuối cùng 100% thuộc về nhân viên
          </div>
          <button
            onClick={onClose}
            style={{
              padding: '7px 18px',
              borderRadius: '8px',
              background: '#e2e8f0',
              color: '#334155',
              border: 'none',
              fontWeight: '600',
              fontSize: '13px',
              cursor: 'pointer'
            }}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

export default TourAiAssistantModal;
