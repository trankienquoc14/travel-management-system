const parseJsonSafe = (val) => {
    if (!val) return null;
    if (typeof val === 'object') return val;
    try {
        return JSON.parse(val);
    } catch (e) {
        return null;
    }
};

/**
 * Xác định tour có sử dụng máy bay làm phương tiện chính (không cần điều phối tài xế/xe nội bộ).
 */
const isTourFlightOnly = (designData) => {
    const parsed = parseJsonSafe(designData);
    if (!parsed) return false;
    const tourTransport = parsed?.costConfig?.selectedTransport || parsed?.selectedTransport || null;
    if (!tourTransport) return false;
    const tourReqServiceId = tourTransport?.service_id ? Number(tourTransport.service_id) : null;
    const tourTransportName = (tourTransport?.service_name || tourTransport?.name || '').toLowerCase();
    return Boolean(
        tourTransport?.service_type === 'Vé máy bay' ||
        tourTransport?.vehicle_detail_type?.toLowerCase().includes('máy bay') ||
        tourTransportName.includes('máy bay') ||
        tourTransportName.includes('hàng không') ||
        tourReqServiceId === 1 ||
        tourReqServiceId === 2
    );
};

/**
 * Xác định tour thiết kế riêng có yêu cầu Hướng dẫn viên hay khách tự túc.
 */
const doesCustomTourNeedGuide = (designData, requestRequirements) => {
    const parsedDesign = parseJsonSafe(designData);
    const parsedReq = parseJsonSafe(requestRequirements);

    const proposedGuide = parsedDesign?.proposedServices?.guide;
    if (proposedGuide && typeof proposedGuide === 'object') {
        if (proposedGuide.enabled !== undefined) return Boolean(proposedGuide.enabled);
        if (proposedGuide.isEnabled !== undefined) return Boolean(proposedGuide.isEnabled);
    }

    if (parsedDesign?.guideMode === 'self') return false;
    if (parsedDesign?.guideMode === 'company') return true;

    if (parsedReq?.guideMode === 'self') return false;
    if (typeof parsedReq?.guide === 'string') {
        const gLower = parsedReq.guide.toLowerCase();
        if (gLower.includes('tự túc') || gLower.includes('không cần')) {
            return false;
        }
    }

    return true;
};

module.exports = {
    parseJsonSafe,
    isTourFlightOnly,
    doesCustomTourNeedGuide
};
