/**
 * Tìm dịch vụ khách sạn khớp chính xác nhất trong danh sách allServices.
 * Ưu tiên: service_id -> khớp tên phòng chính xác -> khớp tên đối tác & tên phòng dài nhất -> đúng điểm đến.
 */
export function findBestHotelServiceMatch(allServices = [], { serviceId = null, rawName = '', destinationId = null } = {}) {
  const hotelServices = (allServices || []).filter(
    (s) => s && (s.service_type === 'Khách sạn' || s.service_type === 'Accommodation')
  );
  if (hotelServices.length === 0) return null;

  if (serviceId && serviceId !== 'custom' && serviceId !== 'existing') {
    const byId = hotelServices.find((s) => String(s.service_id) === String(serviceId));
    if (byId) return byId;
  }

  const cleanFull = String(rawName || '')
    .replace(/\(hoặc tương đương\)/gi, '')
    .replace(/^hệ thống\s*-\s*/i, '')
    .trim()
    .toLowerCase();

  if (!cleanFull) return null;

  const dashParts = cleanFull.split(/\s+-\s+/).map((p) => p.trim()).filter(Boolean);
  const partnerPart = dashParts.length > 1 ? dashParts.slice(0, -1).join(' - ') : '';
  const roomPart = dashParts.length > 1 ? dashParts[dashParts.length - 1] : cleanFull;

  let bestMatch = null;
  let bestScore = 0;

  for (const s of hotelServices) {
    const sName = String(s.service_name || '').toLowerCase().trim();
    const pName = String(s.partner_name || '').toLowerCase().trim();
    if (!sName) continue;

    let score = 0;
    if (sName === cleanFull || (roomPart && sName === roomPart)) {
      score += 1000;
    } else if (sName.includes(cleanFull) || (roomPart && sName.includes(roomPart))) {
      score += 500 + Math.min(200, roomPart.length);
    } else if (cleanFull.includes(sName)) {
      score += 200 + Math.min(200, sName.length);
    } else {
      continue;
    }

    if (pName && (cleanFull.includes(pName) || (partnerPart && (pName.includes(partnerPart) || partnerPart.includes(pName))))) {
      score += 400;
    }

    if (destinationId && String(s.destination_id) === String(destinationId)) {
      score += 150;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = s;
    }
  }

  return bestMatch;
}
