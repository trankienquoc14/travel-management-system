import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
  initFaceModels,
  detectFaceInCanvas, 
  extractFaceDescriptor, 
  compareFaceDescriptors, 
  loadFaceDescriptorFromImage,
  analyzeFacePoseAndLiveness
} from '../utils/faceIdEngine';
import soundService from '../utils/soundService';
import { getBaseApiUrl, getImageUrl } from '../utils/imageUrl';

const GPSCheckInWidget = ({ compact = false, onCheckInSuccess }) => {
  const API_BASE = getBaseApiUrl();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [location, setLocation] = useState(null);
  const [address, setAddress] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [attendanceStatus, setAttendanceStatus] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [alertMsg, setAlertMsg] = useState({ type: '', text: '' });
  const [showModal, setShowModal] = useState(false);

  // States cho tính năng FaceID Biometrics (Sinh trắc học nhận diện khuôn mặt)
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [faceProfile, setFaceProfile] = useState(null); // { avatar, full_name, email, has_face_profile }
  const [profileDescriptor, setProfileDescriptor] = useState(null); // Descriptor khuôn mặt gốc
  const [faceSnapshot, setFaceSnapshot] = useState(null); // Ảnh chụp từ camera
  const [faceVerified, setFaceVerified] = useState(false); // Đã xác thực đúng mặt chính chủ chưa
  const [confidenceScore, setConfidenceScore] = useState(0); // Tỷ lệ phần trăm khớp
  const [scanStatus, setScanStatus] = useState({
    status: 'IDLE', // 'IDLE' | 'SCANNING' | 'DETECTED' | 'MATCHED' | 'MISMATCHED' | 'NO_FACE' | 'NO_PROFILE'
    message: 'Bật camera để nhận diện FaceID',
    box: null,
    metrics: null
  });

  // Modal Đăng ký khuôn mặt mẫu FaceID
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState('');
  const [regSuccess, setRegSuccess] = useState('');

  // Trạng thái Face ID Đăng ký khuôn mặt đa chiều (5 bước: Nhìn thẳng ➔ Quay trái ➔ Quay phải ➔ Ngước lên ➔ Cúi xuống)
  const [ekycStep, setEkycStep] = useState(1); // 1..5: active, 6: DONE
  const [ekycMsg, setEkycMsg] = useState('1/5: Vui lòng nhìn thẳng vào giữa khung tròn');
  const [ekycPassedSteps, setEkycPassedSteps] = useState({
    front: false,
    turnLeft: false,
    turnRight: false,
    tiltUp: false,
    tiltDown: false
  });
  const ekycStepRef = useRef(1);
  const ekycPassedStepsRef = useRef({ front: false, turnLeft: false, turnRight: false, tiltUp: false, tiltDown: false });
  const regScanIntervalRef = useRef(null);
  const frontSnapshotRef = useRef(null);
  const frontDescriptorRef = useRef(null);
  const frontPitchRef = useRef(null);
  const frontNosePosRef = useRef(null);
  const consecutiveFrontCountRef = useRef(0);
  const consecutiveLeftCountRef = useRef(0);
  const consecutiveRightCountRef = useRef(0);
  const consecutiveUpCountRef = useRef(0);
  const consecutiveDownCountRef = useRef(0);
  const isRegScanningRef = useRef(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanIntervalRef = useRef(null);
  const regVideoRef = useRef(null);
  const regStreamRef = useRef(null);
  const fileInputRef = useRef(null);

  // Refs hỗ trợ làm mịn điểm số và khóa trạng thái xác thực chống giật lag
  const isScanningRef = useRef(false);
  const consecutiveMatchesRef = useRef(0);
  const smoothedScoreRef = useRef(0);
  const verifiedLockUntilRef = useRef(0);
  const bestConfRef = useRef(0);
  const mismatchCountRef = useRef(0);
  const hasAutoTriggeredRef = useRef(false);
  const autoTriggerTimeoutRef = useRef(null);

  const isCheckedIn = !!(attendanceStatus && attendanceStatus.check_in);
  const isCheckedOut = !!(attendanceStatus && attendanceStatus.check_out);

  // Cập nhật đồng hồ thời gian thực
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Nạp trạng thái chấm công, hồ sơ FaceID và vị trí GPS
  useEffect(() => {
    fetchMyStatus();
    fetchMyFaceProfile();
    fetchOfficeConfig();
    getGPSLocation();
  }, []);

  // Cấu hình vị trí trụ sở văn phòng và bán kính GPS từ hệ thống (Dynamic Geofencing)
  const [officeConfig, setOfficeConfig] = useState({
    address: '190 Pasteur, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh',
    latitude: 10.784507,
    longitude: 106.690842,
    radius: 500
  });

  const fetchOfficeConfig = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE}/api/hr/settings/office-location`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data?.success && res.data?.data) {
        setOfficeConfig(res.data.data);
      }
    } catch (err) {
      console.warn("Lỗi nạp cấu hình vị trí văn phòng:", err.message);
    }
  };

  // Tính toán khoảng cách tới trụ sở văn phòng và kiểm tra bán kính geofencing
  let storedRole = null;
  try {
    const u = JSON.parse(localStorage.getItem('user') || '{}');
    storedRole = Number(u.role_id || u.role);
  } catch (e) {}

  const isOfficeStaffRole = (storedRole === 4 || storedRole === 2 || storedRole === 1);
  const officeRadius = officeConfig?.radius || 500;
  let currentDist = null;
  let isOutOfRadius = false;

  if (location && officeConfig?.latitude && officeConfig?.longitude) {
    const R = 6371e3;
    const dLat = (officeConfig.latitude - location.lat) * Math.PI / 180;
    const dLon = (officeConfig.longitude - location.lng) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(location.lat * Math.PI / 180) * Math.cos(officeConfig.latitude * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    currentDist = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
    isOutOfRadius = isOfficeStaffRole && (currentDist > officeRadius);
  }

  // Gắn stream vào video element khi cameraActive thay đổi
  useEffect(() => {
    if (cameraActive && streamRef.current && videoRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(err => console.warn("Lỗi phát video camera:", err));
      startLiveScanningLoop();
    } else {
      stopLiveScanningLoop();
    }
  }, [cameraActive]);

  // Khởi động trước mô hình AI sinh trắc học và giải phóng camera khi unmount
  useEffect(() => {
    initFaceModels().catch(err => console.warn("Lỗi nạp trước mô hình AI FaceID:", err));
    return () => {
      stopCamera();
      stopLiveScanningLoop();
      stopRegCamera();
    };
  }, []);

  // Tải trạng thái chấm công cá nhân hôm nay
  const fetchMyStatus = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE}/api/hr/attendance/my-status`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data.success && res.data.data) {
        setAttendanceStatus(res.data.data);
      }
    } catch (err) {
      console.error('Lỗi tải trạng thái chấm công cá nhân:', err);
    }
  };

  // Tải hồ sơ khuôn mặt FaceID mẫu của nhân viên (Hỗ trợ đa nguồn: auth/me, hr/face-profile, localStorage)
  const fetchMyFaceProfile = async () => {
    try {
      const token = localStorage.getItem('token');
      let userData = null;

      // 1. Thử lấy từ /api/auth/me trước (endpoint chuẩn luôn sẵn sàng)
      try {
        const meRes = await axios.get(`${API_BASE}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (meRes.data && meRes.data.success && meRes.data.data) {
          userData = meRes.data.data;
        }
      } catch (meErr) {
        // Fallback sang hr-service
      }

      // 2. Fallback sang /api/hr/attendance/face-profile
      if (!userData) {
        try {
          const hrRes = await axios.get(`${API_BASE}/api/hr/attendance/face-profile`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (hrRes.data && hrRes.data.success && hrRes.data.data) {
            userData = hrRes.data.data;
          }
        } catch (hrErr) {
          // Fallback sang localStorage
        }
      }

      // 3. Fallback sang localStorage
      if (!userData) {
        const stored = localStorage.getItem('user');
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            userData = {
              avatar: parsed.avatar,
              full_name: parsed.fullName || parsed.full_name,
              email: parsed.email
            };
          } catch (e) {}
        }
      }

      if (userData) {
        setFaceProfile(userData);
        let loadedDescriptor = null;
        // 1. Ưu tiên nạp thẳng vector 128 số từ CSDL (Chống mất khi Render redeploy)
        if (userData.face_descriptor) {
          try {
            const parsed = typeof userData.face_descriptor === 'string'
              ? JSON.parse(userData.face_descriptor)
              : userData.face_descriptor;
            if (Array.isArray(parsed) && parsed.length === 128) {
              loadedDescriptor = new Float32Array(parsed);
              setProfileDescriptor(loadedDescriptor);
            }
          } catch (dErr) {
            console.warn("Lỗi parse face_descriptor từ DB:", dErr);
          }
        }
        // Chỉ nạp từ vector sinh trắc học face_descriptor đã đăng ký (tách biệt hoàn toàn với ảnh đại diện cá nhân)
      }
    } catch (err) {
      console.warn('Lỗi tải hồ sơ FaceID:', err);
    }
  };

  // QUÉT VỊ TRÍ GPS REALTIME
  const getGPSLocation = () => {
    setGpsLoading(true);
    setGpsError('');

    // Đồng bộ lại cấu hình trụ sở văn phòng mới nhất từ server
    fetchOfficeConfig();

    if (!navigator.geolocation) {
      setGpsError('Trình duyệt không hỗ trợ Geolocation!');
      setGpsLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        const coordsData = { lat: latitude, lng: longitude, accuracy: Math.round(accuracy) };
        setLocation(coordsData);

        let detectedAddr = '';
        // Thử 1: BigDataCloud (Rất nhanh, CORS)
        try {
          const bdcRes = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=vi`);
          if (bdcRes.ok) {
            const bdcData = await bdcRes.json();
            const parts = [];
            if (bdcData.locality) parts.push(bdcData.locality);
            if (bdcData.city && bdcData.city !== bdcData.locality) parts.push(bdcData.city);
            if (bdcData.principalSubdivision) parts.push(bdcData.principalSubdivision);
            if (parts.length > 0) detectedAddr = parts.join(', ');
          }
        } catch (e) {}

        // Thử 2: OpenStreetMap Nominatim
        if (!detectedAddr) {
          try {
            const geoRes = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&accept-language=vi`);
            const geoData = await geoRes.json();
            if (geoData && geoData.display_name) {
              detectedAddr = geoData.display_name;
            }
          } catch (e) {}
        }

        setAddress(detectedAddr || `Tọa độ GPS: ${latitude.toFixed(5)}°N, ${longitude.toFixed(5)}°E (±${Math.round(accuracy)}m)`);
        setGpsLoading(false);
      },
      (error) => {
        let msg = 'Không thể lấy vị trí GPS.';
        if (error.code === error.PERMISSION_DENIED) msg = 'Vui lòng cho phép quyền truy cập Vị trí (GPS) trên trình duyệt!';
        setGpsError(msg);
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  // BẬT CAMERA WEBCAM
  const startCamera = async () => {
    setCameraError('');
    setAlertMsg({ type: '', text: '' });
    // Reset toàn bộ trạng thái xác thực cũ chống rò rỉ kết quả từ ca trước
    setFaceVerified(false);
    setFaceSnapshot(null);
    setConfidenceScore(0);
    smoothedScoreRef.current = 0;
    verifiedLockUntilRef.current = 0;
    bestConfRef.current = 0;
    mismatchCountRef.current = 0;
    consecutiveMatchesRef.current = 0;
    hasAutoTriggeredRef.current = false;
    if (autoTriggerTimeoutRef.current) {
      clearTimeout(autoTriggerTimeoutRef.current);
      autoTriggerTimeoutRef.current = null;
    }

    // Tự động làm mới vị trí GPS tức thì khi bật camera ra ca/vào ca
    getGPSLocation();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
      });
      streamRef.current = stream;
      setCameraActive(true);
      setScanStatus({
        status: 'SCANNING',
        message: '👁️ Đang quét khuôn mặt trước camera...',
        box: null,
        metrics: null
      });
    } catch (err) {
      console.error("Lỗi bật camera:", err);
      setCameraError('Không thể truy cập Camera. Vui lòng kiểm tra webcam hoặc cấp quyền camera!');
    }
  };

  // TẮT CAMERA
  const stopCamera = () => {
    stopLiveScanningLoop();
    if (autoTriggerTimeoutRef.current) {
      clearTimeout(autoTriggerTimeoutRef.current);
      autoTriggerTimeoutRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setFaceVerified(false);
    setFaceSnapshot(null);
    setConfidenceScore(0);
    smoothedScoreRef.current = 0;
    verifiedLockUntilRef.current = 0;
    bestConfRef.current = 0;
    mismatchCountRef.current = 0;
    consecutiveMatchesRef.current = 0;
    hasAutoTriggeredRef.current = false;
  };

  // VÒNG LẶP QUÉT VÀ ĐỐI SOÁT FACEID LIÊN TỤC KHI CAMERA HOẠT ĐỘNG (200ms/lần siêu mượt qua AI)
  const startLiveScanningLoop = () => {
    stopLiveScanningLoop();
    scanIntervalRef.current = setInterval(async () => {
      if (isScanningRef.current) return;
      isScanningRef.current = true;
      try {
        await runFaceVerificationStep();
      } finally {
        isScanningRef.current = false;
      }
    }, 200);
  };

  const stopLiveScanningLoop = () => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
  };

  // BƯỚC ĐỐI SOÁT SINH TRẮC HỌC TỪNG KHUNG HÌNH (FACEID SCAN STEP QUA DEEP LEARNING & LANDMARKS)
  const runFaceVerificationStep = async () => {
    if (!videoRef.current || !canvasRef.current || !cameraActive) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;

    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    if (w === 0 || h === 0) return;

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, w, h);
    ctx.restore();

    // 1. Phát hiện khuôn mặt bằng AI Deep Learning
    const detection = await detectFaceInCanvas(canvas);

    if (!detection.detected) {
      // Khi không có mặt hoặc bị che khuất -> LẬP TỨC hủy mọi trigger tự động và hủy trạng thái xác thực
      if (autoTriggerTimeoutRef.current) {
        clearTimeout(autoTriggerTimeoutRef.current);
        autoTriggerTimeoutRef.current = null;
      }
      hasAutoTriggeredRef.current = false;
      verifiedLockUntilRef.current = 0;
      setFaceVerified(false);
      setFaceSnapshot(null);
      smoothedScoreRef.current = 0;
      setScanStatus({
        status: detection.reason === 'FACE_OCCLUDED' ? 'OCCLUDED' : 'NO_FACE',
        message: detection.message || '⚠️ Không phát hiện khuôn mặt trước camera',
        box: detection.box || null,
        metrics: null
      });
      return;
    }

    // 2. Kiểm tra hồ sơ nhân viên đã có khuôn mặt mẫu (FaceID profile) chưa
    if (!profileDescriptor) {
      verifiedLockUntilRef.current = 0;
      setFaceVerified(false);
      setScanStatus({
        status: 'NO_PROFILE',
        message: '⚠️ Chưa có khuôn mặt mẫu trong hồ sơ. Vui lòng bấm [Đăng ký FaceID] bên dưới!',
        box: detection.box,
        metrics: null
      });
      return;
    }

    // 3. Trích xuất đặc trưng sinh trắc học và đối soát với ảnh gốc
    const liveDescriptor = detection.descriptor;
    const matchResult = compareFaceDescriptors(liveDescriptor, profileDescriptor);
    const rawConf = matchResult.confidence;

    // 🌟 BỘ LỌC LÀM MỊN ĐIỂM SỐ EMA
    const prevSmoothed = smoothedScoreRef.current;
    const smoothed = prevSmoothed > 0 ? (prevSmoothed * 0.65 + rawConf * 0.35) : rawConf;
    smoothedScoreRef.current = smoothed;
    const finalScore = parseFloat(smoothed.toFixed(1));

    const isMatchNow = matchResult.matched;
    const liveDataUrl = canvas.toDataURL('image/jpeg', 0.85);

    if (isMatchNow) {
      consecutiveMatchesRef.current += 1;
      // Bắt buộc giữ ổn định ít nhất 3 frame liên tiếp (khoảng 0.6s)
      if (consecutiveMatchesRef.current < 3) {
        setConfidenceScore(finalScore);
        setScanStatus({
          status: 'SCANNING',
          message: `🔍 Đang xác thực sinh trắc học chính chủ... (${finalScore}%)`,
          box: detection.box,
          confidence: finalScore
        });
        return;
      }

      mismatchCountRef.current = 0;
      verifiedLockUntilRef.current = Date.now() + 1500;
      setFaceVerified(true);
      setConfidenceScore(finalScore);

      // Lưu snapshot có độ khớp tốt nhất để gửi lên HR
      if (rawConf >= (bestConfRef.current || 0)) {
        bestConfRef.current = rawConf;
        setFaceSnapshot(liveDataUrl);
      }

      setScanStatus({
        status: 'MATCHED',
        message: `✅ KHUÔN MẶT CHÍNH CHỦ: Đã khớp ${finalScore}% (Đạt chuẩn AI - Sẵn sàng điểm danh)`,
        box: detection.box,
        metrics: matchResult.metrics,
        confidence: finalScore
      });

      // 🚀 TỰ ĐỘNG CHẤM CÔNG NGAY KHI KHỚP MẶT
      if (!isCheckedOut && !hasAutoTriggeredRef.current && !actionLoading) {
        hasAutoTriggeredRef.current = true;
        setScanStatus({
          status: 'MATCHED',
          message: `🎯 ĐÃ KHỚP ${finalScore}%: Đang tự động ghi nhận chấm công...`,
          box: detection.box,
          metrics: matchResult.metrics,
          confidence: finalScore
        });
        if (autoTriggerTimeoutRef.current) {
          clearTimeout(autoTriggerTimeoutRef.current);
        }
        autoTriggerTimeoutRef.current = setTimeout(() => {
          autoTriggerTimeoutRef.current = null;
          handleGPSCheckIn(liveDataUrl, finalScore);
        }, 500);
      }
    } else {
      // ❌ MẶT KHÔNG KHỚP -> HỦY NGAY LẬP TỨC MỌI TRIGGER TỰ ĐỘNG VÀ XÓA SNAPSHOT CŨ
      if (autoTriggerTimeoutRef.current) {
        clearTimeout(autoTriggerTimeoutRef.current);
        autoTriggerTimeoutRef.current = null;
      }
      hasAutoTriggeredRef.current = false;
      consecutiveMatchesRef.current = 0;
      mismatchCountRef.current += 1;
      verifiedLockUntilRef.current = 0;
      setFaceVerified(false);
      setFaceSnapshot(null); // XÓA NGAY ẢNH CŨ KHÔNG ĐỂ RÒ RỈ
      setConfidenceScore(finalScore);
      setScanStatus({
        status: 'MISMATCHED',
        message: `❌ KHUÔN MẶT KHÔNG KHỚP: Chỉ đạt ${finalScore}% (Yêu cầu >= 75% chính chủ)`,
        box: detection.box,
        metrics: matchResult.metrics,
        confidence: finalScore
      });
    }
  };

  // CHỤP SNAPSHOT VÀ BUỘC KIỂM TRA THỦ CÔNG
  const handleManualScan = () => {
    runFaceVerificationStep();
  };

  // THỰC HIỆN ĐIỂM DANH GPS + FACEID CHÍNH CHỦ (HỖ TRỢ CẢ TỰ ĐỘNG VÀ BẤM THỦ CÔNG)
  const handleGPSCheckIn = async (customSnapshot, customScore) => {
    setAlertMsg({ type: '', text: '' });

    // BẮT BUỘC CAMERA PHẢI ĐANG HOẠT ĐỘNG
    if (!cameraActive) {
      soundService.playWarning();
      setAlertMsg({
        type: 'error',
        text: '⚠️ Vui lòng bật Camera và nhìn thẳng để xác thực FaceID chính chủ trước khi chấm công!'
      });
      return;
    }

    const snapToUse = customSnapshot || faceSnapshot;
    const scoreToUse = customScore !== undefined ? customScore : confidenceScore;

    if (!profileDescriptor) {
      setAlertMsg({
        type: 'error',
        text: '⚠️ Bạn chưa đăng ký khuôn mặt FaceID mẫu vào hồ sơ. Vui lòng bấm [Đăng ký FaceID] trước!'
      });
      return;
    }

    if (!snapToUse) {
      setAlertMsg({
        type: 'error',
        text: '⚠️ Chưa thể chụp được ảnh khuôn mặt rõ nét. Vui lòng đứng trước ánh sáng và thử lại!'
      });
      return;
    }

    // BẮT BUỘC PHẢI CÓ faceVerified === true VÀ ĐỘ KHỚP >= 75%
    if (!faceVerified || scoreToUse < 75.0) {
      soundService.playWarning();
      setAlertMsg({
        type: 'error',
        text: `❌ KHUÔN MẶT KHÔNG TRÙNG KHỚP! Độ khớp chỉ đạt ${scoreToUse.toFixed(1)}% (yêu cầu tối thiểu 75.0%). Hệ thống chỉ ghi nhận khi đúng khuôn mặt chính chủ!`
      });
      return;
    }

    // 🔒 CHẶN CHẤM CÔNG NẾU ĐANG Ở NGOÀI BÁN KÍNH TRỤ SỞ VĂN PHÒNG
    if (isOutOfRadius) {
      soundService.playWarning();
      setAlertMsg({
        type: 'error',
        text: `❌ TỌA ĐỘ NGOÀI BÁN KÍNH: Bạn đang cách trụ sở ${currentDist}m (vượt quá bán kính cho phép ${officeRadius}m). Nhân viên văn phòng bắt buộc phải có mặt tại ${officeConfig.address || 'trụ sở'} để chấm công!`
      });
      return;
    }

    setActionLoading(true);
    try {
      const token = localStorage.getItem('token');
      const payload = {
        latitude: location ? location.lat : null,
        longitude: location ? location.lng : null,
        location_address: address || (location ? `Lat: ${location.lat}, Lng: ${location.lng}` : 'Vị trí GPS thời gian thực'),
        device_info: `Live FaceID Biometrics (${scoreToUse.toFixed(1)}%) • ${navigator.userAgent.slice(0, 40)}`,
        face_image: snapToUse,
        face_verified: true,
        match_confidence: scoreToUse,
        notes: location ? `Xác thực FaceID thành công (${scoreToUse.toFixed(1)}%) + GPS ±${location.accuracy}m` : `Xác thực FaceID thành công (${scoreToUse.toFixed(1)}%)`
      };

      const res = await axios.post(`${API_BASE}/api/hr/attendance/gps-checkin`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.data.success) {
        soundService.playSuccessChime();
        setAlertMsg({ type: 'success', text: `🎉 ${res.data.message}` });
        setScanStatus({
          status: 'MATCHED',
          message: `🎉 ĐÃ GHI NHẬN ĐIỂM DANH THÀNH CÔNG! (${scoreToUse.toFixed(1)}%)`,
          box: null,
          metrics: null,
          confidence: scoreToUse
        });
        // NGAY LẬP TỨC XÓA TRẠNG THÁI XÁC THỰC VÀ SNAPSHOT CŨ ĐỂ TRÁNH TÁI SỬ DỤNG
        setFaceVerified(false);
        setFaceSnapshot(null);
        setConfidenceScore(0);
        await fetchMyStatus();
        if (onCheckInSuccess) onCheckInSuccess();
        setTimeout(() => {
          stopCamera();
        }, 1200);
      } else {
        setAlertMsg({ type: 'error', text: res.data.message || 'Điểm danh thất bại!' });
      }
    } catch (err) {
      console.error('Lỗi khi gửi điểm danh GPS & FaceID:', err);
      const errMsg = err.response?.data?.message || 'Có lỗi xảy ra khi chấm công!';
      setAlertMsg({ type: 'error', text: errMsg });
    } finally {
      setActionLoading(false);
    }
  };

  // ==========================================
  // XỬ LÝ ĐĂNG KÝ KHUÔN MẶT MẪU FACEID VÀO HỒ SƠ (CHUẨN APPLE FACE ID 3D)
  // ==========================================
  const startRegScanLoop = () => {
    stopRegScanLoop();
    ekycStepRef.current = 1;
    ekycPassedStepsRef.current = { front: false, turnLeft: false, turnRight: false, tiltUp: false, tiltDown: false };
    setEkycStep(1);
    setEkycMsg('1/5: Vui lòng nhìn thẳng vào giữa khung tròn');
    setEkycPassedSteps({ front: false, turnLeft: false, turnRight: false, tiltUp: false, tiltDown: false });
    consecutiveFrontCountRef.current = 0;
    consecutiveLeftCountRef.current = 0;
    consecutiveRightCountRef.current = 0;
    consecutiveUpCountRef.current = 0;
    consecutiveDownCountRef.current = 0;
    frontSnapshotRef.current = null;
    frontDescriptorRef.current = null;
    frontPitchRef.current = null;
    frontNosePosRef.current = null;

    regScanIntervalRef.current = setInterval(async () => {
      if (isRegScanningRef.current || !regVideoRef.current) return;
      isRegScanningRef.current = true;
      try {
        await runRegEkycStep();
      } catch (e) {
        console.warn("Lỗi Face ID frame:", e);
      } finally {
        isRegScanningRef.current = false;
      }
    }, 180);
  };

  const stopRegScanLoop = () => {
    if (regScanIntervalRef.current) {
      clearInterval(regScanIntervalRef.current);
      regScanIntervalRef.current = null;
    }
  };

  const runRegEkycStep = async () => {
    if (!regVideoRef.current) return;
    const video = regVideoRef.current;
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    if (w === 0 || h === 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, w, h);
    ctx.restore();

    const detection = await detectFaceInCanvas(canvas);
    if (!detection.detected) {
      setEkycMsg(detection.message || '⚠️ Vui lòng giữ khuôn mặt rõ trong khung tròn');
      return;
    }

    const pose = analyzeFacePoseAndLiveness(detection.landmarks, detection.box);
    if (!pose.valid) return;

    // BƯỚC 1: NHÌN THẲNG VÀO CAMERA (LẤY ẢNH GỐC NÉT NHẤT)
    if (ekycStepRef.current === 1) {
      if (pose.isFront) {
        consecutiveFrontCountRef.current += 1;
        setEkycMsg('Đang cố định góc thẳng... Giữ yên khuôn mặt');
        if (consecutiveFrontCountRef.current >= 3) {
          frontSnapshotRef.current = canvas.toDataURL('image/jpeg', 0.92);
          frontDescriptorRef.current = detection.descriptor;
          frontPitchRef.current = pose.pitchRatio;
          frontNosePosRef.current = pose.noseVerticalPos;
          try { soundService.playSuccess(); } catch (s) {}
          ekycPassedStepsRef.current.front = true;
          setEkycPassedSteps(prev => ({ ...prev, front: true }));
          ekycStepRef.current = 2;
          setEkycStep(2);
          setEkycMsg('2/5: Từ từ quay nhẹ mặt sang TRÁI');
        }
      } else {
        consecutiveFrontCountRef.current = 0;
        setEkycMsg('1/5: Vui lòng nhìn thẳng vào giữa khung tròn');
      }
      return;
    }

    // BƯỚC 2 -> 5: QUÉT 4 GÓC XOAY ĐẦU (TRÁI, PHẢI, NGƯỚC LÊN, CÚI XUỐNG)
    if (ekycStepRef.current >= 2 && ekycStepRef.current < 6) {
      const isUpNow = pose.isTiltedUp ||
        (frontNosePosRef.current != null && pose.noseVerticalPos <= frontNosePosRef.current - 0.055) ||
        (frontPitchRef.current != null && pose.pitchRatio >= frontPitchRef.current + 0.25);
      const isDownNow = pose.isTiltedDown ||
        (frontNosePosRef.current != null && pose.noseVerticalPos >= frontNosePosRef.current + 0.055) ||
        (frontPitchRef.current != null && pose.pitchRatio <= frontPitchRef.current - 0.22);

      if (!ekycPassedStepsRef.current.turnLeft && pose.isTurnLeft) {
        consecutiveLeftCountRef.current += 1;
        setEkycMsg('Rất tốt! Đang ghi nhận góc mặt bên trái...');
        if (consecutiveLeftCountRef.current >= 2) {
          try { soundService.playSuccess(); } catch (s) {}
          ekycPassedStepsRef.current.turnLeft = true;
          setEkycPassedSteps(prev => ({ ...prev, turnLeft: true }));
          consecutiveLeftCountRef.current = 0;
        }
      } else if (!ekycPassedStepsRef.current.turnRight && pose.isTurnRight) {
        consecutiveRightCountRef.current += 1;
        setEkycMsg('Rất tốt! Đang ghi nhận góc mặt bên phải...');
        if (consecutiveRightCountRef.current >= 2) {
          try { soundService.playSuccess(); } catch (s) {}
          ekycPassedStepsRef.current.turnRight = true;
          setEkycPassedSteps(prev => ({ ...prev, turnRight: true }));
          consecutiveRightCountRef.current = 0;
        }
      } else if (!ekycPassedStepsRef.current.tiltUp && isUpNow) {
        consecutiveUpCountRef.current += 1;
        setEkycMsg('Rất tốt! Đang ghi nhận góc ngước lên...');
        if (consecutiveUpCountRef.current >= 2) {
          try { soundService.playSuccess(); } catch (s) {}
          ekycPassedStepsRef.current.tiltUp = true;
          setEkycPassedSteps(prev => ({ ...prev, tiltUp: true }));
          consecutiveUpCountRef.current = 0;
        }
      } else if (!ekycPassedStepsRef.current.tiltDown && isDownNow) {
        consecutiveDownCountRef.current += 1;
        setEkycMsg('Rất tốt! Đang ghi nhận góc cúi xuống...');
        if (consecutiveDownCountRef.current >= 2) {
          try { soundService.playSuccess(); } catch (s) {}
          ekycPassedStepsRef.current.tiltDown = true;
          setEkycPassedSteps(prev => ({ ...prev, tiltDown: true }));
          consecutiveDownCountRef.current = 0;
        }
      } else {
        if (!ekycPassedStepsRef.current.turnLeft) {
          ekycStepRef.current = 2;
          setEkycStep(2);
          setEkycMsg('2/5: Từ từ quay nhẹ mặt sang TRÁI');
        } else if (!ekycPassedStepsRef.current.turnRight) {
          ekycStepRef.current = 3;
          setEkycStep(3);
          setEkycMsg('3/5: Từ từ quay nhẹ mặt sang PHẢI');
        } else if (!ekycPassedStepsRef.current.tiltUp) {
          ekycStepRef.current = 4;
          setEkycStep(4);
          setEkycMsg('4/5: Từ từ ngước nhẹ mặt LÊN TRÊN');
        } else if (!ekycPassedStepsRef.current.tiltDown) {
          ekycStepRef.current = 5;
          setEkycStep(5);
          setEkycMsg('5/5: Từ từ cúi nhẹ mặt XUỐNG DƯỚI');
        }
      }

      const p = ekycPassedStepsRef.current;
      if (p.turnLeft && p.turnRight && p.tiltUp && p.tiltDown) {
        ekycStepRef.current = 6;
        setEkycStep(6);
        setEkycMsg('Hoàn tất quét 5 góc khuôn mặt! Đang lưu hồ sơ...');
        stopRegScanLoop();
        const finalPhoto = frontSnapshotRef.current || canvas.toDataURL('image/jpeg', 0.92);
        await handleSaveFaceData(finalPhoto, detection.box);
      }
    }
  };

  const startRegCamera = async () => {
    setRegError('');
    setRegSuccess('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
      });
      regStreamRef.current = stream;
      if (regVideoRef.current) {
        regVideoRef.current.srcObject = stream;
        regVideoRef.current.play().catch(e => console.warn(e));
      }
      setTimeout(() => startRegScanLoop(), 400);
    } catch (err) {
      console.error("Lỗi bật camera đăng ký:", err);
      setRegError('Không thể mở camera. Vui lòng cấp quyền camera trên trình duyệt để đăng ký FaceID!');
    }
  };

  const stopRegCamera = () => {
    stopRegScanLoop();
    if (regStreamRef.current) {
      regStreamRef.current.getTracks().forEach(t => t.stop());
      regStreamRef.current = null;
    }
  };

  // Lưu ảnh khuôn mặt FaceID vào CSDL (hỗ trợ cả auth-service và hr-service)
  const handleSaveFaceData = async (photoData, detectedBox) => {
    setRegLoading(true);
    setRegError('');
    setRegSuccess('');

    try {
      const token = localStorage.getItem('token');
      let saveSuccess = false;

      // Chuẩn bị vector 128 số float để lưu vĩnh viễn trên CSDL (KHÔNG ghi đè ảnh đại diện cá nhân)
      let descriptorToSave = frontDescriptorRef.current;
      if (!descriptorToSave) {
        descriptorToSave = await loadFaceDescriptorFromImage(photoData);
      }
      const descJson = descriptorToSave ? JSON.stringify(Array.from(descriptorToSave)) : null;
      if (!descJson) {
        throw new Error('Không thể trích xuất dữ liệu sinh trắc học khuôn mặt. Vui lòng thử lại nơi đủ ánh sáng!');
      }

      // 1. Thử gọi PUT /api/auth/profile để chỉ lưu face_descriptor (không gửi avatar)
      try {
        const authRes = await axios.put(`${API_BASE}/api/auth/profile`, {
          face_descriptor: descJson
        }, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (authRes.data && (authRes.data.success || authRes.status === 200)) {
          saveSuccess = true;
        }
      } catch (authErr) {
        console.warn("Lưu qua auth-service thất bại, thử lưu qua hr-service:", authErr.message);
      }

      // 2. Nếu auth-service chưa phản hồi, fallback sang /api/hr/attendance/face-profile
      if (!saveSuccess) {
        try {
          const hrRes = await axios.post(`${API_BASE}/api/hr/attendance/face-profile`, {
            face_image: photoData,
            face_descriptor: descJson
          }, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (hrRes.data && hrRes.data.success) {
            saveSuccess = true;
          }
        } catch (hrErr) {
          console.error("Lưu qua hr-service thất bại:", hrErr);
          const msg = hrErr.response?.data?.message || hrErr.message || 'Lỗi kết nối máy chủ khi lưu dữ liệu FaceID!';
          throw new Error(msg);
        }
      }

      if (saveSuccess) {
        // Cập nhật ngay đặc trưng sinh trắc học vào state (giữ nguyên avatar cá nhân)
        setFaceProfile(prev => ({
          ...(prev || {}),
          face_descriptor: descJson,
          has_face_profile: true
        }));

        if (descriptorToSave) {
          setProfileDescriptor(descriptorToSave);
        }

        // Chỉ cập nhật face_descriptor trong localStorage, KHÔNG ghi đè avatar cá nhân
        try {
          const stored = JSON.parse(localStorage.getItem('user') || '{}');
          localStorage.setItem('user', JSON.stringify({ ...stored, face_descriptor: descJson }));
        } catch (e) {}

        setRegSuccess('🎉 Đăng ký khuôn mặt mẫu FaceID (Lưu CSDL vĩnh viễn) thành công!');
        stopRegCamera();
        setTimeout(() => {
          setShowRegisterModal(false);
          setRegSuccess('');
        }, 1500);
      }
    } catch (err) {
      console.error('Lỗi đăng ký khuôn mặt:', err);
      const errMsg = err.response?.data?.message || err.message || 'Có lỗi khi lưu khuôn mặt FaceID!';
      setRegError(errMsg);
    } finally {
      setRegLoading(false);
    }
  };

  // Xử lý chụp thủ công từ Camera nếu người dùng muốn chụp trực tiếp
  const captureAndSaveFaceProfile = async () => {
    if (!regVideoRef.current) return;
    setRegError('');
    setRegSuccess('');

    try {
      const video = regVideoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.restore();

      // Kiểm tra có khuôn mặt người đạt chuẩn AI (đủ ngũ quan, không che mặt)
      const detection = await detectFaceInCanvas(canvas);
      if (!detection.detected) {
        setRegError('⚠️ ' + (detection.message || 'Không phát hiện khuôn mặt đạt chuẩn để lưu hồ sơ! Vui lòng nhìn thẳng vào camera.'));
        return;
      }

      stopRegScanLoop();
      frontDescriptorRef.current = detection.descriptor;
      const photoData = canvas.toDataURL('image/jpeg', 0.92);
      await handleSaveFaceData(photoData, detection.box);
    } catch (err) {
      setRegError(err.message || 'Lỗi chụp ảnh khuôn mặt');
    }
  };

  // Xử lý chọn ảnh từ máy tính để đăng ký FaceID
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRegError('');
    setRegSuccess('');

    if (!file.type.startsWith('image/')) {
      setRegError('⚠️ Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG)!');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setRegError('⚠️ Dung lượng ảnh không được vượt quá 5MB!');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const imgDataUrl = event.target.result;
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const detection = detectFaceInCanvas(canvas);
        if (!detection.detected) {
          setRegError('⚠️ Ảnh tải lên không phát hiện được khuôn mặt người rõ ràng. Vui lòng chọn ảnh chân dung nhìn thẳng!');
          return;
        }

        const photoData = canvas.toDataURL('image/jpeg', 0.85);
        await handleSaveFaceData(photoData, detection.box);
      };
      img.src = imgDataUrl;
    };
    reader.readAsDataURL(file);
  };

  // ==========================================
  // COMPACT BUTTON CHO HEADER NAVBAR
  // ==========================================
  if (compact) {
    return (
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
        <button
          type="button"
          className="gps-checkin-compact-btn"
          onClick={() => setShowModal(true)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 16px',
            borderRadius: '24px',
            whiteSpace: 'nowrap',
            background: isCheckedOut 
              ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
              : isCheckedIn 
                ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' 
                : 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
            color: '#ffffff',
            border: 'none',
            fontWeight: '700',
            fontSize: '13px',
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            transition: 'all 0.2s ease'
          }}
          title="Chấm công FaceID & GPS"
        >
          <span className="gps-btn-eye-icon">👁️‍🗨️</span>
          <span className="gps-btn-label-desktop">
            {isCheckedOut 
              ? '✅ Đã Check-out' 
              : isCheckedIn 
                ? '🏁 Check-out FaceID' 
                : '🚀 Chấm Công FaceID'}
          </span>
          <span className="gps-btn-label-mobile">
            {isCheckedOut 
              ? '✅ Xong' 
              : isCheckedIn 
                ? '🏁 Ra ca' 
                : '📷 FaceID'}
          </span>
        </button>

        {showModal && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999 }}>
            <div style={{ backgroundColor: '#ffffff', borderRadius: '20px', padding: '24px', width: '540px', maxWidth: '94%', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', position: 'relative', maxHeight: '90vh', overflowY: 'auto' }}>
              <button 
                onClick={() => { stopCamera(); setShowModal(false); }}
                style={{ position: 'absolute', top: '16px', right: '16px', background: '#f1f5f9', border: 'none', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', fontWeight: 'bold', color: '#64748b' }}
              >
                ✕
              </button>
              
              <GPSCheckInWidget 
                compact={false} 
                onCheckInSuccess={() => {
                  fetchMyStatus();
                  if (onCheckInSuccess) onCheckInSuccess();
                }} 
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // FULL CARD WIDGET TẠI TRANG CHẤM CÔNG CÁ NHÂN
  // ==========================================
  return (
    <div style={{
      background: '#ffffff',
      borderRadius: '16px',
      border: '1px solid #e2e8f0',
      padding: '24px',
      boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
      fontFamily: "'Inter', sans-serif"
    }}>
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {/* HEADER CARD */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', borderBottom: '1px solid #f1f5f9', paddingBottom: '14px', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '11px', fontWeight: '800', color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.6px', whiteSpace: 'nowrap' }}>
            🛡️ XÁC THỰC FACE ID & GPS REALTIME
          </div>
          <h3 style={{ margin: '4px 0 0 0', fontSize: '17px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}>
            <span>📸</span> Chấm Công Quét Mặt FaceID
          </h3>
        </div>

        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: '17px', fontWeight: '800', color: '#0f172a', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
            {currentTime.toLocaleTimeString('vi-VN')}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '600', whiteSpace: 'nowrap' }}>
            {currentTime.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
          </div>
        </div>
      </div>

      {/* THÔNG BÁO ALERT */}
      {alertMsg.text && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '12px',
          marginBottom: '16px',
          fontSize: '13px',
          fontWeight: '700',
          backgroundColor: alertMsg.type === 'success' ? '#f0fdf4' : '#fef2f2',
          color: alertMsg.type === 'success' ? '#15803d' : '#b91c1c',
          border: `1px solid ${alertMsg.type === 'success' ? '#bbf7d0' : '#fecaca'}`,
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <span>{alertMsg.type === 'success' ? '✅' : '⚠️'}</span>
          <span>{alertMsg.text}</span>
        </div>
      )}

      {/* BANNER TRẠNG THÁI HỒ SƠ FACE ID MẪU CỦA NHÂN VIÊN */}
      <div style={{
        background: profileDescriptor ? '#f0fdf4' : '#fffbeb',
        border: `1px solid ${profileDescriptor ? '#bbf7d0' : '#fef3c7'}`,
        borderRadius: '12px',
        padding: '10px 14px',
        marginBottom: '16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        fontSize: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          {faceProfile?.avatar ? (
            <img 
              src={getImageUrl(faceProfile.avatar)} 
              alt=""
              onError={(e) => {
                e.currentTarget.style.display = 'none';
                if (e.currentTarget.nextSibling) {
                  e.currentTarget.nextSibling.style.display = 'flex';
                }
              }}
              style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #10b981', flexShrink: 0 }} 
            />
          ) : null}
          <div style={{
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            background: profileDescriptor ? '#10b981' : '#f59e0b',
            color: '#fff',
            display: faceProfile?.avatar ? 'none' : 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 'bold',
            flexShrink: 0
          }}>
            {profileDescriptor ? '✓' : '!'}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: '700', color: profileDescriptor ? '#166534' : '#92400e' }}>
              {profileDescriptor ? '✅ Đã kích hoạt hồ sơ FaceID' : '⚠️ Chưa đăng ký khuôn mặt mẫu'}
            </div>
            <div style={{ color: '#64748b', fontSize: '11px', lineHeight: '1.35' }}>
              {profileDescriptor ? 'Hệ thống sẽ đối soát khuôn mặt camera trực tiếp với ảnh gốc' : 'Cần chụp khuôn mặt chính chủ để hệ thống đối soát'}
            </div>
          </div>
        </div>

        <button
          onClick={() => {
            setShowRegisterModal(true);
            setTimeout(() => startRegCamera(), 200);
          }}
          style={{
            background: profileDescriptor ? '#ffffff' : 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
            color: profileDescriptor ? '#0f766e' : '#ffffff',
            border: profileDescriptor ? '1px solid #cbd5e1' : 'none',
            borderRadius: '8px',
            padding: '7px 12px',
            fontWeight: '700',
            fontSize: '11.5px',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}
        >
          {profileDescriptor ? '🔄 Đổi ảnh mẫu' : '📸 Đăng ký FaceID'}
        </button>
      </div>

      {/* KHUNG CAMERA QUÉT FACEID REALTIME (LIVE FACE SCANNER BOX) */}
      <div style={{
        background: '#090d16',
        borderRadius: '18px',
        padding: '16px',
        marginBottom: '18px',
        textAlign: 'center',
        position: 'relative',
        boxShadow: '0 10px 25px rgba(0,0,0,0.35)',
        overflow: 'hidden'
      }}>
        <div style={{ color: '#38bdf8', fontSize: '12px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '12px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
          <span>👁️‍🗨️</span> MÁY QUÉT SINH TRẮC HỌC KHUÔN MẶT
        </div>

        {cameraActive ? (
          <div style={{
            position: 'relative',
            width: '240px',
            height: '240px',
            margin: '0 auto',
            borderRadius: '50%',
            overflow: 'hidden',
            border: faceVerified 
              ? '4px solid #10b981' 
              : scanStatus.status === 'OCCLUDED'
                ? '4px solid #f59e0b'
                : scanStatus.status === 'MISMATCHED' 
                  ? '4px solid #ef4444' 
                  : '4px solid #38bdf8',
            boxShadow: faceVerified 
              ? '0 0 30px rgba(16, 185, 129, 0.6)' 
              : scanStatus.status === 'OCCLUDED'
                ? '0 0 30px rgba(245, 158, 11, 0.6)'
                : scanStatus.status === 'MISMATCHED' 
                  ? '0 0 30px rgba(239, 68, 68, 0.6)' 
                  : '0 0 25px rgba(56, 189, 248, 0.4)',
            transition: 'border 0.3s ease, box-shadow 0.3s ease'
          }}>
            <video 
              ref={videoRef} 
              autoPlay 
              playsInline 
              muted 
              style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} 
            />

            {/* VÙNG KHUNG ELIP VÀ TIA LASER QUÉT SINH TRẮC HỌC */}
            <div style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: '160px',
              height: '180px',
              border: faceVerified 
                ? '2px solid #10b981' 
                : scanStatus.status === 'OCCLUDED'
                  ? '2px dashed #f59e0b'
                  : scanStatus.status === 'MISMATCHED' 
                    ? '2px dashed #ef4444' 
                    : '2px dashed #38bdf8',
              borderRadius: '50%',
              pointerEvents: 'none'
            }} />

            {/* TIA LASER QUÉT */}
            <div style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '3px',
              background: faceVerified 
                ? 'linear-gradient(90deg, transparent, #10b981, transparent)' 
                : scanStatus.status === 'OCCLUDED'
                  ? 'linear-gradient(90deg, transparent, #f59e0b, transparent)'
                  : 'linear-gradient(90deg, transparent, #38bdf8, transparent)',
              boxShadow: scanStatus.status === 'OCCLUDED' ? '0 0 10px #f59e0b' : '0 0 10px #38bdf8',
              animation: 'scanLine 2s linear infinite'
            }} />

            {/* BADGE TRẠNG THÁI TRÊN VIDEO */}
            <div style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              background: faceVerified 
                ? 'rgba(16, 185, 129, 0.95)' 
                : scanStatus.status === 'OCCLUDED'
                  ? 'rgba(245, 158, 11, 0.95)'
                  : scanStatus.status === 'MISMATCHED' 
                    ? 'rgba(239, 68, 68, 0.95)' 
                    : 'rgba(15, 23, 42, 0.85)',
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: '800',
              padding: '6px 4px',
              letterSpacing: '0.3px'
            }}>
              {faceVerified 
                ? `🎯 ĐÃ KHỚP: ${confidenceScore.toFixed(1)}%` 
                : scanStatus.status === 'OCCLUDED'
                  ? '⚠️ MẶT ĐANG BỊ CHE'
                  : scanStatus.status === 'MISMATCHED' 
                    ? `❌ KHÔNG KHỚP: ${confidenceScore.toFixed(1)}%` 
                    : scanStatus.status === 'NO_PROFILE'
                      ? '⚠️ CHƯA ĐĂNG KÝ FACEID'
                      : '🔍 ĐANG QUÉT MẶT...'}
            </div>
          </div>
        ) : (
          <div style={{ padding: '24px 10px', color: '#94a3b8' }}>
            <div style={{ fontSize: '44px', marginBottom: '10px' }}>👁️‍🗨️</div>
            <div style={{ fontSize: '13px', color: '#cbd5e1', fontWeight: '600' }}>Bật camera để nhận diện sinh trắc học FaceID</div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>Hệ thống chỉ ghi nhận khi nhận diện đúng khuôn mặt chính chủ</div>
          </div>
        )}

        {/* THÔNG ĐIỆP HƯỚNG DẪN KẾT QUẢ QUÉT */}
        <div style={{
          marginTop: '12px',
          padding: '8px 12px',
          borderRadius: '8px',
          fontSize: '12px',
          fontWeight: '700',
          background: faceVerified 
            ? 'rgba(16, 185, 129, 0.15)' 
            : scanStatus.status === 'OCCLUDED'
              ? 'rgba(245, 158, 11, 0.15)'
              : scanStatus.status === 'MISMATCHED' 
                ? 'rgba(239, 68, 68, 0.15)' 
                : 'rgba(255, 255, 255, 0.05)',
          color: faceVerified 
            ? '#34d399' 
            : scanStatus.status === 'OCCLUDED'
              ? '#fbbf24'
              : scanStatus.status === 'MISMATCHED' 
                ? '#f87171' 
                : '#94a3b8'
        }}>
          {scanStatus.message}
        </div>

        {/* NÚT ĐIỀU KHIỂN CAMERA */}
        <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {!cameraActive ? (
            <button
              onClick={startCamera}
              style={{
                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                color: '#fff',
                border: 'none',
                padding: '10px 20px',
                borderRadius: '24px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)'
              }}
            >
              <span>📷</span>
              <span>Bật Camera Quét FaceID</span>
            </button>
          ) : (
            <>
              <button
                onClick={handleManualScan}
                style={{
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#fff',
                  border: 'none',
                  padding: '9px 16px',
                  borderRadius: '24px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <span>🎯</span>
                <span>Quét & Đối Soát Ngay</span>
              </button>
              <button
                onClick={stopCamera}
                style={{
                  background: '#334155',
                  color: '#fff',
                  border: 'none',
                  padding: '9px 16px',
                  borderRadius: '24px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                ⏹️ Tắt Camera
              </button>
            </>
          )}
        </div>

        {/* 🚀 NÚT BẤM ĐIỂM DANH TRỰC TIẾP NGAY DƯỚI CAMERA KHI ĐÃ KHỚP MẶT */}
        {cameraActive && faceVerified && (
          <div style={{ marginTop: '14px' }}>
            {isOutOfRadius ? (
              <button
                type="button"
                onClick={() => {
                  soundService.playWarning();
                  setAlertMsg({
                    type: 'error',
                    text: `❌ TỌA ĐỘ NGOÀI BÁN KÍNH: Bạn đang cách trụ sở ${currentDist}m (vượt quá bán kính cho phép ${officeRadius}m). Nhân viên văn phòng bắt buộc phải có mặt tại ${officeConfig.address || 'văn phòng'} để chấm công!`
                  });
                }}
                style={{
                  width: '100%',
                  maxWidth: '380px',
                  padding: '12px 18px',
                  borderRadius: '24px',
                  border: '1px solid #ef4444',
                  background: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
                  color: '#ffffff',
                  fontWeight: '800',
                  fontSize: '13px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: '0 0 16px rgba(239, 68, 68, 0.45)'
                }}
              >
                <span>🚫</span>
                <span>Ngoài Bán Kính: Cách Trụ Sở {currentDist}m (&gt; {officeRadius}m)</span>
              </button>
            ) : (
              <button
                onClick={() => handleGPSCheckIn()}
                disabled={actionLoading || isCheckedOut}
                style={{
                  width: '100%',
                  maxWidth: '340px',
                  padding: '12px 20px',
                  borderRadius: '24px',
                  border: 'none',
                  background: isCheckedOut
                    ? '#94a3b8'
                    : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#ffffff',
                  fontWeight: '800',
                  fontSize: '14px',
                  cursor: isCheckedOut ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: '0 0 20px rgba(16, 185, 129, 0.55)',
                  animation: 'pulse 2s infinite'
                }}
              >
                <span>{actionLoading ? '⏳' : isCheckedIn ? '🏁' : '🚀'}</span>
                <span>
                  {actionLoading 
                    ? 'Đang ghi nhận công...' 
                    : isCheckedOut 
                      ? 'Đã hoàn thành ca làm' 
                      : isCheckedIn 
                        ? `Bấm Ra Ca / Check-out (${confidenceScore.toFixed(1)}%)` 
                        : `Bấm Chấm Công Ngay (${confidenceScore.toFixed(1)}%)`}
                </span>
              </button>
            )}
          </div>
        )}

        {cameraError && (
          <div style={{ color: '#f87171', fontSize: '11px', fontWeight: '600', marginTop: '10px' }}>
            ⚠️ {cameraError}
          </div>
        )}
      </div>

      {/* THÔNG TIN VỊ TRÍ GPS REALTIME */}
      <div style={{
        background: '#f1f5f9',
        borderRadius: '14px',
        padding: '14px 16px',
        marginBottom: '18px',
        border: '1px solid #e2e8f0'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <span style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>📡</span> Tọa Độ Vị Trí GPS:
          </span>
          <button
            onClick={getGPSLocation}
            disabled={gpsLoading}
            style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: '11px', fontWeight: '700', cursor: 'pointer', textDecoration: 'underline' }}
          >
            {gpsLoading ? '🔄 Đang quét...' : '🔄 Làm mới GPS'}
          </button>
        </div>

        {gpsError ? (
          <div style={{ color: '#dc2626', fontSize: '11px', fontWeight: '600', background: '#fef2f2', padding: '8px', borderRadius: '6px' }}>
            ⚠️ {gpsError}
          </div>
        ) : location ? (
          <div>
            <div style={{ fontSize: '12px', color: '#0f172a', fontWeight: '700', marginBottom: '4px', lineHeight: '1.4' }}>
              📍 Vị trí bạn đang đứng: <span style={{ fontWeight: '500', color: '#1e293b' }}>{address || 'Đang cập nhật địa chỉ...'}</span>
            </div>
            <div style={{ display: 'flex', gap: '14px', fontSize: '11px', color: '#475569', fontWeight: '600', flexWrap: 'wrap' }}>
              <span>📐 Vĩ độ: <strong>{location.lat.toFixed(5)}°</strong></span>
              <span>📐 Kinh độ: <strong>{location.lng.toFixed(5)}°</strong></span>
              <span>🎯 Sai số: <strong>±{location.accuracy}m</strong></span>
            </div>

            {/* HUY HIỆU KIỂM TRA BÁN KÍNH TRỤ SỞ VĂN PHÒNG DYNAMIC GEOFENCING */}
            {(() => {
              const R = 6371e3;
              const officeLat = officeConfig.latitude || 10.784507;
              const officeLng = officeConfig.longitude || 106.690842;
              const officeRadius = officeConfig.radius || 500;
              const dLat = (officeLat - location.lat) * Math.PI / 180;
              const dLon = (officeLng - location.lng) * Math.PI / 180;
              const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(location.lat * Math.PI / 180) * Math.cos(officeLat * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
              const dist = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
              
              let storedRole = null;
              try {
                const u = JSON.parse(localStorage.getItem('user') || '{}');
                storedRole = Number(u.role_id || u.role);
              } catch (e) {}

              const isOffice = (storedRole === 4 || storedRole === 2);
              const isField = (storedRole === 5 || storedRole === 8);

              return (
                <div style={{ marginTop: '8px', fontSize: '11px' }}>
                  {isOffice ? (
                    dist <= officeRadius ? (
                      <span style={{ color: '#15803d', fontWeight: '700', background: '#dcfce7', padding: '4px 10px', borderRadius: '6px', border: '1px solid #bbf7d0', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        🏢 Trụ sở ({officeConfig.address ? (officeConfig.address.length > 30 ? officeConfig.address.slice(0, 30) + '...' : officeConfig.address) : 'Văn phòng'}): Cách {dist}m (Hợp lệ: Trong bán kính {officeRadius}m)
                      </span>
                    ) : (
                      <span style={{ color: '#dc2626', fontWeight: '700', background: '#fef2f2', padding: '4px 10px', borderRadius: '6px', border: '1px solid #fecaca', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        ⚠️ Ngoài bán kính: Cách trụ sở ({officeConfig.address ? (officeConfig.address.length > 30 ? officeConfig.address.slice(0, 30) + '...' : officeConfig.address) : 'Văn phòng'}) {dist}m (&gt; {officeRadius}m)
                      </span>
                    )
                  ) : isField ? (
                    <span style={{ color: '#0369a1', fontWeight: '700', background: '#e0f2fe', padding: '4px 10px', borderRadius: '6px', border: '1px solid #bae6fd', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      🚌 Hiện trường lưu động: Cách trụ sở ({officeConfig.address ? (officeConfig.address.length > 25 ? officeConfig.address.slice(0, 25) + '...' : officeConfig.address) : 'Trụ sở chính'}) {dist >= 1000 ? `${(dist/1000).toFixed(1)}km` : `${dist}m`}
                    </span>
                  ) : null}
                </div>
              );
            })()}
          </div>
        ) : (
          <div style={{ color: '#64748b', fontSize: '12px' }}>⏳ Đang bật định vị GPS...</div>
        )}
      </div>

      {/* TRẠNG THÁI CA LÀM VIỆC HÔM NAY - TÁCH BIỆT 2 VỊ TRÍ SÁNG & CHIỀU */}
      <div style={{
        background: '#ffffff',
        borderRadius: '14px',
        padding: '14px',
        marginBottom: '18px',
        border: '1px solid #e2e8f0',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '10px'
      }}>
        <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '8px' }}>
          <div style={{ fontSize: '10px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>Giờ Vào Ca (Check-in)</div>
          <div style={{ fontSize: '15px', fontWeight: '800', color: attendanceStatus?.check_in ? '#059669' : '#94a3b8', marginTop: '2px' }}>
            {attendanceStatus?.check_in || 'Chưa ghi nhận'}
          </div>
          {attendanceStatus?.location_address && (
            <div style={{ fontSize: '10.5px', color: '#475569', marginTop: '4px', lineHeight: '1.3' }}>
              📍 {attendanceStatus.location_address.slice(0, 50)}...
            </div>
          )}
          {attendanceStatus?.face_image_url && (
            <a 
              href={getImageUrl(attendanceStatus.face_image_url)} 
              target="_blank" 
              rel="noreferrer"
              style={{ fontSize: '10.5px', color: '#059669', fontWeight: '700', textDecoration: 'underline', marginTop: '4px', display: 'inline-block' }}
            >
              👁️ Xem ảnh vào ca ↗
            </a>
          )}
        </div>

        <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '8px' }}>
          <div style={{ fontSize: '10px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>Giờ Ra Ca (Check-out)</div>
          <div style={{ fontSize: '15px', fontWeight: '800', color: attendanceStatus?.check_out ? '#0284c7' : '#94a3b8', marginTop: '2px' }}>
            {attendanceStatus?.check_out || 'Chưa ghi nhận'}
          </div>
          {(attendanceStatus?.checkout_location_address || (attendanceStatus?.check_out && attendanceStatus?.location_address)) && (
            <div style={{ fontSize: '10.5px', color: '#475569', marginTop: '4px', lineHeight: '1.3' }}>
              🏁 {(attendanceStatus.checkout_location_address || attendanceStatus.location_address).slice(0, 50)}...
            </div>
          )}
          {attendanceStatus?.checkout_face_image_url && (
            <a 
              href={getImageUrl(attendanceStatus.checkout_face_image_url)} 
              target="_blank" 
              rel="noreferrer"
              style={{ fontSize: '10.5px', color: '#0284c7', fontWeight: '700', textDecoration: 'underline', marginTop: '4px', display: 'inline-block' }}
            >
              👁️ Xem ảnh ra ca ↗
            </a>
          )}
        </div>
      </div>

      {/* NÚT THỰC HIỆN CHẤM CÔNG GPS & FACEID */}
      <button
        onClick={() => {
          if (!cameraActive) {
            startCamera();
            setAlertMsg({
              type: 'info',
              text: '📸 Đang bật camera... Vui lòng nhìn thẳng vào camera để quét FaceID chính chủ!'
            });
            return;
          }
          if (!faceVerified || confidenceScore < 75.0) {
            soundService.playWarning();
            setAlertMsg({
              type: 'error',
              text: `❌ KHUÔN MẶT CHƯA KHỚP! Độ khớp chỉ đạt ${confidenceScore.toFixed(1)}% (yêu cầu tối thiểu 75.0%). Vui lòng nhìn thẳng vào khung tròn!`
            });
            return;
          }
          handleGPSCheckIn();
        }}
        disabled={actionLoading || gpsLoading || isCheckedOut}
        style={{
          width: '100%',
          padding: '14px 20px',
          borderRadius: '14px',
          border: 'none',
          background: isCheckedOut
            ? '#94a3b8'
            : !cameraActive || !faceVerified
              ? 'linear-gradient(135deg, #64748b 0%, #475569 100%)'
              : isCheckedIn
                ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)'
                : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
          color: '#ffffff',
          fontWeight: '800',
          fontSize: '15px',
          cursor: isCheckedOut ? 'not-allowed' : 'pointer',
          boxShadow: '0 8px 20px rgba(0,0,0,0.12)',
          transition: 'all 0.2s ease',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '10px'
        }}
      >
        <span>{actionLoading ? '⏳' : isCheckedOut ? '✅' : !cameraActive ? '📷' : isCheckedIn ? '🏁' : '🚀'}</span>
        <span>
          {actionLoading 
            ? 'Đang đối soát FaceID & Ghi nhận công...' 
            : isCheckedOut 
              ? 'Hôm nay bạn đã hoàn thành ca làm việc' 
              : !cameraActive
                ? `Bật Camera Để Quét FaceID ${isCheckedIn ? 'Ra Ca (Check-out)' : 'Vào Ca (Check-in)'}`
                : !faceVerified
                  ? `⚠️ KHUÔN MẶT CHƯA KHỚP (${confidenceScore.toFixed(1)}% < 75%)`
                  : isCheckedIn 
                    ? `🏁 XÁC NHẬN RA CA / CHECK-OUT (${confidenceScore.toFixed(1)}%)` 
                    : `🚀 XÁC NHẬN VÀO CA / CHECK-IN (${confidenceScore.toFixed(1)}%)`}
        </span>
      </button>

      {/* ==================================================== */}
      {/* MODAL ĐĂNG KÝ KHUÔN MẶT MẪU FACEID VÀO HỒ SƠ NHÂN VIÊN */}
      {/* ==================================================== */}
      {showRegisterModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(15, 23, 42, 0.8)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 999999
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '24px',
            padding: '28px',
            width: '500px',
            maxWidth: '92%',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.35)',
            position: 'relative',
            textAlign: 'center'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: '12px',
              paddingBottom: '14px',
              marginBottom: '16px',
              borderBottom: '1px solid #f1f5f9',
              textAlign: 'left'
            }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: '800', color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                  Sinh trắc học FaceID 3D
                </div>
                <h3 style={{ margin: '3px 0 0 0', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  Đăng Ký Khuôn Mặt Mẫu
                </h3>
                <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '12.5px' }}>
                  Xoay nhẹ khuôn mặt theo 5 góc để hoàn tất hồ sơ định danh.
                </p>
              </div>
              <button 
                onClick={() => { stopRegCamera(); setShowRegisterModal(false); }}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  width: '34px',
                  height: '34px',
                  cursor: 'pointer',
                  fontWeight: '700',
                  color: '#64748b',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                aria-label="Đóng"
              >
                ✕
              </button>
            </div>

            {/* THANH TIẾN TRÌNH 5 BƯỚC HIỆN ĐẠI */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '6px', marginBottom: '12px' }}>
              {[
                { key: 'front', num: 1, label: 'Thẳng' },
                { key: 'turnLeft', num: 2, label: 'Trái' },
                { key: 'turnRight', num: 3, label: 'Phải' },
                { key: 'tiltUp', num: 4, label: 'Lên' },
                { key: 'tiltDown', num: 5, label: 'Xuống' }
              ].map((st) => {
                const isDone = ekycPassedSteps[st.key];
                const isCurrent = !isDone && (
                  (st.num === 1 && ekycStep === 1) ||
                  (st.num > 1 && ekycStep === st.num)
                );
                return (
                  <div
                    key={st.key}
                    style={{
                      padding: '7px 4px',
                      borderRadius: '10px',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      background: isDone ? '#ecfdf5' : isCurrent ? '#eff6ff' : '#f8fafc',
                      color: isDone ? '#059669' : isCurrent ? '#0284c7' : '#94a3b8',
                      border: isDone ? '1px solid #a7f3d0' : isCurrent ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                      textAlign: 'center',
                      whiteSpace: 'nowrap',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {isDone ? '✓ ' : `${st.num}. `}{st.label}
                  </div>
                );
              })}
            </div>

            {/* THANH PROGRESS NẰM NGANG */}
            <div style={{ width: '100%', height: '5px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden', marginBottom: '16px' }}>
              <div style={{
                height: '100%',
                width: `${Math.max(8, (Object.values(ekycPassedSteps).filter(Boolean).length / 5) * 100)}%`,
                background: ekycStep === 6 ? '#10b981' : 'linear-gradient(90deg, #0284c7 0%, #10b981 100%)',
                transition: 'width 0.35s ease'
              }} />
            </div>

            {regError && (
              <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#fef2f2', color: '#dc2626', fontSize: '12px', fontWeight: '700', marginBottom: '14px', textAlign: 'left', border: '1px solid #fecaca' }}>
                {regError}
              </div>
            )}

            {regSuccess && (
              <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#f0fdf4', color: '#166534', fontSize: '12px', fontWeight: '700', marginBottom: '14px', textAlign: 'left', border: '1px solid #bbf7d0' }}>
                {regSuccess}
              </div>
            )}

            {/* KHUNG CAMERA ĐĂNG KÝ VỚI VÒNG TRÒN TIẾN ĐỘ 5 HƯỚNG */}
            <div style={{
              width: '236px',
              height: '236px',
              margin: '0 auto 14px auto',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <svg width="236" height="236" viewBox="0 0 236 236" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
                {/* Vòng nền xám nhạt */}
                <circle cx="118" cy="118" r="113" fill="none" stroke="#e2e8f0" strokeWidth="5" />
                {/* 4 cung hướng: Trên (Lên), Phải, Dưới (Xuống), Trái */}
                <path d="M 46 34 A 113 113 0 0 1 190 34" fill="none" stroke={ekycPassedSteps.tiltUp ? '#10b981' : ekycStep === 4 ? '#0284c7' : '#cbd5e1'} strokeWidth="6" strokeLinecap="round" />
                <path d="M 202 46 A 113 113 0 0 1 202 190" fill="none" stroke={ekycPassedSteps.turnRight ? '#10b981' : ekycStep === 3 ? '#0284c7' : '#cbd5e1'} strokeWidth="6" strokeLinecap="round" />
                <path d="M 190 202 A 113 113 0 0 1 46 202" fill="none" stroke={ekycPassedSteps.tiltDown ? '#10b981' : ekycStep === 5 ? '#0284c7' : '#cbd5e1'} strokeWidth="6" strokeLinecap="round" />
                <path d="M 34 190 A 113 113 0 0 1 34 46" fill="none" stroke={ekycPassedSteps.turnLeft ? '#10b981' : ekycStep === 2 ? '#0284c7' : '#cbd5e1'} strokeWidth="6" strokeLinecap="round" />
              </svg>

              <div style={{
                width: '212px',
                height: '212px',
                borderRadius: '50%',
                overflow: 'hidden',
                border: `3px solid ${ekycStep === 6 ? '#10b981' : ekycPassedSteps.front ? '#0284c7' : '#cbd5e1'}`,
                position: 'relative',
                background: '#0f172a',
                transition: 'border-color 0.3s ease'
              }}>
                <video 
                  ref={regVideoRef} 
                  autoPlay 
                  playsInline 
                  muted 
                  style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} 
                />
                <div style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: '138px',
                  height: '166px',
                  border: '1.5px dashed rgba(255,255,255,0.65)',
                  borderRadius: '50%',
                  pointerEvents: 'none'
                }} />
              </div>
            </div>

            {/* BANNER THÔNG BÁO CHỈ DẪN TRỰC TIẾP */}
            <div style={{
              background: ekycStep === 6 ? '#ecfdf5' : '#f0f9ff',
              color: ekycStep === 6 ? '#047857' : '#0369a1',
              border: `1px solid ${ekycStep === 6 ? '#a7f3d0' : '#bae6fd'}`,
              padding: '10px 14px',
              borderRadius: '12px',
              fontSize: '13px',
              fontWeight: '700',
              marginBottom: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}>
              {ekycMsg}
            </div>

            {/* CÁC NÚT THAO TÁC */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                onClick={captureAndSaveFaceProfile}
                disabled={regLoading}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  color: '#334155',
                  fontWeight: '700',
                  fontSize: '12.5px',
                  cursor: regLoading ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <span>{regLoading ? '⏳' : '📸'}</span>
                <span>{regLoading ? 'Đang trích xuất AI & lưu hồ sơ...' : 'Chụp trực tiếp (bỏ qua xoay 5 góc)'}</span>
              </button>

              <div style={{
                fontSize: '11px',
                color: '#64748b',
                textAlign: 'center',
                lineHeight: '1.4',
                padding: '2px 8px'
              }}>
                🔒 <strong>AI Tự Động:</strong> Hệ thống sẽ tự động lưu khi bạn hoàn tất xoay đủ 5 góc (thẳng, trái, phải, lên, xuống).
              </div>

              <button
                onClick={() => { stopRegCamera(); setShowRegisterModal(false); }}
                style={{
                  padding: '8px',
                  borderRadius: '10px',
                  background: 'none',
                  border: 'none',
                  color: '#64748b',
                  fontWeight: '600',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                Hủy đóng lại
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HIỆU ỨNG CSS LASER SCANNER */}
      <style>{`
        @keyframes scanLine {
          0% { top: 0%; opacity: 0; }
          15% { opacity: 1; }
          85% { opacity: 1; }
          100% { top: 100%; opacity: 0; }
        }
      `}</style>
    </div>
  );
};

export default GPSCheckInWidget;
