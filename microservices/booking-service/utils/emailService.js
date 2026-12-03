const nodemailer = require('nodemailer');
const axios = require('axios');
const sequelize = require('../config/database');

const FRONTEND_URL = (process.env.FRONTEND_URL || 'https://travelvn-erp.vercel.app').replace(/\/+$/, '');

// Cấu hình ngân hàng SePay mặc định (đồng bộ từ .env)
const SEPAY_CONFIG = {
  accountNumber: process.env.SEPAY_ACCOUNT_NUMBER || '00000419627',
  accountName: process.env.SEPAY_ACCOUNT_NAME || 'DOAN THI TRAM',
  bankName: process.env.SEPAY_BANK_NAME || 'TPBank',
  bankCode: process.env.SEPAY_BANK_CODE || 'TPB',
  bankBin: process.env.SEPAY_BANK_BIN || '970423'
};

let cachedTransporter = null;
let isEthereal = false;

/**
 * Bộ điều phối gửi email thông minh đa kênh:
 * Kênh 1: Brevo HTTPS REST API (Port 443 - không bao giờ bị chặn trên Cloud)
 * Kênh 2: Resend HTTPS REST API (Port 443 - không bao giờ bị chặn trên Cloud)
 * Kênh 3: Gmail SMTP SSL Port 465 (Thử trước với timeout 10s)
 * Kênh 4: Gmail SMTP STARTTLS Port 587 (Dự phòng nếu Port 465 bị mạng Cloud chặn)
 */
async function dispatchEmail({ to, subject, html, text }) {
  const emailUser = (process.env.EMAIL_USER || 'doantram0901@gmail.com').replace(/["'\s]/g, '');
  const emailPass = (process.env.EMAIL_PASS || 'gzqf tdxk bywf pali').replace(/["'\s]/g, '');

  // 1. Kênh Brevo HTTP REST API (Port 443 HTTPS)
  const brevoKey = (process.env.BREVO_API_KEY || '').trim();
  if (brevoKey) {
    try {
      const resp = await axios.post('https://api.brevo.com/v3/smtp/email', {
        sender: { name: 'TravelERP Du Lịch', email: emailUser },
        to: [{ email: to }],
        subject: subject,
        htmlContent: html,
        textContent: text || ''
      }, {
        headers: { 'api-key': brevoKey, 'Content-Type': 'application/json' },
        timeout: 10000
      });
      console.log(`✅ [EmailService] Gửi thành công qua Brevo HTTPS API tới <${to}> (MsgId: ${resp.data?.messageId})`);
      return { success: true, messageId: resp.data?.messageId, method: 'brevo_https' };
    } catch (brevoErr) {
      console.warn('⚠️ [EmailService] Gửi qua Brevo API lỗi, chuyển sang kênh dự phòng:', brevoErr.response?.data || brevoErr.message);
    }
  }

  // 2. Kênh Resend HTTP REST API (Port 443 HTTPS)
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    try {
      const fromAddr = (process.env.RESEND_FROM || 'TravelERP <onboarding@resend.dev>').trim();
      const resp = await axios.post('https://api.resend.com/emails', {
        from: fromAddr,
        to: [to],
        subject: subject,
        html: html,
        text: text || ''
      }, {
        headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        timeout: 10000
      });
      console.log(`✅ [EmailService] Gửi thành công qua Resend HTTPS API tới <${to}> (Id: ${resp.data?.id})`);
      return { success: true, messageId: resp.data?.id, method: 'resend_https' };
    } catch (resendErr) {
      console.warn('⚠️ [EmailService] Gửi qua Resend API lỗi, chuyển sang kênh dự phòng:', resendErr.response?.data || resendErr.message);
    }
  }

  // 3. Kênh SMTP qua Gmail (Thử cổng 465 SSL trước)
  const mailOptions = {
    from: process.env.EMAIL_FROM || `"TravelERP Du Lịch" <${emailUser}>`,
    to,
    subject,
    text,
    html
  };

  try {
    const transporter465 = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: emailUser, pass: emailPass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      tls: { rejectUnauthorized: false }
    });
    const info = await transporter465.sendMail(mailOptions);
    console.log(`✅ [EmailService] Gửi thành công qua Gmail SMTP (cổng 465) tới <${to}> (MsgID: ${info.messageId})`);
    return { success: true, messageId: info.messageId, method: 'gmail_smtp_465' };
  } catch (err465) {
    console.warn(`⚠️ [EmailService] Gửi qua cổng 465 thất bại (${err465.code || err465.message}), chuyển sang thử cổng 587 STARTTLS...`);

    // 4. Kênh SMTP qua Gmail (Thử cổng 587 STARTTLS dự phòng)
    try {
      const transporter587 = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 587,
        secure: false,
        auth: { user: emailUser, pass: emailPass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        tls: { rejectUnauthorized: false }
      });
      const info = await transporter587.sendMail(mailOptions);
      console.log(`✅ [EmailService] Gửi thành công qua Gmail SMTP (cổng 587) tới <${to}> (MsgID: ${info.messageId})`);
      return { success: true, messageId: info.messageId, method: 'gmail_smtp_587' };
    } catch (err587) {
      console.error(`❌ [EmailService] Toàn bộ cổng SMTP đều thất bại:`, err587.message);
      throw err587;
    }
  }
}

/**
 * Khởi tạo hoặc lấy Transporter gửi mail (dành cho các tác vụ cần transporter trực tiếp)
 */
async function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  const emailUser = (process.env.EMAIL_USER || 'doantram0901@gmail.com').replace(/["'\s]/g, '');
  const emailPass = (process.env.EMAIL_PASS || 'gzqf tdxk bywf pali').replace(/["'\s]/g, '');

  if (emailUser && emailPass) {
    cachedTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: emailUser,
        pass: emailPass
      },
      connectionTimeout: 10000,
      tls: {
        rejectUnauthorized: false
      }
    });
    isEthereal = false;
    console.log(`📧 [EmailService] Đã kích hoạt Gmail SMTP qua tài khoản: ${emailUser}`);
  } else {
    try {
      const testAccount = await nodemailer.createTestAccount();
      cachedTransporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass
        }
      });
      isEthereal = true;
      console.log(`📧 [EmailService] Đã tạo Ethereal Test Transporter (${testAccount.user}) để kiểm thử.`);
    } catch (err) {
      cachedTransporter = nodemailer.createTransport({ jsonTransport: true });
      isEthereal = false;
    }
  }

  return cachedTransporter;
}

/**
 * Gửi email kiểm tra kết nối trực tiếp
 */
async function sendTestEmailDirect(targetEmail) {
  const subject = `[TravelERP] 🔔 Kiểm tra kết nối Email từ Cloud Host - ${new Date().toLocaleTimeString('vi-VN')}`;
  const html = `
    <div style="font-family: Arial, sans-serif; padding: 24px; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px;">
      <h2 style="color: #0284c7;">✅ Kiểm tra kết nối Email thành công!</h2>
      <p>Hệ thống TravelERP đã gửi thành công email kiểm tra từ Cloud Host đến hòm thư: <strong>${targetEmail}</strong>.</p>
      <div style="background: #f8fafc; padding: 12px; border-radius: 8px; font-size: 13px; color: #475569; margin: 16px 0;">
        ⏱️ Thời gian gửi: ${new Date().toLocaleString('vi-VN')}<br>
        🚀 Môi trường: Cloud Deployment (Render / TiDB / Vercel)
      </div>
      <p style="margin-top: 16px; font-size: 13px; color: #64748b;">Nếu bạn nhận được email này, tính năng gửi thông báo đơn hàng và vé điện tử trên hệ thống đã hoạt động hoàn toàn bình thường!</p>
    </div>
  `;
  return await dispatchEmail({
    to: targetEmail,
    subject,
    html,
    text: `Kiểm tra kết nối Email từ Cloud Host thành công lúc ${new Date().toLocaleString('vi-VN')}!`
  });
}

/**
 * Định dạng tiền tệ VNĐ
 */
function formatVND(amount) {
  return Number(amount || 0).toLocaleString('vi-VN') + ' đ';
}

/**
 * Định dạng ngày DD/MM/YYYY
 */
function formatDateVN(dateStr) {
  if (!dateStr) return 'Chưa xác định';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  } catch (e) {
    return String(dateStr);
  }
}

/**
 * Bóc tách điểm xuất phát chuẩn xác từ thông tin tour
 */
function resolveDeparturePlace(tour, firstDay, destinations = []) {
  let routeOrigin = '';
  if (firstDay?.route_title) {
    const rawFirst = firstDay.route_title.split(/[-–]/)[0]?.trim();
    if (rawFirst) {
      const low = rawFirst.toLowerCase();
      if (low.includes('tp.hcm') || low.includes('tphcm') || low.includes('hồ chí minh') || low.includes('sài gòn')) {
        routeOrigin = 'TP.HCM';
      } else if (low.includes('hà nội')) {
        routeOrigin = 'Hà Nội';
      } else if (low.includes('đà nẵng')) {
        routeOrigin = 'Đà Nẵng';
      } else if (low.includes('cần thơ')) {
        routeOrigin = 'Cần Thơ';
      }
    }
  }

  let actOrigin = '';
  const firstActStr = (firstDay?.activities?.[0]?.name || firstDay?.activities?.[0]?.title || '').toLowerCase();
  if (firstActStr.includes('tp.hcm') || firstActStr.includes('tphcm') || firstActStr.includes('hồ chí minh') || firstActStr.includes('sài gòn')) {
    actOrigin = 'TP.HCM';
  } else if (firstActStr.includes('hà nội')) {
    actOrigin = 'Hà Nội';
  } else if (firstActStr.includes('đà nẵng')) {
    actOrigin = 'Đà Nẵng';
  } else if (firstActStr.includes('cần thơ')) {
    actOrigin = 'Cần Thơ';
  }

  let startLocD = destinations.find(x => String(x.destination_id) === String(firstDay?.start_destination_id))?.destination_name;
  if (startLocD === 'Hồ Chí Minh') startLocD = 'TP.HCM';

  const tourDestName = destinations.find(x => String(x.destination_id) === String(tour?.destination))?.destination_name || tour?.destination;
  if ((routeOrigin || actOrigin) && (startLocD === tourDestName || !startLocD)) {
    startLocD = routeOrigin || actOrigin;
  } else if (routeOrigin && !startLocD) {
    startLocD = routeOrigin;
  } else if (actOrigin && !startLocD) {
    startLocD = actOrigin;
  }

  if (!startLocD && (tour?.departure_location || tour?.start_point)) {
    startLocD = tour.departure_location || tour.start_point;
  }
  if (!startLocD) startLocD = 'TP.HCM';
  if (startLocD === 'Hồ Chí Minh') startLocD = 'TP.HCM';
  return startLocD;
}

/**
 * Lấy toàn bộ thông tin chi tiết của một Booking
 */
async function getBookingFullDetails(bookingId) {
  const [rows] = await sequelize.query(`
    SELECT 
      b.booking_id,
      b.customer_id,
      b.departure_id,
      b.quote_id,
      b.num_people,
      b.booking_date,
      b.total_amount,
      b.booking_status,
      b.payment_status,
      b.notes,
      b.breakdown,
      b.contact_name,
      b.contact_email,
      b.contact_phone,
      b.contact_address,
      
      COALESCE(t.tour_name, CONCAT('Tour thiết kế riêng: ', cr.destination), 'Tour du lịch') AS tour_name,
      COALESCE(t.destination, cr.destination, 'Việt Nam') AS destination,
      COALESCE(d.departure_date, cr.departure_date) AS departure_date,
      COALESCE(d.return_date, cr.return_date) AS return_date,
      t.duration_days,
      t.design_data,
      
      u.full_name AS user_full_name,
      u.email AS user_email,
      u.phone AS user_phone,
      
      p.payment_method,
      p.transaction_code,
      p.paid_at
    FROM bookings b
    LEFT JOIN users u ON b.customer_id = u.user_id
    LEFT JOIN departures d ON b.departure_id = d.departure_id
    LEFT JOIN tours t ON d.tour_id = t.tour_id
    LEFT JOIN custom_tour_quotes q ON b.quote_id = q.quote_id
    LEFT JOIN custom_tour_requests cr ON q.request_id = cr.request_id
    LEFT JOIN (SELECT booking_id, MAX(payment_method) as payment_method, MAX(transaction_code) as transaction_code, MAX(paid_at) as paid_at FROM payments GROUP BY booking_id) p ON b.booking_id = p.booking_id
    WHERE b.booking_id = ?
  `, { replacements: [bookingId] });

  if (rows.length === 0) return null;
  const booking = rows[0];

  // Fallback trích xuất thông tin người đặt từ breakdown.contact_info nếu cột contact_* đang trống
  if (booking.breakdown) {
    try {
      const parsedBd = typeof booking.breakdown === 'string' ? JSON.parse(booking.breakdown) : booking.breakdown;
      const ci = parsedBd?.contact_info || {};
      if (!booking.contact_name && (ci.fullName || ci.contact_name)) booking.contact_name = ci.fullName || ci.contact_name;
      if (!booking.contact_email && (ci.email || ci.contact_email)) booking.contact_email = ci.email || ci.contact_email;
      if (!booking.contact_phone && (ci.phone || ci.contact_phone)) booking.contact_phone = ci.phone || ci.contact_phone;
      if (!booking.contact_address && (ci.address || ci.contact_address)) booking.contact_address = ci.address || ci.contact_address;
    } catch (e) {}
  }

  // Lấy danh sách hành khách
  const [passengers] = await sequelize.query(`
    SELECT full_name, gender, birth_date, identity_number, passenger_type, single_room 
    FROM booking_passengers 
    WHERE booking_id = ? 
    ORDER BY passenger_id ASC
  `, { replacements: [bookingId] });
  booking.passengers = passengers || [];

  // Lấy danh mục điểm đến để tra cứu tên xuất phát
  const [dests] = await sequelize.query(`SELECT destination_id, destination_name FROM destinations`);
  booking.destinationsList = dests || [];

  return booking;
}

/**
 * Gửi email xác nhận ĐẶT VÉ THÀNH CÔNG
 * @param {number|string} bookingId 
 */
async function sendBookingConfirmationEmail(bookingId) {
  try {
    const booking = await getBookingFullDetails(bookingId);
    if (!booking) {
      console.warn(`[EmailService] Không tìm thấy booking #${bookingId} để gửi email xác nhận.`);
      return { success: false, message: 'Booking not found' };
    }

    // Email nhận thông tin: ưu tiên email điền trong form (contact_email), fallback là email tài khoản
    const recipientEmail = (booking.contact_email || booking.user_email || '').trim();
    if (!recipientEmail || !recipientEmail.includes('@')) {
      console.warn(`[EmailService] Booking #${bookingId} không có địa chỉ email hợp lệ để gửi: "${recipientEmail}"`);
      return { success: false, message: 'No valid recipient email' };
    }

    const recipientName = booking.contact_name || booking.user_full_name || 'Quý khách';
    const recipientPhone = booking.contact_phone || booking.user_phone || 'Chưa cập nhật';
    const recipientAddress = booking.contact_address || 'Theo thỏa thuận';

    // Parse design_data để lấy chặng và điểm xuất phát
    let parsedDesign = null;
    try {
      parsedDesign = typeof booking.design_data === 'string' ? JSON.parse(booking.design_data) : booking.design_data;
    } catch (e) {}

    const firstDay = parsedDesign?.days?.[0] || parsedDesign?.itinerary?.[0];
    const departurePlace = resolveDeparturePlace(booking, firstDay, booking.destinationsList);

    // Tính toán số ngày tour
    let durationText = `${booking.duration_days || 1} Ngày`;
    if (booking.departure_date && booking.return_date) {
      const d1 = new Date(booking.departure_date);
      const d2 = new Date(booking.return_date);
      const diffTime = Math.abs(d2.getTime() - d1.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
      if (diffDays > 1) {
        durationText = `${diffDays}N${diffDays - 1}Đ`;
      }
    }

    // Cơ cấu số khách
    let breakdownObj = null;
    try {
      breakdownObj = typeof booking.breakdown === 'string' ? JSON.parse(booking.breakdown) : booking.breakdown;
    } catch (e) {}

    const paxParts = [];
    if (breakdownObj) {
      if (breakdownObj.adults) paxParts.push(`${breakdownObj.adults} Người lớn`);
      if (breakdownObj.children) paxParts.push(`${breakdownObj.children} Trẻ em (5-11T)`);
      if (breakdownObj.toddlers) paxParts.push(`${breakdownObj.toddlers} Trẻ nhỏ (2-4T)`);
      if (breakdownObj.infants) paxParts.push(`${breakdownObj.infants} Em bé (<2T)`);
    }
    const paxSummary = paxParts.length > 0 ? paxParts.join(' • ') : `${booking.num_people} Khách`;

    // Thông tin thanh toán SePay QR
    const totalAmount = Math.round(Number(booking.total_amount || 0));
    const transferContent = `THANHTOAN${booking.booking_id}`;
    const sepayQrUrl = `https://qr.sepay.vn/img?acc=${SEPAY_CONFIG.accountNumber}&bank=${SEPAY_CONFIG.bankName}&amount=${totalAmount}&des=${encodeURIComponent(transferContent)}&template=compact`;

    const isPaid = booking.payment_status === 'Paid';
    const isCash = booking.payment_method === 'Cash';

    // Bảng danh sách hành khách HTML
    let passengersHtml = '';
    if (booking.passengers && booking.passengers.length > 0) {
      passengersHtml = `
        <div style="margin-top: 24px;">
          <h3 style="font-size: 16px; font-weight: 700; color: #1e293b; margin-bottom: 12px; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px;">
            👥 Danh Sách Hành Khách Đi Cùng
          </h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px; text-align: left;">
            <thead>
              <tr style="background-color: #f8fafc; color: #475569; border-bottom: 1px solid #cbd5e1;">
                <th style="padding: 10px 12px; width: 40px;">STT</th>
                <th style="padding: 10px 12px;">Họ và Tên</th>
                <th style="padding: 10px 12px;">Giới tính</th>
                <th style="padding: 10px 12px;">Loại vé</th>
              </tr>
            </thead>
            <tbody>
              ${booking.passengers.map((p, idx) => `
                <tr style="border-bottom: 1px solid #f1f5f9;">
                  <td style="padding: 10px 12px; color: #64748b; font-weight: 600;">${idx + 1}</td>
                  <td style="padding: 10px 12px; font-weight: 600; color: #0f172a;">${p.full_name}</td>
                  <td style="padding: 10px 12px; color: #475569;">${p.gender === 'Female' ? 'Nữ' : (p.gender === 'Male' ? 'Nam' : 'Khác')}</td>
                  <td style="padding: 10px 12px; color: #2563eb; font-weight: 500;">
                    ${p.passenger_type === 'CHILD' ? 'Trẻ em' : (p.passenger_type === 'TODDLER' ? 'Trẻ nhỏ' : (p.passenger_type === 'INFANT' ? 'Em bé' : 'Người lớn'))}
                    ${p.single_room ? ' <span style="background: #fef3c7; color: #92400e; font-size: 11px; padding: 2px 6px; border-radius: 4px;">Phòng đơn</span>' : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    // Khối hướng dẫn thanh toán
    let paymentInstructionHtml = '';
    if (!isPaid && !isCash) {
      paymentInstructionHtml = `
        <div style="background: #f0fdf4; border: 2px dashed #22c55e; border-radius: 12px; padding: 20px; margin-top: 24px; text-align: center;">
          <h3 style="color: #15803d; font-size: 18px; margin-top: 0; margin-bottom: 8px;">💳 Hướng Dẫn Thanh Toán Chuyển Khoản QR</h3>
          <p style="color: #166534; font-size: 14px; margin-bottom: 16px;">
            Quét mã VietQR bên dưới bằng bất kỳ ứng dụng ngân hàng nào (App Mobile Banking). Hệ thống sẽ tự động xác nhận đơn hàng ngay khi nhận được tiền!
          </p>
          <div style="display: inline-block; background: #fff; padding: 12px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); margin-bottom: 16px;">
            <img src="${sepayQrUrl}" alt="VietQR SePay" style="max-width: 240px; height: auto; display: block;" />
          </div>
          <table style="max-width: 400px; margin: 0 auto; text-align: left; font-size: 14px; color: #166534; line-height: 1.8;">
            <tr>
              <td style="font-weight: 600;">Ngân hàng:</td>
              <td><strong>TPBank</strong> (Ngân hàng Tiên Phong)</td>
            </tr>
            <tr>
              <td style="font-weight: 600;">Số tài khoản:</td>
              <td><strong style="font-size: 16px; color: #047857; letter-spacing: 1px;">${SEPAY_CONFIG.accountNumber}</strong></td>
            </tr>
            <tr>
              <td style="font-weight: 600;">Chủ tài khoản:</td>
              <td><strong>${SEPAY_CONFIG.accountName}</strong></td>
            </tr>
            <tr>
              <td style="font-weight: 600;">Số tiền:</td>
              <td><strong style="color: #dc2626; font-size: 16px;">${formatVND(totalAmount)}</strong></td>
            </tr>
            <tr>
              <td style="font-weight: 600;">Nội dung CK:</td>
              <td><span style="background: #dcfce7; color: #166534; font-weight: 700; padding: 2px 8px; border-radius: 4px; border: 1px solid #86efac;">${transferContent}</span></td>
            </tr>
          </table>
          <p style="font-size: 12px; color: #65a30d; margin-top: 12px; margin-bottom: 0;">
            * Vui lòng giữ nguyên nội dung chuyển khoản để đơn hàng được cập nhật tự động trong vòng 30 giây.
          </p>
        </div>
      `;
    } else if (isCash && !isPaid) {
      paymentInstructionHtml = `
        <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; padding: 18px; margin-top: 24px;">
          <h4 style="color: #b45309; margin: 0 0 8px 0; font-size: 16px;">💵 Thanh Toán Bằng Tiền Mặt Tại Văn Phòng</h4>
          <p style="color: #92400e; font-size: 14px; margin: 0; line-height: 1.6;">
            Quý khách vui lòng đến trực tiếp văn phòng TravelERP trước ngày khởi hành để hoàn tất thủ tục thanh toán và nhận hợp đồng/vé du lịch chính thức.
          </p>
        </div>
      `;
    }

    // HTML Email Template hoàn chỉnh
    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${isPaid ? 'Xác nhận đặt tour thành công' : 'Tiếp nhận đơn tour & giữ chỗ tạm thời'} - #${booking.booking_id}</title>
      </head>
      <body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; line-height: 1.6;">
        <div style="max-width: 650px; margin: 24px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05);">
          
          <!-- Header Banner -->
          <div style="background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); padding: 32px 28px; text-align: center; color: #ffffff;">
            <div style="display: inline-block; background: rgba(255, 255, 255, 0.15); border-radius: 9999px; padding: 6px 16px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 12px;">
              HỆ THỐNG QUẢN LÝ DU LỊCH TRAVELERP
            </div>
            <h1 style="margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">
              ${isPaid ? '🎉 ĐẶT TOUR & THANH TOÁN THÀNH CÔNG!' : '⏱️ TIẾP NHẬN ĐƠN TOUR - GIỮ CHỖ TẠM THỜI'}
            </h1>
            <p style="margin: 8px 0 0 0; font-size: 15px; opacity: 0.9;">
              ${isPaid 
                ? `Cảm ơn quý khách <strong>${recipientName}</strong> đã đặt tour du lịch cùng chúng tôi. Khoản thanh toán đã được ghi nhận thành công!` 
                : `Cảm ơn quý khách <strong>${recipientName}</strong>. Đơn đặt tour của bạn đã được ghi nhận và đang giữ chỗ tạm thời (10 phút). Vui lòng hoàn tất thanh toán để nhận vé điện tử chính thức.`}
            </p>
          </div>

          <div style="padding: 28px;">
            
            <!-- Thông tin đơn hàng tóm tắt -->
            <div style="background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; padding: 18px 20px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
              <div>
                <span style="font-size: 12px; color: #64748b; font-weight: 600; text-transform: uppercase; display: block;">MÃ ĐẶT CHỖ</span>
                <strong style="font-size: 20px; color: #1e3a8a;">#BKG-${String(booking.booking_id).padStart(4, '0')}</strong>
              </div>
              <div style="text-align: right;">
                <span style="font-size: 12px; color: #64748b; font-weight: 600; text-transform: uppercase; display: block;">TRẠNG THÁI</span>
                <span style="display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 13px; font-weight: 700; background: ${isPaid ? '#dcfce7' : '#fef3c7'}; color: ${isPaid ? '#15803d' : '#b45309'};">
                  ${isPaid ? 'ĐÃ THANH TOÁN' : 'CHỜ THANH TOÁN'}
                </span>
              </div>
            </div>

            <!-- Chi tiết chuyến đi -->
            <h3 style="font-size: 16px; font-weight: 700; color: #1e293b; margin-top: 0; margin-bottom: 12px; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px;">
              🗺️ Thông Tin Chuyến Đi
            </h3>
            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin-bottom: 24px;">
              <h2 style="font-size: 18px; color: #1e3a8a; margin: 0 0 14px 0; font-weight: 700;">
                ${booking.tour_name}
              </h2>
              <table style="width: 100%; font-size: 14px; border-collapse: collapse;">
                <tr>
                  <td style="padding: 6px 0; color: #64748b; width: 140px;">📍 Điểm xuất phát:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${departurePlace}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🎯 Điểm đến:</td>
                  <td style="padding: 6px 0; font-weight: 600; color: #0f172a;">${booking.destination}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🗓️ Ngày khởi hành:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #2563eb;">${formatDateVN(booking.departure_date)}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🏁 Ngày kết thúc:</td>
                  <td style="padding: 6px 0; font-weight: 600; color: #0f172a;">${formatDateVN(booking.return_date)} (${durationText})</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">👥 Số lượng khách:</td>
                  <td style="padding: 6px 0; font-weight: 600; color: #0f172a;">${paxSummary}</td>
                </tr>
              </table>
            </div>

            <!-- Thông tin liên hệ người đặt -->
            <h3 style="font-size: 16px; font-weight: 700; color: #1e293b; margin-top: 0; margin-bottom: 12px; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px;">
              👤 Thông Tin Khách Hàng Liên Hệ
            </h3>
            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 24px;">
              <table style="width: 100%; font-size: 14px; border-collapse: collapse;">
                <tr>
                  <td style="padding: 5px 0; color: #64748b; width: 140px;">Họ và tên:</td>
                  <td style="padding: 5px 0; font-weight: 600; color: #0f172a;">${recipientName}</td>
                </tr>
                <tr>
                  <td style="padding: 5px 0; color: #64748b;">Số điện thoại:</td>
                  <td style="padding: 5px 0; font-weight: 600; color: #0f172a;">${recipientPhone}</td>
                </tr>
                <tr>
                  <td style="padding: 5px 0; color: #64748b;">Email nhận tin:</td>
                  <td style="padding: 5px 0; font-weight: 600; color: #2563eb;">${recipientEmail}</td>
                </tr>
                <tr>
                  <td style="padding: 5px 0; color: #64748b;">Địa chỉ:</td>
                  <td style="padding: 5px 0; color: #0f172a;">${recipientAddress}</td>
                </tr>
                ${booking.notes ? `
                <tr>
                  <td style="padding: 5px 0; color: #64748b;">Ghi chú:</td>
                  <td style="padding: 5px 0; color: #e11d48; font-style: italic;">${booking.notes}</td>
                </tr>
                ` : ''}
              </table>
            </div>

            <!-- Danh sách hành khách -->
            ${passengersHtml}

            <!-- Tổng kết chi phí -->
            <div style="background: #f8fafc; border-radius: 12px; padding: 18px 20px; margin-top: 24px; border: 1px solid #cbd5e1;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <span style="font-size: 14px; color: #64748b;">Phương thức thanh toán:</span>
                <span style="font-size: 14px; font-weight: 600; color: #0f172a;">
                  ${booking.payment_method === 'Cash' ? '💵 Tiền mặt tại văn phòng' : '💳 Chuyển khoản QR (VietQR / SePay)'}
                </span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px dashed #cbd5e1; padding-top: 12px;">
                <strong style="font-size: 16px; color: #0f172a;">TỔNG TIỀN THANH TOÁN:</strong>
                <strong style="font-size: 24px; color: #dc2626;">${formatVND(totalAmount)}</strong>
              </div>
            </div>

            <!-- Khối hướng dẫn thanh toán -->
            ${paymentInstructionHtml}

            <!-- Nút truy cập đơn hàng -->
            <div style="text-align: center; margin-top: 32px; margin-bottom: 16px;">
              <a href="${FRONTEND_URL}/my-bookings?booking_id=${booking.booking_id}" 
                 style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 700; padding: 14px 32px; border-radius: 8px; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);">
                Xem Chi Tiết Đơn Hàng & Vé Điện Tử
              </a>
            </div>

          </div>

          <!-- Footer -->
          <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 24px; text-align: center; font-size: 13px; color: #64748b;">
            <p style="margin: 0 0 6px 0;">Cần hỗ trợ về lịch trình hoặc thanh toán? Đội ngũ CSKH luôn sẵn sàng đồng hành cùng bạn 24/7:</p>
            <p style="margin: 0 0 12px 0;">
              📞 Hotline: <strong style="color: #2563eb;">1900 1800</strong> • 📧 Email: <strong style="color: #2563eb;">support@travelerp.vn</strong>
            </p>
            <p style="margin: 0; font-size: 11px; color: #94a3b8;">
              © ${new Date().getFullYear()} TravelERP Tourism & Travel Management System. Mọi quyền được bảo lưu.
            </p>
          </div>

        </div>
      </body>
      </html>
    `;

    const mailSubject = isPaid
      ? `[TravelERP] 🎉 Xác nhận đặt tour & thanh toán thành công #${booking.booking_id} - ${booking.tour_name}`
      : `[TravelERP] ⏱️ Xác nhận giữ chỗ tour #${booking.booking_id} (Chờ thanh toán) - ${booking.tour_name}`;

    const mailText = isPaid
      ? `Kính chào ${recipientName},\n\nĐơn đặt tour #${booking.booking_id} (${booking.tour_name}) của bạn đã được thanh toán thành công!\nTổng tiền: ${formatVND(totalAmount)}\nKhởi hành: ${formatDateVN(booking.departure_date)} từ ${departurePlace}.\n\nCảm ơn bạn đã lựa chọn TravelERP!`
      : `Kính chào ${recipientName},\n\nĐơn đặt tour #${booking.booking_id} (${booking.tour_name}) của bạn đang được giữ chỗ tạm thời (10 phút) chờ thanh toán!\nTổng tiền cần thanh toán: ${formatVND(totalAmount)}\nNội dung chuyển khoản: ${transferContent}\n\nVui lòng hoàn tất thanh toán để nhận vé điện tử chính thức.`;

    const sendRes = await dispatchEmail({
      to: recipientEmail,
      subject: mailSubject,
      text: mailText,
      html: htmlContent
    });

    console.log(`✅ [EmailService] Đã gửi email xác nhận đặt tour #${booking.booking_id} tới <${recipientEmail}> (${sendRes.method})`);
    return { success: true, messageId: sendRes.messageId, method: sendRes.method, recipient: recipientEmail };
  } catch (error) {
    console.error(`❌ [EmailService] Lỗi khi gửi email xác nhận đặt tour #${bookingId}:`, error);
    return { success: false, error: error.message };
  }
}

/**
 * Gửi email xác nhận THANH TOÁN THÀNH CÔNG & VÉ ĐIỆN TỬ (E-TICKET)
 * @param {number|string} bookingId 
 */
async function sendPaymentSuccessEmail(bookingId) {
  try {
    const booking = await getBookingFullDetails(bookingId);
    if (!booking) {
      console.warn(`[EmailService] Không tìm thấy booking #${bookingId} để gửi email thanh toán thành công.`);
      return { success: false, message: 'Booking not found' };
    }

    const recipientEmail = (booking.contact_email || booking.user_email || '').trim();
    if (!recipientEmail || !recipientEmail.includes('@')) {
      return { success: false, message: 'No valid recipient email' };
    }

    const recipientName = booking.contact_name || booking.user_full_name || 'Quý khách';
    const totalAmount = Math.round(Number(booking.total_amount || 0));

    let parsedDesign = null;
    try {
      parsedDesign = typeof booking.design_data === 'string' ? JSON.parse(booking.design_data) : booking.design_data;
    } catch (e) {}
    const firstDay = parsedDesign?.days?.[0] || parsedDesign?.itinerary?.[0];
    const departurePlace = resolveDeparturePlace(booking, firstDay, booking.destinationsList);

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Vé Điện Tử - Đơn #${booking.booking_id}</title>
      </head>
      <body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; line-height: 1.6;">
        <div style="max-width: 650px; margin: 24px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05);">
          
          <div style="background: linear-gradient(135deg, #15803d 0%, #16a34a 100%); padding: 32px 28px; text-align: center; color: #ffffff;">
            <div style="display: inline-block; background: rgba(255, 255, 255, 0.2); border-radius: 9999px; padding: 6px 16px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 12px;">
              VÉ ĐIỆN TỬ CHÍNH THỨC (E-TICKET)
            </div>
            <h1 style="margin: 0; font-size: 26px; font-weight: 800;">✅ THANH TOÁN THÀNH CÔNG!</h1>
            <p style="margin: 8px 0 0 0; font-size: 15px; opacity: 0.95;">
              Đơn hàng của quý khách <strong>${recipientName}</strong> đã được thanh toán hoàn tất.
            </p>
          </div>

          <div style="padding: 28px;">
            <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 18px 20px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
              <div>
                <span style="font-size: 12px; color: #166534; font-weight: 600; text-transform: uppercase; display: block;">MÃ VÉ ĐIỆN TỬ</span>
                <strong style="font-size: 20px; color: #15803d;">#BKG-${String(booking.booking_id).padStart(4, '0')}</strong>
              </div>
              <div style="text-align: right;">
                <span style="font-size: 12px; color: #166534; font-weight: 600; text-transform: uppercase; display: block;">SỐ TIỀN ĐÃ TRẢ</span>
                <strong style="font-size: 18px; color: #15803d;">${formatVND(totalAmount)}</strong>
              </div>
            </div>

            <h3 style="font-size: 16px; font-weight: 700; color: #1e293b; margin-top: 0; margin-bottom: 12px; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px;">
              🎫 Thông Tin Vé Du Lịch
            </h3>
            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin-bottom: 24px;">
              <h2 style="font-size: 18px; color: #1e3a8a; margin: 0 0 12px 0; font-weight: 700;">
                ${booking.tour_name}
              </h2>
              <table style="width: 100%; font-size: 14px; border-collapse: collapse;">
                <tr>
                  <td style="padding: 6px 0; color: #64748b; width: 140px;">📍 Xuất phát tại:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${departurePlace}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🗓️ Ngày khởi hành:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #16a34a;">${formatDateVN(booking.departure_date)}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🏁 Ngày kết thúc:</td>
                  <td style="padding: 6px 0; font-weight: 600; color: #0f172a;">${formatDateVN(booking.return_date)}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">👥 Số hành khách:</td>
                  <td style="padding: 6px 0; font-weight: 600; color: #0f172a;">${booking.num_people} Khách</td>
                </tr>
              </table>
            </div>

            <div style="background: #f8fafc; border-radius: 12px; padding: 18px; border: 1px solid #e2e8f0; font-size: 14px; line-height: 1.7;">
              <strong style="color: #0f172a; display: block; margin-bottom: 6px;">📌 Lưu ý quan trọng trước ngày đi:</strong>
              • Quý khách vui lòng có mặt tại điểm đón trước giờ khởi hành ít nhất <strong>30 phút</strong>.<br>
              • Mang theo CCCD/Hộ chiếu bản gốc đối với người lớn và Giấy khai sinh đối với trẻ em.<br>
              • Mở ứng dụng TravelERP hoặc mang theo email này khi làm thủ tục lên xe / máy bay.
            </div>

            <div style="text-align: center; margin-top: 28px; margin-bottom: 12px;">
              <a href="${FRONTEND_URL}/my-bookings?booking_id=${booking.booking_id}" 
                 style="display: inline-block; background: #16a34a; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 700; padding: 14px 32px; border-radius: 8px; box-shadow: 0 4px 12px rgba(22, 163, 74, 0.3);">
                Mở Vé Điện Tử & Mã QR Check-in
              </a>
            </div>
          </div>

          <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px; text-align: center; font-size: 13px; color: #64748b;">
            <p style="margin: 0 0 6px 0;">Chúc quý khách có một chuyến du lịch tràn ngập niềm vui và trải nghiệm tuyệt vời!</p>
            <p style="margin: 0; font-size: 11px; color: #94a3b8;">
              Hotline 24/7: 1900 1800 • Email: support@travelerp.vn
            </p>
          </div>

        </div>
      </body>
      </html>
    `;

    const sendRes = await dispatchEmail({
      to: recipientEmail,
      subject: `[TravelERP] ✅ Xác nhận thanh toán & Vé điện tử #${booking.booking_id} - ${booking.tour_name}`,
      text: `Kính chào ${recipientName},\n\nĐơn hàng #${booking.booking_id} (${booking.tour_name}) đã được thanh toán thành công!\nSố tiền: ${formatVND(totalAmount)}\nKhởi hành: ${formatDateVN(booking.departure_date)}.\n\nChúc bạn có một chuyến đi tuyệt vời!`,
      html: htmlContent
    });

    console.log(`✅ [EmailService] Đã gửi email xác nhận thanh toán #${booking.booking_id} tới <${recipientEmail}> (${sendRes.method})`);
    return { success: true, messageId: sendRes.messageId, method: sendRes.method, recipient: recipientEmail };
  } catch (error) {
    console.error(`❌ [EmailService] Lỗi khi gửi email thanh toán #${bookingId}:`, error);
    return { success: false, error: error.message };
  }
}

/**
 * Gửi email thông báo HỦY ĐƠN ĐẶT TOUR DO CHƯA THANH TOÁN (quá thời hạn giữ chỗ 10 phút hoặc hủy đơn chưa thanh toán)
 * @param {number|string} bookingId
 * @param {string} cancelReason
 */
async function sendBookingCancelledUnpaidEmail(bookingId, cancelReason = 'Đơn đặt tour quá thời hạn giữ chỗ thanh toán (10 phút)') {
  try {
    const booking = await getBookingFullDetails(bookingId);
    if (!booking) {
      console.warn(`[EmailService] Không tìm thấy booking #${bookingId} để gửi email hủy đơn chưa thanh toán.`);
      return { success: false, message: 'Booking not found' };
    }

    const recipientEmail = (booking.contact_email || booking.user_email || '').trim();
    if (!recipientEmail || !recipientEmail.includes('@')) {
      console.warn(`[EmailService] Booking #${bookingId} không có địa chỉ email hợp lệ để gửi thông báo hủy: "${recipientEmail}"`);
      return { success: false, message: 'No valid recipient email' };
    }

    const recipientName = booking.contact_name || booking.user_full_name || 'Quý khách';
    const recipientPhone = booking.contact_phone || booking.user_phone || 'Chưa cập nhật';

    let parsedDesign = null;
    try {
      parsedDesign = typeof booking.design_data === 'string' ? JSON.parse(booking.design_data) : booking.design_data;
    } catch (e) {}

    const departurePlace = resolveDeparturePlace(booking, parsedDesign, booking.destinationsList);
    const totalAmount = Number(booking.total_amount) || 0;
    const orderCode = `#BKG-${String(booking.booking_id).padStart(4, '0')}`;
    const finalReason = cancelReason || 'Đơn đặt tour quá thời hạn giữ chỗ thanh toán (10 phút)';

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="vi">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Thông báo hủy đơn đặt tour ${orderCode}</title>
      </head>
      <body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
        <div style="max-width: 680px; margin: 24px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.08); border: 1px solid #e2e8f0;">
          
          <!-- HEADER -->
          <div style="background: linear-gradient(135deg, #991b1b 0%, #dc2626 55%, #ef4444 100%); padding: 32px 28px; text-align: center; color: #ffffff;">
            <div style="display: inline-block; background: rgba(255, 255, 255, 0.2); padding: 6px 16px; border-radius: 99px; font-size: 12px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 12px;">
              TRAVEL ERP • THÔNG BÁO TRẠNG THÁI ĐƠN HÀNG
            </div>
            <h1 style="margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.3px;">
              ⚠️ ĐƠN ĐẶT TOUR ĐÃ BỊ HỦY DO CHƯA THANH TOÁN
            </h1>
            <p style="margin: 8px 0 0 0; font-size: 14px; opacity: 0.95;">
              Kính gửi <strong>${recipientName}</strong>, đơn đặt tour <strong>${orderCode}</strong> của quý khách đã bị hủy do chưa hoàn tất thanh toán trong thời gian quy định.
            </p>
          </div>

          <div style="padding: 28px;">
            
            <!-- BANNER TRẠNG THÁI -->
            <div style="background: #fef2f2; border: 1px dashed #f87171; border-radius: 12px; padding: 16px 20px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
              <div>
                <span style="font-size: 12px; color: #991b1b; font-weight: 700; text-transform: uppercase; display: block;">MÃ ĐƠN ĐẶT TOUR</span>
                <strong style="font-size: 22px; color: #b91c1c; letter-spacing: 0.5px;">${orderCode}</strong>
              </div>
              <div style="text-align: right;">
                <span style="font-size: 12px; color: #991b1b; font-weight: 700; text-transform: uppercase; display: block;">TRẠNG THÁI ĐƠN HÀNG</span>
                <span style="display: inline-block; padding: 5px 12px; border-radius: 6px; font-size: 12px; font-weight: 700; background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5;">
                  ❌ Đã hủy (Chưa thanh toán)
                </span>
              </div>
            </div>

            <!-- LÝ DO HỦY & HOÀN CHỖ -->
            <div style="background: #fff7ed; border-left: 4px solid #f97316; padding: 14px 16px; border-radius: 8px; margin-bottom: 24px; font-size: 13.5px; color: #9a3412; line-height: 1.6;">
              <strong>📌 Lý do hủy đơn:</strong> ${finalReason}.<br>
              Số chỗ giữ tạm thời (<strong>${booking.num_people || 1} chỗ</strong>) của đơn hàng này đã được hệ thống tự động giải phóng để phục vụ các khách hàng khác.
            </div>

            <!-- 1. THÔNG TIN ĐƠN TOUR ĐÃ HỦY -->
            <h3 style="font-size: 16px; font-weight: 700; color: #1e293b; margin-top: 0; margin-bottom: 12px; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px;">
              1. Thông Tin Đơn Đặt Tour Đã Hủy
            </h3>
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin-bottom: 24px;">
              <h2 style="font-size: 18px; color: #1e3a8a; margin: 0 0 12px 0; font-weight: 700; line-height: 1.4;">
                ${booking.tour_name}
              </h2>
              <table style="width: 100%; font-size: 14px; border-collapse: collapse;">
                <tr>
                  <td style="padding: 6px 0; color: #64748b; width: 155px;">👤 Người đặt tour:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${recipientName} (${recipientPhone})</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">📍 Điểm khởi hành:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${departurePlace}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🗓️ Ngày khởi hành:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${formatDateVN(booking.departure_date)}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🏁 Ngày kết thúc:</td>
                  <td style="padding: 6px 0; font-weight: 600; color: #0f172a;">${formatDateVN(booking.return_date)}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">👥 Số lượng hành khách:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${booking.num_people || 1} Hành khách</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">💰 Tổng tiền đơn hàng:</td>
                  <td style="padding: 6px 0; font-weight: 800; color: #dc2626;">${formatVND(totalAmount)} (Chưa thanh toán)</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🕒 Thời gian hủy:</td>
                  <td style="padding: 6px 0; font-weight: 600; color: #475569;">${formatDateTimeVN(new Date())}</td>
                </tr>
              </table>
            </div>

            <!-- HƯỚNG DẪN ĐẶT LẠI -->
            <div style="background: #f0f9ff; border-radius: 12px; padding: 16px 18px; border: 1px solid #bae6fd; font-size: 13.5px; color: #0c4a6e; line-height: 1.6;">
              <strong style="display: block; margin-bottom: 4px;">💡 Quý khách vẫn muốn tham gia hành trình này?</strong>
              • Nếu quý khách vẫn có nhu cầu đi tour, vui lòng truy cập lại website để thực hiện đặt tour mới và hoàn tất thanh toán trong thời gian giữ chỗ.<br>
              • Nếu quý khách đã chuyển khoản nhưng hệ thống gửi thông báo này do độ trễ ngân hàng, vui lòng liên hệ ngay Hotline <strong>1900 1800</strong> kèm biên lai giao dịch để được hỗ trợ khôi phục đơn ngay lập tức.
            </div>

            <!-- CTA BUTTON -->
            <div style="text-align: center; margin-top: 28px; margin-bottom: 12px;">
              <a href="${FRONTEND_URL}/my-bookings?booking_id=${booking.booking_id}" 
                 style="display: inline-block; background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 700; padding: 14px 32px; border-radius: 8px; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);">
                Xem Lại Đơn Hàng & Đặt Lại Tour
              </a>
            </div>

          </div>

          <!-- FOOTER -->
          <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 28px; text-align: center; font-size: 12px; color: #64748b; line-height: 1.6;">
            <p style="margin: 0 0 6px 0; font-weight: 700; color: #334155;">CÔNG TY DU LỊCH & LỮ HÀNH TRAVEL ERP VIỆT NAM</p>
            <p style="margin: 0 0 4px 0;">📍 Trụ sở chính: TP. Hồ Chí Minh • Hotline hỗ trợ 24/7: <strong>1900 1800</strong></p>
            <p style="margin: 0; font-size: 11px; color: #94a3b8;">
              Đây là email tự động từ hệ thống quản lý đặt vé. Vui lòng lưu giữ mã đơn <strong>${orderCode}</strong> khi cần tra cứu.
            </p>
          </div>

        </div>
      </body>
      </html>
    `;

    const sendRes = await dispatchEmail({
      to: recipientEmail,
      subject: `[TravelERP] ⚠️ Thông báo hủy đơn đặt tour ${orderCode} do chưa thanh toán - ${booking.tour_name}`,
      text: `Kính chào ${recipientName},\n\nĐơn đặt tour ${orderCode} (${booking.tour_name}) của quý khách đã bị hủy do chưa hoàn tất thanh toán (${finalReason}).\nSố chỗ giữ tạm thời (${booking.num_people || 1} khách) đã được hoàn lại hệ thống.\n\nNếu quý khách vẫn có nhu cầu tham gia tour, vui lòng truy cập ${FRONTEND_URL}/my-bookings để đặt lại tour.\nHotline hỗ trợ: 1900 1800.`,
      html: htmlContent
    });

    console.log(`✅ [EmailService] Đã gửi email thông báo hủy đơn chưa thanh toán ${orderCode} tới <${recipientEmail}> (${sendRes.method})`);
    return { success: true, messageId: sendRes.messageId, method: sendRes.method, recipient: recipientEmail };
  } catch (error) {
    console.error(`❌ [EmailService] Lỗi khi gửi email hủy đơn chưa thanh toán #${bookingId}:`, error);
    return { success: false, error: error.message };
  }
}

/**
 * Gửi email thông báo KẾT QUẢ ĐỔI LỊCH TOUR (Thành công / Từ chối)
 * @param {number|string} bookingId
 * @param {object} options
 */
async function sendRescheduleStatusEmail(bookingId, options = {}) {
  try {
    const {
      status = 'Approved',
      newDepartureDate = null,
      feeAmount = 0,
      note = ''
    } = options;

    const booking = await getBookingFullDetails(bookingId);
    if (!booking) {
      console.warn(`[EmailService] Không tìm thấy booking #${bookingId} để gửi email đổi lịch.`);
      return { success: false, message: 'Booking not found' };
    }

    const recipientEmail = (booking.contact_email || booking.user_email || '').trim();
    if (!recipientEmail || !recipientEmail.includes('@')) {
      console.warn(`[EmailService] Booking #${bookingId} không có địa chỉ email hợp lệ: "${recipientEmail}"`);
      return { success: false, message: 'No valid recipient email' };
    }

    const recipientName = booking.contact_name || booking.user_full_name || 'Quý khách';
    const orderCode = `#BKG-${String(booking.booking_id).padStart(4, '0')}`;
    const isApproved = status === 'Approved';
    const finalDepDate = newDepartureDate || booking.departure_date;

    const headerBg = isApproved
      ? 'linear-gradient(135deg, #0369a1 0%, #2563eb 55%, #1d4ed8 100%)'
      : 'linear-gradient(135deg, #991b1b 0%, #dc2626 100%)';
    const badgeBg = isApproved ? '#dbeafe' : '#fee2e2';
    const badgeColor = isApproved ? '#1e40af' : '#991b1b';
    const badgeBorder = isApproved ? '#93c5fd' : '#fca5a5';
    const badgeText = isApproved ? '✅ ĐÃ ĐỔI LỊCH THÀNH CÔNG' : '❌ YÊU CẦU ĐỔI LỊCH BỊ TỪ CHỐI';

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="vi">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Thông báo đổi lịch tour ${orderCode}</title>
      </head>
      <body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
        <div style="max-width: 680px; margin: 24px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.08); border: 1px solid #e2e8f0;">
          <div style="background: ${headerBg}; padding: 32px 28px; text-align: center; color: #ffffff;">
            <div style="display: inline-block; background: rgba(255, 255, 255, 0.2); padding: 6px 16px; border-radius: 99px; font-size: 12px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 12px;">
              TRAVEL ERP • THÔNG BÁO ĐỔI LỊCH TRÌNH
            </div>
            <h1 style="margin: 0; font-size: 24px; font-weight: 800;">
              ${isApproved ? '🗓️ ĐỔI NGÀY KHỞI HÀNH THÀNH CÔNG' : '⚠️ YÊU CẦU ĐỔI LỊCH KHÔNG ĐƯỢC CHẤP THUẬN'}
            </h1>
            <p style="margin: 8px 0 0 0; font-size: 14px; opacity: 0.95;">
              Kính gửi <strong>${recipientName}</strong>, đơn đặt tour <strong>${orderCode}</strong> của quý khách vừa có cập nhật về lịch khởi hành.
            </p>
          </div>

          <div style="padding: 28px;">
            <div style="background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 12px; padding: 16px 20px; margin-bottom: 22px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
              <div>
                <span style="font-size: 12px; color: #64748b; font-weight: 700; text-transform: uppercase; display: block;">MÃ ĐƠN ĐẶT TOUR</span>
                <strong style="font-size: 22px; color: #0f172a;">${orderCode}</strong>
              </div>
              <div>
                <span style="display: inline-block; padding: 6px 14px; border-radius: 8px; font-size: 12px; font-weight: 800; background: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${badgeBorder};">
                  ${badgeText}
                </span>
              </div>
            </div>

            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin-bottom: 22px;">
              <h2 style="font-size: 18px; color: #1e3a8a; margin: 0 0 12px 0; font-weight: 700;">${booking.tour_name}</h2>
              <table style="width: 100%; font-size: 14px; border-collapse: collapse;">
                <tr>
                  <td style="padding: 6px 0; color: #64748b; width: 170px;">👤 Khách hàng:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${recipientName}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🗓️ ${isApproved ? 'Ngày khởi hành mới:' : 'Ngày khởi hành hiện tại:'}</td>
                  <td style="padding: 6px 0; font-weight: 800; color: ${isApproved ? '#2563eb' : '#0f172a'};">${formatDateVN(finalDepDate)}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">👥 Số lượng hành khách:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${booking.num_people || 1} Hành khách</td>
                </tr>
                ${Number(feeAmount) > 0 ? `
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">💳 Phí phụ thu đổi lịch:</td>
                  <td style="padding: 6px 0; font-weight: 800; color: #059669;">${formatVND(feeAmount)}</td>
                </tr>` : ''}
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🕒 Thời gian cập nhật:</td>
                  <td style="padding: 6px 0; font-weight: 600; color: #475569;">${formatDateTimeVN(new Date())}</td>
                </tr>
              </table>
            </div>

            ${note ? `
            <div style="background: ${isApproved ? '#eff6ff' : '#fef2f2'}; border-left: 4px solid ${isApproved ? '#2563eb' : '#dc2626'}; padding: 14px 16px; border-radius: 8px; margin-bottom: 22px; font-size: 13.5px; color: ${isApproved ? '#1e3a8a' : '#991b1b'}; line-height: 1.6;">
              <strong>📌 Ghi chú xử lý:</strong> ${note}
            </div>` : ''}

            <div style="text-align: center; margin-top: 24px;">
              <a href="${FRONTEND_URL}/my-bookings?booking_id=${booking.booking_id}"
                 style="display: inline-block; background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 700; padding: 14px 32px; border-radius: 8px;">
                Xem Chi Tiết & Vé Điện Tử
              </a>
            </div>
          </div>

          <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px 28px; text-align: center; font-size: 12px; color: #64748b;">
            <p style="margin: 0 0 4px 0; font-weight: 700; color: #334155;">CÔNG TY DU LỊCH & LỮ HÀNH TRAVEL ERP VIỆT NAM</p>
            <p style="margin: 0;">Hotline hỗ trợ 24/7: <strong>1900 1800</strong></p>
          </div>
        </div>
      </body>
      </html>
    `;

    const subject = isApproved
      ? `[TravelERP] ✅ Đổi lịch khởi hành thành công cho đơn ${orderCode} - ${booking.tour_name}`
      : `[TravelERP] ❌ Yêu cầu đổi lịch đơn ${orderCode} không được chấp thuận`;

    const sendRes = await dispatchEmail({
      to: recipientEmail,
      subject,
      text: `Kính chào ${recipientName},\n\nĐơn đặt tour ${orderCode} (${booking.tour_name}) vừa cập nhật trạng thái đổi lịch: ${badgeText}.\nNgày khởi hành: ${formatDateVN(finalDepDate)}.\n${note ? `Ghi chú: ${note}\n` : ''}Xem chi tiết tại: ${FRONTEND_URL}/my-bookings`,
      html: htmlContent
    });

    console.log(`✅ [EmailService] Đã gửi email đổi lịch (${status}) ${orderCode} tới <${recipientEmail}> (${sendRes.method})`);
    return { success: true, messageId: sendRes.messageId, method: sendRes.method, recipient: recipientEmail };
  } catch (error) {
    console.error(`❌ [EmailService] Lỗi gửi email đổi lịch #${bookingId}:`, error);
    return { success: false, error: error.message };
  }
}

/**
 * Gửi email thông báo HỦY TOUR / HOÀN TIỀN (Duyệt hủy, Từ chối hủy, Hoàn tiền)
 * @param {number|string} bookingId
 * @param {object} options
 */
async function sendBookingCancelStatusEmail(bookingId, options = {}) {
  try {
    const {
      status = 'Approved', // 'Approved' | 'Rejected' | 'Refunded'
      feePercentage = 0,
      feeAmount = 0,
      refundAmount = 0,
      transactionCode = '',
      note = ''
    } = options;

    const booking = await getBookingFullDetails(bookingId);
    if (!booking) {
      console.warn(`[EmailService] Không tìm thấy booking #${bookingId} để gửi email hủy/hoàn tiền.`);
      return { success: false, message: 'Booking not found' };
    }

    const recipientEmail = (booking.contact_email || booking.user_email || '').trim();
    if (!recipientEmail || !recipientEmail.includes('@')) {
      console.warn(`[EmailService] Booking #${bookingId} không có địa chỉ email hợp lệ: "${recipientEmail}"`);
      return { success: false, message: 'No valid recipient email' };
    }

    const recipientName = booking.contact_name || booking.user_full_name || 'Quý khách';
    const orderCode = `#BKG-${String(booking.booking_id).padStart(4, '0')}`;

    const isRefunded = status === 'Refunded';
    const isRejected = status === 'Rejected';

    const titleText = isRefunded
      ? '💰 ĐÃ HOÀN TIỀN THÀNH CÔNG'
      : isRejected
        ? '⚠️ YÊU CẦU HỦY TOUR KHÔNG ĐƯỢC CHẤP THUẬN'
        : '✅ ĐÃ DUYỆT HỦY TOUR THÀNH CÔNG';

    const headerBg = isRefunded
      ? 'linear-gradient(135deg, #065f46 0%, #059669 100%)'
      : isRejected
        ? 'linear-gradient(135deg, #b45309 0%, #d97706 100%)'
        : 'linear-gradient(135deg, #991b1b 0%, #dc2626 100%)';

    const badgeText = isRefunded
      ? '💰 Đã hoàn tiền'
      : isRejected
        ? '❌ Từ chối hủy tour'
        : '✅ Đã hủy tour';

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="vi">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Thông báo hủy tour / hoàn tiền ${orderCode}</title>
      </head>
      <body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
        <div style="max-width: 680px; margin: 24px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.08); border: 1px solid #e2e8f0;">
          <div style="background: ${headerBg}; padding: 32px 28px; text-align: center; color: #ffffff;">
            <div style="display: inline-block; background: rgba(255, 255, 255, 0.2); padding: 6px 16px; border-radius: 99px; font-size: 12px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 12px;">
              TRAVEL ERP • THÔNG BÁO HỦY TOUR & HOÀN TIỀN
            </div>
            <h1 style="margin: 0; font-size: 24px; font-weight: 800;">${titleText}</h1>
            <p style="margin: 8px 0 0 0; font-size: 14px; opacity: 0.95;">
              Kính gửi <strong>${recipientName}</strong>, đơn đặt tour <strong>${orderCode}</strong> của quý khách vừa được cập nhật trạng thái xử lý.
            </p>
          </div>

          <div style="padding: 28px;">
            <div style="background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 12px; padding: 16px 20px; margin-bottom: 22px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
              <div>
                <span style="font-size: 12px; color: #64748b; font-weight: 700; text-transform: uppercase; display: block;">MÃ ĐƠN ĐẶT TOUR</span>
                <strong style="font-size: 22px; color: #0f172a;">${orderCode}</strong>
              </div>
              <div>
                <span style="display: inline-block; padding: 6px 14px; border-radius: 8px; font-size: 12px; font-weight: 800; background: #f1f5f9; color: #0f172a; border: 1px solid #cbd5e1;">
                  ${badgeText}
                </span>
              </div>
            </div>

            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin-bottom: 22px;">
              <h2 style="font-size: 18px; color: #1e3a8a; margin: 0 0 12px 0; font-weight: 700;">${booking.tour_name}</h2>
              <table style="width: 100%; font-size: 14px; border-collapse: collapse;">
                <tr>
                  <td style="padding: 6px 0; color: #64748b; width: 180px;">👤 Khách hàng:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${recipientName}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🗓️ Ngày khởi hành:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${formatDateVN(booking.departure_date)}</td>
                </tr>
                ${!isRejected && Number(feePercentage) > 0 ? `
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">📉 Phí khấu trừ (${feePercentage}%):</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #dc2626;">${formatVND(feeAmount)}</td>
                </tr>` : ''}
                ${!isRejected ? `
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">💵 Số tiền hoàn lại:</td>
                  <td style="padding: 6px 0; font-weight: 800; color: #059669;">${formatVND(refundAmount)}</td>
                </tr>` : ''}
                ${transactionCode ? `
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🧾 Mã GD hoàn tiền:</td>
                  <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${transactionCode}</td>
                </tr>` : ''}
                <tr>
                  <td style="padding: 6px 0; color: #64748b;">🕒 Thời gian cập nhật:</td>
                  <td style="padding: 6px 0; font-weight: 600; color: #475569;">${formatDateTimeVN(new Date())}</td>
                </tr>
              </table>
            </div>

            ${note ? `
            <div style="background: #fff7ed; border-left: 4px solid #f97316; padding: 14px 16px; border-radius: 8px; margin-bottom: 22px; font-size: 13.5px; color: #9a3412; line-height: 1.6;">
              <strong>📌 Chi tiết xử lý:</strong> ${note}
            </div>` : ''}

            <div style="text-align: center; margin-top: 24px;">
              <a href="${FRONTEND_URL}/my-bookings?booking_id=${booking.booking_id}"
                 style="display: inline-block; background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 700; padding: 14px 32px; border-radius: 8px;">
                Xem Chi Tiết Đơn Hàng
              </a>
            </div>
          </div>

          <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px 28px; text-align: center; font-size: 12px; color: #64748b;">
            <p style="margin: 0 0 4px 0; font-weight: 700; color: #334155;">CÔNG TY DU LỊCH & LỮ HÀNH TRAVEL ERP VIỆT NAM</p>
            <p style="margin: 0;">Hotline hỗ trợ 24/7: <strong>1900 1800</strong></p>
          </div>
        </div>
      </body>
      </html>
    `;

    const subject = isRefunded
      ? `[TravelERP] 💰 Hoàn tiền thành công cho đơn ${orderCode} - ${booking.tour_name}`
      : isRejected
        ? `[TravelERP] ❌ Yêu cầu hủy đơn ${orderCode} không được chấp thuận`
        : `[TravelERP] ✅ Đã duyệt hủy đơn đặt tour ${orderCode} - ${booking.tour_name}`;

    const sendRes = await dispatchEmail({
      to: recipientEmail,
      subject,
      text: `Kính chào ${recipientName},\n\nĐơn đặt tour ${orderCode} (${booking.tour_name}) vừa cập nhật trạng thái: ${badgeText}.\n${!isRejected ? `Số tiền hoàn lại: ${formatVND(refundAmount)}.\n` : ''}${note ? `Ghi chú: ${note}\n` : ''}Xem chi tiết tại: ${FRONTEND_URL}/my-bookings`,
      html: htmlContent
    });

    console.log(`✅ [EmailService] Đã gửi email hủy/hoàn tiền (${status}) ${orderCode} tới <${recipientEmail}> (${sendRes.method})`);
    return { success: true, messageId: sendRes.messageId, method: sendRes.method, recipient: recipientEmail };
  } catch (error) {
    console.error(`❌ [EmailService] Lỗi gửi email hủy/hoàn tiền #${bookingId}:`, error);
    return { success: false, error: error.message };
  }
}

module.exports = {
  sendBookingConfirmationEmail,
  sendPaymentSuccessEmail,
  sendBookingCancelledUnpaidEmail,
  sendRescheduleStatusEmail,
  sendBookingCancelStatusEmail,
  sendTestEmailDirect,
  dispatchEmail,
  getBookingFullDetails
};
