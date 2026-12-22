import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Html5QrcodeScanner, Html5Qrcode } from 'html5-qrcode';
import { getOperationStatusInfo, getDepartureDisplayStatus } from '../utils/operationGuard';
import { resolveAssetUrl } from '../utils/apiConfig';
import '../styles/partner.css';

const GuideWorkspace = ({ activeTab, selectedDeparture, setSelectedDeparture, setActiveTab }) => {
  const [works, setWorks] = useState([]);
  const [passengers, setPassengers] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [passengersLoading, setPassengersLoading] = useState(false);
  const [searchPassenger, setSearchPassenger] = useState('');

  // Trạng thái hồ sơ Hướng dẫn viên
  const [profile, setProfile] = useState(null);
  const [itineraries, setItineraries] = useState([]);
  const [groupLocation, setGroupLocation] = useState('Khách sạn nghỉ ngơi');
  const [mapMode, setMapMode] = useState('google'); // 'google' | 'osm' | 'radar'

  // Trạng thái báo cáo sự cố
  const [showIncidentModal, setShowIncidentModal] = useState(false);
  const [incidentForm, setIncidentForm] = useState({ title: '', description: '', location: '' });
  const [selectedFile, setSelectedFile] = useState(null);
  const [isReporting, setIsReporting] = useState(false);

  // Trạng thái cập nhật hành trình liên tục (Live Trip Updates)
  const [tripUpdates, setTripUpdates] = useState([]);
  const [updatesMigrationNeeded, setUpdatesMigrationNeeded] = useState(false);
  const [updatesSql, setUpdatesSql] = useState('');
  const [updateForm, setUpdateForm] = useState({ location: '', activity: '🚌 Di chuyển', description: '' });
  const [selectedUpdateFile, setSelectedUpdateFile] = useState(null);
  const [isPostingUpdate, setIsPostingUpdate] = useState(false);

  // Trạng thái giám sát dành cho Admin/Manager
  const [guidesList, setGuidesList] = useState([]);
  const [selectedGuideId, setSelectedGuideId] = useState('all');

  // Trạng thái Tick mốc hành trình
  const [showTickModal, setShowTickModal] = useState(null);
  const [tickForm, setTickForm] = useState({
    location: '',
    activity: '🏞️ Tham quan',
    description: '',
    delay_minutes: 0,
    delay_reason: '',
    image_file: null
  });
  const [isSubmittingTick, setIsSubmittingTick] = useState(false);

  // Trạng thái Báo cáo Chuyến đi (HDV & Admin)
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportForm, setReportForm] = useState({
    vehicle_feedback: 'Xe 45 chỗ đời mới, lái xe nhiệt tình, đi an toàn.',
    hotel_feedback: 'Khách sạn sạch đẹp, nhận phòng nhanh chóng, nhân viên hỗ trợ tốt.',
    restaurant_feedback: 'Thức ăn ngon, vừa miệng đoàn, chuẩn bị đúng giờ.',
    guide_notes: 'Chuyến đi hoàn thành tốt đẹp, khách hàng hài lòng.',
    overall_rating: 'Xuất sắc'
  });
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [tripReportData, setTripReportData] = useState(null);

  // Trạng thái Xem Báo cáo Chuyến đi dành cho Admin / Manager
  const [showAdminReportsModal, setShowAdminReportsModal] = useState(false);
  const [allTripReports, setAllTripReports] = useState([]);
  const [adminReportSubTab, setAdminReportSubTab] = useState('kpis'); // 'kpis', 'list', 'incidents', 'partners'
  const [adminSearchQuery, setAdminSearchQuery] = useState('');
  const [adminStatusFilter, setAdminStatusFilter] = useState('all');

  // Trạng thái tìm kiếm & lọc danh sách tour được phân công (Table View)
  const [assignedSearchTerm, setAssignedSearchTerm] = useState('');
  const [assignedStatusFilter, setAssignedStatusFilter] = useState('all');

  // Trạng thái Quét mã QR Điểm danh & Điểm danh thủ công
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrActiveTab, setQrActiveTab] = useState('camera'); // 'camera' | 'manual' | 'file'
  const [qrInputText, setQrInputText] = useState('');
  const [qrScanMsg, setQrScanMsg] = useState(null);
  const [qrSubmitting, setQrSubmitting] = useState(false);
  const [cameraStatus, setCameraStatus] = useState('idle'); // 'idle' | 'requesting' | 'active' | 'denied'
  const [checkinToast, setCheckinToast] = useState(null);
  const [previewTicketPax, setPreviewTicketPax] = useState(null);

  const storedUser = localStorage.getItem('user');
  const currentUser = storedUser ? JSON.parse(storedUser) : null;
  const isAdminOrManager = currentUser && [1, 2, 3, '1', '2', '3'].includes(currentUser.role);

  useEffect(() => {
    if (isAdminOrManager) {
      fetchGuidesList();
    }
    fetchWork('all');
    fetchProfile('all');
  }, []);

  // Tự động tải dữ liệu đoàn khi đoàn được chọn thay đổi
  useEffect(() => {
    if (selectedDeparture) {
      fetchPassengersAndIncidents(selectedDeparture.departure_id);
      fetchItinerary(selectedDeparture.tour_id);
      fetchTripUpdates(selectedDeparture.departure_id);
      fetchTripReportDetail(selectedDeparture.departure_id);
    }
  }, [selectedDeparture]);

  const fetchGuidesList = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get('http://localhost:5000/api/guide/all-guides', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        setGuidesList(res.data.data || []);
      }
    } catch (error) {
      console.error('Lỗi tải danh sách Hướng dẫn viên:', error);
    }
  };

  const fetchProfile = async (guideId = selectedGuideId) => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`http://localhost:5000/api/guide/profile?guide_id=${guideId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        setProfile(res.data.data);
      }
    } catch (error) {
      console.error('Lỗi tải thông tin thẻ HDV:', error);
    }
  };

  const fetchWork = async (guideId = selectedGuideId) => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const res = await axios.get(`http://localhost:5000/api/guide/work?guide_id=${guideId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        const list = res.data.data || [];
        setWorks(list);
        const firstConfirmed = list.find(w => w.operational_status === 'Confirmed');
        setSelectedDeparture(firstConfirmed || null);
      }
    } catch (error) {
      console.error('Lỗi tải danh sách chuyến đi:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleGuideChange = (newGuideId) => {
    setSelectedGuideId(newGuideId);
    fetchWork(newGuideId);
    fetchProfile(newGuideId);
  };

  const fetchTripUpdates = async (departureId) => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`http://localhost:5000/api/guide/departures/${departureId}/updates`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        setTripUpdates(res.data.data);
        setUpdatesMigrationNeeded(res.data.needs_db_migration);
        if (res.data.needs_db_migration) {
          setUpdatesSql(res.data.sql);
          // Nạp dữ liệu giả lập từ LocalStorage nếu chưa di trú CSDL
          const localData = localStorage.getItem(`trip_updates_${departureId}`);
          if (localData) {
            setTripUpdates(JSON.parse(localData));
          } else {
            setTripUpdates([]);
          }
        }
      }
    } catch (err) {
      console.error('Lỗi tải nhật ký hành trình:', err);
    }
  };

  const handleSelectDeparture = (dept) => {
    setSelectedDeparture(dept);
    setSearchPassenger('');
    setGroupLocation('Khách sạn nghỉ ngơi');
    setActiveTab('guide_passengers');
  };

  const fetchItinerary = async (tourId) => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`http://localhost:5000/api/guide/tours/${tourId}/itinerary`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        setItineraries(res.data.data);
      }
    } catch (error) {
      console.error('Lỗi tải lịch trình chi tiết:', error);
    }
  };

  const fetchPassengersAndIncidents = async (departureId) => {
    setPassengersLoading(true);
    try {
      const token = localStorage.getItem('token');
      
      // Lấy danh sách khách hàng
      const passRes = await axios.get(`http://localhost:5000/api/guide/departures/${departureId}/passengers`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (passRes.data.success) {
        setPassengers(passRes.data.data);
      }

      // Lấy danh sách sự cố
      const incRes = await axios.get(`http://localhost:5000/api/guide/departures/${departureId}/incidents`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (incRes.data.success) {
        setIncidents(incRes.data.data);
      }
    } catch (error) {
      console.error('Lỗi tải thông tin đoàn:', error);
    } finally {
      setPassengersLoading(false);
    }
  };

  // Luồng sự kiện thay thế 1.1 & 1.2: Điểm danh thủ công trên danh sách
  const handleCheckinToggle = async (passengerId, currentStatus, passengerName = '') => {
    try {
      const token = localStorage.getItem('token');
      const newStatus = currentStatus === 1 ? 0 : 1;
      const res = await axios.post(
        `http://localhost:5000/api/guide/passengers/${passengerId}/checkin`,
        { is_checked_in: newStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.data.success) {
        if (newStatus === 1) {
          playBeepSound();
        }
        const nowTime = res.data.data?.checked_in_time || new Date().toTimeString().split(' ')[0];
        const nowIso = res.data.data?.checked_in_at || new Date().toISOString();
        setPassengers(prev => 
          prev.map(p => p.passenger_id === passengerId ? {
            ...p,
            is_checked_in: newStatus,
            checked_in_at: newStatus === 1 ? nowIso : null,
            checked_in_time: newStatus === 1 ? nowTime : null
          } : p)
        );
        setCheckinToast({
          type: newStatus === 1 ? 'success' : 'info',
          text: newStatus === 1
            ? `✅ Đã xác nhận điểm danh thủ công cho hành khách "${passengerName || '#' + passengerId}" vào lúc ${nowTime}.`
            : `🔄 Đã đặt lại trạng thái điểm danh của hành khách "${passengerName || '#' + passengerId}".`
        });
        setTimeout(() => setCheckinToast(null), 5000);
        // Nếu là bản ghi giả định 'b...' vừa được tạo thật trong DB, tải lại danh sách để đồng bộ passenger_id
        if (String(passengerId).startsWith('b') && selectedDeparture) {
          fetchPassengersAndIncidents(selectedDeparture.departure_id);
        }
      }
    } catch (error) {
      const errMsg = error.response?.data?.message || error.message;
      setCheckinToast({
        type: 'error',
        text: '❌ Không thể cập nhật trạng thái điểm danh: ' + errMsg
      });
      setTimeout(() => setCheckinToast(null), 5000);
    }
  };

  const playBeepSound = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.25);
    } catch (e) {
      console.log('Audio Context error:', e);
    }
  };

  // Luồng sự kiện chính 4, 5, 6 & Luồng thay thế 5.1, 5.2: Xử lý dữ liệu mã QR vé điện tử
  const handleProcessQrCode = async (codeToProcess) => {
    const qrStr = codeToProcess || qrInputText;
    if (!qrStr || !qrStr.trim()) {
      setQrScanMsg({ type: 'error', text: 'Mã vé không hợp lệ hoặc không thuộc chuyến đi này' });
      return;
    }
    setQrSubmitting(true);
    setQrScanMsg(null);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.post(
        'http://localhost:5000/api/guide/passengers/qr-checkin',
        {
          qr_code: qrStr.trim(),
          departure_id: selectedDeparture?.departure_id
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.data.success) {
        playBeepSound();
        setQrScanMsg({
          type: 'success',
          text: res.data.message,
          passengerName: res.data.data?.full_name,
          checkedInTime: res.data.data?.checked_in_time
        });
        setCheckinToast({
          type: 'success',
          text: `🎉 ${res.data.message}`
        });
        setTimeout(() => setCheckinToast(null), 5000);
        setQrInputText('');
        if (selectedDeparture) {
          fetchPassengersAndIncidents(selectedDeparture.departure_id);
        }
      } else {
        setQrScanMsg({ type: 'error', text: res.data.message || 'Mã vé không hợp lệ hoặc không thuộc chuyến đi này' });
      }
    } catch (err) {
      const errData = err.response?.data || {};
      const errCode = errData.error_code;
      const serverMsg = errData.message || (typeof errData === 'string' ? errData : null) || 'Mã vé không hợp lệ hoặc không thuộc chuyến đi này';

      // Luồng thay thế 5.1: Mã vé đã được điểm danh trước đó
      if (errCode === 'ALREADY_CHECKED_IN' || (serverMsg && serverMsg.includes('đã được điểm danh vào lúc'))) {
        setQrScanMsg({
          type: 'warning',
          text: serverMsg,
          passengerName: errData.passenger_name,
          checkedInTime: errData.checked_in_time
        });
      } else {
        // Luồng thay thế 5.2: Mã vé không hợp lệ hoặc không thuộc đoàn này
        setQrScanMsg({
          type: 'error',
          text: serverMsg
        });
      }
    } finally {
      setQrSubmitting(false);
    }
  };

  const handleQrFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      setQrSubmitting(true);
      setQrScanMsg(null);
      const html5QrCode = new Html5Qrcode("qr-file-scanner-temp");
      const qrCodeMessage = await html5QrCode.scanFile(file, true);
      await handleProcessQrCode(qrCodeMessage);
    } catch (err) {
      setQrScanMsg({ type: 'error', text: 'Mã vé không hợp lệ hoặc không thuộc chuyến đi này (Không đọc được mã QR từ ảnh).' });
    } finally {
      setQrSubmitting(false);
    }
  };

  // Luồng sự kiện chính Bước 2: Yêu cầu quyền truy cập camera của thiết bị, khởi động máy quét mã QR
  useEffect(() => {
    let scanner = null;
    let isCancelled = false;

    if (showQrModal && qrActiveTab === 'camera') {
      setCameraStatus('requesting');
      const initCameraAndScanner = async () => {
        try {
          if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            stream.getTracks().forEach(track => track.stop());
          }
          if (isCancelled) return;
          setCameraStatus('active');
        } catch (camErr) {
          if (isCancelled) return;
          setCameraStatus('denied');
        }

        setTimeout(() => {
          if (isCancelled) return;
          const container = document.getElementById('qr-reader-container');
          if (container) {
            scanner = new Html5QrcodeScanner(
              'qr-reader-container',
              { fps: 10, qrbox: { width: 220, height: 220 } },
              false
            );
            scanner.render(
              (decodedText) => {
                scanner.clear().catch(console.error);
                handleProcessQrCode(decodedText);
              },
              () => {}
            );
          }
        }, 200);
      };

      initCameraAndScanner();

      return () => {
        isCancelled = true;
        setCameraStatus('idle');
        if (scanner) {
          scanner.clear().catch(() => {});
        }
      };
    }
  }, [showQrModal, qrActiveTab]);

  const handleStatusChange = async (departureId, newStatus) => {
    const statusMsg = newStatus === 'Completed' ? 'Hoàn thành chuyến đi' : newStatus === 'Closed' ? 'Đóng nhận khách & Bắt đầu đi' : 'Mở lại đoàn';
    if (!window.confirm(`Xác nhận chuyển trạng thái chuyến đi thành "${statusMsg}"?`)) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const res = await axios.put(
        `http://localhost:5000/api/guide/departures/${departureId}/status`,
        { status: newStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.data.success) {
        alert('Cập nhật trạng thái chuyến đi thành công!');
        setWorks(prev => 
          prev.map(w => w.departure_id === departureId ? { ...w, status: newStatus } : w)
        );
        if (selectedDeparture && selectedDeparture.departure_id === departureId) {
          setSelectedDeparture(prev => ({ ...prev, status: newStatus }));
        }
      }
    } catch (error) {
      alert('Lỗi cập nhật trạng thái: ' + (error.response?.data?.message || error.message));
    }
  };

  const handleReportIncident = async (e) => {
    e.preventDefault();
    if (!incidentForm.title.trim()) return alert('Vui lòng nhập tiêu đề sự cố.');
    if (!incidentForm.description.trim()) return alert('Vui lòng mô tả chi tiết sự cố.');

    setIsReporting(true);
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('departure_id', selectedDeparture.departure_id);
      formData.append('title', incidentForm.title);
      formData.append('description', incidentForm.description);
      formData.append('location', incidentForm.location);
      if (selectedFile) {
        formData.append('image', selectedFile);
      }

      const res = await axios.post(
        'http://localhost:5000/api/guide/incidents',
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data'
          }
        }
      );

      if (res.data.success) {
        alert('Đã báo cáo sự cố lên Ban quản lý!');
        setShowIncidentModal(false);
        setIncidentForm({ title: '', description: '', location: '' });
        setSelectedFile(null);
        fetchPassengersAndIncidents(selectedDeparture.departure_id);
      }
    } catch (error) {
      alert(error.response?.data?.message || 'Có lỗi xảy ra.');
    } finally {
      setIsReporting(false);
    }
  };

  const handlePostTripUpdate = async (e) => {
    e.preventDefault();
    if (!updateForm.location.trim()) return alert('Vui lòng nhập vị trí hiện tại của đoàn!');
    if (!updateForm.description.trim()) return alert('Vui lòng viết mô tả hoạt động hành trình!');

    setIsPostingUpdate(true);
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('location', updateForm.location);
      formData.append('activity', updateForm.activity);
      formData.append('description', updateForm.description);
      if (selectedUpdateFile) {
        formData.append('image', selectedUpdateFile);
      }

      const res = await axios.post(
        `http://localhost:5000/api/guide/departures/${selectedDeparture.departure_id}/updates`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data'
          }
        }
      );

      if (res.data.success) {
        if (res.data.needs_db_migration) {
          // Lưu vào LocalStorage ở chế độ mô phỏng
          const simulatedLog = {
            update_id: Date.now(),
            departure_id: selectedDeparture.departure_id,
            location: updateForm.location,
            activity: updateForm.activity,
            description: updateForm.description,
            image_url: selectedUpdateFile ? URL.createObjectURL(selectedUpdateFile) : null,
            created_at: new Date().toISOString()
          };

          const existing = [...tripUpdates];
          existing.unshift(simulatedLog);
          localStorage.setItem(`trip_updates_${selectedDeparture.departure_id}`, JSON.stringify(existing));
          setTripUpdates(existing);
          alert('Đăng nhật ký thành công! (Chế độ mô phỏng Local)');
        } else {
          alert('Cập nhật nhật ký hành trình chuyến đi thành công!');
          fetchTripUpdates(selectedDeparture.departure_id);
        }

        // Reset Form
        setUpdateForm({ location: '', activity: '🚌 Di chuyển', description: '' });
        setSelectedUpdateFile(null);
        // Reset input file
        const fileInput = document.getElementById('update-image-input');
        if (fileInput) fileInput.value = '';
      }
    } catch (error) {
      alert(error.response?.data?.message || 'Không thể đăng nhật ký cập nhật!');
    } finally {
      setIsPostingUpdate(false);
    }
  };

  const handleOpenTickModal = (it, blk_text, idx) => {
    let defaultActivity = '🏞️ Tham quan';
    if (blk_text.includes('🚌') || blk_text.toLowerCase().includes('di chuyển') || blk_text.toLowerCase().includes('xe')) defaultActivity = '🚌 Di chuyển';
    else if (blk_text.includes('🏨') || blk_text.toLowerCase().includes('khách sạn') || blk_text.toLowerCase().includes('nhận phòng')) defaultActivity = '🏨 Nghỉ ngơi';
    else if (blk_text.includes('🍽️') || blk_text.toLowerCase().includes('ăn')) defaultActivity = '🍽️ Ăn uống';

    const pointTitle = blk_text.length > 50 ? blk_text.substring(0, 50) + '...' : blk_text;
    const locationName = selectedDeparture?.destination || 'Địa điểm tour';

    setShowTickModal({
      itinerary_id: it.itinerary_id,
      day_number: it.day_number,
      title: it.title,
      blk_text,
      pointTitle,
      idx
    });

    setTickForm({
      location: locationName,
      activity: defaultActivity,
      description: `[Mốc #${idx + 1} - Ngày ${it.day_number}] ${blk_text}`,
      delay_minutes: 0,
      delay_reason: '',
      image_file: null
    });
  };

  const handlePostTickMilestone = async (e) => {
    e.preventDefault();
    if (!selectedDeparture || !showTickModal) return;

    setIsSubmittingTick(true);
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('location', tickForm.location);
      formData.append('activity', tickForm.activity);
      
      let fullDescription = tickForm.description;
      if (tickForm.delay_minutes > 0 && tickForm.delay_reason) {
        fullDescription += ` (⚠️ Trễ ${tickForm.delay_minutes} phút - Lý do: ${tickForm.delay_reason})`;
      }
      formData.append('description', fullDescription);
      formData.append('itinerary_id', showTickModal.itinerary_id);
      formData.append('milestone_index', showTickModal.idx);
      formData.append('delay_minutes', tickForm.delay_minutes);
      if (tickForm.delay_reason) {
        formData.append('delay_reason', tickForm.delay_reason);
      }
      if (tickForm.image_file) {
        formData.append('image', tickForm.image_file);
      }

      const res = await axios.post(
        `http://localhost:5000/api/guide/departures/${selectedDeparture.departure_id}/updates`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      if (res.data.success) {
        alert(res.data.message || '🎉 Đã xác nhận điểm hành trình này!');
        setShowTickModal(null);
        fetchTripUpdates(selectedDeparture.departure_id);
      }
    } catch (err) {
      console.error(err);
      alert('Lỗi xác nhận mốc: ' + (err.response?.data?.message || err.message));
    } finally {
      setIsSubmittingTick(false);
    }
  };

  const handleSubmitTripReport = async (e) => {
    e.preventDefault();
    if (!selectedDeparture) return;

    setIsSubmittingReport(true);
    try {
      const token = localStorage.getItem('token');
      const payload = {
        total_passengers: passengers.length,
        checked_in_passengers: checkedInCount,
        incident_count: incidents.length,
        ...reportForm
      };

      const res = await axios.post(
        `http://localhost:5000/api/guide/departures/${selectedDeparture.departure_id}/reports`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.data.success) {
        alert(res.data.message);
        setShowReportModal(false);
        fetchTripReportDetail(selectedDeparture.departure_id);
      }
    } catch (err) {
      alert('Lỗi nộp báo cáo: ' + (err.response?.data?.message || err.message));
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const fetchTripReportDetail = async (deptId) => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`http://localhost:5000/api/guide/departures/${deptId}/report-detail`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        setTripReportData(res.data.data);
      }
    } catch (err) {
      console.error('Lỗi tải báo cáo chuyến đi:', err);
    }
  };

  const fetchAdminTripReports = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`http://localhost:5000/api/guide/all-reports`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        setAllTripReports(res.data.data || []);
        setShowAdminReportsModal(true);
      }
    } catch (err) {
      alert('Lỗi tải danh sách báo cáo Admin: ' + (err.response?.data?.message || err.message));
    }
  };

  const handleApproveReport = async (reportId) => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.put(`http://localhost:5000/api/guide/reports/${reportId}/approve`, {
        admin_note: 'Đã kiểm tra và phê duyệt hoàn tất chuyến đi.'
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success) {
        alert(res.data.message);
        fetchAdminTripReports();
      }
    } catch (err) {
      alert('Lỗi phê duyệt: ' + (err.response?.data?.message || err.message));
    }
  };

  const getStatusText = (status, startDateStr, endDateStr) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = startDateStr ? new Date(startDateStr) : null;
    if (start) start.setHours(0, 0, 0, 0);
    const end = endDateStr ? new Date(endDateStr) : null;
    if (end) end.setHours(0, 0, 0, 0);

    const isPast = end ? today > end : (start ? today > start : false);

    switch (status) {
      case 'Open': 
        if (isPast) return '🔒 Đã khóa (CLOSED)';
        return 'Mở đăng ký (Open)';
      case 'Closed': 
        if (isPast) return '🔒 Đã khóa (CLOSED)';
        if (start && today < start) return 'Chốt đoàn (Chờ đi)';
        return 'Đang di chuyển (Closed)';
      case 'Completed': return 'Hoàn thành (Completed)';
      default: return isPast ? '🔒 Đã khóa (CLOSED)' : status;
    }
  };

  const getStatusColor = (status, startDateStr, endDateStr) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = startDateStr ? new Date(startDateStr) : null;
    if (start) start.setHours(0, 0, 0, 0);
    const end = endDateStr ? new Date(endDateStr) : null;
    if (end) end.setHours(0, 0, 0, 0);

    const isPast = end ? today > end : (start ? today > start : false);

    if (isPast || status === 'Closed') {
      if (isPast) return { bg: '#fee2e2', text: '#991b1b', dot: '#dc2626' };
      if (start && today < start) return { bg: '#ffedd5', text: '#c2410c', dot: '#ea580c' };
      return { bg: '#fef3c7', text: '#d97706', dot: '#f59e0b' };
    }

    switch (status) {
      case 'Open': 
        return { bg: '#e0f2fe', text: '#0369a1', dot: '#0284c7' };
      case 'Completed': return { bg: '#dcfce7', text: '#15803d', dot: '#16a34a' };
      default: return { bg: '#f1f5f9', text: '#475569', dot: '#64748b' };
    }
  };

  const getActivityBadgeColor = (activity) => {
    switch (activity) {
      case '🚌 Di chuyển': return { bg: '#eff6ff', text: '#1e40af' };
      case '📋 Check-in': return { bg: '#ecfdf5', text: '#065f46' };
      case '🏞️ Tham quan': return { bg: '#f0fdf4', text: '#166534' };
      case '🍽️ Ăn uống': return { bg: '#fff7ed', text: '#9a3412' };
      case '🏨 Nghỉ ngơi': return { bg: '#f5f3ff', text: '#5b21b6' };
      default: return { bg: '#f1f5f9', text: '#334155' };
    }
  };

  const filteredPassengers = passengers.filter(p => {
    const q = searchPassenger.toLowerCase().trim();
    if (!q) return true;
    const ticketCode = (p.qr_ticket_code || `BKG-${p.booking_id}-PAX-${p.pax_index || 0}`).toLowerCase();
    return (
      p.full_name?.toLowerCase().includes(q) ||
      p.identity_number?.toLowerCase().includes(q) ||
      ticketCode.includes(q) ||
      String(p.booking_id || '').includes(q) ||
      p.booker_phone?.toLowerCase().includes(q)
    );
  });

  const checkedInCount = passengers.filter(p => p.is_checked_in === 1).length;
  const activeToursCount = works.filter(w => w.status === 'Closed').length;
  const totalPassengersCount = works.reduce((sum, w) => sum + (w.max_slots - w.available_slots), 0);
  const activeIncidentsCount = incidents.filter(i => i.status !== 'Resolved').length;

  const filteredAssignedWorks = works.filter(w => {
    const term = assignedSearchTerm.toLowerCase().trim();
    const matchesSearch = 
      !term ||
      w.tour_name?.toLowerCase().includes(term) ||
      w.destination?.toLowerCase().includes(term) ||
      w.departure_id?.toString().includes(term) ||
      (w.tour_code && w.tour_code.toLowerCase().includes(term));

    const matchesStatus = assignedStatusFilter === 'all' || w.status === assignedStatusFilter;
    return matchesSearch && matchesStatus;
  });

  // Render dropdown chọn đoàn dành riêng cho các tab chi tiết (ERP Professional Selector)
  const renderDepartureSelector = () => (
    <div style={{
      background: '#fff',
      padding: '16px 20px',
      borderRadius: '12px',
      border: '1px solid #e2e8f0',
      marginBottom: '20px',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: '16px',
      boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '14px', fontWeight: '700', color: '#475569' }}>🔄 Đang xem dữ liệu của đoàn:</span>
        <select
          value={selectedDeparture ? selectedDeparture.departure_id : ''}
          onChange={(e) => {
            const deptId = parseInt(e.target.value);
            const matched = works.find(w => w.departure_id === deptId);
            if (matched) {
              setSelectedDeparture(matched);
            }
          }}
          style={{
            padding: '8px 14px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            fontSize: '13px',
            fontWeight: '700',
            color: '#1e3a8a',
            background: '#f8fafc',
            outline: 'none',
            cursor: 'pointer',
            boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.02)'
          }}
        >
          {works.map(w => (
            <option key={w.departure_id} value={w.departure_id}>
              {w.tour_name} (Đoàn #{w.departure_id} - Ngày đi: {new Date(w.departure_date).toLocaleDateString('vi-VN')})
            </option>
          ))}
        </select>
      </div>

      <div style={{ display: 'flex', gap: '8px' }}>
        {(() => {
          const opInfo = getOperationStatusInfo(selectedDeparture);
          return (
            <>
              {selectedDeparture && selectedDeparture.status === 'Open' && (
                <button
                  disabled={!opInfo.canOperate}
                  title={opInfo.canOperate ? 'Đóng nhận khách & Bắt đầu đi tour' : opInfo.reason}
                  onClick={() => handleStatusChange(selectedDeparture.departure_id, 'Closed')}
                  style={{ padding: '8px 14px', background: opInfo.canOperate ? '#d97706' : '#cbd5e1', color: opInfo.canOperate ? '#fff' : '#64748b', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: opInfo.canOperate ? 'pointer' : 'not-allowed', fontSize: '12px' }}
                >
                  🚀 Đóng đoàn & Đi Tour
                </button>
              )}
              {selectedDeparture && selectedDeparture.status === 'Closed' && (
                <button
                  disabled={!opInfo.canComplete}
                  title={opInfo.canComplete ? 'Hoàn thành chuyến đi' : opInfo.completeReason}
                  onClick={() => handleStatusChange(selectedDeparture.departure_id, 'Completed')}
                  style={{ padding: '8px 14px', background: opInfo.canComplete ? '#166534' : '#cbd5e1', color: opInfo.canComplete ? '#fff' : '#64748b', border: 'none', borderRadius: '6px', fontWeight: '700', cursor: opInfo.canComplete ? 'pointer' : 'not-allowed', fontSize: '12px' }}
                >
                  ✅ Hoàn thành Tour
                </button>
              )}
            </>
          );
        })()}
        {selectedDeparture && (() => {
          const opInfo = getOperationStatusInfo(selectedDeparture);
          return (
            <button
              disabled={!opInfo.canOperate}
              title={opInfo.canOperate ? 'Nộp Báo Cáo Tour' : opInfo.reason}
              onClick={() => opInfo.canOperate && setShowReportModal(true)}
              style={{ padding: '8px 14px', background: opInfo.canOperate ? '#0284c7' : '#cbd5e1', color: opInfo.canOperate ? '#fff' : '#64748b', border: 'none', borderRadius: '6px', fontWeight: '700', cursor: opInfo.canOperate ? 'pointer' : 'not-allowed', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}
            >
              {opInfo.canOperate ? '📋' : '🔒'} Nộp Báo Cáo Tour {tripReportData && '✅'}
            </button>
          );
        })()}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh', fontFamily: "'Inter', sans-serif" }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ border: '4px solid #f3f3f3', borderTop: '4px solid #1e3a8a', borderRadius: '50%', width: '40px', height: '40px', animation: 'spin 1s linear infinite', margin: '0 auto 16px auto' }} />
          <p style={{ color: '#64748b', fontSize: '15px', fontWeight: '500' }}>Đang tải lịch trình dẫn đoàn...</p>
        </div>
      </div>
    );
  }

  // LOGIC ERP KHÔNG CÓ ĐOÀN NÀO ĐƯỢC GÁN
  if (works.length === 0) {
    return (
      <div style={{ padding: '0px', background: '#f8fafc', minHeight: '80vh', fontFamily: "'Inter', sans-serif" }}>
        {isAdminOrManager && (
          <div style={{
            background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
            color: '#ffffff',
            padding: '18px 24px',
            borderRadius: '16px',
            marginBottom: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.15)',
            border: '1px solid rgba(255, 255, 255, 0.1)'
          }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                🛡️ CHẾ ĐỘ GIÁM SÁT DÀNH CHO ADMIN & MANAGER
              </div>
              <h3 style={{ margin: '4px 0 0 0', fontSize: '18px', fontWeight: '800' }}>
                👁️ Theo Dõi Công Việc & Lịch Trình Của Hướng Dẫn Viên
              </h3>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '13px', fontWeight: '700', color: '#cbd5e1' }}>Xem Công Việc Của HDV:</span>
              <select
                value={selectedGuideId}
                onChange={(e) => handleGuideChange(e.target.value)}
                style={{
                  padding: '10px 18px',
                  borderRadius: '12px',
                  border: '1px solid #475569',
                  background: '#1e293b',
                  color: '#ffffff',
                  fontWeight: '700',
                  fontSize: '14px',
                  outline: 'none',
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.2)'
                }}
              >
                <option value="all">🌐 Tất cả Hướng dẫn viên (Toàn hệ thống)</option>
                {guidesList.map(g => (
                  <option key={g.guide_id} value={g.guide_id}>
                    🚩 HDV #{g.guide_id}: {g.full_name} ({g.phone || g.email})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div style={{ padding: '40px', background: '#fff', borderRadius: '16px', border: '1px solid #e2e8f0', textAlign: 'center', maxWidth: '600px', margin: '40px auto' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>🗺️</div>
          <h3 style={{ margin: '0 0 8px 0', color: '#0f172a', fontSize: '18px', fontWeight: '700' }}>Không tìm thấy chuyến đi được gán</h3>
          <p style={{ margin: '0 0 12px 0', color: '#64748b', fontSize: '14px', lineHeight: '1.5' }}>
            Hướng dẫn viên này hiện chưa được phân công dẫn đoàn nào hoặc chưa có chuyến đi phù hợp.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '0px', background: '#f8fafc', minHeight: '80vh', fontFamily: "'Inter', sans-serif" }}>
      
      {/* 🚀 BANNER DÀNH RIÊNG CHO ADMIN & QUẢN LÝ: CHỌN HDV ĐỂ GIÁM SÁT CÔNG VIỆC */}
      {isAdminOrManager && (
        <div style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
          color: '#ffffff',
          padding: '18px 24px',
          borderRadius: '16px',
          marginBottom: '24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.15)',
          border: '1px solid rgba(255, 255, 255, 0.1)'
        }}>
          <div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              🛡️ CHẾ ĐỘ GIÁM SÁT DÀNH CHO ADMIN & MANAGER
            </div>
            <h3 style={{ margin: '4px 0 0 0', fontSize: '18px', fontWeight: '800' }}>
              👁️ Theo Dõi Công Việc & Lịch Trình Của Hướng Dẫn Viên
            </h3>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '13px', fontWeight: '700', color: '#cbd5e1' }}>Xem Công Việc Của HDV:</span>
            <select
              value={selectedGuideId}
              onChange={(e) => handleGuideChange(e.target.value)}
              style={{
                padding: '10px 18px',
                borderRadius: '12px',
                border: '1px solid #475569',
                background: '#1e293b',
                color: '#ffffff',
                fontWeight: '700',
                fontSize: '14px',
                outline: 'none',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(0,0,0,0.2)'
              }}
            >
              <option value="all">🌐 Tất cả Hướng dẫn viên (Toàn hệ thống)</option>
              {guidesList.map(g => (
                <option key={g.guide_id} value={g.guide_id}>
                  🚩 HDV #{g.guide_id}: {g.full_name} ({g.phone || g.email})
                </option>
              ))}
            </select>

            <button
              onClick={fetchAdminTripReports}
              style={{
                padding: '10px 18px',
                borderRadius: '12px',
                border: 'none',
                background: '#0284c7',
                color: '#ffffff',
                fontWeight: '700',
                fontSize: '13px',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              📊 Tổng Quan Báo Cáo Chuyến Đi
            </button>
          </div>
        </div>
      )}

      {/* 🚀 TAB 0: DANH SÁCH TOUR ĐƯỢC PHÂN CÔNG (TABLE VIEW) */}
      {activeTab === 'guide_assigned' && (
        <div style={{ background: '#ffffff', borderRadius: '16px', padding: '24px', border: '1px solid #e2e8f0', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '20px' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: '800', color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                📋 QUẢN LÝ PHÂN CÔNG • HƯỚNG DẪN VIÊN
              </div>
              <h3 style={{ margin: '4px 0 0 0', color: '#0f172a', fontSize: '22px', fontWeight: '800' }}>
                Danh sách Tour Được Phân Công
              </h3>
              <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '13px' }}>
                Danh sách tổng hợp toàn bộ các đoàn tour được Ban quản lý phân công cho bạn phụ trách dẫn đoàn.
              </p>
            </div>

            {/* STAT CARDS */}
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '10px 16px', borderRadius: '10px', minWidth: '120px' }}>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>Tổng tour:</div>
                <div style={{ fontSize: '18px', fontWeight: '800', color: '#1e293b' }}>{works.length} đoàn</div>
              </div>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '10px 16px', borderRadius: '10px', minWidth: '120px' }}>
                <div style={{ fontSize: '11px', color: '#166534', fontWeight: '600' }}>Đang/Chuẩn bị đi:</div>
                <div style={{ fontSize: '18px', fontWeight: '800', color: '#15803d' }}>
                  {works.filter(w => w.status === 'Open' || w.status === 'Closed').length} đoàn
                </div>
              </div>
              <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', padding: '10px 16px', borderRadius: '10px', minWidth: '120px' }}>
                <div style={{ fontSize: '11px', color: '#1e40af', fontWeight: '600' }}>Tổng hành khách:</div>
                <div style={{ fontSize: '18px', fontWeight: '800', color: '#1d4ed8' }}>
                  {totalPassengersCount} khách
                </div>
              </div>
            </div>
          </div>

          {/* SEARCH & FILTER BAR */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px', background: '#f8fafc', padding: '14px 18px', borderRadius: '12px', border: '1px solid #f1f5f9' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '260px' }}>
              <span style={{ fontSize: '16px' }}>🔍</span>
              <input
                type="text"
                placeholder="Tìm theo tên tour, mã đoàn, điểm đến..."
                value={assignedSearchTerm}
                onChange={(e) => setAssignedSearchTerm(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', outline: 'none', background: '#fff' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '13px', color: '#475569', fontWeight: '600' }}>Trạng thái:</span>
              {['all', 'Open', 'Closed', 'Completed'].map((st) => {
                const label = st === 'all' ? 'Tất cả' : st === 'Open' ? 'Mở đăng ký' : st === 'Closed' ? 'Đang di chuyển' : 'Hoàn thành';
                const isActive = assignedStatusFilter === st;
                return (
                  <button
                    key={st}
                    onClick={() => setAssignedStatusFilter(st)}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: '700',
                      border: isActive ? 'none' : '1px solid #cbd5e1',
                      background: isActive ? '#0284c7' : '#ffffff',
                      color: isActive ? '#ffffff' : '#475569',
                      cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* TABLE OF ASSIGNED TOURS */}
          {filteredAssignedWorks.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b', background: '#f8fafc', borderRadius: '12px' }}>
              <div style={{ fontSize: '32px', marginBottom: '8px' }}>🔍</div>
              <div style={{ fontWeight: '600' }}>Không tìm thấy tour nào phù hợp với bộ lọc.</div>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                    <th style={{ padding: '12px 14px', color: '#334155', fontWeight: '800' }}>Mã đoàn</th>
                    <th style={{ padding: '12px 14px', color: '#334155', fontWeight: '800' }}>Tên Tour</th>
                    <th style={{ padding: '12px 14px', color: '#334155', fontWeight: '800' }}>Điểm đến</th>
                    <th style={{ padding: '12px 14px', color: '#334155', fontWeight: '800' }}>Thời gian khởi hành</th>
                    <th style={{ padding: '12px 14px', color: '#334155', fontWeight: '800' }}>Số lượng khách</th>
                    <th style={{ padding: '12px 14px', color: '#334155', fontWeight: '800' }}>Trạng thái</th>
                    <th style={{ padding: '12px 14px', color: '#334155', fontWeight: '800', textAlign: 'center' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAssignedWorks.map((w) => {
                    const colors = getDepartureDisplayStatus(w);
                    const bookedCount = w.max_slots - w.available_slots;
                    const fillPercent = Math.min(100, Math.round((bookedCount / w.max_slots) * 100));
                    const isCurrentActive = selectedDeparture?.departure_id === w.departure_id;

                    return (
                      <tr 
                        key={w.departure_id} 
                        style={{ 
                          borderBottom: '1px solid #e2e8f0', 
                          background: isCurrentActive ? '#f0f9ff' : '#ffffff',
                          transition: 'background 0.2s'
                        }}
                        onMouseOver={(e) => { if (!isCurrentActive) e.currentTarget.style.background = '#f8fafc'; }}
                        onMouseOut={(e) => { if (!isCurrentActive) e.currentTarget.style.background = '#ffffff'; }}
                      >
                        <td style={{ padding: '14px', fontWeight: '800', color: '#1e3a8a' }}>
                          <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '4px 8px', borderRadius: '6px', fontSize: '12px' }}>
                            #{w.departure_id}
                          </span>
                        </td>
                        <td style={{ padding: '14px', fontWeight: '700', color: '#0f172a', maxWidth: '280px' }}>
                          <div>{w.tour_name}</div>
                          {w.tour_code && <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '500' }}>Mã: {w.tour_code}</div>}
                        </td>
                        <td style={{ padding: '14px', color: '#334155', fontWeight: '600' }}>
                          📍 {w.destination}
                        </td>
                        <td style={{ padding: '14px' }}>
                          <div style={{ fontWeight: '700', color: '#1e293b' }}>
                            📅 {new Date(w.departure_date).toLocaleDateString('vi-VN')} → {new Date(w.return_date).toLocaleDateString('vi-VN')}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                            ⏱️ {w.duration_days || Math.round((new Date(w.return_date) - new Date(w.departure_date)) / (1000 * 60 * 60 * 24)) + 1} ngày
                          </div>
                        </td>
                        <td style={{ padding: '14px' }}>
                          <div style={{ fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                            👥 {bookedCount} / {w.max_slots} khách ({fillPercent}%)
                          </div>
                          <div style={{ width: '120px', height: '6px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{ width: `${fillPercent}%`, height: '100%', background: fillPercent >= 100 ? '#10b981' : '#0284c7', borderRadius: '3px' }} />
                          </div>
                        </td>
                        <td style={{ padding: '14px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', alignItems: 'flex-start' }}>
                            <span style={{
                              background: colors.bg,
                              color: colors.color,
                              fontSize: '11px',
                              fontWeight: '800',
                              padding: '4px 10px',
                              borderRadius: '12px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px'
                            }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: colors.dot }} />
                              {colors.text}
                            </span>
                            {(() => {
                              const wOp = getOperationStatusInfo(w);
                              return wOp.badge ? (
                                <span style={{ background: wOp.badge.bg, color: wOp.badge.color, fontSize: '10.5px', fontWeight: '700', padding: '3px 8px', borderRadius: '10px' }}>
                                  {wOp.badge.text}
                                </span>
                              ) : null;
                            })()}
                          </div>
                        </td>
                        <td style={{ padding: '14px', textAlign: 'center' }}>
                          {(() => {
                            const wOp = getOperationStatusInfo(w);
                            const canSelect = wOp.isConfirmed;
                            const btnText = !canSelect
                              ? (wOp.isCancelled ? '❌ Đã hủy tour' : '🔒 Chờ duyệt vận hành')
                              : !wOp.canOperate
                                ? (isCurrentActive ? '📋 Đang xem chuẩn bị' : '📋 Xem chuẩn bị')
                                : (isCurrentActive ? '✅ Đang dẫn đoàn' : '🚀 Hướng dẫn đoàn này');
                            return (
                              <button
                                disabled={!canSelect}
                                title={canSelect ? 'Mở thông tin đoàn tour' : wOp.reason}
                                onClick={() => canSelect && handleSelectDeparture(w)}
                                style={{
                                  padding: '8px 16px',
                                  background: !canSelect ? '#e2e8f0' : (isCurrentActive ? '#059669' : '#0284c7'),
                                  color: !canSelect ? '#64748b' : '#ffffff',
                                  border: 'none',
                                  borderRadius: '8px',
                                  fontWeight: '700',
                                  fontSize: '12px',
                                  cursor: !canSelect ? 'not-allowed' : 'pointer',
                                  boxShadow: !canSelect ? 'none' : '0 2px 4px rgba(0,0,0,0.1)',
                                  transition: 'all 0.2s',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px'
                                }}
                              >
                                {btnText}
                              </button>
                            );
                          })()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 🚀 TAB 1: DANH SÁCH CHUYẾN ĐI ĐƯỢC PHÂN CÔNG (CARD VIEW) */}
      {activeTab === 'guide_work' && (
        <>
          {/* Thông báo chuyến đi đang chọn (nếu có) */}
          {selectedDeparture && (
            <div style={{
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              padding: '12px 20px',
              borderRadius: '12px',
              marginBottom: '20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '14px',
              color: '#1e3a8a'
            }}>
              <span>
                ℹ️ Bạn đang chọn đoàn: <strong>{selectedDeparture.tour_name} (#{selectedDeparture.departure_id})</strong>.
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button 
                  onClick={() => setActiveTab('guide_passengers')}
                  style={{ background: '#1e3a8a', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                >
                  Vào Quản lý đoàn ➡️
                </button>
                <button 
                  onClick={() => setSelectedDeparture(null)}
                  style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                >
                  Hủy chọn
                </button>
              </div>
            </div>
          )}

      <div style={{ marginBottom: '16px' }}>
            <h3 style={{ margin: 0, color: '#0f172a', fontSize: '18px', fontWeight: '700' }}>📋 Danh sách chuyến đi được phân công</h3>
            <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '13px' }}>Nhấp "Bắt đầu Quản lý đoàn" để xem thông tin hành khách, điểm danh và báo cáo sự cố hành trình.</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '20px' }}>
            {works.map(w => {
              const colors = getDepartureDisplayStatus(w);
              const bookedCount = w.max_slots - w.available_slots;
              const fillPercent = Math.min(100, Math.round((bookedCount / w.max_slots) * 100));
              const isCurrentActive = selectedDeparture?.departure_id === w.departure_id;
              
              return (
                <div key={w.departure_id} style={{
                  background: '#fff',
                  borderRadius: '16px',
                  border: isCurrentActive ? '2px solid #3b82f6' : '1px solid #e2e8f0',
                  overflow: 'hidden',
                  boxShadow: isCurrentActive ? '0 10px 15px -3px rgba(59,130,246,0.15)' : '0 4px 6px -1px rgba(0,0,0,0.02)',
                  transition: 'all 0.3s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }} onMouseOver={(e) => {
                  e.currentTarget.style.boxShadow = '0 12px 20px -3px rgba(0,0,0,0.08)';
                  e.currentTarget.style.transform = 'translateY(-2px)';
                }} onMouseOut={(e) => {
                  e.currentTarget.style.boxShadow = isCurrentActive ? '0 10px 15px -3px rgba(59,130,246,0.15)' : '0 4px 6px -1px rgba(0,0,0,0.02)';
                  e.currentTarget.style.transform = 'none';
                }}>
                  {/* Header Card */}
                  <div style={{ padding: '20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                      <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', background: '#f1f5f9', padding: '3px 8px', borderRadius: '4px' }}>Mã đoàn: #{w.departure_id}</span>
                      <span style={{
                        background: colors.bg,
                        color: colors.color,
                        fontSize: '11px',
                        fontWeight: '700',
                        padding: '3px 10px',
                        borderRadius: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: colors.dot }}></span>
                        {colors.text}
                      </span>
                    </div>

                    <h4 style={{ margin: '0 0 8px 0', fontSize: '16px', fontWeight: '700', color: '#0f172a', lineHeight: '1.4' }}>{w.tour_name}</h4>
                    <div style={{ fontSize: '13px', color: '#475569', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>📍 Điểm đến:</span> <strong>{w.destination}</strong>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', background: '#f8fafc', padding: '12px', borderRadius: '8px', fontSize: '12px', marginBottom: '16px' }}>
                      <div>
                        <div style={{ color: '#64748b', marginBottom: '2px' }}>Khởi hành:</div>
                        <strong style={{ color: '#334155' }}>{new Date(w.departure_date).toLocaleDateString('vi-VN')}</strong>
                      </div>
                      <div>
                        <div style={{ color: '#64748b', marginBottom: '2px' }}>Trở về:</div>
                        <strong style={{ color: '#334155' }}>{new Date(w.return_date).toLocaleDateString('vi-VN')}</strong>
                      </div>
                      <div style={{ gridColumn: 'span 2' }}>
                        <span style={{ color: '#64748b' }}>Thời gian đi:</span> <strong style={{ color: '#334155' }}>{w.duration_days || Math.round((new Date(w.return_date) - new Date(w.departure_date)) / (1000 * 60 * 60 * 24)) + 1} ngày</strong>
                      </div>
                    </div>

                    {/* Slots Progress bar */}
                    <div style={{ fontSize: '12px', color: '#475569', display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontWeight: '600' }}>
                      <span>Số lượng hành khách:</span>
                      <span>{bookedCount} / {w.max_slots} khách</span>
                    </div>
                    <div style={{ width: '100%', height: '6px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{ width: `${fillPercent}%`, height: '100%', background: '#0284c7', borderRadius: '3px' }}></div>
                    </div>
                  </div>

                  {/* Footer Actions */}
                  <div style={{ padding: '16px 20px', borderTop: '1px solid #f1f5f9', background: '#f8fafc', display: 'flex', gap: '8px' }}>
                    {(() => {
                      const wOp = getOperationStatusInfo(w);
                      const canSelect = wOp.isConfirmed;
                      return (
                        <button
                          disabled={!canSelect}
                          title={canSelect ? 'Mở quản lý đoàn' : wOp.reason}
                          onClick={() => canSelect && handleSelectDeparture(w)}
                          style={{
                            flex: 1,
                            padding: '10px 16px',
                            background: !canSelect ? '#e2e8f0' : (isCurrentActive ? '#059669' : '#1e3a8a'),
                            color: !canSelect ? '#64748b' : '#fff',
                            border: 'none',
                            borderRadius: '8px',
                            fontWeight: '600',
                            fontSize: '13px',
                            cursor: !canSelect ? 'not-allowed' : 'pointer',
                            boxShadow: !canSelect ? 'none' : '0 4px 6px -1px rgba(30,58,138,0.15)',
                            transition: 'all 0.2s'
                          }}
                        >
                          {!canSelect ? (wOp.isCancelled ? '❌ Đã hủy tour' : '🔒 Chờ duyệt vận hành') : (isCurrentActive ? '✅ Đang quản lý đoàn' : '💼 Quản lý đoàn này')}
                        </button>
                      );
                    })()}

                    {(() => {
                      const wOp = getOperationStatusInfo(w);
                      return (
                        <>
                          {w.status === 'Open' && (
                            <button
                              disabled={!wOp.canOperate}
                              onClick={() => handleStatusChange(w.departure_id, 'Closed')}
                              style={{
                                padding: '10px 14px',
                                background: wOp.canOperate ? '#fff' : '#f1f5f9',
                                border: '1px solid #cbd5e1',
                                borderRadius: '8px',
                                color: wOp.canOperate ? '#d97706' : '#94a3b8',
                                fontWeight: '600',
                                fontSize: '13px',
                                cursor: wOp.canOperate ? 'pointer' : 'not-allowed'
                              }}
                              title={wOp.canOperate ? 'Đóng nhận khách để xuất phát đi tour' : wOp.reason}
                            >
                              Đi Tour
                            </button>
                          )}

                          {w.status === 'Closed' && (
                            <button
                              disabled={!wOp.canComplete}
                              onClick={() => handleStatusChange(w.departure_id, 'Completed')}
                              style={{
                                padding: '10px 14px',
                                background: wOp.canComplete ? '#dcfce7' : '#f1f5f9',
                                border: '1px solid #bbf7d0',
                                borderRadius: '8px',
                                color: wOp.canComplete ? '#15803d' : '#94a3b8',
                                fontWeight: '700',
                                fontSize: '13px',
                                cursor: wOp.canComplete ? 'pointer' : 'not-allowed'
                              }}
                              title={wOp.canComplete ? 'Hoàn thành & kết thúc chuyến đi' : wOp.completeReason}
                            >
                              Xong
                            </button>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* 🚀 CHI TIẾT CÁC TAB KHÁC (DÙNG DROPDOWN LỰA CHỌN CHUYÊN NGHIỆP) */}
      {activeTab !== 'guide_work' && activeTab !== 'guide_assigned' && (
        !selectedDeparture ? (
          <div style={{ background: '#ffffff', padding: '40px 20px', borderRadius: '16px', border: '1px solid #e2e8f0', textAlign: 'center', boxShadow: '0 4px 15px rgba(0,0,0,0.02)' }}>
            <div style={{ fontSize: '48px', marginBottom: '12px' }}>🚩</div>
            <h3 style={{ color: '#0f172a', margin: '0 0 8px 0', fontWeight: '800' }}>Chưa chọn đoàn tour nào để thao tác</h3>
            <p style={{ color: '#64748b', fontSize: '14px', marginBottom: '20px' }}>
              Vui lòng chọn một tour từ <strong>"Danh sách tour được phân công"</strong> để xem điểm danh, lịch trình chi tiết, hoặc báo cáo sự cố.
            </p>
            <button
              onClick={() => setActiveTab('guide_assigned')}
              style={{ padding: '10px 20px', background: '#0284c7', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: '700', fontSize: '13px', cursor: 'pointer', boxShadow: '0 2px 6px rgba(2, 132, 199, 0.3)' }}
            >
              📋 Đến Danh Sách Tour Được Phân Công
            </button>
          </div>
        ) : (
        <div>
          {/* Render Bộ Chọn Đoàn ERP ở trên cùng của mọi trang chi tiết */}
          {renderDepartureSelector()}

          {(() => {
            const opInfo = getOperationStatusInfo(selectedDeparture);
            if (!opInfo.canOperate && opInfo.reason) {
              return (
                <div style={{
                  marginBottom: '16px',
                  padding: '12px 16px',
                  borderRadius: '10px',
                  background: selectedDeparture?.operational_status === 'Cancelled' ? '#fef2f2' : '#fffbeb',
                  border: `1px solid ${selectedDeparture?.operational_status === 'Cancelled' ? '#fecaca' : '#fde68a'}`,
                  color: selectedDeparture?.operational_status === 'Cancelled' ? '#991b1b' : '#92400e',
                  fontSize: '13px',
                  fontWeight: '600'
                }}>
                  🔒 {opInfo.reason}
                </div>
              );
            }
            return null;
          })()}

          {/* Cấu trúc Grid 2 cột */}
          <div className="guide-detail-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '20px', alignItems: 'start' }}>
            
            {/* CỘT TRÁI - NỘI DUNG TỪNG TRANG CHI TIẾT */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* CHI TIẾT: Điểm danh khách hàng (Theo Bảng 3.14 Đặc tả Use Case) */}
              {activeTab === 'guide_passengers' && (
                <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  {/* Header & Nút Quét mã QR Điểm danh */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '17px', color: '#0f172a', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        📋 Điểm danh khách hàng
                        <span style={{
                          fontSize: '11px',
                          padding: '3px 10px',
                          borderRadius: '20px',
                          fontWeight: '700',
                          background: selectedDeparture?.status === 'Completed' ? '#fee2e2' : '#dcfce7',
                          color: selectedDeparture?.status === 'Completed' ? '#991b1b' : '#166534'
                        }}>
                          {selectedDeparture?.status === 'Open' ? '🟢 Chuẩn bị xuất phát' : selectedDeparture?.status === 'Closed' ? '🚌 Đang diễn ra' : '🔒 Đã kết thúc'}
                        </span>
                      </h4>
                      <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                        Điểm danh hành khách khi lên xe hoặc tập trung tại các điểm dừng chân qua quét mã QR vé điện tử hoặc xác nhận thủ công.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                      {(() => {
                        const opInfo = getOperationStatusInfo(selectedDeparture);
                        const qrDisabled = selectedDeparture?.status === 'Completed' || !opInfo.canOperate;
                        return (
                          <button
                            type="button"
                            disabled={qrDisabled}
                            title={qrDisabled ? (opInfo.reason || 'Chuyến đi đã hoàn thành') : 'Quét mã QR điểm danh khách'}
                            onClick={() => {
                              setQrActiveTab('camera');
                              setShowQrModal(true);
                              setQrScanMsg(null);
                            }}
                            style={{
                              padding: '9px 16px',
                              background: qrDisabled ? '#94a3b8' : 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '8px',
                              fontSize: '13px',
                              fontWeight: '700',
                              cursor: qrDisabled ? 'not-allowed' : 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              boxShadow: qrDisabled ? 'none' : '0 2px 8px rgba(2,132,199,0.3)'
                            }}
                          >
                            📷 Quét mã QR Điểm danh
                          </button>
                        );
                      })()}
                      <input 
                        type="text" 
                        placeholder="Tìm tên khách trên danh sách, mã vé, CCCD..." 
                        value={searchPassenger}
                        onChange={(e) => setSearchPassenger(e.target.value)}
                        style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', width: '270px' }}
                      />
                    </div>
                  </div>

                  {/* THANH TIẾN ĐỘ QUÂN SỐ ĐOÀN (Hậu điều kiện Bảng 3.14) */}
                  <div style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '14px 16px',
                    marginBottom: '16px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                      <div style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a' }}>
                        📊 Thanh tiến độ quân số đoàn: <span style={{ color: '#0284c7' }}>{checkedInCount} / {passengers.length}</span> hành khách ({passengers.length > 0 ? Math.round((checkedInCount / passengers.length) * 100) : 0}%)
                      </div>
                      <div style={{ display: 'flex', gap: '12px', fontSize: '12px', fontWeight: '700' }}>
                        <span style={{ color: '#166534', background: '#dcfce7', padding: '2px 10px', borderRadius: '12px' }}>
                          ✓ Đã điểm danh (is_checked_in = 1): {checkedInCount}
                        </span>
                        <span style={{ color: '#b91c1c', background: '#fee2e2', padding: '2px 10px', borderRadius: '12px' }}>
                          ⏳ Chưa điểm danh: {passengers.length - checkedInCount}
                        </span>
                      </div>
                    </div>
                    <div style={{ width: '100%', height: '10px', background: '#e2e8f0', borderRadius: '6px', overflow: 'hidden' }}>
                      <div style={{
                        width: `${passengers.length > 0 ? (checkedInCount / passengers.length) * 100 : 0}%`,
                        height: '100%',
                        background: checkedInCount === passengers.length && passengers.length > 0
                          ? 'linear-gradient(90deg, #10b981 0%, #059669 100%)'
                          : 'linear-gradient(90deg, #0284c7 0%, #10b981 100%)',
                        transition: 'width 0.35s ease'
                      }} />
                    </div>
                  </div>

                  {/* Thông báo phản hồi nhanh khi điểm danh */}
                  {checkinToast && (
                    <div style={{
                      padding: '10px 14px',
                      borderRadius: '8px',
                      marginBottom: '14px',
                      fontSize: '13px',
                      fontWeight: '700',
                      background: checkinToast.type === 'success' ? '#dcfce7' : checkinToast.type === 'error' ? '#fee2e2' : '#e0f2fe',
                      color: checkinToast.type === 'success' ? '#166534' : checkinToast.type === 'error' ? '#991b1b' : '#0369a1',
                      border: `1px solid ${checkinToast.type === 'success' ? '#bbf7d0' : checkinToast.type === 'error' ? '#fca5a5' : '#bae6fd'}`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <span>{checkinToast.text}</span>
                      <button onClick={() => setCheckinToast(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: '800', color: 'inherit' }}>✕</button>
                    </div>
                  )}

                  {passengersLoading ? (
                    <div style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>Đang tải danh sách khách...</div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                        <thead>
                          <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                            <th style={{ padding: '12px 14px', color: '#64748b', fontWeight: '700' }}>Hành khách</th>
                            <th style={{ padding: '12px 14px', color: '#64748b', fontWeight: '700' }}>Mã vé điện tử QR</th>
                            <th style={{ padding: '12px 14px', color: '#64748b', fontWeight: '700' }}>Giới tính / Ngày sinh</th>
                            <th style={{ padding: '12px 14px', color: '#64748b', fontWeight: '700' }}>CMND/CCCD</th>
                            <th style={{ padding: '12px 14px', color: '#64748b', fontWeight: '700' }}>Người liên hệ</th>
                            <th style={{ padding: '12px 14px', color: '#64748b', fontWeight: '700', textAlign: 'center' }}>Thời điểm điểm danh</th>
                            <th style={{ padding: '12px 14px', color: '#64748b', fontWeight: '700', textAlign: 'center' }}>Điểm danh thủ công</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredPassengers.length === 0 ? (
                            <tr>
                              <td colSpan="7" style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>Không tìm thấy khách hàng nào.</td>
                            </tr>
                          ) : (
                            filteredPassengers.map((p, idx) => {
                              const ticketCode = p.qr_ticket_code || `BKG-${p.booking_id}-PAX-${p.pax_index ?? idx}`;
                              const isChecked = Number(p.is_checked_in) === 1;
                              const timeDisplay = p.checked_in_time || (p.checked_in_at ? new Date(p.checked_in_at).toTimeString().split(' ')[0] : null);

                              return (
                                <tr key={p.passenger_id} style={{ borderBottom: '1px solid #f1f5f9', background: isChecked ? '#f0fdf4' : '#ffffff' }}>
                                  <td style={{ padding: '12px 14px', fontWeight: '700', color: '#0f172a' }}>
                                    <div>{p.full_name}</div>
                                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '500' }}>Đơn #{p.booking_id}</div>
                                  </td>
                                  <td style={{ padding: '12px 14px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <code style={{ background: '#eff6ff', color: '#1d4ed8', padding: '3px 8px', borderRadius: '6px', fontWeight: '700', fontSize: '12px', border: '1px solid #bfdbfe' }}>
                                        {ticketCode}
                                      </code>
                                      <button
                                        type="button"
                                        onClick={() => setPreviewTicketPax({ ...p, ticketCode })}
                                        title="Xem vé điện tử QR của hành khách"
                                        style={{ padding: '3px 7px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '11px', cursor: 'pointer', fontWeight: '600', color: '#334155' }}
                                      >
                                        🎫 QR
                                      </button>
                                    </div>
                                  </td>
                                  <td style={{ padding: '12px 14px' }}>
                                    <div>{p.gender === 'Male' ? 'Nam' : p.gender === 'Female' ? 'Nữ' : 'Khác'}</div>
                                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                                      {p.birth_date ? new Date(p.birth_date).toLocaleDateString('vi-VN') : '—'}
                                    </div>
                                  </td>
                                  <td style={{ padding: '12px 14px' }}>{p.identity_number || '—'}</td>
                                  <td style={{ padding: '12px 14px' }}>
                                    <div style={{ fontWeight: '600', color: '#334155' }}>{p.booker_name}</div>
                                    <div style={{ fontSize: '11px', color: '#64748b' }}>SĐT: {p.booker_phone}</div>
                                  </td>
                                  <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                                    {isChecked ? (
                                      <span style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        background: '#dcfce7',
                                        color: '#166534',
                                        padding: '4px 10px',
                                        borderRadius: '12px',
                                        fontSize: '12px',
                                        fontWeight: '700'
                                      }}>
                                        ⏱️ {timeDisplay || 'Đã ghi nhận'}
                                      </span>
                                    ) : (
                                      <span style={{ color: '#94a3b8', fontSize: '12px' }}>—</span>
                                    )}
                                  </td>
                                  <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                                    {!isChecked ? (
                                      /* Luồng sự kiện thay thế 1.1: HDV tìm tên khách trên danh sách và nhấn nút "Check-in" */
                                      <button
                                        type="button"
                                        disabled={selectedDeparture?.status === 'Completed'}
                                        onClick={() => handleCheckinToggle(p.passenger_id, 0, p.full_name)}
                                        style={{
                                          padding: '6px 14px',
                                          background: selectedDeparture?.status === 'Completed' ? '#cbd5e1' : '#0284c7',
                                          color: '#fff',
                                          border: 'none',
                                          borderRadius: '8px',
                                          fontSize: '12px',
                                          fontWeight: '700',
                                          cursor: selectedDeparture?.status === 'Completed' ? 'not-allowed' : 'pointer',
                                          boxShadow: '0 2px 4px rgba(2,132,199,0.2)'
                                        }}
                                      >
                                        Check-in
                                      </button>
                                    ) : (
                                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                        <span style={{
                                          padding: '5px 10px',
                                          background: '#16a34a',
                                          color: '#fff',
                                          borderRadius: '8px',
                                          fontSize: '12px',
                                          fontWeight: '700'
                                        }}>
                                          ✓ Đã điểm danh
                                        </span>
                                        {selectedDeparture?.status !== 'Completed' && (
                                          <button
                                            type="button"
                                            onClick={() => handleCheckinToggle(p.passenger_id, 1, p.full_name)}
                                            title="Đặt lại trạng thái chưa điểm danh"
                                            style={{
                                              padding: '4px 8px',
                                              background: '#fff',
                                              color: '#64748b',
                                              border: '1px solid #cbd5e1',
                                              borderRadius: '6px',
                                              fontSize: '11px',
                                              cursor: 'pointer'
                                            }}
                                          >
                                            Hủy
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* CHI TIẾT: Lịch trình chi tiết của Tour */}
              {activeTab === 'guide_itinerary' && (
                <div style={{ background: '#fff', padding: '24px', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 4px 15px rgba(0,0,0,0.03)' }}>
                  
                  {/* HEADER LỊCH TRÌNH */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', paddingBottom: '16px', borderBottom: '1px solid #f1f5f9', flexWrap: 'wrap', gap: '12px' }}>
                    <div>
                      <div style={{ fontSize: '11px', fontWeight: '800', color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                        📋 SỔ TAY HƯỚNG DẪN VIÊN • LỊCH TRÌNH VẬN HÀNH CHI TIẾT
                      </div>
                      <h4 style={{ margin: '4px 0 0 0', fontSize: '20px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span>🗺️</span> {selectedDeparture?.tour_name || 'Lịch trình tour'}
                      </h4>
                      <div style={{ fontSize: '13px', color: '#64748b', marginTop: '4px', fontWeight: '500' }}>
                        📍 Điểm đến: <strong>{selectedDeparture?.destination}</strong> • ⏱️ Thời gian: <strong>{selectedDeparture?.duration_days} Ngày</strong> • 📅 Khởi hành: <strong>{new Date(selectedDeparture?.departure_date).toLocaleDateString('vi-VN')}</strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button 
                        onClick={() => window.print()}
                        style={{ padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '8px', color: '#334155', fontWeight: '700', fontSize: '12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                      >
                        🖨️ In Lịch Trình Chi Tiết
                      </button>
                    </div>
                  </div>

                  {/* DANH SÁCH CÁC NGÀY LỊCH TRÌNH */}
                  {itineraries.length === 0 ? (
                    <div style={{ padding: '40px', textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: '12px' }}>
                      Tour này chưa được nhập lịch trình chi tiết.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                      {itineraries.map((it) => {
                        const blocks = (it.description || '').split('\n\n').filter(Boolean);
                        const dayCompletedCount = blocks.filter((b, i) => tripUpdates.some(u => Number(u.itinerary_id) === Number(it.itinerary_id) && (Number(u.milestone_index) === i || (u.description && u.description.includes(`[Mốc #${i + 1}]`))))).length;

                        return (
                          <div key={it.itinerary_id} style={{ border: '1px solid #cbd5e1', borderRadius: '14px', overflow: 'hidden', background: '#ffffff', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}>
                            
                            {/* BANNER HEADER NGÀY */}
                            <div style={{ background: 'linear-gradient(135deg, #1e3a8a 0%, #0f172a 100%)', color: '#ffffff', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <span style={{ background: '#0284c7', color: '#fff', padding: '6px 14px', borderRadius: '20px', fontWeight: '800', fontSize: '13px', boxShadow: '0 2px 6px rgba(0,0,0,0.2)' }}>
                                  NGÀY {it.day_number}
                                </span>
                                <h5 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#ffffff' }}>
                                  {it.title}
                                </h5>
                              </div>
                              <span style={{ fontSize: '12px', background: dayCompletedCount === blocks.length && blocks.length > 0 ? '#10b981' : 'rgba(255,255,255,0.15)', color: '#fff', padding: '4px 12px', borderRadius: '12px', fontWeight: '700' }}>
                                📌 Tiến độ: {dayCompletedCount}/{blocks.length} điểm đã xong
                              </span>
                            </div>

                            {/* NỘI DUNG LỊCH TRÌNH CHI TIẾT THEO MỐC THỜI GIAN */}
                            <div style={{ padding: '20px' }}>
                              
                              {/* THỦ THUẬT VẬN HÀNH HDV (GUIDE CHECKLIST CARD) */}
                              <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '10px', padding: '14px 18px', marginBottom: '20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', fontSize: '12px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#0369a1', fontWeight: '700' }}>
                                  <span>🚌</span> Xe & Tài xế: <span style={{ color: '#0f172a', fontWeight: '600' }}>Xe 45 chỗ đời mới</span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#0369a1', fontWeight: '700' }}>
                                  <span>🏨</span> Khách sạn: <span style={{ color: '#0f172a', fontWeight: '600' }}>Tiêu chuẩn 4★ (Nhận/Trả phòng)</span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#0369a1', fontWeight: '700' }}>
                                  <span>🍽️</span> Suất ăn: <span style={{ color: '#0f172a', fontWeight: '600' }}>Sáng Buffet • Trưa & Tối Đặc sản</span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#0369a1', fontWeight: '700' }}>
                                  <span>💡</span> Nhắc nhở HDV: <span style={{ color: '#0f172a', fontWeight: '600' }}>Kiểm tra sĩ số & Thẻ đoàn</span>
                                </div>
                              </div>

                              {/* DÒNG THỜI GIAN TIMELINE HOẠT ĐỘNG */}
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                                {blocks.length === 0 ? (
                                  <p style={{ margin: 0, color: '#475569', fontSize: '13px', lineHeight: '1.6', whiteSpace: 'pre-line' }}>
                                    {it.description}
                                  </p>
                                ) : (
                                  blocks.map((blk, idx) => {
                                    const isSang = blk.includes('🌅') || blk.toLowerCase().includes('sáng');
                                    const isTrua = blk.includes('☀️') || blk.toLowerCase().includes('trưa');
                                    const isChieu = blk.includes('🌇') || blk.toLowerCase().includes('chiều');

                                    const badgeText = isSang ? '#92400e' : isTrua ? '#0369a1' : isChieu ? '#c2410c' : '#6b21a8';
                                    const borderColor = isSang ? '#fde68a' : isTrua ? '#bae6fd' : isChieu ? '#fed7aa' : '#e9d5ff';

                                    const completedLog = tripUpdates.find(u => 
                                      Number(u.itinerary_id) === Number(it.itinerary_id) && 
                                      (Number(u.milestone_index) === idx || (u.description && u.description.includes(`[Mốc #${idx + 1}]`)))
                                    );

                                    return (
                                      <div key={idx} style={{ background: completedLog ? '#f0fdf4' : '#f8fafc', border: `1px solid ${completedLog ? '#bbf7d0' : borderColor}`, borderRadius: '10px', padding: '14px 18px', borderLeft: `5px solid ${completedLog ? '#16a34a' : badgeText}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                                        <div style={{ flex: 1, minWidth: '240px' }}>
                                          <p style={{ margin: 0, color: '#1e293b', fontSize: '13px', lineHeight: '1.7', whiteSpace: 'pre-line', fontWeight: '500' }}>
                                            {blk}
                                          </p>
                                          {completedLog && (
                                            <div style={{ marginTop: '6px', fontSize: '11px', color: '#15803d', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                              <span>✅ Đã xác nhận mốc này vào lúc {new Date(completedLog.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ({new Date(completedLog.created_at).toLocaleDateString('vi-VN')})</span>
                                              {completedLog.delay_minutes > 0 && <span style={{ color: '#c2410c', background: '#ffedd5', padding: '2px 6px', borderRadius: '4px' }}>⚠️ Trễ {completedLog.delay_minutes} phút ({completedLog.delay_reason || 'Kẹt xe/Khách muộn'})</span>}
                                            </div>
                                          )}
                                        </div>

                                        <div>
                                          {completedLog ? (
                                            <span style={{ padding: '6px 12px', background: '#dcfce7', color: '#15803d', borderRadius: '20px', fontSize: '12px', fontWeight: '700' }}>
                                              ✓ ĐÃ HOÀN THÀNH
                                            </span>
                                          ) : (
                                            <button
                                              onClick={() => handleOpenTickModal(it, blk, idx)}
                                              style={{
                                                padding: '8px 14px',
                                                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                                color: '#ffffff',
                                                border: 'none',
                                                borderRadius: '8px',
                                                fontWeight: '700',
                                                fontSize: '12px',
                                                cursor: 'pointer',
                                                boxShadow: '0 2px 6px rgba(16, 185, 129, 0.3)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '6px'
                                              }}
                                            >
                                              📌 Xác Nhận Mốc Này
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })
                                )}
                              </div>

                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* CHI TIẾT: Bản đồ & Định vị (Đã ẩn) */}
              {false && activeTab === 'guide_map' && (
                <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <h4 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: '700' }}>📍 Bản đồ số định vị đoàn</h4>
                      <p style={{ fontSize: '12px', color: '#64748b', margin: 0 }}>
                        Đang theo dõi vùng địa bàn: <strong>{selectedDeparture.destination}</strong>
                      </p>
                    </div>

                    {/* Bộ tiện ích Bản đồ */}
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        onClick={() => window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedDeparture.destination || 'Việt Nam')}`, '_blank')}
                        style={{
                          padding: '8px 16px',
                          borderRadius: '8px',
                          border: 'none',
                          background: '#0284c7',
                          color: '#fff',
                          fontWeight: '700',
                          fontSize: '13px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)'
                        }}
                      >
                        🔗 Mở Google Maps (Tab Mới)
                      </button>
                    </div>
                  </div>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 200px', gap: '16px' }}>
                    <div style={{ border: '1px solid #cbd5e1', borderRadius: '12px', overflow: 'hidden', height: '400px', position: 'relative', background: '#f8fafc', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                      <iframe 
                        title="GoogleLiveMap"
                        width="100%" 
                        height="100%" 
                        frameBorder="0" 
                        src={`https://maps.google.com/maps?q=${encodeURIComponent(selectedDeparture.destination || 'Việt Nam')}&t=&z=13&ie=UTF8&iwloc=&output=embed`}
                        style={{ border: 'none' }}
                      />
                    </div>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <label style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '6px' }}>TRẠNG THÁI ĐOÀN:</label>
                        <select 
                          value={groupLocation} 
                          onChange={(e) => setGroupLocation(e.target.value)}
                          style={{ width: '100%', padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                        >
                          <option value="Điểm đón khách">🚌 Điểm đón khách</option>
                          <option value="Đang trên xe di chuyển">🚌 Đang di chuyển trên xe</option>
                          <option value="Đang tham quan địa danh">🏞️ Đang tham quan</option>
                          <option value="Nhà hàng ăn uống">🍽️ Đang ăn uống</option>
                          <option value="Khách sạn nghỉ ngơi">🏨 Khách sạn nghỉ ngơi</option>
                        </select>
                      </div>
                      <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0', flex: 1, overflowY: 'auto' }}>
                        <span style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '6px' }}>VỊ TRÍ CHI TIẾT KHÁCH:</span>
                        {passengers.map(p => (
                          <div key={p.passenger_id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', borderBottom: '1px dashed #e2e8f0', padding: '4px 0' }}>
                            <span>{p.full_name}</span>
                            <span style={{ fontWeight: '700', color: p.is_checked_in === 1 ? '#166534' : '#ef4444' }}>{p.is_checked_in === 1 ? 'Đi đoàn' : 'Chưa họp'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* CHI TIẾT: Cập nhật nhật ký hành trình liên tục (LIVE TRIP LOGS) */}
              {activeTab === 'guide_updates' && (
                <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  
                  {/* Cảnh báo chưa chạy migration SQL */}
                  {updatesMigrationNeeded && (
                    <div style={{ padding: '14px', background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '8px', marginBottom: '20px', color: '#b45309', fontSize: '13px' }}>
                      <strong style={{ display: 'block', fontSize: '14px', marginBottom: '4px' }}>💡 Chế độ mô phỏng (Preview Mode) đang bật</strong>
                      Để lưu nhật ký hành trình thực tế vào CSDL MySQL của TravelERP, vui lòng nhờ Quản trị viên chạy script SQL sau:
                      <pre style={{ background: '#fff', padding: '10px', borderRadius: '6px', border: '1px solid #fcd34d', overflowX: 'auto', marginTop: '8px', fontSize: '11px', color: '#1e293b' }}>
                        {updatesSql}
                      </pre>
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
                    <h4 style={{ margin: 0, fontSize: '16px', color: '#0f172a', fontWeight: '700' }}>📝 Nhật ký hành trình liên tục (Live Trip Logs)</h4>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Đã đăng {tripUpdates.length} bản tin</span>
                  </div>

                  {/* Form viết Nhật ký cập nhật chuyến đi */}
                  <form onSubmit={handlePostTripUpdate} style={{ background: '#f8fafc', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '24px' }}>
                    <h5 style={{ margin: '0 0 12px 0', fontSize: '13px', fontWeight: '700', color: '#334155' }}>➕ Tạo cập nhật hành trình mới:</h5>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                      <div>
                        <label style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '4px' }}>📍 Vị trí hiện tại của đoàn *</label>
                        <input 
                          type="text" 
                          value={updateForm.location}
                          onChange={(e) => setUpdateForm({ ...updateForm, location: e.target.value })}
                          placeholder="Ví dụ: Đồi chè Cầu Đất, Cáp treo, Nhà hàng..."
                          required
                          style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '4px' }}>📋 Trạng thái hoạt động *</label>
                        <select 
                          value={updateForm.activity}
                          onChange={(e) => setUpdateForm({ ...updateForm, activity: e.target.value })}
                          style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px', cursor: 'pointer' }}
                        >
                          <option value="🚌 Di chuyển">🚌 Di chuyển dọc đường</option>
                          <option value="📋 Check-in">📋 Check-in tập trung đoàn</option>
                          <option value="🏞️ Tham quan">🏞️ Tham quan địa danh</option>
                          <option value="🍽️ Ăn uống">🍽️ Ăn trưa/Ăn tối</option>
                          <option value="🏨 Nghỉ ngơi">🏨 Nhận phòng/Nghỉ ngơi</option>
                          <option value="☕ Tự do">☕ Tự do/Giải trí</option>
                        </select>
                      </div>
                    </div>

                    <div style={{ marginBottom: '12px' }}>
                      <label style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '4px' }}>Mô tả nội dung chi tiết & Hình ảnh *</label>
                      <textarea 
                        value={updateForm.description}
                        onChange={(e) => setUpdateForm({ ...updateForm, description: e.target.value })}
                        placeholder="Ví dụ: Đoàn đã tham quan xong, tất cả hành khách đều phấn khởi. Chuẩn bị lên xe di chuyển về nhà hàng ăn tối..."
                        rows="3"
                        required
                        style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px', lineHeight: '1.4' }}
                      />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                      <div>
                        <label style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', display: 'block', marginBottom: '4px' }}>📷 Đính kèm ảnh thực tế</label>
                        <input 
                          id="update-image-input"
                          type="file" 
                          accept="image/*"
                          onChange={(e) => setSelectedUpdateFile(e.target.files[0])}
                          style={{ fontSize: '12px' }}
                        />
                      </div>
                      
                      <button 
                        type="submit" 
                        disabled={isPostingUpdate}
                        style={{ padding: '8px 16px', background: '#1e3a8a', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: '700', cursor: 'pointer', boxShadow: '0 4px 6px -1px rgba(30,58,138,0.1)' }}
                      >
                        {isPostingUpdate ? 'Đang gửi...' : 'Đăng bản tin hành trình'}
                      </button>
                    </div>
                  </form>

                  {/* Dòng thời gian Timeline Nhật ký hành trình */}
                  <div style={{ borderLeft: '3px solid #e2e8f0', marginLeft: '12px', paddingLeft: '24px', display: 'grid', gap: '20px' }}>
                    {tripUpdates.length === 0 ? (
                      <div style={{ fontSize: '13px', color: '#64748b', padding: '10px 0', borderLeft: 'none' }}>Chưa ghi nhận bản tin nhật ký nào. Hãy đăng bản tin đầu tiên ở trên!</div>
                    ) : (
                      tripUpdates.map((up) => {
                        const badge = getActivityBadgeColor(up.activity);
                        return (
                          <div key={up.update_id} style={{ position: 'relative' }}>
                            
                            {/* Nút tròn định vị mốc thời gian */}
                            <span style={{
                              position: 'absolute',
                              left: '-34px',
                              top: '2px',
                              width: '18px',
                              height: '18px',
                              borderRadius: '50%',
                              background: '#3b82f6',
                              border: '4px solid #fff',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
                            }} />

                            <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span style={{ background: badge.bg, color: badge.text, fontSize: '10px', fontWeight: '700', padding: '2px 8px', borderRadius: '4px' }}>
                                    {up.activity}
                                  </span>
                                  <span style={{ fontSize: '13px', color: '#b91c1c', fontWeight: '700' }}>
                                    📍 {up.location}
                                  </span>
                                </div>
                                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>
                                  ⏱️ {new Date(up.created_at).toLocaleTimeString('vi-VN')} ngày {new Date(up.created_at).toLocaleDateString('vi-VN')}
                                </span>
                              </div>
                              
                              <p style={{ margin: '0 0 10px 0', color: '#334155', fontSize: '13px', lineHeight: '1.5', whiteSpace: 'pre-line' }}>
                                {up.description}
                              </p>

                              {up.image_url && (
                                <div style={{ marginTop: '8px' }}>
                                  <img 
                                    src={resolveAssetUrl(up.image_url)} 
                                    alt="Live Trip" 
                                    style={{ maxWidth: '100%', maxHeight: '200px', borderRadius: '6px', objectFit: 'cover', border: '1px solid #cbd5e1' }} 
                                  />
                                </div>
                              )}
                            </div>

                          </div>
                        );
                      })
                    )}
                  </div>

                </div>
              )}

              {/* CHI TIẾT: Báo cáo sự cố */}
              {activeTab === 'guide_incidents' && (
                <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h4 style={{ margin: 0, fontSize: '16px', color: '#991b1b', fontWeight: '700' }}>🚨 Danh sách sự cố báo cáo</h4>
                    {(() => {
                      const opInfo = getOperationStatusInfo(selectedDeparture);
                      return (
                        <button 
                          disabled={!opInfo.canOperate}
                          title={opInfo.canOperate ? 'Báo cáo sự cố khẩn cấp' : opInfo.reason}
                          onClick={() => opInfo.canOperate && setShowIncidentModal(true)}
                          style={{ padding: '6px 12px', background: opInfo.canOperate ? '#dc2626' : '#cbd5e1', color: opInfo.canOperate ? '#fff' : '#64748b', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '12px', cursor: opInfo.canOperate ? 'pointer' : 'not-allowed' }}
                        >
                          {opInfo.canOperate ? '⚠️ Báo cáo sự cố khẩn cấp' : '🔒 Báo cáo sự cố khẩn cấp'}
                        </button>
                      );
                    })()}
                  </div>

                  <div style={{ display: 'grid', gap: '12px' }}>
                    {incidents.length === 0 ? (
                      <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>Chưa có báo cáo sự cố nào được tạo cho chuyến đi này.</div>
                    ) : (
                      incidents.map(inc => (
                        <div key={inc.incident_id} style={{ padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', background: inc.status === 'Resolved' ? '#f0fdf4' : '#fff8f8', borderLeft: `5px solid ${inc.status === 'Resolved' ? '#10b981' : '#dc2626'}` }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                            <strong style={{ color: '#0f172a', fontSize: '14px' }}>{inc.title}</strong>
                            <span style={{
                              padding: '2px 8px',
                              borderRadius: '10px',
                              fontSize: '11px',
                              fontWeight: '700',
                              background: inc.status === 'Resolved' ? '#dcfce7' : '#fee2e2',
                              color: inc.status === 'Resolved' ? '#15803d' : '#991b1b'
                            }}>
                              {inc.status === 'Resolved' ? 'Đã giải quyết' : 'Đang xử lý'}
                            </span>
                          </div>
                          {inc.location && <div style={{ fontSize: '12px', color: '#dc2626', fontWeight: '700', marginBottom: '4px' }}>📍 Vị trí xảy ra: {inc.location}</div>}
                          <p style={{ margin: '0 0 8px 0', fontSize: '13px', color: '#475569' }}>{inc.description}</p>
                          
                          {inc.image_url && (
                            <div style={{ marginBottom: '8px' }}>
                              <a href={resolveAssetUrl(inc.image_url)} target="_blank" rel="noreferrer" style={{ fontSize: '12px', color: '#1e3a8a', textDecoration: 'underline', fontWeight: '600' }}>🖼️ Xem hình ảnh hiện trường sự cố</a>
                            </div>
                          )}

                          {inc.resolution_notes && (
                            <div style={{ background: '#fff', border: '1px dashed #bbf7d0', borderRadius: '6px', padding: '10px', marginTop: '8px', fontSize: '12px' }}>
                              <strong style={{ color: '#166534' }}>💡 Ghi chú phản hồi điều hành:</strong>
                              <p style={{ margin: '4px 0 0 0', color: '#14532d' }}>{inc.resolution_notes}</p>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

            </div>

            {/* CỘT PHẢI (THÔNG TIN ĐOÀN ĐI NHANH) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* Thống kê nhanh điểm danh */}
              <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <h5 style={{ margin: '0 0 12px 0', fontSize: '14px', borderBottom: '1px solid #f1f5f9', paddingBottom: '8px', fontWeight: '700' }}>📊 Thống kê nhanh</h5>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b' }}>Hành khách:</span>
                    <strong>{passengers.length} người</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b' }}>Đã có mặt:</span>
                    <strong style={{ color: '#166534' }}>{checkedInCount} người</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b' }}>Chưa có mặt:</span>
                    <strong style={{ color: '#ef4444' }}>{passengers.length - checkedInCount} người</strong>
                  </div>

                  {/* Progress bar */}
                  <div style={{ width: '100%', height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden', marginTop: '10px' }}>
                    <div style={{
                      width: `${passengers.length > 0 ? (checkedInCount / passengers.length) * 100 : 0}%`,
                      height: '100%',
                      background: '#10b981',
                      transition: 'width 0.3s ease'
                    }} />
                  </div>
                </div>
              </div>

              {/* Tình trạng chuyến đi & Phím nóng */}
              <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <h5 style={{ margin: '0 0 12px 0', fontSize: '14px', borderBottom: '1px solid #f1f5f9', paddingBottom: '8px', fontWeight: '700' }}>⚙️ Quản trị chuyến đi</h5>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button 
                    onClick={() => {
                      setActiveTab('guide_incidents');
                      setShowIncidentModal(true);
                    }}
                    style={{ padding: '8px 12px', background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: '6px', color: '#b91c1c', fontWeight: '700', cursor: 'pointer', fontSize: '12px' }}
                  >
                    🚨 Báo cáo khẩn cấp
                  </button>
                  <button 
                    onClick={() => {
                      if (window.confirm('Bạn có muốn in danh sách đoàn để chuẩn bị đón khách không?')) {
                        window.print();
                      }
                    }}
                    style={{ padding: '8px 12px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', color: '#475569', fontWeight: '600', cursor: 'pointer', fontSize: '12px' }}
                  >
                    🖨️ In danh sách khách
                  </button>
                </div>
              </div>

            </div>

          </div>
        </div>
      ))}

      {/* 🌟 MODAL TẠO BÁO CÁO SỰ CỐ KHẨN CẤP */}
      {showIncidentModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999
        }}>
          <div style={{
            background: '#fff', padding: '30px', borderRadius: '16px',
            width: '90%', maxWidth: '480px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            <h3 style={{ margin: '0 0 16px 0', color: '#991b1b', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '18px', fontWeight: '700' }}>
              🚨 Báo cáo sự cố khẩn cấp của đoàn
            </h3>

            <form onSubmit={handleReportIncident}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '6px' }}>Tiêu đề sự cố *</label>
                <input 
                  type="text" 
                  value={incidentForm.title}
                  onChange={(e) => setIncidentForm({ ...incidentForm, title: e.target.value })}
                  placeholder="Ví dụ: Xe hỏng lốp, Khách hàng bị lạc, Thời tiết xấu..." 
                  required
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px' }}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '6px' }}>Vị trí xảy ra sự cố *</label>
                <input 
                  type="text" 
                  value={incidentForm.location}
                  onChange={(e) => setIncidentForm({ ...incidentForm, location: e.target.value })}
                  placeholder="Ví dụ: Đèo Prenn Đà Lạt, Khách sạn Novotel..." 
                  required
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px' }}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '6px' }}>Ảnh chụp hiện trường sự cố (Không bắt buộc)</label>
                <input 
                  type="file" 
                  accept="image/*"
                  onChange={(e) => setSelectedFile(e.target.files[0])}
                  style={{ width: '100%', fontSize: '13px' }}
                />
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '6px' }}>Chi tiết sự việc & Đề xuất phương án *</label>
                <textarea 
                  value={incidentForm.description}
                  onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })}
                  placeholder="Mô tả cụ thể sự việc đang diễn ra và phương án khắc phục ban đầu..."
                  rows="4"
                  required
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px', lineHeight: '1.5' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
                <button 
                  type="button" 
                  onClick={() => setShowIncidentModal(false)}
                  style={{ padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer' }}
                >
                  Hủy bỏ
                </button>
                <button 
                  type="submit" 
                  disabled={isReporting}
                  style={{ padding: '8px 20px', background: '#dc2626', border: 'none', borderRadius: '8px', fontSize: '13px', fontWeight: '700', color: '#fff', cursor: 'pointer' }}
                >
                  {isReporting ? 'Đang gửi...' : '🚨 Gửi báo cáo khẩn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 🌟 MODAL 2: XÁC NHẬN MỐC HÀNH TRÌNH (TICK & AUTO CAP NHAT) */}
      {showTickModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999
        }}>
          <div style={{
            background: '#fff', padding: '26px', borderRadius: '16px',
            width: '90%', maxWidth: '520px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
              <h3 style={{ margin: 0, color: '#0f172a', fontSize: '18px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
                📌 Xác Nhận Hoàn Thành Mốc Ngày {showTickModal.day_number}
              </h3>
              <button onClick={() => setShowTickModal(null)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>

            <form onSubmit={handlePostTickMilestone}>
              <div style={{ background: '#f0fdf4', padding: '12px 16px', borderRadius: '8px', border: '1px solid #bbf7d0', marginBottom: '16px', fontSize: '13px', color: '#166534' }}>
                <strong>📌 Nội dung mốc:</strong> {showTickModal.title}
                <div style={{ fontSize: '12px', marginTop: '4px', opacity: 0.9 }}>
                  Nội dung: {showTickModal.blk_text.substring(0, 80)}...
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>📍 Địa điểm thực tế *</label>
                  <input
                    type="text"
                    value={tickForm.location}
                    onChange={(e) => setTickForm({ ...tickForm, location: e.target.value })}
                    required
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>📋 Trạng thái hoạt động *</label>
                  <select
                    value={tickForm.activity}
                    onChange={(e) => setTickForm({ ...tickForm, activity: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px', cursor: 'pointer' }}
                  >
                    <option value="🏞️ Tham quan">🏞️ Tham quan địa danh</option>
                    <option value="🚌 Di chuyển">🚌 Di chuyển đường dài</option>
                    <option value="🍽️ Ăn uống">🍽️ Ăn sáng/trưa/tối</option>
                    <option value="🏨 Nghỉ ngơi">🏨 Nhận phòng/Nghỉ ngơi</option>
                    <option value="📋 Check-in">📋 Tập trung/Check-in</option>
                  </select>
                </div>
              </div>

              {/* Tùy chọn xử lý trễ giờ */}
              <div style={{ background: '#fffbeb', border: '1px solid #fde68a', padding: '12px 14px', borderRadius: '8px', marginBottom: '14px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#b45309', display: 'block', marginBottom: '6px' }}>⏱️ Thời gian thực tế so với kế hoạch:</label>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <select
                    value={tickForm.delay_minutes}
                    onChange={(e) => setTickForm({ ...tickForm, delay_minutes: parseInt(e.target.value) || 0 })}
                    style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #fcd34d', fontSize: '12px', background: '#fff', color: '#92400e', fontWeight: '700' }}
                  >
                    <option value={0}>🟢 Đúng giờ / Trong kế hoạch</option>
                    <option value={15}>🟡 Trễ nhẹ (15 phút)</option>
                    <option value={30}>🟧 Trễ vừa (30 phút)</option>
                    <option value={45}>🔴 Trễ nhiều (45 phút)</option>
                    <option value={60}>🚨 Trễ trên 1 tiếng</option>
                  </select>

                  {tickForm.delay_minutes > 0 && (
                    <input
                      type="text"
                      placeholder="Chọn/Nhập lý do trễ (kẹt xe, thời tiết...)"
                      value={tickForm.delay_reason}
                      onChange={(e) => setTickForm({ ...tickForm, delay_reason: e.target.value })}
                      style={{ flex: 1, padding: '6px 10px', borderRadius: '6px', border: '1px solid #fcd34d', fontSize: '12px' }}
                    />
                  )}
                </div>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>📷 Ảnh chụp thực tế (Không bắt buộc):</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setTickForm({ ...tickForm, image_file: e.target.files[0] || null })}
                  style={{ fontSize: '12px', color: '#475569' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
                <button
                  type="button"
                  onClick={() => setShowTickModal(null)}
                  style={{ padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px', color: '#475569', cursor: 'pointer' }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingTick}
                  style={{ padding: '8px 20px', background: '#10b981', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                >
                  {isSubmittingTick ? 'Đang lưu...' : '🚀 Lưu & Tự Động Đăng Nhật Ký'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 🌟 MODAL 3: BÁO CÁO TỔNG KẾT CHUYẾN ĐỊ (HDV NỘP) */}
      {showReportModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999, padding: '16px'
        }}>
          <div style={{
            background: '#fff', padding: '28px', borderRadius: '16px',
            width: '90%', maxWidth: '600px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', maxHeight: '90vh', overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
              <h3 style={{ margin: 0, color: '#0f172a', fontSize: '18px', fontWeight: '800' }}>
                📋 Báo Cáo Tổng Kết Chuyến Đi (Gửi Admin/Quản lý)
              </h3>
              <button onClick={() => setShowReportModal(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>

            <form onSubmit={handleSubmitTripReport}>
              <div style={{ background: '#f8fafc', padding: '12px 16px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '16px', fontSize: '13px' }}>
                <div><strong>Tour:</strong> {selectedDeparture?.tour_name}</div>
                <div style={{ marginTop: '4px', color: '#64748b' }}><strong>Đoàn #{selectedDeparture?.departure_id}</strong> • Khởi hành: {new Date(selectedDeparture?.departure_date).toLocaleDateString('vi-VN')}</div>
                <div style={{ marginTop: '4px', color: '#166534', fontWeight: '700' }}>Sĩ số điểm danh: {checkedInCount}/{passengers.length} khách • Số sự cố: {incidents.length}</div>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>🚌 Đánh giá Xe & Tài xế:</label>
                <input
                  type="text"
                  value={reportForm.vehicle_feedback}
                  onChange={(e) => setReportForm({ ...reportForm, vehicle_feedback: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px' }}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>🏨 Đánh giá Khách sạn & Phòng ở:</label>
                <input
                  type="text"
                  value={reportForm.hotel_feedback}
                  onChange={(e) => setReportForm({ ...reportForm, hotel_feedback: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px' }}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>🍽️ Đánh giá Nhà hàng & Suất ăn:</label>
                <input
                  type="text"
                  value={reportForm.restaurant_feedback}
                  onChange={(e) => setReportForm({ ...reportForm, restaurant_feedback: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px' }}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>⭐ Đánh giá tổng quan chuyến đi:</label>
                <select
                  value={reportForm.overall_rating}
                  onChange={(e) => setReportForm({ ...reportForm, overall_rating: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px', fontWeight: '700', color: '#0284c7' }}
                >
                  <option value="Xuất sắc">🌟 Xuất sắc (Khách rất hài lòng)</option>
                  <option value="Tốt">👍 Tốt (Đạt yêu cầu kế hoạch)</option>
                  <option value="Trung bình">😐 Trung bình (Có một vài trục trặc)</option>
                  <option value="Cần rút kinh nghiệm">⚠️ Cần rút kinh nghiệm</option>
                </select>
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>📝 Nhận xét & Đề xuất của HDV (*):</label>
                <textarea
                  value={reportForm.guide_notes}
                  onChange={(e) => setReportForm({ ...reportForm, guide_notes: e.target.value })}
                  rows="3"
                  required
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  style={{ padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px', color: '#475569', cursor: 'pointer' }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReport}
                  style={{ padding: '8px 20px', background: '#0284c7', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                >
                  {isSubmittingReport ? 'Đang gửi...' : '📋 Nộp Báo Cáo Tour'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 🌟 MODAL 4: TỔNG QUAN BÁO CÁO CHUYẾN ĐỊ DÀNH CHO ADMIN & QUẢN LÝ (CHIA 4 MỤC) */}
      {showAdminReportsModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.7)', backdropFilter: 'blur(6px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999, padding: '16px'
        }}>
          <div style={{
            background: '#ffffff', borderRadius: '20px',
            width: '95%', maxWidth: '1000px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', maxHeight: '92vh', display: 'flex', flexDirection: 'column', overflow: 'hidden'
          }}>
            
            {/* HEADER DASHBOARD BÁO CÁO TỔNG QUAN */}
            <div style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', color: '#fff', padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: '800', color: '#38bdf8', letterSpacing: '1px', textTransform: 'uppercase' }}>
                  📊 HỆ THỐNG ĐỀU HÀNH & GIÁM SÁT VIETTRAVEL ERP
                </div>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '20px', fontWeight: '800', color: '#ffffff' }}>
                  📊 Tổng Quan Báo Cáo Chuyến Đi HDV & Chất Lượng Vận Hành
                </h3>
              </div>
              <button onClick={() => setShowAdminReportsModal(false)} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', width: '36px', height: '36px', borderRadius: '50%', fontSize: '18px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
            </div>

            {/* THANH MENU PHÂN CHIA 4 MỤC BÁO CÁO (SUB-TABS) */}
            <div style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '0 24px', display: 'flex', gap: '8px', overflowX: 'auto' }}>
              <button
                onClick={() => setAdminReportSubTab('kpis')}
                style={{
                  padding: '14px 18px', border: 'none', background: 'transparent',
                  fontWeight: '700', fontSize: '13px', cursor: 'pointer',
                  color: adminReportSubTab === 'kpis' ? '#0284c7' : '#64748b',
                  borderBottom: adminReportSubTab === 'kpis' ? '3px solid #0284c7' : '3px solid transparent'
                }}
              >
                📊 Mục 1: Thống Kê KPIs Vận Hành
              </button>
              <button
                onClick={() => setAdminReportSubTab('list')}
                style={{
                  padding: '14px 18px', border: 'none', background: 'transparent',
                  fontWeight: '700', fontSize: '13px', cursor: 'pointer',
                  color: adminReportSubTab === 'list' ? '#0284c7' : '#64748b',
                  borderBottom: adminReportSubTab === 'list' ? '3px solid #0284c7' : '3px solid transparent'
                }}
              >
                📋 Mục 2: Danh Sách Báo Cáo Tour ({allTripReports.length})
              </button>
              <button
                onClick={() => setAdminReportSubTab('incidents')}
                style={{
                  padding: '14px 18px', border: 'none', background: 'transparent',
                  fontWeight: '700', fontSize: '13px', cursor: 'pointer',
                  color: adminReportSubTab === 'incidents' ? '#0284c7' : '#64748b',
                  borderBottom: adminReportSubTab === 'incidents' ? '3px solid #0284c7' : '3px solid transparent'
                }}
              >
                🚨 Mục 3: Nhật Ký Sự Cố Vận Hành
              </button>
              <button
                onClick={() => setAdminReportSubTab('partners')}
                style={{
                  padding: '14px 18px', border: 'none', background: 'transparent',
                  fontWeight: '700', fontSize: '13px', cursor: 'pointer',
                  color: adminReportSubTab === 'partners' ? '#0284c7' : '#64748b',
                  borderBottom: adminReportSubTab === 'partners' ? '3px solid #0284c7' : '3px solid transparent'
                }}
              >
                ⭐ Mục 4: Đánh Giá Chất Lượng Dịch Vụ
              </button>
            </div>

            {/* NỘI DUNG CHÍNH CỦA BÁO CÁO CÓ NỐI DỮ LIỆU */}
            <div style={{ padding: '24px', overflowY: 'auto', flex: 1, background: '#ffffff' }}>

              {/* ======================================================== */}
              {/* MỤC 1: THỐNG KÊ KPIS VẬN HÀNH                            */}
              {/* ======================================================== */}
              {adminReportSubTab === 'kpis' && (
                <div>
                  {/* HÀNG STAT CARDS KPIS */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                    <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', padding: '18px', borderRadius: '14px' }}>
                      <div style={{ fontSize: '12px', fontWeight: '700', color: '#0369a1' }}>🚀 TỔNG BÁO CÁO TOUR</div>
                      <div style={{ fontSize: '28px', fontWeight: '900', color: '#0f172a', marginTop: '4px' }}>{allTripReports.length}</div>
                      <div style={{ fontSize: '11px', color: '#0284c7', marginTop: '4px' }}>Đã hoàn thành và nộp lên</div>
                    </div>

                    <div style={{ background: '#fffbeb', border: '1px solid #fde68a', padding: '18px', borderRadius: '14px' }}>
                      <div style={{ fontSize: '12px', fontWeight: '700', color: '#b45309' }}>⏳ CHỜ ADMIN DỤYỆT</div>
                      <div style={{ fontSize: '28px', fontWeight: '900', color: '#92400e', marginTop: '4px' }}>
                        {allTripReports.filter(r => r.status !== 'Approved').length}
                      </div>
                      <div style={{ fontSize: '11px', color: '#b45309', marginTop: '4px' }}>Cần Admin kiểm tra nghiệm thu</div>
                    </div>

                    <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '18px', borderRadius: '14px' }}>
                      <div style={{ fontSize: '12px', fontWeight: '700', color: '#15803d' }}>✅ ĐÃ PHÊ DUYỆT</div>
                      <div style={{ fontSize: '28px', fontWeight: '900', color: '#166534', marginTop: '4px' }}>
                        {allTripReports.filter(r => r.status === 'Approved').length}
                      </div>
                      <div style={{ fontSize: '11px', color: '#16532d', marginTop: '4px' }}>Nghiệm thu chuyến đi thành công</div>
                    </div>

                    <div style={{ background: '#faf5ff', border: '1px solid #e9d5ff', padding: '18px', borderRadius: '14px' }}>
                      <div style={{ fontSize: '12px', fontWeight: '700', color: '#6b21a8' }}>🌟 TỶ LỆ HÀI LÒNG</div>
                      <div style={{ fontSize: '28px', fontWeight: '900', color: '#581c87', marginTop: '4px' }}>
                        {allTripReports.length > 0 ? Math.round((allTripReports.filter(r => ['Xuất sắc', 'Tốt'].includes(r.overall_rating)).length / allTripReports.length) * 100) : 100}%
                      </div>
                      <div style={{ fontSize: '11px', color: '#6b21a8', marginTop: '4px' }}>Đánh giá Xuất sắc & Tốt</div>
                    </div>
                  </div>

                  {/* BẢNG PHÂN BỔ ĐÁNH GIÁ CHẤT LƯỢNG */}
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '20px' }}>
                    <h4 style={{ margin: '0 0 16px 0', fontSize: '15px', fontWeight: '700', color: '#0f172a' }}>
                      📊 Phân Bổ Xếp Loại Chất Lượng Chuyến Đi
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                      <div style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '12px 16px', borderRadius: '10px' }}>
                        <span style={{ fontSize: '12px', color: '#166534', fontWeight: '700' }}>🌟 Xuất sắc:</span>
                        <strong style={{ float: 'right', fontSize: '14px' }}>{allTripReports.filter(r => r.overall_rating === 'Xuất sắc').length} đoàn</strong>
                      </div>
                      <div style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '12px 16px', borderRadius: '10px' }}>
                        <span style={{ fontSize: '12px', color: '#0284c7', fontWeight: '700' }}>👍 Tốt:</span>
                        <strong style={{ float: 'right', fontSize: '14px' }}>{allTripReports.filter(r => r.overall_rating === 'Tốt').length} đoàn</strong>
                      </div>
                      <div style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '12px 16px', borderRadius: '10px' }}>
                        <span style={{ fontSize: '12px', color: '#b45309', fontWeight: '700' }}>😐 Trung bình:</span>
                        <strong style={{ float: 'right', fontSize: '14px' }}>{allTripReports.filter(r => r.overall_rating === 'Trung bình').length} đoàn</strong>
                      </div>
                      <div style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '12px 16px', borderRadius: '10px' }}>
                        <span style={{ fontSize: '12px', color: '#dc2626', fontWeight: '700' }}>⚠️ Cần rút kinh nghiệm:</span>
                        <strong style={{ float: 'right', fontSize: '14px' }}>{allTripReports.filter(r => r.overall_rating === 'Cần rút kinh nghiệm').length} đoàn</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ======================================================== */}
              {/* MỤC 2: DANH SÁCH BÁO CÁO TOUR HDV & DUYỆT                 */}
              {/* ======================================================== */}
              {adminReportSubTab === 'list' && (
                <div>
                  {/* BỘ LỌC TÌM KIẾM BÁO CÁO */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                    <input
                      type="text"
                      placeholder="🔍 Tìm kiếm theo tên Tour, Hướng dẫn viên..."
                      value={adminSearchQuery}
                      onChange={(e) => setAdminSearchQuery(e.target.value)}
                      style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', width: '280px' }}
                    />
                    
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        onClick={() => setAdminStatusFilter('all')}
                        style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: adminStatusFilter === 'all' ? '#0f172a' : '#fff', color: adminStatusFilter === 'all' ? '#fff' : '#475569', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                      >
                        Tất cả ({allTripReports.length})
                      </button>
                      <button
                        onClick={() => setAdminStatusFilter('pending')}
                        style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #fcd34d', background: adminStatusFilter === 'pending' ? '#d97706' : '#fff', color: adminStatusFilter === 'pending' ? '#fff' : '#b45309', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                      >
                        ⏳ Chờ duyệt ({allTripReports.filter(r => r.status !== 'Approved').length})
                      </button>
                      <button
                        onClick={() => setAdminStatusFilter('approved')}
                        style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #86efac', background: adminStatusFilter === 'approved' ? '#166534' : '#fff', color: adminStatusFilter === 'approved' ? '#fff' : '#15803d', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                      >
                        ✅ Đã duyệt ({allTripReports.filter(r => r.status === 'Approved').length})
                      </button>
                    </div>
                  </div>

                  {/* DANH SÁCH BÁO CÁO LỌC THEO ĐIỀU KIỆN */}
                  {allTripReports.length === 0 ? (
                    <div style={{ padding: '40px', textAlign: 'center', background: '#f8fafc', borderRadius: '12px', color: '#64748b' }}>
                      Chưa có báo cáo chuyến đi nào được nộp.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      {allTripReports
                        .filter(rp => {
                          const matchesQuery = rp.tour_name?.toLowerCase().includes(adminSearchQuery.toLowerCase()) || rp.guide_name?.toLowerCase().includes(adminSearchQuery.toLowerCase());
                          if (adminStatusFilter === 'pending') return matchesQuery && rp.status !== 'Approved';
                          if (adminStatusFilter === 'approved') return matchesQuery && rp.status === 'Approved';
                          return matchesQuery;
                        })
                        .map((rp) => (
                          <div key={rp.report_id} style={{ border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px', background: '#fff', boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '12px', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
                              <div>
                                <h4 style={{ margin: 0, color: '#1e3a8a', fontSize: '16px', fontWeight: '700' }}>
                                  🚩 Tour: {rp.tour_name} (Đoàn #{rp.departure_id})
                                </h4>
                                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                                  👤 HDV Báo cáo: <strong>{rp.guide_name}</strong> ({rp.guide_phone}) • 📅 Ngày đi: <strong>{new Date(rp.departure_date).toLocaleDateString('vi-VN')}</strong> • 📍 Điểm đến: <strong>{rp.destination}</strong>
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <span style={{ padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: '800', background: '#dcfce7', color: '#15803d', border: '1px solid #86efac' }}>
                                  ✅ ĐÃ HOÀN THÀNH TOUR
                                </span>
                              </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', fontSize: '12px', background: '#f8fafc', padding: '10px 14px', borderRadius: '8px', marginBottom: '10px' }}>
                              <div><strong>Sĩ số điểm danh:</strong> {rp.checked_in_passengers}/{rp.total_passengers} khách</div>
                              <div><strong>Số sự cố:</strong> <span style={{ color: rp.incident_count > 0 ? '#dc2626' : '#166534', fontWeight: '700' }}>{rp.incident_count}</span></div>
                              <div><strong>Đánh giá chung:</strong> <span style={{ color: '#0284c7', fontWeight: '700' }}>{rp.overall_rating}</span></div>
                            </div>

                            <div style={{ fontSize: '13px', lineHeight: '1.6', color: '#334155' }}>
                              {rp.vehicle_feedback && <div><strong>🚌 Xe & Tài xế:</strong> {rp.vehicle_feedback}</div>}
                              {rp.hotel_feedback && <div><strong>🏨 Khách sạn:</strong> {rp.hotel_feedback}</div>}
                              {rp.restaurant_feedback && <div><strong>🍽️ Nhà hàng:</strong> {rp.restaurant_feedback}</div>}
                              <div style={{ marginTop: '4px' }}><strong>📝 Nhận xét HDV:</strong> {rp.guide_notes}</div>
                              {rp.admin_note && <div style={{ marginTop: '6px', color: '#15803d', background: '#f0fdf4', padding: '6px 10px', borderRadius: '6px', fontSize: '12px' }}><strong>💬 Ghi chú Admin:</strong> {rp.admin_note}</div>}
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {/* ======================================================== */}
              {/* MỤC 3: NHẬT KÝ SỰ CỐ VẬN HÀNH (INCIDENTS LOG)             */}
              {/* ======================================================== */}
              {adminReportSubTab === 'incidents' && (
                <div>
                  <h4 style={{ margin: '0 0 12px 0', fontSize: '15px', fontWeight: '700', color: '#991b1b' }}>
                    🚨 Nhật Ký Sự Cố & Xử Lý Khẩn Cấp Dẫn Đoàn
                  </h4>
                  {incidents.length === 0 ? (
                    <div style={{ padding: '30px', textAlign: 'center', background: '#f8fafc', borderRadius: '12px', color: '#64748b' }}>
                      Chưa ghi nhận sự cố nào phát sinh trong quá trình vận hành tour.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {incidents.map(inc => (
                        <div key={inc.incident_id} style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px', background: inc.status === 'Resolved' ? '#f0fdf4' : '#fff8f8', borderLeft: `5px solid ${inc.status === 'Resolved' ? '#10b981' : '#dc2626'}` }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                            <strong style={{ color: '#0f172a', fontSize: '14px' }}>🚨 {inc.title}</strong>
                            <span style={{ padding: '2px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: '700', background: inc.status === 'Resolved' ? '#dcfce7' : '#fee2e2', color: inc.status === 'Resolved' ? '#15803d' : '#991b1b' }}>
                              {inc.status === 'Resolved' ? '✅ Đã xử lý xong' : '⏳ Đang theo dõi'}
                            </span>
                          </div>
                          {inc.location && <div style={{ fontSize: '12px', color: '#dc2626', fontWeight: '700', marginBottom: '4px' }}>📍 Vị trí: {inc.location}</div>}
                          <p style={{ margin: '0 0 8px 0', fontSize: '13px', color: '#475569' }}>{inc.description}</p>
                          {inc.resolution_notes && (
                            <div style={{ background: '#fff', border: '1px dashed #bbf7d0', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', color: '#166534' }}>
                              💡 <strong>Ghi chú xử lý điều hành:</strong> {inc.resolution_notes}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ======================================================== */}
              {/* MỤC 4: ĐÁNH GIÁ CHẤT LƯỢNG DỊCH VỤ ĐỐI TÁC                 */}
              {/* ======================================================== */}
              {adminReportSubTab === 'partners' && (
                <div>
                  <h4 style={{ margin: '0 0 14px 0', fontSize: '15px', fontWeight: '700', color: '#0f172a' }}>
                    ⭐ Báo Cáo Chất Lượng Dịch Vụ Xe, Khách Sạn & Nhà Hàng Đối Tác
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {allTripReports.map(rp => (
                      <div key={rp.report_id} style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px', background: '#f8fafc' }}>
                        <div style={{ fontWeight: '700', color: '#1e3a8a', fontSize: '14px', marginBottom: '8px' }}>
                          🚩 Tour: {rp.tour_name} (Đoàn #{rp.departure_id}) - HDV {rp.guide_name}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', fontSize: '12px' }}>
                          <div style={{ background: '#fff', padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                            <strong>🚌 Xe & Lái xe:</strong>
                            <p style={{ margin: '4px 0 0 0', color: '#475569' }}>{rp.vehicle_feedback || 'Đạt yêu cầu'}</p>
                          </div>
                          <div style={{ background: '#fff', padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                            <strong>🏨 Khách sạn lưu trú:</strong>
                            <p style={{ margin: '4px 0 0 0', color: '#475569' }}>{rp.hotel_feedback || 'Đạt yêu cầu'}</p>
                          </div>
                          <div style={{ background: '#fff', padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                            <strong>🍽️ Nhà hàng & Suất ăn:</strong>
                            <p style={{ margin: '4px 0 0 0', color: '#475569' }}>{rp.restaurant_feedback || 'Đạt yêu cầu'}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

      {/* 🌟 MODAL QUÉT MÃ QR ĐIỂM DANH KHÁCH HÀNG (THEO ĐẶC TẢ BẢNG 3.14) */}
      {showQrModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(4px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999, padding: '16px'
        }}>
          <div style={{
            background: '#fff', padding: '24px', borderRadius: '16px',
            width: '100%', maxWidth: '500px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)',
            maxHeight: '90vh', overflowY: 'auto'
          }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
              <h3 style={{ margin: 0, color: '#0f172a', fontSize: '18px', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' }}>
                📷 Quét mã QR Điểm danh
              </h3>
              <button 
                onClick={() => {
                  setShowQrModal(false);
                  setQrScanMsg(null);
                }} 
                style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {/* Subheader info & Tiến độ đoàn */}
            <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', padding: '10px 14px', borderRadius: '8px', marginBottom: '16px', fontSize: '12px', color: '#0369a1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <strong>Đoàn #{selectedDeparture?.departure_id}</strong> - {selectedDeparture?.tour_name}
              </div>
              <span style={{ background: '#fff', padding: '2px 8px', borderRadius: '12px', fontWeight: '800', color: '#0284c7' }}>
                Quân số: {checkedInCount}/{passengers.length}
              </span>
            </div>

            {/* Tabs selection */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', borderBottom: '1px solid #cbd5e1', paddingBottom: '8px' }}>
              <button
                type="button"
                onClick={() => { setQrActiveTab('camera'); setQrScanMsg(null); }}
                style={{
                  flex: 1, padding: '8px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', border: 'none', cursor: 'pointer',
                  background: qrActiveTab === 'camera' ? '#0284c7' : '#f1f5f9',
                  color: qrActiveTab === 'camera' ? '#fff' : '#475569'
                }}
              >
                📷 Camera thiết bị
              </button>
              <button
                type="button"
                onClick={() => { setQrActiveTab('file'); setQrScanMsg(null); }}
                style={{
                  flex: 1, padding: '8px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', border: 'none', cursor: 'pointer',
                  background: qrActiveTab === 'file' ? '#0284c7' : '#f1f5f9',
                  color: qrActiveTab === 'file' ? '#fff' : '#475569'
                }}
              >
                🖼️ Tải ảnh vé QR
              </button>
              <button
                type="button"
                onClick={() => { setQrActiveTab('manual'); setQrScanMsg(null); }}
                style={{
                  flex: 1, padding: '8px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', border: 'none', cursor: 'pointer',
                  background: qrActiveTab === 'manual' ? '#0284c7' : '#f1f5f9',
                  color: qrActiveTab === 'manual' ? '#fff' : '#475569'
                }}
              >
                ⌨️ Nhập mã vé QR
              </button>
            </div>

            {/* Notification message box: Hỗ trợ Luồng chính 6 (success), Luồng thay thế 5.1 (warning), Luồng thay thế 5.2 (error) */}
            {qrScanMsg && (
              <div style={{
                padding: '12px 14px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px', fontWeight: '700',
                background: qrScanMsg.type === 'success' ? '#dcfce7' : qrScanMsg.type === 'warning' ? '#fef3c7' : '#fee2e2',
                color: qrScanMsg.type === 'success' ? '#15803d' : qrScanMsg.type === 'warning' ? '#b45309' : '#991b1b',
                border: `1px solid ${qrScanMsg.type === 'success' ? '#bbf7d0' : qrScanMsg.type === 'warning' ? '#fde68a' : '#fca5a5'}`
              }}>
                <div>
                  {qrScanMsg.type === 'success' ? '🎉 ' : qrScanMsg.type === 'warning' ? '⚠️ ' : '❌ '}
                  {qrScanMsg.text}
                </div>
                {qrScanMsg.passengerName && qrScanMsg.type === 'warning' && (
                  <div style={{ fontSize: '11.5px', fontWeight: '600', marginTop: '4px', opacity: 0.9 }}>
                    Hành khách: {qrScanMsg.passengerName}
                  </div>
                )}
              </div>
            )}

            {/* Tab contents */}
            {qrActiveTab === 'camera' && (
              <div style={{ textAlign: 'center' }}>
                {cameraStatus === 'requesting' && (
                  <div style={{ padding: '10px', marginBottom: '10px', background: '#eff6ff', color: '#1d4ed8', borderRadius: '8px', fontSize: '12px', fontWeight: '600' }}>
                    ⏳ Hệ thống đang yêu cầu quyền truy cập camera thiết bị và khởi động máy quét mã QR...
                  </div>
                )}
                {cameraStatus === 'denied' && (
                  <div style={{ padding: '10px 12px', marginBottom: '10px', background: '#fffbeb', border: '1px solid #fde68a', color: '#b45309', borderRadius: '8px', fontSize: '12px', textAlign: 'left' }}>
                    ⚠️ <strong>Chưa cấp quyền truy cập Camera hoặc thiết bị không có Camera:</strong> Bạn có thể cấp quyền Camera trên trình duyệt hoặc chọn tab <strong>"🖼️ Tải ảnh vé QR"</strong> / <strong>"⌨️ Nhập mã vé QR"</strong> để tiếp tục.
                  </div>
                )}
                <div id="qr-reader-container" style={{ width: '100%', maxWidth: '360px', margin: '0 auto', border: '2px dashed #0284c7', borderRadius: '12px', overflow: 'hidden', padding: '10px' }}></div>
                <p style={{ fontSize: '12px', color: '#64748b', marginTop: '10px' }}>
                  💡 Hướng camera vào mã QR vé điện tử trên điện thoại hoặc bản in của khách hàng để tự động trích xuất mã vé và điểm danh.
                </p>
              </div>
            )}

            {qrActiveTab === 'file' && (
              <div style={{ textAlign: 'center', padding: '16px 0' }}>
                <div style={{ border: '2px dashed #cbd5e1', borderRadius: '12px', padding: '24px 16px', background: '#f8fafc' }}>
                  <div style={{ fontSize: '32px', marginBottom: '10px' }}>🖼️</div>
                  <label style={{ display: 'inline-block', padding: '10px 20px', background: '#0284c7', color: '#fff', borderRadius: '8px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}>
                    Chọn tệp ảnh QR vé điện tử
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={handleQrFileUpload} 
                      disabled={qrSubmitting}
                      style={{ display: 'none' }}
                    />
                  </label>
                  <p style={{ fontSize: '12px', color: '#64748b', marginTop: '10px', margin: 0 }}>
                    Hỗ trợ đọc dữ liệu trực tiếp từ ảnh chụp vé điện tử QR (JPG, PNG).
                  </p>
                </div>
                <div id="qr-file-scanner-temp" style={{ display: 'none' }}></div>
              </div>
            )}

            {qrActiveTab === 'manual' && (
              <form onSubmit={(e) => { e.preventDefault(); handleProcessQrCode(); }}>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '6px' }}>
                    Mã hành khách / Mã vé điện tử QR *
                  </label>
                  <input
                    type="text"
                    value={qrInputText}
                    onChange={(e) => setQrInputText(e.target.value)}
                    placeholder="Ví dụ: BKG-12-PAX-0, BKG-12 hoặc PAX-45"
                    required
                    style={{ width: '100%', padding: '10px 14px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '14px' }}
                  />
                  <span style={{ fontSize: '11px', color: '#64748b', marginTop: '4px', display: 'block' }}>
                    * Hỗ trợ định dạng mã vé <code>BKG-[Mã đơn]-PAX-[STT]</code>, <code>BKG-[Mã đơn]</code>, <code>PAX-[Mã khách]</code>.
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={qrSubmitting}
                  style={{
                    width: '100%', padding: '10px 16px', background: '#0284c7', color: '#fff', border: 'none', borderRadius: '8px',
                    fontSize: '14px', fontWeight: '700', cursor: qrSubmitting ? 'not-allowed' : 'pointer', opacity: qrSubmitting ? 0.7 : 1
                  }}
                >
                  {qrSubmitting ? '⏳ Đang kiểm tra & điểm danh...' : '⚡ Gửi Yêu Cầu Điểm Danh'}
                </button>
              </form>
            )}

            {/* Danh sách chọn nhanh vé QR của đoàn để kiểm thử / đối chiếu */}
            {passengers.length > 0 && (
              <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px dashed #e2e8f0' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '8px' }}>
                  🎫 Danh sách mã vé điện tử QR trong đoàn (Nhấp để mô phỏng quét QR):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '110px', overflowY: 'auto' }}>
                  {passengers.map((p, idx) => {
                    const code = p.qr_ticket_code || `BKG-${p.booking_id}-PAX-${p.pax_index ?? idx}`;
                    const checked = Number(p.is_checked_in) === 1;
                    return (
                      <button
                        key={p.passenger_id}
                        type="button"
                        onClick={() => handleProcessQrCode(code)}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          border: `1px solid ${checked ? '#86efac' : '#bae6fd'}`,
                          background: checked ? '#f0fdf4' : '#f0f9ff',
                          color: checked ? '#166534' : '#0369a1'
                        }}
                        title={checked ? `Đã điểm danh lúc ${p.checked_in_time || ''} - Nhấp để kiểm tra cảnh báo 5.1` : `Nhấp để quét mã vé của ${p.full_name}`}
                      >
                        {checked ? '✓ ' : '📷 '}{code} ({p.full_name})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Modal Footer */}
            <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => {
                  setShowQrModal(false);
                  setQrScanMsg(null);
                }}
                style={{ padding: '8px 16px', background: '#e2e8f0', color: '#334155', border: 'none', borderRadius: '8px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🌟 MODAL XEM VÉ ĐIỆN TỬ QR CỦA HÀNH KHÁCH */}
      {previewTicketPax && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(4px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999, padding: '16px'
        }}>
          <div style={{
            background: '#fff', padding: '24px', borderRadius: '16px',
            width: '100%', maxWidth: '380px', textAlign: 'center',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
              <h4 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>🎫 Vé Điện Tử QR Hành Khách</h4>
              <button onClick={() => setPreviewTicketPax(null)} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>
            <div style={{ fontSize: '14px', fontWeight: '800', color: '#1e3a8a', marginBottom: '4px' }}>
              {previewTicketPax.full_name}
            </div>
            <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '12px' }}>
              Đoàn #{selectedDeparture?.departure_id} • {selectedDeparture?.tour_name}
            </div>
            <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px dashed #cbd5e1', display: 'inline-block', marginBottom: '12px' }}>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(previewTicketPax.ticketCode)}`}
                alt="QR E-Ticket"
                style={{ width: '160px', height: '160px', display: 'block' }}
              />
            </div>
            <div style={{ marginBottom: '14px' }}>
              <code style={{ background: '#eff6ff', color: '#1d4ed8', padding: '4px 12px', borderRadius: '6px', fontWeight: '800', fontSize: '13px', border: '1px solid #bfdbfe' }}>
                {previewTicketPax.ticketCode}
              </code>
            </div>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => {
                  const code = previewTicketPax.ticketCode;
                  setPreviewTicketPax(null);
                  setShowQrModal(true);
                  handleProcessQrCode(code);
                }}
                style={{ padding: '8px 14px', background: '#0284c7', color: '#fff', border: 'none', borderRadius: '8px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
              >
                📷 Quét thử mã vé này
              </button>
              <button
                type="button"
                onClick={() => setPreviewTicketPax(null)}
                style={{ padding: '8px 14px', background: '#e2e8f0', color: '#334155', border: 'none', borderRadius: '8px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default GuideWorkspace;
