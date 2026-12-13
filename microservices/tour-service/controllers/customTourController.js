const sequelize = require('../config/database');
const { sendBookingConfirmationEmail } = require('../utils/emailService');
const { broadcastRealtime } = require('../../shared/realtimeNotifier');
const { resolveUploadedFileUrl } = require('../../shared-cloudinary');

const notifyRequestChange = (type, data = {}) => {
    broadcastRealtime('realtime:request', { type, ...data });
    broadcastRealtime('realtime:notification', { type, ...data });
    broadcastRealtime('realtime:dashboard', { type, ...data });
};

/**
 * Insert a customer-facing notification when staff sends a custom tour quote or official design.
 */
async function notifyCustomTourCustomer({ requestId = null, quoteId = null, kind = 'quote', quotedPrice = null } = {}) {
    try {
        let rows = [];
        if (requestId) {
            const [res] = await sequelize.query(
                `SELECT request_id, customer_id, destination, quoted_price FROM custom_tour_requests WHERE request_id = ? LIMIT 1`,
                { replacements: [requestId] }
            );
            rows = res;
        } else if (quoteId) {
            const [res] = await sequelize.query(
                `SELECT r.request_id, r.customer_id, r.destination, COALESCE(q.quote_price, r.quoted_price) AS quoted_price
                 FROM custom_tour_quotes q
                 JOIN custom_tour_requests r ON q.request_id = r.request_id
                 WHERE q.quote_id = ? LIMIT 1`,
                { replacements: [quoteId] }
            );
            rows = res;
        }
        const info = rows[0];
        if (!info || !info.customer_id) return;

        const dest = info.destination || 'theo yêu cầu';
        const priceVal = Number(quotedPrice ?? info.quoted_price ?? 0);
        const priceStr = priceVal > 0 ? ` (Giá dự kiến: ${priceVal.toLocaleString('vi-VN')} đ/khách)` : '';
        const isDesign = kind === 'design';
        const notifType = isDesign ? 'CUSTOM_TOUR_DESIGN_SENT' : 'CUSTOM_TOUR_QUOTE_SENT';
        const title = isDesign
            ? '📋 Đã có bản thiết kế Tour riêng chính thức'
            : '💰 Bạn nhận được báo giá Tour thiết kế riêng mới';
        const content = isDesign
            ? `Nhân viên TravelVN vừa gửi bản thiết kế lịch trình & báo giá chính thức cho yêu cầu #${info.request_id} (${dest})${priceStr}. Vui lòng kiểm tra và xác nhận!`
            : `Nhân viên TravelVN vừa gửi phương án báo giá cho yêu cầu #${info.request_id} (${dest})${priceStr}. Vui lòng xem chi tiết và phản hồi!`;

        const actionUrl = `/my-quotes?requestId=${info.request_id}`;

        await sequelize.query(
            `INSERT INTO notifications (user_id, type, target_role, title, content, is_read, action_url, created_at)
             VALUES (?, ?, 'CUSTOMER', ?, ?, 0, ?, NOW())`,
            { replacements: [info.customer_id, notifType, title, content, actionUrl] }
        );
    } catch (err) {
        console.error('Lỗi tạo thông báo tour riêng cho khách hàng:', err.message);
    }
}

/**
 * Insert a staff/manager-facing notification for custom tour workflow events.
 */
async function notifyCustomTourRole({ userId = null, targetRole, type, title, content, actionUrl }) {
    try {
        await sequelize.query(
            `INSERT INTO notifications (user_id, type, target_role, title, content, is_read, action_url, created_at)
             VALUES (?, ?, ?, ?, ?, 0, ?, NOW())`,
            { replacements: [userId, type, targetRole, title, content, actionUrl] }
        );
    } catch (err) {
        console.error('Lỗi tạo thông báo tour riêng cho nhân viên/quản lý:', err.message);
    }
}

exports.createCustomRequest = async (req, res) => {
    try {
        const customerId = req.user?.id || req.user?.userId || req.user?.user_id;
        const {
            destination,
            departure_date,
            return_date,
            people_count,
            budget,
            preferences // Rổ sở thích dạng Object (JSON) từ Frontend gửi lên
        } = req.body;

        if (!customerId) {
            return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để gửi yêu cầu!' });
        }

        const depDate = departure_date || req.body.expected_departure_date || null;
        if (!depDate) {
            return res.status(400).json({ success: false, message: 'Vui lòng chọn ngày khởi hành dự kiến!' });
        }

        // Quy định thời gian thiết kế tour riêng: tối thiểu 10 ngày trước ngày khởi hành
        const todayVN = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
        todayVN.setHours(0, 0, 0, 0);
        const depDateObj = new Date(String(depDate).split('T')[0] + 'T00:00:00');
        const diffDays = Math.ceil((depDateObj.getTime() - todayVN.getTime()) / (1000 * 60 * 60 * 24));
        if (Number.isNaN(diffDays) || diffDays < 10) {
            return res.status(400).json({
                success: false,
                message: 'Ngày khởi hành dự kiến cho tour thiết kế riêng phải cách hiện tại tối thiểu 10 ngày để đảm bảo thời gian báo giá và đặt dịch vụ!'
            });
        }

        const retDate = return_date || null;
        const count = people_count || ((req.body.num_adults || 0) + (req.body.num_children || 0)) || 1;
        const estBudget = budget || req.body.estimated_budget || 0;
        const reqObject = preferences || { note: req.body.note || '' };

        const requirementsString = JSON.stringify(reqObject);

        // Lưu vào cơ sở dữ liệu
        await sequelize.query(`
            INSERT INTO custom_tour_requests 
            (customer_id, destination, departure_date, return_date, people_count, budget, requirements, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')
        `, {
            replacements: [
                customerId, destination || 'Chưa chọn', depDate, retDate,
                count, estBudget, requirementsString
            ]
        });

        notifyRequestChange('create_request');
        await notifyCustomTourRole({
            targetRole: 'STAFF',
            type: 'CUSTOM_TOUR_NEW_REQUEST',
            title: '📩 Yêu cầu thiết kế Tour riêng mới',
            content: `Khách hàng vừa gửi yêu cầu thiết kế tour đi ${destination || 'theo yêu cầu'} (${count} khách). Vui lòng kiểm tra và báo giá!`,
            actionUrl: 'tour_requests_pending'
        });

        res.status(201).json({
            success: true,
            message: 'Đã gửi yêu cầu thiết kế Tour thành công! Chuyên viên của chúng tôi sẽ liên hệ sớm.'
        });
    } catch (error) {
        console.error("Lá»—i khi táº¡o Custom Tour Request:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
// 1. Láº¥y danh sĂ¡ch yĂªu cáº§u (DĂ nh cho NhĂ¢n viĂªn/Admin)
exports.getAllRequests = async (req, res) => {
    try {
        // Sá»­a c.user_id thĂ nh c.customer_id cho khá»›p vá»›i hĂ¬nh áº£nh báº£ng dá»¯ liá»‡u cá»§a báº¡n
        const [requests] = await sequelize.query(`
            SELECT c.*, u.full_name as customer_name, u.phone as customer_phone
            FROM custom_tour_requests c
            LEFT JOIN users u ON c.customer_id = u.user_id
            ORDER BY c.created_at DESC
        `);

        const formattedRequests = requests.map(req => ({
            ...req,
            // Äáº£m báº£o parse Ä‘Ăºng requirements (tĂ¹y theo cá»™t báº¡n lÆ°u JSON lĂ  preferences hay requirements)
            preferences: (() => { try { return typeof req.requirements === 'string' ? JSON.parse(req.requirements) : (req.requirements || {}); } catch(e) { return {}; } })()
        }));

        res.status(200).json({ success: true, data: formattedRequests });
    } catch (error) {
        console.error("Lá»—i láº¥y danh sĂ¡ch yĂªu cáº§u:", error);
        res.status(500).json({ success: false, message: 'Lá»—i server' });
    }
};

// 2. NhĂ¢n viĂªn cáº­p nháº­t YĂªu cáº§u (DĂ¹ng chung cho LÆ°u NhĂ¡p vĂ  Gá»­i BĂ¡o giĂ¡)
exports.quoteRequest = async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const { id } = req.params;
        const staffId = req.user?.id || req.user?.userId || req.user?.user_id;

        // Frontend truyá»n thĂªm approval_status (Pending hoáº·c Pending_Approval)
        const { base_cost, quoted_price, markup_percent, proposed_itinerary, staff_note, approval_status } = req.body;

        // Tráº¡ng thĂ¡i máº·c Ä‘á»‹nh náº¿u frontend khĂ´ng gá»­i lĂ  Pending (NhĂ¡p)
        const currentApprovalStatus = approval_status || 'Pending';

        // 1. Cáº­p nháº­t tráº¡ng thĂ¡i YĂªu cáº§u gá»‘c thĂ nh 'Processing' (Äang xá»­ lĂ½ ná»™i bá»™)
        await sequelize.query(`
            UPDATE custom_tour_requests SET status = 'Processing' WHERE request_id = ?
        `, { replacements: [id], transaction });

        // 2. Kiá»ƒm tra xem cĂ³ báº£n bĂ¡o giĂ¡ nĂ o Ä‘ang lĂ  NhĂ¡p (Pending) hoáº·c Ä‘ang bá»‹ Quáº£n lĂ½ báº¯t sá»­a (Rejected) khĂ´ng
        const [existingQuotes] = await sequelize.query(`
            SELECT quote_id FROM custom_tour_quotes 
            WHERE request_id = ? AND approval_status IN ('Pending', 'Pending_Approval', 'Rejected', 'Customer_Revision')
            ORDER BY quote_id DESC LIMIT 1
        `, { replacements: [id], transaction });

        if (existingQuotes.length > 0) {
            // Update báº£n thiáº¿t káº¿ hiá»‡n táº¡i vĂ  chuyá»ƒn tráº¡ng thĂ¡i (lĂªn Pending_Approval náº¿u nhĂ¢n viĂªn báº¥m gá»­i)
            await sequelize.query(`
                UPDATE custom_tour_quotes 
                SET staff_id = ?, base_cost = ?, markup_percent = ?, quote_price = ?, itinerary = ?, staff_note = ?, approval_status = ?
                WHERE quote_id = ?
            `, { replacements: [staffId, base_cost || 0, markup_percent || 20, quoted_price || 0, proposed_itinerary || '', staff_note || '', currentApprovalStatus, existingQuotes[0].quote_id], transaction });
        } else {
            // Táº¡o báº£n bĂ¡o giĂ¡ má»›i (Version má»›i)
            await sequelize.query(`
                INSERT INTO custom_tour_quotes (request_id, staff_id, base_cost, markup_percent, quote_price, itinerary, staff_note, approval_status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `, { replacements: [id, staffId, base_cost || 0, markup_percent || 20, quoted_price || 0, proposed_itinerary || '', staff_note || '', currentApprovalStatus], transaction });
        }

        await transaction.commit();
        notifyRequestChange('update');
        res.status(200).json({ success: true, message: currentApprovalStatus === 'Pending_Approval' ? 'ÄĂ£ gá»­i quáº£n lĂ½ phĂª duyá»‡t!' : 'ÄĂ£ lÆ°u nhĂ¡p báº£n thiáº¿t káº¿!' });
    } catch (error) {
        await transaction.rollback();
        res.status(500).json({ success: false, message: error.message });
    }
};

// 3. Quáº£n lĂ½ DUYá»†T báº£n thiáº¿t káº¿
exports.approveRequest = async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const { id } = req.params;
        const managerId = req.user?.id || req.user?.userId || req.user?.user_id;

        await sequelize.query(`UPDATE custom_tour_requests SET status = 'Processing' WHERE request_id = ?`, { replacements: [id], transaction });

        // CHĂ Ă ÄIá»‚M NĂ€Y: Chá»‰ duyá»‡t nhá»¯ng báº£n Ä‘ang 'Pending_Approval'
        await sequelize.query(`
            UPDATE custom_tour_quotes SET approval_status = 'Approved', manager_id = ? 
            WHERE request_id = ? AND approval_status = 'Pending_Approval'
        `, { replacements: [managerId, id], transaction });

        await transaction.commit();
        notifyRequestChange('update');
        res.status(200).json({ success: true, message: 'ÄĂ£ duyá»‡t bĂ¡o giĂ¡!' });
    } catch (error) {
        await transaction.rollback();
        res.status(500).json({ success: false, message: error.message });
    }
};

// 4. Quáº£n lĂ½ Tá»ª CHá»I báº£n thiáº¿t káº¿
exports.rejectRequest = async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const { id } = req.params;
        const { note } = req.body;
        const managerId = req.user?.id || req.user?.userId || req.user?.user_id;

        await sequelize.query(`UPDATE custom_tour_requests SET status = 'Processing' WHERE request_id = ?`, { replacements: [id], transaction });

        // TÆ°Æ¡ng tá»±, chá»‰ tá»« chá»‘i nhá»¯ng báº£n Ä‘ang 'Pending_Approval'
        await sequelize.query(`
            UPDATE custom_tour_quotes SET approval_status = 'Rejected', manager_id = ?, manager_note = ? 
            WHERE request_id = ? AND approval_status = 'Pending_Approval'
        `, { replacements: [managerId, note, id], transaction });

        await transaction.commit();
        notifyRequestChange('update');
        res.status(200).json({ success: true, message: 'ÄĂ£ tá»« chá»‘i vĂ  báº¯t lĂ m láº¡i!' });
    } catch (error) {
        await transaction.rollback();
        res.status(500).json({ success: false, message: error.message });
    }
};
// Láº¥y danh sĂ¡ch yĂªu cáº§u cá»§a 1 khĂ¡ch hĂ ng cá»¥ thá»ƒ
// Láº¥y danh sĂ¡ch cho NhĂ¢n viĂªn (JOIN láº¥y báº£n bĂ¡o giĂ¡ má»›i nháº¥t)
// 1. Láº¥y danh sĂ¡ch cho NhĂ¢n viĂªn/Admin (Láº¥y dá»¯ liá»‡u tá»« Request, join láº¥y báº£n Quote má»›i nháº¥t)
exports.getAllRequests = async (req, res) => {
    try {
        const [requests] = await sequelize.query(`
            SELECT 
                r.request_id, r.customer_id, r.destination, r.departure_date, r.return_date, 
                r.people_count, r.budget,
                r.requirements,
                r.status, r.created_at,
                u.full_name as customer_name, u.phone as customer_phone,
                q.quote_id, q.base_cost, q.markup_percent, q.quote_price as quoted_price, 
                q.itinerary as proposed_itinerary, q.staff_note, q.manager_note, q.customer_note, q.approval_status,
                q.price_breakdown
            FROM custom_tour_requests r
            LEFT JOIN users u ON r.customer_id = u.user_id
            LEFT JOIN (
                SELECT q1.* FROM custom_tour_quotes q1
                INNER JOIN (SELECT MAX(quote_id) as max_id FROM custom_tour_quotes GROUP BY request_id) q2 
                ON q1.quote_id = q2.max_id
            ) q ON r.request_id = q.request_id
            ORDER BY r.created_at DESC
        `);

        const formattedRequests = requests.map(req => ({
            ...req,
            preferences: (() => {
                try {
                    return typeof req.requirements === 'string' ? JSON.parse(req.requirements) : (req.requirements || {});
                } catch {
                    return {};
                }
            })()
        }));

        res.status(200).json({ success: true, data: formattedRequests });
    } catch (error) {
        console.error("Lá»—i getAllRequests:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// 2. Láº¥y danh sĂ¡ch cho KhĂ¡ch hĂ ng (Chá»‰ láº¥y nhá»¯ng thĂ´ng tin cáº§n thiáº¿t)
// GET /api/custom-tours/requests (DĂ nh cho Staff xem cĂ¡c thiáº¿t káº¿ cá»§a mĂ¬nh)
exports.getCustomerRequests = async (req, res) => {
    try {
        const { customerId } = req.params;
        const userId = req.user?.id || req.user?.user_id;
        const roleId = Number(req.user?.role_id || req.user?.role || 6);
        const isStaffOrAdmin = [1, 2, 3, 4].includes(roleId);

        if (!isStaffOrAdmin && userId && String(customerId) !== String(userId)) {
            return res.status(403).json({ success: false, message: 'Bạn không có quyền xem yêu cầu tour của người khác!' });
        }

        const [requests] = await sequelize.query(`
            SELECT 
                -- 1. Láº¤Y Äáº¦Y Äá»¦ THĂ”NG TIN YĂU Cáº¦U Gá»C Cá»¦A KHĂCH HĂ€NG
                r.request_id, 
                r.customer_id,
                r.destination, 
                r.departure_date,   -- đŸ‘ˆ Kháº¯c phá»¥c lá»—i Invalid Date
                r.return_date,      -- đŸ‘ˆ Kháº¯c phá»¥c lá»—i Invalid Date
                r.people_count, 
                r.budget,           -- đŸ‘ˆ Kháº¯c phá»¥c lá»—i NgĂ¢n sĂ¡ch 0 Ä‘
                r.requirements,
                r.status, 
                r.created_at,
                
                -- 2. LẤY THÔNG TIN BẢN BÁO GIÁ MỚI NHẤT (NẾU CÓ)
                q.quote_id,
                q.quote_price AS quoted_price, 
                q.itinerary AS proposed_itinerary, 
                q.staff_note, 
                q.manager_note, 
                q.approval_status,
                q.price_breakdown
            FROM custom_tour_requests r
            LEFT JOIN (
                SELECT q1.* FROM custom_tour_quotes q1
                INNER JOIN (SELECT MAX(quote_id) AS max_id FROM custom_tour_quotes GROUP BY request_id) q2 
                ON q1.quote_id = q2.max_id
            ) q ON r.request_id = q.request_id
            WHERE r.customer_id = ? 
            ORDER BY r.created_at DESC
        `, { replacements: [customerId] });

        res.status(200).json({ success: true, data: requests });
    } catch (error) {
        console.error("Lá»—i getCustomerRequests:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
// 3. THĂM HĂ€M Láº¤Y DANH SĂCH CHO NHĂ‚N VIĂN THIáº¾T Káº¾ (getStaffPendingTours)
exports.getStaffPendingTours = async (req, res) => {
    try {
        const [tours] = await sequelize.query(`
            SELECT 
                q.quote_id, q.request_id, q.base_cost, q.markup_percent, q.quote_price AS quoted_price, 
                q.itinerary AS proposed_itinerary, q.approval_status, q.manager_note, q.staff_note, q.created_at,
                r.destination, r.departure_date, r.return_date, r.people_count, r.budget, r.requirements, r.status,
                u.full_name AS customer_name
            FROM custom_tour_quotes q
            INNER JOIN (
                SELECT request_id, MAX(quote_id) AS max_id FROM custom_tour_quotes GROUP BY request_id
            ) latest_q ON q.quote_id = latest_q.max_id
            INNER JOIN custom_tour_requests r ON q.request_id = r.request_id
            INNER JOIN users u ON r.customer_id = u.user_id
            ORDER BY q.created_at DESC
        `);
        res.status(200).json({ success: true, data: tours });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
// 5. Gá»­i thĂ´ng bĂ¡o cĂ³ bĂ¡o giĂ¡ cho khĂ¡ch hĂ ng
exports.sendNotification = async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const { id } = req.params;

        const [latestQuote] = await sequelize.query(`
            SELECT quote_id, approval_status FROM custom_tour_quotes WHERE request_id = ? ORDER BY quote_id DESC LIMIT 1
        `, { replacements: [id], transaction });

        if (latestQuote.length === 0) {
            await transaction.rollback();
            return res.status(400).json({ success: false, message: 'ChÆ°a cĂ³ báº£n bĂ¡o giĂ¡ nĂ o!' });
        }

        // Cáº­p nháº­t tráº¡ng thĂ¡i chi tiáº¿t vĂ o báº£ng QUOTES
        await sequelize.query(`
            UPDATE custom_tour_quotes SET approval_status = 'Quote_Sent' WHERE quote_id = ? 
        `, { replacements: [latestQuote[0].quote_id], transaction });

        // Báº£ng REQUESTS chá»‰ giá»¯ tráº¡ng thĂ¡i 'Processing' (Ä ang xá»­ lĂ½)
        await sequelize.query(`
            UPDATE custom_tour_requests SET status = 'Processing' WHERE request_id = ?
        `, { replacements: [id], transaction });

        await transaction.commit();
        await notifyCustomTourCustomer({ requestId: id, quoteId: latestQuote[0].quote_id, kind: 'quote' });
        notifyRequestChange('quote_sent', { requestId: id });
        res.status(200).json({ success: true, message: 'Ä Ă£ gá»­i bĂ¡o giĂ¡ má»›i nháº¥t cho khĂ¡ch hĂ ng!' });
    } catch (error) {
        await transaction.rollback();
        res.status(500).json({ success: false, message: error.message });
    }
};

// 6. Cáº­p nháº­t pháº£n há»“i tá»« khĂ¡ch hĂ ng (Chá»‘t tour hoáº·c YĂªu cáº§u sá»­a)
exports.updateCustomerAction = async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const id = req.params.id || req.params.quoteId;
        const rawStatus = req.body.status || req.body.action || 'Customer_Accepted';
        const finalStatus = (rawStatus === 'Accept' || rawStatus === 'Accepted' || rawStatus === 'Customer_Accepted') ? 'Customer_Accepted' : rawStatus;
        const customer_note = req.body.customer_note || req.body.notes || '';

        // 1. Tìm bản Quote phù hợp
        let latestQuote;
        if (req.params.quoteId) {
            [latestQuote] = await sequelize.query(`
                SELECT q.quote_id, q.request_id, r.customer_id 
                FROM custom_tour_quotes q
                JOIN custom_tour_requests r ON q.request_id = r.request_id
                WHERE q.quote_id = ?
            `, { replacements: [req.params.quoteId], transaction });
        } else {
            [latestQuote] = await sequelize.query(`
                SELECT q.quote_id, q.request_id, r.customer_id 
                FROM custom_tour_quotes q
                JOIN custom_tour_requests r ON q.request_id = r.request_id
                WHERE q.request_id = ? ORDER BY q.quote_id DESC LIMIT 1
            `, { replacements: [req.params.id], transaction });
        }

        if (latestQuote.length > 0) {
            const userId = req.user?.id || req.user?.user_id;
            const roleId = Number(req.user?.role_id || req.user?.role || 6);
            const isStaffOrAdmin = [1, 2, 3, 4].includes(roleId);

            if (!isStaffOrAdmin && userId && latestQuote[0].customer_id && String(latestQuote[0].customer_id) !== String(userId)) {
                await transaction.rollback();
                return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện thao tác trên yêu cầu tour của người khác!' });
            }

            const quoteId = latestQuote[0].quote_id;
            const targetReqId = latestQuote[0].request_id;

            await sequelize.query(`
                UPDATE custom_tour_quotes SET approval_status = ?, customer_note = ? WHERE quote_id = ?
            `, { replacements: [finalStatus, customer_note, quoteId], transaction });

            await sequelize.query(`
                UPDATE custom_tour_requests SET status = ? WHERE request_id = ?
            `, { replacements: [finalStatus, targetReqId], transaction });
        } else {
            // Trường hợp chưa có bản quote nào trong custom_tour_quotes nhưng request có tồn tại
            const [targetReq] = await sequelize.query(`
                SELECT request_id, customer_id FROM custom_tour_requests WHERE request_id = ?
            `, { replacements: [id], transaction });

            if (targetReq.length > 0) {
                const userId = req.user?.id || req.user?.user_id;
                const roleId = Number(req.user?.role_id || req.user?.role || 6);
                const isStaffOrAdmin = [1, 2, 3, 4].includes(roleId);

                if (!isStaffOrAdmin && userId && targetReq[0].customer_id && String(targetReq[0].customer_id) !== String(userId)) {
                    await transaction.rollback();
                    return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện thao tác trên yêu cầu tour của người khác!' });
                }

                await sequelize.query(`
                    UPDATE custom_tour_requests SET status = ? WHERE request_id = ?
                `, { replacements: [finalStatus, targetReq[0].request_id], transaction });
            }
        }

        await transaction.commit();
        notifyRequestChange('update');

        try {
            const [reqInfoRows] = await sequelize.query(
                `SELECT request_id, destination FROM custom_tour_requests WHERE request_id = ? LIMIT 1`,
                { replacements: [id] }
            );
            const reqInfo = reqInfoRows[0] || {};
            const reqIdDisplay = reqInfo.request_id || id;
            const destDisplay = reqInfo.destination ? ` (${reqInfo.destination})` : '';
            const isAccepted = finalStatus === 'Customer_Accepted';
            await notifyCustomTourRole({
                targetRole: 'STAFF',
                type: isAccepted ? 'CUSTOM_TOUR_CUSTOMER_ACCEPTED' : 'CUSTOM_TOUR_CUSTOMER_REVISION',
                title: isAccepted
                    ? '✅ Khách hàng đã đồng ý phương án Tour riêng'
                    : '📝 Khách hàng yêu cầu chỉnh sửa Tour riêng',
                content: isAccepted
                    ? `Khách hàng đã đồng ý phương án cho yêu cầu #${reqIdDisplay}${destDisplay}${customer_note ? ` — Ghi chú: ${customer_note}` : '.'}`
                    : `Khách hàng yêu cầu điều chỉnh cho yêu cầu #${reqIdDisplay}${destDisplay}${customer_note ? `: "${customer_note}"` : '. Vui lòng kiểm tra!'}`,
                actionUrl: isAccepted ? 'tour_requests' : 'tour_requests_revision'
            });
        } catch (notifErr) {
            console.error('Lỗi gửi thông báo phản hồi khách hàng:', notifErr.message);
        }

        res.status(200).json({ success: true, message: 'Cập nhật phản hồi thành công!' });
    } catch (error) {
        await transaction.rollback();
        res.status(500).json({ success: false, message: error.message });
    }
};
exports.getDestinationExtraServices = async (req, res) => {
    try {
        const { destination } = req.params;

        const normalizeVn = (str) =>
            String(str || '')
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/[đĐ]/g, 'd')
                .toLowerCase()
                .trim();

        // 1. Tìm danh sách destination_id khớp không dấu (hỗ trợ cả "Da Lat", "Đà Lạt", hoặc chuỗi nhiều tỉnh)
        let destIds = [];
        const hasValidDestParam = destination && destination !== 'undefined' && destination !== 'null' && String(destination).trim() !== '';
        if (hasValidDestParam) {
            const normQuery = normalizeVn(destination);
            const [allDests] = await sequelize.query(`SELECT destination_id, destination_name FROM destinations`);
            destIds = allDests
                .filter((d) => {
                    const normName = normalizeVn(d.destination_name);
                    if (!normName || !normQuery) return false;
                    return normQuery.includes(normName) || normName.includes(normQuery);
                })
                .map((d) => d.destination_id);
        }

        const placeholders = destIds.map(() => '?').join(', ');

        // 2. Điểm tham quan (Places) — chỉ trả về đúng điểm thuộc tỉnh đã chọn
        let places = [];
        if (destIds.length > 0) {
            const [placeRows] = await sequelize.query(`
                SELECT 
                    place_id,
                    CONCAT('place_', place_id) AS id,
                    CASE 
                        WHEN category = 'Tham quan' THEN '🎟️ Tham quan' 
                        WHEN category = 'Vui chơi' THEN '🎡 Vui chơi' 
                        ELSE '🍽️ Ăn uống' 
                    END AS type,
                    place_name AS name,
                    category,
                    COALESCE(estimated_price, 0) AS price,
                    description,
                    image_url
                FROM places 
                WHERE status = 'Active' AND destination_id IN (${placeholders})
                ORDER BY category, place_name
            `, { replacements: destIds });
            places = placeRows;
        }

        // 3. Khách sạn / Lưu trú (Accommodations)
        const [accommodations] = await sequelize.query(`
            SELECT 
                s.service_id,
                CONCAT('srv_', s.service_id) AS id,
                '🏨 Lưu trú' AS type,
                CASE 
                    WHEN p.partner_name IS NOT NULL AND p.partner_name != '' 
                    THEN CONCAT(p.partner_name, ' - ', s.service_name)
                    ELSE s.service_name 
                END AS service_name,
                CASE 
                    WHEN p.partner_name IS NOT NULL AND p.partner_name != '' 
                    THEN CONCAT(p.partner_name, ' - ', s.service_name)
                    ELSE s.service_name 
                END AS name,
                s.service_type,
                COALESCE(s.base_cost, s.selling_price, 0) AS price,
                s.base_cost,
                s.selling_price,
                p.partner_name,
                s.description,
                s.image_url
            FROM services s
            LEFT JOIN partners p ON s.partner_id = p.partner_id
            WHERE s.status = 'Active' AND s.service_type IN ('Khách sạn', 'Hotel', 'Accommodation')
            ${destIds.length > 0 ? `AND (s.destination_id IN (${placeholders}) OR s.destination_id IS NULL)` : ''}
            ORDER BY s.base_cost ASC, s.selling_price ASC
        `, { replacements: destIds.length > 0 ? destIds : [] });

        // 4. Phương tiện di chuyển (Transports)
        const [transports] = await sequelize.query(`
            SELECT 
                s.service_id,
                CONCAT('srv_', s.service_id) AS id,
                '🚗 Di chuyển' AS type,
                CASE 
                    WHEN vsd.vehicle_model IS NOT NULL AND vsd.vehicle_model != '' 
                    THEN CONCAT(vsd.vehicle_model, ' (', COALESCE(vsd.seat_capacity, 4), ' chỗ)')
                    ELSE s.service_name 
                END AS service_name,
                CASE 
                    WHEN vsd.vehicle_model IS NOT NULL AND vsd.vehicle_model != '' 
                    THEN CONCAT(vsd.vehicle_model, ' (', COALESCE(vsd.seat_capacity, 4), ' chỗ)')
                    ELSE s.service_name 
                END AS name,
                s.service_type,
                COALESCE(s.base_cost, s.selling_price, 0) AS price,
                s.base_cost,
                s.selling_price,
                vsd.seat_capacity AS capacity,
                vsd.vehicle_model,
                s.description,
                s.image_url
            FROM services s
            LEFT JOIN vehicle_service_details vsd ON s.service_id = vsd.service_id
            WHERE s.status = 'Active' AND s.service_type IN ('Xe vận chuyển', 'Transport', 'Vehicle', 'Vé máy bay', 'Flight')
            ORDER BY s.base_cost ASC, s.selling_price ASC
        `);

        res.status(200).json({ 
            success: true, 
            data: { 
                sightseeing: places, 
                accommodation: accommodations, 
                transport: transports 
            } 
        });
    } catch (error) {
        console.error("Lỗi getDestinationExtraServices:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
// POST /api/custom-tours/quotes/:quoteId/book
exports.bookCustomTourQuote = async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const { quoteId } = req.params;
        const customerId = req.user?.id || req.user?.userId || req.user?.user_id;
        const { payment_method = 'VNPAY', notes } = req.body;

        if (!customerId) {
            await transaction.rollback();
            return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để đặt tour!' });
        }

        const [quotes] = await sequelize.query(`
            SELECT q.*, r.customer_id, r.people_count, r.destination, r.departure_date, r.return_date, r.requirements
            FROM custom_tour_quotes q
            INNER JOIN custom_tour_requests r ON q.request_id = r.request_id
            WHERE q.quote_id = ?
        `, { replacements: [quoteId], transaction });

        if (quotes.length === 0) {
            await transaction.rollback();
            return res.status(404).json({ success: false, message: 'Không tìm thấy bản báo giá!' });
        }
        const quote = quotes[0];

        const roleId = Number(req.user?.role_id || req.user?.role || 6);
        const isStaffOrAdmin = [1, 2, 3, 4].includes(roleId);
        if (!isStaffOrAdmin && Number(quote.customer_id) !== Number(customerId)) {
            await transaction.rollback();
            return res.status(403).json({ success: false, message: 'Bạn không có quyền đặt báo giá này!' });
        }

        // Quy định thời hạn chốt đặt báo giá tour riêng: còn tối thiểu 5 ngày trước khởi hành
        if (quote.departure_date) {
            const todayVN = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
            todayVN.setHours(0, 0, 0, 0);
            const depDateObj = new Date(String(quote.departure_date).split('T')[0] + 'T00:00:00');
            const diffDays = Math.ceil((depDateObj.getTime() - todayVN.getTime()) / (1000 * 60 * 60 * 24));
            if (!Number.isNaN(diffDays) && diffDays < 5) {
                await transaction.rollback();
                return res.status(400).json({
                    success: false,
                    message: 'Báo giá đã quá hạn giữ chỗ (còn dưới 5 ngày trước ngày khởi hành). Vui lòng gửi yêu cầu thiết kế mới!'
                });
            }
        }

        // 2. CẬP NHẬT TRẠNG THÁI
        await sequelize.query(`UPDATE custom_tour_quotes SET approval_status = 'Customer_Accepted' WHERE quote_id = ?`, { replacements: [quoteId], transaction });
        await sequelize.query(`UPDATE custom_tour_requests SET status = 'Completed' WHERE request_id = ?`, { replacements: [quote.request_id], transaction });

        // 3. TẠO TOUR TRONG BẢNG TOURS
        const tourName = `Tour Thiết Kế: ${quote.destination}`;
        const itineraryJson = typeof quote.itinerary === 'string' ? quote.itinerary : JSON.stringify(quote.itinerary);
        const [tourResult] = await sequelize.query(`
            INSERT INTO tours (tour_name, destination, base_price, status, created_by, design_data, is_custom)
            VALUES (?, ?, ?, 'Active', ?, ?, 1)
        `, {
            replacements: [tourName, quote.destination, quote.quote_price, quote.staff_id, itineraryJson],
            transaction
        });
        const newTourId = tourResult?.insertId ?? (typeof tourResult === 'number' ? tourResult : tourResult[0]);

        // 4. TẠO DEPARTURE TRONG BẢNG DEPARTURES (Tour riêng tự động Confirmed vận hành để đẩy thẳng sang tạo yêu cầu dịch vụ)
        const [departureResult] = await sequelize.query(`
            INSERT INTO departures (tour_id, departure_date, return_date, max_slots, available_slots, status, operational_status)
            VALUES (?, ?, ?, ?, 0, 'Closed', 'Confirmed')
        `, {
            replacements: [newTourId, quote.departure_date, quote.return_date, quote.people_count],
            transaction
        });
        const newDepartureId = departureResult?.insertId ?? (typeof departureResult === 'number' ? departureResult : departureResult[0]);

        // 5. TẠO ĐƠN HÀNG TRONG BẢNG BOOKINGS
        const noteText = notes || `Tour thiết kế riêng: ${quote.destination} (${quote.departure_date} - ${quote.return_date})`;
        
        let exactTotalAmount = quote.quote_price; // Default fallback
        try {
            const reqData = typeof quote.requirements === 'string' ? JSON.parse(quote.requirements) : quote.requirements;
            if (reqData && reqData.participantBreakdown) {
                const adults = reqData.participantBreakdown.adults || 0;
                const children = reqData.participantBreakdown.children || 0;
                const toddlers = reqData.participantBreakdown.toddlers || 0;
                const infants = reqData.participantBreakdown.infants || 0;
                
                let itConfig = {};
                if (quote.itinerary) {
                    const parsedIt = typeof quote.itinerary === 'string' ? JSON.parse(quote.itinerary) : quote.itinerary;
                    itConfig = parsedIt.costConfig || {};
                }
                const sC = itConfig.ageMultiplier?.child || { percent: 75, fixed_surcharge: 0 };
                const sT = itConfig.ageMultiplier?.toddler || { percent: 25, fixed_surcharge: 0 };
                const sI = itConfig.ageMultiplier?.infant || { percent: 0, fixed_surcharge: 0 };

                const prA = quote.quote_price;
                const prC = (quote.quote_price * (sC.percent || 0) / 100) + Number(sC.fixed_surcharge || 0);
                const prT = (quote.quote_price * (sT.percent || 0) / 100) + Number(sT.fixed_surcharge || 0);
                const prI = (quote.quote_price * (sI.percent || 0) / 100) + Number(sI.fixed_surcharge || 0);

                exactTotalAmount = (adults * prA) + (children * prC) + (toddlers * prT) + (infants * prI);
            }
        } catch (e) {
            console.error("Error calculating exact total amount:", e);
        }

        const contact_name = req.body.contact_name || req.body.contact_info?.fullName || null;
        const contact_email = req.body.contact_email || req.body.contact_info?.email || null;
        const contact_phone = req.body.contact_phone || req.body.contact_info?.phone || null;
        const contact_address = req.body.contact_address || req.body.contact_info?.address || null;

        const [bookingInsert] = await sequelize.query(`
            INSERT INTO bookings (customer_id, departure_id, quote_id, num_people, booking_date, total_amount, booking_status, payment_status, notes, contact_name, contact_email, contact_phone, contact_address)
            VALUES (?, ?, ?, ?, NOW(), ?, 'Confirmed', 'Unpaid', ?, ?, ?, ?, ?)
        `, {
            replacements: [customerId, newDepartureId, quoteId, quote.people_count, exactTotalAmount, noteText, contact_name, contact_email, contact_phone, contact_address],
            transaction
        });
        const newBookingId = bookingInsert?.insertId ?? (typeof bookingInsert === 'number' ? bookingInsert : bookingInsert[0]);

        // 6. TRỪ CHỖ DỊCH VỤ TRONG BẢNG partner_services
        try {
            const itineraryData = typeof quote.itinerary === 'string' ? JSON.parse(quote.itinerary) : quote.itinerary;
            const accommodationList = itineraryData?.dragDropState?.fixedServices?.accommodation || [];
            for (const acc of accommodationList) {
                if (acc.name) {
                    await sequelize.query(`
                        SELECT 1 /* Disabled decrement because partner_services is deprecated */
                    `, { replacements: [acc.name], transaction });
                }
            }
        } catch (err) {
            console.warn("Lưu ý: Không thể parse JSON để trừ chỗ tự động, tiếp tục tạo booking.", err);
        }

        // 6.5 TẠO DANH SÁCH HÀNH KHÁCH NẾU CÓ
        if (req.body.passengers && Array.isArray(req.body.passengers)) {
            for (const p of req.body.passengers) {
                await sequelize.query(`
                    INSERT INTO booking_passengers (booking_id, full_name, gender, is_checked_in)
                    VALUES (?, ?, 'Other', 0)
                `, {
                    replacements: [newBookingId, p.full_name],
                    transaction
                });
            }
        }

        // 7. TẠO PHIẾU CHỜ THANH TOÁN
        const txnCode = payment_method === 'VNPAY_QR' ? `THANHTOAN${newBookingId}` : ('TXN_' + Date.now());
        await sequelize.query(`
            INSERT INTO payments (booking_id, payment_method, amount, transaction_code, payment_status)
            VALUES (?, ?, ?, ?, 'Pending')
        `, { replacements: [newBookingId, payment_method, exactTotalAmount, txnCode], transaction });

        await transaction.commit();
        notifyRequestChange('update');

        // 8. Gửi email xác nhận đặt tour thiết kế riêng về email khách đã điền
        sendBookingConfirmationEmail(newBookingId).catch(mailErr => {
            console.error('❌ [EmailService] Lỗi gửi email xác nhận đặt tour thiết kế riêng:', mailErr);
        });

        res.status(200).json({
            success: true,
            message: '⏱️ Khởi tạo đơn & giữ chỗ thành công! Đang chuyển hướng đến cổng thanh toán...',
            data: {
                booking_id: newBookingId,
                total_amount: exactTotalAmount,
                transaction_code: txnCode
            }
        });
    } catch (error) {
        await transaction.rollback();
        console.error("Lỗi khi tạo Booking Tour Thiết Kế:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// ================= NEW WORKFLOW ENDPOINTS =================

// 1. Staff: Báo giá sơ bộ
exports.sendInitialQuote = async (req, res) => {
    try {
        const { id } = req.params;
        const { 
            quote_price, 
            note, 
            price_breakdown, 
            proposed_plan, 
            base_cost, 
            markup_percent, 
            is_draft, 
            send_to_manager 
        } = req.body;
        const staffId = req.user?.id || req.user?.userId || req.user?.user_id;

        // Ràng buộc giá bán khi gửi báo giá (không áp dụng khi lưu nháp)
        if (!is_draft && (!quote_price || isNaN(Number(quote_price)) || Number(quote_price) <= 0)) {
            return res.status(400).json({ success: false, message: 'Giá báo khách phải là số lớn hơn 0' });
        }

        // Retrieve previous notes
        const [oldQuotes] = await sequelize.query(`
            SELECT customer_note, manager_note, itinerary, base_cost, markup_percent 
            FROM custom_tour_quotes 
            WHERE request_id = ? 
            ORDER BY quote_id DESC LIMIT 1
        `, { replacements: [id] });
        
        let oldQuote = oldQuotes.length > 0 ? oldQuotes[0] : {};

        let approvalStatus = 'Initial_Quoted';
        let reqStatus = 'Initial_Quoted';

        if (is_draft) {
            approvalStatus = 'Pending';
            reqStatus = 'Processing';
        } else if (send_to_manager) {
            approvalStatus = 'Pending_Approval';
            reqStatus = 'Pending_Manager_Approval';
        }

        const planJson = proposed_plan 
            ? (typeof proposed_plan === 'string' ? proposed_plan : JSON.stringify(proposed_plan)) 
            : (oldQuote.itinerary || null);

        // Check if there is an existing quote in Pending for this request that we can update
        const [draftQuote] = await sequelize.query(`
            SELECT quote_id FROM custom_tour_quotes 
            WHERE request_id = ? AND approval_status IN ('Pending')
            ORDER BY quote_id DESC LIMIT 1
        `, { replacements: [id] });

        if (draftQuote.length > 0 && is_draft) {
            await sequelize.query(`
                UPDATE custom_tour_quotes 
                SET staff_id = ?, quote_price = ?, staff_note = ?, itinerary = ?, base_cost = ?, markup_percent = ?, price_breakdown = ?
                WHERE quote_id = ?
            `, { replacements: [
                staffId, quote_price || 0, note || null, planJson,
                base_cost || oldQuote.base_cost || 0, markup_percent || 20,
                price_breakdown ? (typeof price_breakdown === 'string' ? price_breakdown : JSON.stringify(price_breakdown)) : null,
                draftQuote[0].quote_id
            ] });
        } else {
            // Create a new quote entry
            await sequelize.query(`
                INSERT INTO custom_tour_quotes (request_id, staff_id, quote_price, staff_note, customer_note, manager_note, itinerary, base_cost, markup_percent, approval_status, price_breakdown)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, { replacements: [
                id, staffId, quote_price || 0, note || null, 
                oldQuote.customer_note || null, oldQuote.manager_note || null, planJson,
                base_cost || oldQuote.base_cost || 0, markup_percent || 20,
                approvalStatus,
                price_breakdown ? (typeof price_breakdown === 'string' ? price_breakdown : JSON.stringify(price_breakdown)) : null
            ] });
        }

        // Update request status
        await sequelize.query(`
            UPDATE custom_tour_requests SET status = ?, quoted_price = ? WHERE request_id = ?
        `, { replacements: [reqStatus, quote_price || 0, id] });

        if (!is_draft && !send_to_manager) {
            await notifyCustomTourCustomer({ requestId: id, kind: 'quote', quotedPrice: quote_price });
        }
        notifyRequestChange(!is_draft && !send_to_manager ? 'quote_sent' : 'update', { requestId: id });

        let message = 'Đã gửi báo giá sơ bộ cho khách hàng';
        if (is_draft) message = 'Đã lưu bản nháp phương án báo giá thành công';
        if (send_to_manager) message = 'Đã gửi phương án báo giá lên Quản lý duyệt';

        res.json({ success: true, message });
    } catch (err) {
        console.error("Lỗi sendInitialQuote:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};

// 2. Staff: Chuyển sang Trạng thái Thiết kế
exports.startDesigning = async (req, res) => {
    try {
        const { id } = req.params;
        await sequelize.query(`
            UPDATE custom_tour_requests SET status = 'Designing' WHERE request_id = ?
        `, { replacements: [id] });
        res.json({ success: true, message: 'Chuyển sang trạng thái thiết kế' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 3. Staff: Gửi Quản lý Duyệt (Lưu thiết kế chi tiết)
exports.submitToManager = async (req, res) => {
    try {
        const { id } = req.params;
        let { itinerary, base_cost, quote_price, note, markup_percent, price_breakdown } = req.body;
        const staffId = req.user?.id || req.user?.userId || req.user?.user_id;

        // Process images
        let dayImages = {};
        if (req.files && Array.isArray(req.files)) {
            req.files.forEach(f => {
                if (f.fieldname.startsWith('dayImage_')) {
                    const dayIdx = f.fieldname.split('_')[1];
                    dayImages[dayIdx] = resolveUploadedFileUrl(f);
                }
            });
        }
        
        let parsedItinerary = typeof itinerary === 'string' ? JSON.parse(itinerary) : itinerary;

        // Ràng buộc tính hợp lệ trước khi gửi Quản lý duyệt
        if (!quote_price || isNaN(Number(quote_price)) || Number(quote_price) <= 0) {
            return res.status(400).json({ success: false, message: 'Giá bán dự kiến phải là số lớn hơn 0' });
        }
        if (!parsedItinerary || !parsedItinerary.tourName || parsedItinerary.tourName.trim().length < 5) {
            return res.status(400).json({ success: false, message: 'Tên tour đề xuất không được để trống (tối thiểu 5 ký tự)' });
        }
        if (!parsedItinerary.days || !Array.isArray(parsedItinerary.days) || parsedItinerary.days.length === 0) {
            return res.status(400).json({ success: false, message: 'Lịch trình tour phải có ít nhất 1 ngày' });
        }

        if (!parsedItinerary.dayImages) parsedItinerary.dayImages = {};
        
        try {
            if (req.body.existing_day_images) {
                const existing = JSON.parse(req.body.existing_day_images);
                Object.assign(parsedItinerary.dayImages, existing);
            }
        } catch(e){}
        
        Object.assign(parsedItinerary.dayImages, dayImages);
        itinerary = JSON.stringify(parsedItinerary);

        // Retrieve previous notes
        const [oldQuotes] = await sequelize.query(`
            SELECT staff_note, customer_note, manager_note, price_breakdown, markup_percent 
            FROM custom_tour_quotes 
            WHERE request_id = ? 
            ORDER BY quote_id DESC LIMIT 1
        `, { replacements: [id] });
        
        let oldQuote = oldQuotes.length > 0 ? oldQuotes[0] : {};

        // Luôn đồng bộ price_breakdown & markup_percent theo bản thiết kế mới nhất (không copy đè giá cũ)
        const adultNum = Math.round(Number(quote_price));
        const baseNum = Math.round(Number(base_cost || 0));
        const ageMul = parsedItinerary?.costConfig?.ageMultiplier || {};
        const cPct = Number(ageMul.child?.percent ?? 75);
        const cSur = Number(ageMul.child?.fixed_surcharge ?? 0);
        const tPct = Number(ageMul.toddler?.percent ?? 50);
        const tSur = Number(ageMul.toddler?.fixed_surcharge ?? 0);
        const iPct = Number(ageMul.infant?.percent ?? 0);
        const iSur = Number(ageMul.infant?.fixed_surcharge ?? 0);

        const computedBreakdown = {
            adult: adultNum,
            child: Math.round(adultNum * (cPct / 100) + cSur),
            toddler: Math.round(adultNum * (tPct / 100) + tSur),
            infant: Math.round(adultNum * (iPct / 100) + iSur),
            childPolicy: {
                child: { percent: cPct, surcharge: cSur },
                toddler: { percent: tPct, surcharge: tSur },
                infant: { percent: iPct, surcharge: iSur }
            },
            policyType: ageMul.preset || 'custom'
        };
        const finalPriceBreakdown = price_breakdown
            ? (typeof price_breakdown === 'string' ? price_breakdown : JSON.stringify(price_breakdown))
            : JSON.stringify(computedBreakdown);
        const finalMarkupPercent = (markup_percent !== undefined && markup_percent !== null && markup_percent !== '')
            ? Number(markup_percent)
            : (baseNum > 0
                ? Number((((adultNum / baseNum) - 1) * 100).toFixed(1))
                : Number(parsedItinerary?.costConfig?.margin ?? oldQuote.markup_percent ?? 20));

        // Insert new detailed quote
        await sequelize.query(`
            INSERT INTO custom_tour_quotes (request_id, staff_id, base_cost, quote_price, itinerary, staff_note, customer_note, manager_note, price_breakdown, markup_percent, approval_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending_Approval')
        `, { replacements: [
            id, staffId, base_cost, quote_price, 
            typeof itinerary === 'string' ? itinerary : JSON.stringify(itinerary), 
            note || oldQuote.staff_note || null, null, null,
            finalPriceBreakdown, finalMarkupPercent
        ] });

        await sequelize.query(`
            UPDATE custom_tour_requests SET status = 'Pending_Manager_Approval', quoted_price = ? WHERE request_id = ?
        `, { replacements: [adultNum, id] });

        notifyRequestChange('update', { requestId: id });
        try {
            const [reqRows] = await sequelize.query(
                `SELECT destination FROM custom_tour_requests WHERE request_id = ? LIMIT 1`,
                { replacements: [id] }
            );
            const destName = reqRows[0]?.destination || 'theo yêu cầu';
            await notifyCustomTourRole({
                targetRole: 'MANAGER',
                type: 'CUSTOM_TOUR_PENDING_APPROVAL',
                title: '📋 Có bản thiết kế Tour riêng chờ phê duyệt',
                content: `Nhân viên vừa gửi bản thiết kế tour #${id} (${destName}) lên chờ Quản lý tour thẩm định & phê duyệt.`,
                actionUrl: 'approve_quotes'
            });
        } catch (notifErr) {
            console.error('Lỗi gửi thông báo chờ duyệt cho Quản lý:', notifErr.message);
        }
        res.json({ success: true, message: 'Đã gửi quản lý duyệt' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 4. Manager: Duyệt hoặc Từ chối thiết kế
exports.managerReview = async (req, res) => {
    try {
        const { quoteId } = req.params;
        const { action, manager_note } = req.body; // action: 'approve' or 'reject'
        const managerId = req.user?.id || req.user?.userId || req.user?.user_id;

        const newQuoteStatus = action === 'approve' ? 'Approved' : 'Rejected';
        const newReqStatus = action === 'approve' ? 'Manager_Approved' : 'Manager_Rejected';

        const managerNoteValue = manager_note || null;

        await sequelize.query(`
            UPDATE custom_tour_quotes 
            SET approval_status = ?, 
                manager_note = ?, 
                manager_id = ?,
                customer_note = CASE WHEN ? = 'Approved' THEN NULL ELSE customer_note END
            WHERE quote_id = ?
        `, { replacements: [newQuoteStatus, managerNoteValue, managerId, newQuoteStatus, quoteId] });

        // Update request status based on the quote's request_id
        await sequelize.query(`
            UPDATE custom_tour_requests 
            SET status = ? 
            WHERE request_id = (SELECT request_id FROM custom_tour_quotes WHERE quote_id = ?)
        `, { replacements: [newReqStatus, quoteId] });

        try {
            const [infoRows] = await sequelize.query(
                `SELECT r.request_id, r.destination
                 FROM custom_tour_quotes q
                 JOIN custom_tour_requests r ON q.request_id = r.request_id
                 WHERE q.quote_id = ? LIMIT 1`,
                { replacements: [quoteId] }
            );
            const reqId = infoRows[0]?.request_id || quoteId;
            const destName = infoRows[0]?.destination ? ` (${infoRows[0].destination})` : '';
            notifyRequestChange('update', { requestId: reqId });
            const isApproved = action === 'approve';
            await notifyCustomTourRole({
                targetRole: 'STAFF',
                type: isApproved ? 'CUSTOM_TOUR_MANAGER_APPROVED' : 'CUSTOM_TOUR_MANAGER_REJECTED',
                title: isApproved
                    ? '✅ Quản lý đã phê duyệt bản thiết kế Tour riêng'
                    : '🔄 Quản lý yêu cầu chỉnh sửa bản thiết kế Tour riêng',
                content: isApproved
                    ? `Bản thiết kế cho yêu cầu #${reqId}${destName} đã được Quản lý tour phê duyệt. Vui lòng gửi cho khách hàng!`
                    : `Quản lý tour đã yêu cầu chỉnh sửa bản thiết kế #${reqId}${destName}${managerNoteValue ? `: "${managerNoteValue}"` : '.'}`,
                actionUrl: isApproved ? 'tour_requests' : 'tour_requests_revision'
            });
        } catch (notifErr) {
            console.error('Lỗi gửi thông báo kết quả duyệt:', notifErr.message);
        }

        res.json({ success: true, message: `Đã ${action === 'approve' ? 'duyệt' : 'từ chối'} bản thiết kế` });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 5. Staff: Gửi bản thiết kế đã duyệt cho khách
exports.sendToCustomer = async (req, res) => {
    try {
        const { quoteId } = req.params;
        await sequelize.query(`
            UPDATE custom_tour_quotes SET approval_status = 'Quote_Sent' WHERE quote_id = ?
        `, { replacements: [quoteId] });

        await sequelize.query(`
            UPDATE custom_tour_requests 
            SET status = 'Sent_To_Customer' 
            WHERE request_id = (SELECT request_id FROM custom_tour_quotes WHERE quote_id = ?)
        `, { replacements: [quoteId] });

        await notifyCustomTourCustomer({ quoteId, kind: 'design' });
        notifyRequestChange('design_sent', { quoteId });

        res.json({ success: true, message: 'Đã gửi thiết kế cho khách hàng' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};
