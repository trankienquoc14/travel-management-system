const axios = require('axios');

const CHAT_SERVICE_URL = process.env.CHAT_SERVICE_URL || 'http://localhost:5005';

/**
 * Phát sự kiện realtime đến các client đang mở trang
 * @param {string} event - Tên sự kiện ('realtime:booking', 'realtime:tour', 'realtime:request', 'realtime:fleet', 'realtime:notification')
 * @param {object} data - Dữ liệu kèm theo
 * @param {string|null} room - Tùy chọn phòng (user_123, staff_room, role_1...)
 */
const broadcastRealtime = async (event, data = {}, room = null) => {
  try {
    const internalSecret = process.env.INTERNAL_API_SECRET || process.env.JWT_SECRET || '';
    await axios.post(`${CHAT_SERVICE_URL}/api/chat/broadcast`, {
      event,
      data,
      room
    }, {
      timeout: 3000,
      headers: internalSecret ? { 'x-internal-secret': internalSecret } : {}
    });
  } catch (err) {
    // Luồng chính không bị gián đoạn nếu realtime tạm bận
  }
};

module.exports = { broadcastRealtime };
