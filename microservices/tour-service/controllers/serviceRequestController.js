const sequelize = require('../config/database');
const { doesCustomTourNeedDriver, doesCustomTourNeedGuide } = require('../utils/customTourMeta');
const { broadcastRealtime } = require('../../shared/realtimeNotifier');

const notifyServiceRequestEvent = (type, data = {}) => {
    broadcastRealtime('realtime:request', { type, ...data });
    broadcastRealtime('realtime:notification', { type, ...data });
    broadcastRealtime('realtime:dashboard', { type, ...data });
};

/**
 * Derive group status from child request counts so list/detail views and DB stay consistent.
 */
function deriveGroupStatusFromCounts({ request_count = 0, accepted_count = 0, rejected_count = 0, status = 'PROCESSING' } = {}) {
    const total = Number(request_count || 0);
    const accepted = Number(accepted_count || 0);
    const rejected = Number(rejected_count || 0);
    if (total > 0) {
        if (accepted === total) return 'COMPLETED';
        if (rejected === total) return 'REJECTED';
        return 'PROCESSING';
    }
    return status || 'PROCESSING';
}

/**
 * Recalculate and persist service_request_groups.status based on its child service_requests.
 */
async function syncGroupStatus(groupId) {
    if (!groupId) return null;
    const [stats] = await sequelize.query(
        `SELECT
            COUNT(*) as request_count,
            SUM(CASE WHEN status = 'Accepted' THEN 1 ELSE 0 END) as accepted_count,
            SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) as rejected_count
         FROM service_requests
         WHERE group_id = ?`,
        { replacements: [groupId] }
    );
    const row = stats[0] || {};
    const nextStatus = deriveGroupStatusFromCounts(row);
    await sequelize.query(
        'UPDATE service_request_groups SET status = ? WHERE id = ?',
        { replacements: [nextStatus, groupId] }
    );
    return nextStatus;
}

exports.getGroups = async (req, res) => {
    try {
        const query = `
            SELECT 
                g.*, 
                d.departure_date, t.tour_name, t.tour_id,
                (SELECT COUNT(*) FROM service_requests sr WHERE sr.group_id = g.id) as request_count,
                (SELECT COUNT(*) FROM service_requests sr WHERE sr.group_id = g.id AND sr.status = 'Accepted') as accepted_count,
                (SELECT COUNT(*) FROM service_requests sr WHERE sr.group_id = g.id AND sr.status = 'Pending') as pending_count,
                (SELECT COUNT(*) FROM service_requests sr WHERE sr.group_id = g.id AND sr.status = 'Rejected') as rejected_count,
                p.code as parent_code
            FROM service_request_groups g
            JOIN departures d ON g.departure_id = d.departure_id
            JOIN tours t ON d.tour_id = t.tour_id
            LEFT JOIN service_request_groups p ON g.parent_id = p.id
            ORDER BY g.created_at DESC
        `;
        const [rows] = await sequelize.query(query);
        const normalizedRows = rows.map(row => ({
            ...row,
            status: deriveGroupStatusFromCounts(row)
        }));
        res.status(200).json({ success: true, data: normalizedRows });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
};

exports.getGroupById = async (req, res) => {
    try {
        const { id } = req.params;
        
        const groupQuery = `
            SELECT 
                g.*, 
                d.departure_date, t.tour_name, t.tour_id
            FROM service_request_groups g
            JOIN departures d ON g.departure_id = d.departure_id
            JOIN tours t ON d.tour_id = t.tour_id
            WHERE g.id = ?
        `;
        const [groupRows] = await sequelize.query(groupQuery, { replacements: [id] });
        if (groupRows.length === 0) return res.status(404).json({ success: false, message: 'Not found' });
        
        const group = groupRows[0];
        
        const reqQuery = `
            SELECT 
                sr.*, p.partner_name 
            FROM service_requests sr
            JOIN partners p ON sr.partner_id = p.partner_id
            WHERE sr.group_id = ?
        `;
        const [reqRows] = await sequelize.query(reqQuery, { replacements: [id] });
        
        group.requests = reqRows.map(r => ({
            ...r,
            request_content: typeof r.request_content === 'string' ? JSON.parse(r.request_content) : r.request_content
        }));
        group.status = deriveGroupStatusFromCounts({
            request_count: reqRows.length,
            accepted_count: reqRows.filter(r => r.status === 'Accepted').length,
            rejected_count: reqRows.filter(r => r.status === 'Rejected').length,
            status: group.status
        });
        
        res.status(200).json({ success: true, data: group });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
};

exports.createGroup = async (req, res) => {
    const { departure_id, passenger_count, services } = req.body;
    // services is an array of objects: { partner_id, service_type, quantity, details: {} }
    
    try {
        if (!departure_id) {
            return res.status(400).json({ success: false, message: 'Thiếu mã đợt khởi hành (departure_id)!' });
        }
        if (!Array.isArray(services) || services.length === 0) {
            return res.status(400).json({ success: false, message: 'Vui lòng chọn ít nhất 1 dịch vụ cần yêu cầu!' });
        }
        const safePaxCount = Math.max(0, parseInt(passenger_count, 10) || 0);
        for (const svc of services) {
            const qty = Number(svc?.quantity);
            if (!svc?.partner_id || !svc?.service_type) {
                return res.status(400).json({ success: false, message: 'Mỗi dịch vụ bắt buộc phải có nhà cung cấp và loại dịch vụ!' });
            }
            if (!Number.isFinite(qty) || qty < 1) {
                return res.status(400).json({ success: false, message: 'Số lượng dịch vụ (phòng / suất ăn) phải lớn hơn hoặc bằng 1!' });
            }
        }

        const userId = req.user ? (req.user.user_id || req.user.id || 1) : 1;
        const [existing] = await sequelize.query(
            "SELECT id FROM service_request_groups WHERE departure_id = ? AND request_type = 'INITIAL'",
            { replacements: [departure_id] }
        );
        if (existing.length > 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Lịch khởi hành này đã có Yêu cầu cung cấp dịch vụ. Vui lòng sử dụng chức năng Yêu cầu bổ sung nếu có nhu cầu phát sinh.' 
            });
        }

        const [depMetaRows] = await sequelize.query(
            `SELECT d.departure_id, d.guide_id, d.driver_id, t.is_custom, t.design_data
             FROM departures d
             JOIN tours t ON d.tour_id = t.tour_id
             WHERE d.departure_id = ?
             LIMIT 1`,
            { replacements: [departure_id] }
        );
        if (depMetaRows.length === 0) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy lịch khởi hành!' });
        }
        const depMeta = depMetaRows[0];
        if (depMeta.is_custom === 1 || depMeta.is_custom === true) {
            const [paidBookings] = await sequelize.query(
                `SELECT 1 FROM bookings WHERE departure_id = ? AND payment_status = 'Paid' AND booking_status != 'Cancelled' LIMIT 1`,
                { replacements: [departure_id] }
            );
            if (paidBookings.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Tour thiết kế riêng chưa được khách hàng thanh toán đầy đủ nên chưa thể tạo yêu cầu cung cấp dịch vụ!'
                });
            }

            const [reqRows] = await sequelize.query(
                `SELECT r.requirements
                 FROM bookings b
                 JOIN custom_tour_quotes q ON b.quote_id = q.quote_id
                 JOIN custom_tour_requests r ON q.request_id = r.request_id
                 WHERE b.departure_id = ?
                 ORDER BY b.booking_id DESC
                 LIMIT 1`,
                { replacements: [departure_id] }
            );
            const rawReq = reqRows.length > 0 ? reqRows[0].requirements : null;
            const needsDriver = doesCustomTourNeedDriver(depMeta.design_data, rawReq);
            const needsGuide = doesCustomTourNeedGuide(depMeta.design_data, rawReq);

            if (needsDriver && !depMeta.driver_id) {
                return res.status(400).json({
                    success: false,
                    message: 'Tour thiết kế riêng cần được phân công và lưu Tài xế ở mục Thiết lập Lịch trình trước khi tạo yêu cầu cung cấp dịch vụ!'
                });
            }
            if (needsGuide && !depMeta.guide_id) {
                return res.status(400).json({
                    success: false,
                    message: 'Tour thiết kế riêng có yêu cầu Hướng dẫn viên: vui lòng phân công và lưu HDV ở mục Thiết lập Lịch trình trước khi tạo yêu cầu cung cấp dịch vụ!'
                });
            }
        }

        
        // Generate code
        const code = 'YCT-' + Math.floor(Math.random() * 10000).toString().padStart(4, '0');
        
        const [groupRes] = await sequelize.query(
            `INSERT INTO service_request_groups (code, departure_id, request_type, passenger_count, created_by, status)
            VALUES (?, ?, 'INITIAL', ?, ?, 'PROCESSING')`,
            { replacements: [code, departure_id, safePaxCount, userId] }
        );
        
        const groupId = groupRes;
        
        // Split into child requests
        for (let i = 0; i < services.length; i++) {
            const svc = services[i];
            const childCode = `YC-${groupId}-${i+1}`;
            const content = JSON.stringify(svc.details);
            
            const [srInsertRes] = await sequelize.query(
                `INSERT INTO service_requests (departure_id, group_id, partner_id, requested_by, service_type, quantity, request_content, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')`,
                { replacements: [departure_id, groupId, svc.partner_id, userId, svc.service_type, svc.quantity, content] }
            );

            // Gửi thông báo đích danh cho đối tác được chỉ định (Chỉ tài khoản đối tác này nhận, không gửi đồng loạt)
            try {
                const [targetPartnerUser] = await sequelize.query(`
                    SELECT u.user_id, p.partner_name, t.tour_name, d.departure_date
                    FROM partners p
                    JOIN departures d ON d.departure_id = ?
                    JOIN tours t ON d.tour_id = t.tour_id
                    LEFT JOIN users u ON (u.email = p.email OR u.phone = p.phone OR u.full_name = p.partner_name OR (p.partner_id = 5 AND u.email = 'partner.muongthanh@travel.com')) AND u.role_id = 7
                    WHERE p.partner_id = ?
                    LIMIT 1
                `, { replacements: [departure_id, svc.partner_id] });

                if (targetPartnerUser.length > 0 && targetPartnerUser[0].user_id) {
                    const pu = targetPartnerUser[0];
                    const depDateStr = pu.departure_date ? new Date(pu.departure_date).toLocaleDateString('vi-VN') : 'Sắp tới';
                    const notifTitle = `🛎️ Yêu cầu dịch vụ mới [${svc.service_type}] #${srInsertRes || ''}`;
                    const notifContent = `Công ty TravelVN vừa gửi yêu cầu cung cấp dịch vụ ${svc.service_type} cho đoàn tour "${pu.tour_name}" (Khởi hành: ${depDateStr}). Vui lòng kiểm tra và xác nhận!`;

                    await sequelize.query(`
                        INSERT INTO notifications (user_id, type, target_role, title, content, departure_id, is_read, action_url, created_at)
                        VALUES (?, 'PARTNER_SERVICE_REQUEST', 'PARTNER', ?, ?, ?, 0, 'partner_requests', NOW())
                    `, { replacements: [pu.user_id, notifTitle, notifContent, departure_id] });
                }
            } catch (pNotifErr) {
                console.error('Lỗi gửi thông báo cho đối tác:', pNotifErr);
            }
        }
        
        notifyServiceRequestEvent('service_request_created', { groupId, departure_id });
        res.status(201).json({ success: true, message: 'Tạo yêu cầu thành công', data: { id: groupId } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
};

exports.createSupplement = async (req, res) => {
    const { id } = req.params; // base group id
    const { passenger_count, services } = req.body;
    
    try {
        const userId = req.user ? (req.user.user_id || req.user.id || 1) : 1;
        
        // Get base group
        const [groupRows] = await sequelize.query('SELECT * FROM service_request_groups WHERE id = ?', { replacements: [id] });
        if (groupRows.length === 0) return res.status(404).json({ success: false, message: 'Not found' });
        
        const baseGroup = groupRows[0];
        
        // Count how many supplements already exist for this parent to format code YCB-XXXX-01
        const [supplements] = await sequelize.query('SELECT count(*) as count FROM service_request_groups WHERE parent_id = ?', { replacements: [id] });
        const supplementCount = supplements[0].count + 1;
        const codeNum = supplementCount.toString().padStart(2, '0');
        
        const baseCodeNumber = baseGroup.code.replace('YCT-', '');
        const code = `YCB-${baseCodeNumber}-${codeNum}`;
        
        const [groupRes] = await sequelize.query(
            `INSERT INTO service_request_groups (code, departure_id, request_type, passenger_count, created_by, status, parent_id)
            VALUES (?, ?, 'SUPPLEMENT', ?, ?, 'PROCESSING', ?)`,
            { replacements: [code, baseGroup.departure_id, passenger_count, userId, baseGroup.id] }
        );
        
        const groupId = groupRes;
        
        for (let i = 0; i < services.length; i++) {
            const svc = services[i];
            const content = JSON.stringify(svc.details);
            
            const [srInsertRes] = await sequelize.query(
                `INSERT INTO service_requests (departure_id, group_id, partner_id, requested_by, service_type, quantity, request_content, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')`,
                { replacements: [baseGroup.departure_id, groupId, svc.partner_id, userId, svc.service_type, svc.quantity, content] }
            );

            // Gửi thông báo đích danh cho đối tác được chỉ định
            try {
                const [targetPartnerUser] = await sequelize.query(`
                    SELECT u.user_id, p.partner_name, t.tour_name, d.departure_date
                    FROM partners p
                    JOIN departures d ON d.departure_id = ?
                    JOIN tours t ON d.tour_id = t.tour_id
                    LEFT JOIN users u ON (u.email = p.email OR u.phone = p.phone OR u.full_name = p.partner_name OR (p.partner_id = 5 AND u.email = 'partner.muongthanh@travel.com')) AND u.role_id = 7
                    WHERE p.partner_id = ?
                    LIMIT 1
                `, { replacements: [baseGroup.departure_id, svc.partner_id] });

                if (targetPartnerUser.length > 0 && targetPartnerUser[0].user_id) {
                    const pu = targetPartnerUser[0];
                    const depDateStr = pu.departure_date ? new Date(pu.departure_date).toLocaleDateString('vi-VN') : 'Sắp tới';
                    const notifTitle = `🛎️ Yêu cầu dịch vụ bổ sung [${svc.service_type}] #${srInsertRes || ''}`;
                    const notifContent = `Công ty TravelVN vừa gửi yêu cầu bổ sung dịch vụ ${svc.service_type} cho tour "${pu.tour_name}" (Khởi hành: ${depDateStr}). Vui lòng kiểm tra và xác nhận!`;

                    await sequelize.query(`
                        INSERT INTO notifications (user_id, type, target_role, title, content, departure_id, is_read, action_url, created_at)
                        VALUES (?, 'PARTNER_SERVICE_REQUEST', 'PARTNER', ?, ?, ?, 0, 'partner_requests', NOW())
                    `, { replacements: [pu.user_id, notifTitle, notifContent, baseGroup.departure_id] });
                }
            } catch (pNotifErr) {
                console.error('Lỗi gửi thông báo cho đối tác:', pNotifErr);
            }
        }
        
        notifyServiceRequestEvent('service_request_supplement_created', { groupId, parentId: id });
        res.status(201).json({ success: true, message: 'Tạo yêu cầu bổ sung thành công', data: { id: groupId } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
};

exports.getMyPartnerRequests = async (req, res) => {
    try {
        const userId = req.user.user_id || req.user.id;
        
        const [u] = await sequelize.query(
            `SELECT u.partner_group, p.partner_id
             FROM users u
             LEFT JOIN partners p ON LOWER(TRIM(u.email)) = LOWER(TRIM(p.email))
             WHERE u.user_id = ?
             LIMIT 1`,
            { replacements: [userId] }
        );
        const partnerType = u[0]?.partner_group;
        const linkedPartnerId = u[0]?.partner_id || null;
        if (!partnerType && !linkedPartnerId) {
            return res.status(403).json({ success: false, message: 'You do not have a partner group assigned.' });
        }

        const filterSql = linkedPartnerId ? 'sr.partner_id = ?' : 'sr.service_type = ?';
        const filterParam = linkedPartnerId || partnerType;

        const q = `
            SELECT 
                sr.*, 
                g.code as group_code, g.created_at as group_created_at, g.request_type,
                d.departure_date, t.tour_name, p.partner_name, p.partner_type,
                pg.code as parent_code
            FROM service_requests sr
            JOIN service_request_groups g ON sr.group_id = g.id
            JOIN departures d ON sr.departure_id = d.departure_id
            JOIN tours t ON d.tour_id = t.tour_id
            JOIN partners p ON sr.partner_id = p.partner_id
            LEFT JOIN service_request_groups pg ON g.parent_id = pg.id
            WHERE ${filterSql}
            ORDER BY sr.created_at DESC
        `;
        
        const [rows] = await sequelize.query(q, { replacements: [filterParam] });
        
        const mapped = rows.map(r => ({
            ...r,
            request_content: typeof r.request_content === 'string' ? JSON.parse(r.request_content) : r.request_content
        }));
        
        res.status(200).json({ success: true, data: mapped });
    } catch(err) {
        console.error(err);
        res.status(500).json({ success: false, message: 'Server error', error: err.message });
    }
};

exports.acceptRequest = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.user_id || req.user.id;
        
        // Verify ownership/role
        const [u] = await sequelize.query(
            `SELECT u.partner_group, p.partner_id
             FROM users u
             LEFT JOIN partners p ON LOWER(TRIM(u.email)) = LOWER(TRIM(p.email))
             WHERE u.user_id = ?
             LIMIT 1`,
            { replacements: [userId] }
        );
        const partnerType = u[0]?.partner_group;
        const linkedPartnerId = u[0]?.partner_id || null;
        
        const [sr] = await sequelize.query('SELECT service_type, partner_id, group_id FROM service_requests WHERE request_id = ?', { replacements: [id] });
        if (sr.length === 0) return res.status(404).json({ success: false, message: 'Request not found' });
        
        if (linkedPartnerId ? Number(sr[0].partner_id) !== Number(linkedPartnerId) : sr[0].service_type !== partnerType) {
            return res.status(403).json({ success: false, message: 'Unauthorized for this service request' });
        }
        
        await sequelize.query(
            'UPDATE service_requests SET status = "Accepted", responded_by = ?, responded_at = NOW(), response_note = "" WHERE request_id = ?',
            { replacements: [userId, id] }
        );
        await syncGroupStatus(sr[0].group_id);

        // Bắn thông báo Realtime cho Nhân viên điều hành (STAFF)
        try {
            const [srInfo] = await sequelize.query(`
                SELECT sr.request_id, sr.requested_by, sr.service_type, sr.departure_id,
                       p.partner_name, t.tour_name, d.departure_date
                FROM service_requests sr
                JOIN departures d ON sr.departure_id = d.departure_id
                JOIN tours t ON d.tour_id = t.tour_id
                LEFT JOIN partners p ON sr.partner_id = p.partner_id
                WHERE sr.request_id = ?
            `, { replacements: [id] });

            if (srInfo.length > 0) {
                const info = srInfo[0];
                const pName = info.partner_name || 'Đối tác';
                const depDateStr = info.departure_date ? new Date(info.departure_date).toLocaleDateString('vi-VN') : '';
                await sequelize.query(`
                    INSERT INTO notifications (user_id, type, target_role, title, content, departure_id, is_read, action_url, created_at)
                    VALUES (?, 'PARTNER_ACCEPTED', 'STAFF', ?, ?, ?, 0, 'partner_requests', NOW())
                `, {
                    replacements: [
                        info.requested_by || null,
                        `✅ Đối tác đã chấp nhận dịch vụ [${info.service_type}]`,
                        `Đối tác "${pName}" đã XÁC NHẬN cung cấp dịch vụ ${info.service_type} cho đoàn "${info.tour_name}" (${depDateStr ? `Khởi hành: ${depDateStr}` : ''}) - Mã YC #${id}.`,
                        info.departure_id
                    ]
                });
            }
        } catch (notifErr) {
            console.error('Lỗi bắn notification acceptRequest:', notifErr);
        }
        
        notifyServiceRequestEvent('service_request_accepted', { requestId: id, groupId: sr[0].group_id });
        res.status(200).json({ success: true, message: 'Accepted successfully' });
    } catch(err) {
        console.error(err);
        res.status(500).json({ success: false, message: 'Server error', error: err.message });
    }
};

exports.rejectRequest = async (req, res) => {
    try {
        const { id } = req.params;
        const { reason } = req.body;
        const userId = req.user.user_id || req.user.id;
        
        if (!reason) return res.status(400).json({ success: false, message: 'Lý do từ chối là bắt buộc' });
        
        // Verify ownership/role
        const [u] = await sequelize.query(
            `SELECT u.partner_group, p.partner_id
             FROM users u
             LEFT JOIN partners p ON LOWER(TRIM(u.email)) = LOWER(TRIM(p.email))
             WHERE u.user_id = ?
             LIMIT 1`,
            { replacements: [userId] }
        );
        const partnerType = u[0]?.partner_group;
        const linkedPartnerId = u[0]?.partner_id || null;
        
        const [sr] = await sequelize.query('SELECT service_type, partner_id, group_id FROM service_requests WHERE request_id = ?', { replacements: [id] });
        if (sr.length === 0) return res.status(404).json({ success: false, message: 'Request not found' });
        
        if (linkedPartnerId ? Number(sr[0].partner_id) !== Number(linkedPartnerId) : sr[0].service_type !== partnerType) {
            return res.status(403).json({ success: false, message: 'Unauthorized for this service request' });
        }
        
        await sequelize.query(
            'UPDATE service_requests SET status = "Rejected", responded_by = ?, responded_at = NOW(), response_note = ? WHERE request_id = ?',
            { replacements: [userId, reason, id] }
        );
        await syncGroupStatus(sr[0].group_id);

        // Bắn thông báo Realtime cho Nhân viên điều hành (STAFF)
        try {
            const [srInfo] = await sequelize.query(`
                SELECT sr.request_id, sr.requested_by, sr.service_type, sr.departure_id,
                       p.partner_name, t.tour_name, d.departure_date
                FROM service_requests sr
                JOIN departures d ON sr.departure_id = d.departure_id
                JOIN tours t ON d.tour_id = t.tour_id
                LEFT JOIN partners p ON sr.partner_id = p.partner_id
                WHERE sr.request_id = ?
            `, { replacements: [id] });

            if (srInfo.length > 0) {
                const info = srInfo[0];
                const pName = info.partner_name || 'Đối tác';
                const depDateStr = info.departure_date ? new Date(info.departure_date).toLocaleDateString('vi-VN') : '';
                await sequelize.query(`
                    INSERT INTO notifications (user_id, type, target_role, title, content, departure_id, is_read, action_url, created_at)
                    VALUES (?, 'PARTNER_REJECTED', 'STAFF', ?, ?, ?, 0, 'partner_requests', NOW())
                `, {
                    replacements: [
                        info.requested_by || null,
                        `❌ Đối tác từ chối dịch vụ [${info.service_type}]`,
                        `Đối tác "${pName}" đã TỪ CHỐI dịch vụ ${info.service_type} cho đoàn "${info.tour_name}" (${depDateStr ? `Khởi hành: ${depDateStr}` : ''}) - Mã YC #${id}. Lý do: ${reason}. Vui lòng liên hệ nhà cung cấp khác!`,
                        info.departure_id
                    ]
                });
            }
        } catch (notifErr) {
            console.error('Lỗi bắn notification rejectRequest:', notifErr);
        }
        
        notifyServiceRequestEvent('service_request_rejected', { requestId: id, groupId: sr[0].group_id });
        res.status(200).json({ success: true, message: 'Rejected successfully' });
    } catch(err) {
        console.error(err);
        res.status(500).json({ success: false, message: 'Server error', error: err.message });
    }
};


exports.getPartnerSummary = async (req, res) => {
    try {
        const userId = req.user.user_id || req.user.id;
        const [u] = await sequelize.query(
            `SELECT u.partner_group, p.partner_id
             FROM users u
             LEFT JOIN partners p ON LOWER(TRIM(u.email)) = LOWER(TRIM(p.email))
             WHERE u.user_id = ?
             LIMIT 1`,
            { replacements: [userId] }
        );
        const partnerType = u[0]?.partner_group;
        const linkedPartnerId = u[0]?.partner_id || null;
        
        if (!partnerType && !linkedPartnerId) {
            return res.status(403).json({ success: false, message: 'You do not have a partner group assigned.' });
        }

        const filterSql = linkedPartnerId ? 'sr.partner_id = ?' : 'sr.service_type = ?';
        const filterParam = linkedPartnerId || partnerType;
        
        const q = `
            SELECT 
                sr.*, 
                g.code as group_code, g.request_type,
                d.departure_date, t.tour_name, p.partner_name
            FROM service_requests sr
            JOIN service_request_groups g ON sr.group_id = g.id
            JOIN departures d ON sr.departure_id = d.departure_id
            JOIN tours t ON d.tour_id = t.tour_id
            JOIN partners p ON sr.partner_id = p.partner_id
            WHERE ${filterSql}
        `;
        const [rows] = await sequelize.query(q, { replacements: [filterParam] });
        
        const summaryMap = {};
        const serviceIds = new Set();
        
        for (const r of rows) {
            if (r.status === 'Rejected') continue;
            
            let content;
            try {
                content = typeof r.request_content === 'string' ? JSON.parse(r.request_content) : r.request_content;
            } catch (e) { continue; }
            
            if (partnerType === 'HOTEL' && content && content.items) {
                for (const item of content.items) {
                    if (item.service_id) serviceIds.add(item.service_id);
                }
            }
            
            const groupKey = `${r.departure_id}_${r.partner_id}`;
            
            if (!summaryMap[groupKey]) {
                summaryMap[groupKey] = {
                    id: groupKey,
                    departure_id: r.departure_id,
                    tour_name: r.tour_name,
                    departure_date: r.departure_date,
                    partner_id: r.partner_id,
                    partner_name: r.partner_name,
                    requests: []
                };
            }
            
            summaryMap[groupKey].requests.push({
                request_id: r.request_id,
                code: r.group_code,
                request_type: r.request_type,
                quantity: r.quantity || 0,
                status: r.status,
                created_at: r.created_at,
                items: content?.items || []
            });
        }
        
        if (partnerType === 'HOTEL' && serviceIds.size > 0) {
            const [rooms] = await sequelize.query(`SELECT service_id, service_name FROM services WHERE service_id IN (?)`, { replacements: [[...serviceIds]] });
            const roomMap = {};
            for (const rm of rooms) roomMap[rm.service_id] = rm.service_name;
            
            for (const key in summaryMap) {
                for (const req of summaryMap[key].requests) {
                    for (const item of req.items) {
                        if (item.service_id && roomMap[item.service_id]) {
                            item.service_name = roomMap[item.service_id];
                        }
                    }
                }
            }
        }
        
        const result = Object.values(summaryMap).sort((a,b) => new Date(a.departure_date) - new Date(b.departure_date));
        
        res.status(200).json({ success: true, partnerType, data: result });
    } catch(err) {
        console.error(err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};
