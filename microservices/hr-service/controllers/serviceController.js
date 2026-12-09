
function normalizeServiceType(type) {
    if (!type) return 'Khách sạn';
    const t = type.trim();
    if (t === 'Hotel' || t === 'Accommodation' || t === 'Khách sạn') return 'Khách sạn';
    if (t === 'Transport' || t === 'Vehicle' || t === 'Xe vận chuyển') return 'Xe vận chuyển';
    if (t === 'Flight' || t === 'Vé máy bay') return 'Vé máy bay';
    if (t === 'Restaurant' || t === 'Nhà hàng') return 'Nhà hàng';
    return t;
}
const sequelize = require('../config/database');
const { resolveUploadedFileUrl } = require('../../shared-cloudinary');

let servicesListCache = { data: null, expiresAt: 0 };
const invalidateServicesCache = () => {
    servicesListCache = { data: null, expiresAt: 0 };
};

// API nhỏ: Lấy danh sách Nhà cung cấp để hiển thị trong thẻ Select
exports.getAllPartners = async (req, res) => {
    try {
        const [partners] = await sequelize.query('SELECT partner_id, partner_name FROM partners WHERE status = "Active"');
        res.status(200).json({ success: true, data: partners });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getAllServices = async (req, res) => {
    try {
        if (servicesListCache.data && Date.now() < servicesListCache.expiresAt) {
            return res.status(200).json({ success: true, data: servicesListCache.data, cached: true });
        }
        const [[rawServices], [vehicleRows]] = await Promise.all([
            sequelize.query(`
                SELECT s.*, p.partner_name, d.destination_name, s.base_cost as proposed_cost,
                       vsd.vehicle_service_id, vsd.seat_capacity as capacity, vsd.vehicle_type as vehicle_detail_type, vsd.vehicle_model,
                       vsd.total_quantity,
                       hsd.max_adults, hsd.max_children, hsd.max_infants, hsd.min_adults, hsd.single_room_allowed, hsd.single_room_supplement
                FROM services s
                LEFT JOIN partners p ON s.partner_id = p.partner_id
                LEFT JOIN travel_management.destinations d ON s.destination_id = d.destination_id
                LEFT JOIN vehicle_service_details vsd ON s.service_id = vsd.service_id
                LEFT JOIN hotel_service_details hsd ON s.service_id = hsd.service_id
                ORDER BY s.service_id DESC
            `),
            sequelize.query(`
                SELECT service_id, seat_capacity,
                       COUNT(*) AS total_cnt,
                       SUM(CASE WHEN status = 'AVAILABLE' THEN 1 ELSE 0 END) AS avail_cnt
                FROM travel_management.vehicles
                GROUP BY service_id, seat_capacity
            `).catch(() => [[]])
        ]);

        const services = rawServices.map(s => {
            let availCount = 0;
            let totalCount = 0;
            for (const v of vehicleRows) {
                const matchByService = v.service_id !== null && Number(v.service_id) === Number(s.service_id);
                const matchBySeat = v.service_id === null && s.capacity !== null && s.capacity !== undefined && Number(v.seat_capacity) === Number(s.capacity);
                if (matchByService || matchBySeat) {
                    availCount += Number(v.avail_cnt || 0);
                    totalCount += Number(v.total_cnt || 0);
                }
            }
            return {
                ...s,
                available_vehicles_count: availCount,
                total_vehicles_count: totalCount
            };
        });

        servicesListCache = { data: services, expiresAt: Date.now() + 30 * 1000 };
        res.status(200).json({ success: true, data: services });
    } catch (error) {
        console.error("Lỗi API get services:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.createService = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { service_name, service_type, description, status, partner_id, destination_id, unit, base_cost, selling_price, capacity, total_quantity, attributes, max_adults, max_children, max_infants, min_adults, single_room_allowed, single_room_supplement } = req.body;

        let finalImageUrl = '';
        if (req.file) finalImageUrl = resolveUploadedFileUrl(req.file);

        let parsedPartnerId = partner_id;
        if (parsedPartnerId === 'null' || parsedPartnerId === 'undefined' || parsedPartnerId === '' || parsedPartnerId === undefined) parsedPartnerId = null;

        let parsedDestId = destination_id;
        if (parsedDestId === 'null' || parsedDestId === 'undefined' || parsedDestId === '' || parsedDestId === undefined) parsedDestId = null;

        const cleanName = String(service_name || '').trim();
        const normalizedType = normalizeServiceType(service_type);

        // Chống tạo trùng dịch vụ/phòng đang Active tại cùng điểm đến & đối tác
        if (cleanName) {
            const [dupRows] = await sequelize.query(`
                SELECT service_id FROM services
                WHERE LOWER(TRIM(service_name)) = LOWER(?)
                  AND service_type = ?
                  AND COALESCE(destination_id, 0) = COALESCE(?, 0)
                  AND COALESCE(partner_id, 0) = COALESCE(?, 0)
                  AND status = 'Active'
                LIMIT 1
            `, {
                replacements: [cleanName, normalizedType, parsedDestId, parsedPartnerId],
                transaction: t
            });
            if (dupRows.length > 0) {
                await t.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Dịch vụ "${cleanName}" (${normalizedType}) đã tồn tại tại khu vực này!`
                });
            }
        }

        const [insertResult] = await sequelize.query(`
            INSERT INTO services (service_name, service_type, description, image_url, partner_id, destination_id, unit, base_cost, selling_price, attributes, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, { replacements: [
            service_name || '', normalizeServiceType(service_type), description || '', finalImageUrl, 
            parsedPartnerId, parsedDestId, unit || null, 
            base_cost || 0, selling_price || 0, 
            attributes || '{}', status || 'Active'
        ], transaction: t });
        
        const serviceId = insertResult;
        if (service_type === 'Hotel' || service_type === 'Khách sạn' || service_type === 'Accommodation') {
            await sequelize.query(`
                INSERT INTO hotel_service_details (service_id, max_adults, max_children, max_infants, min_adults, single_room_allowed, single_room_supplement, room_type)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `, { replacements: [
                serviceId,
                max_adults !== undefined ? max_adults : 2,
                max_children !== undefined ? max_children : 2,
                max_infants !== undefined ? max_infants : 1,
                min_adults !== undefined ? min_adults : 1,
                single_room_allowed !== undefined ? single_room_allowed : 1,
                single_room_supplement || 0,
                service_name || 'Standard'
            ], transaction: t });
        } else if (service_type === 'Vehicle' || service_type === 'Transport' || service_type === 'Xe vận chuyển') {
            await sequelize.query(`
                INSERT INTO vehicle_service_details (service_id, seat_capacity, vehicle_type)
                VALUES (?, ?, ?)
            `, { replacements: [
                serviceId, capacity || 0, service_name || ''
            ], transaction: t });
        }

        await t.commit();
        invalidateServicesCache();
        res.status(201).json({ success: true, message: 'Thêm Dịch vụ thành công!' });
    } catch (error) {
        try { await t.rollback(); } catch {}
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.updateService = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { id } = req.params;
        const { service_name, service_type, description, status, partner_id, destination_id, unit, base_cost, selling_price, capacity, total_quantity, attributes, existing_image_url, max_adults, max_children, max_infants, min_adults, single_room_allowed, single_room_supplement } = req.body;

        let finalImageUrl = existing_image_url || '';
        if (req.file) finalImageUrl = resolveUploadedFileUrl(req.file);

        let parsedPartnerId = partner_id;
        if (parsedPartnerId === 'null' || parsedPartnerId === 'undefined' || parsedPartnerId === '' || parsedPartnerId === undefined) parsedPartnerId = null;

        let parsedDestId = destination_id;
        if (parsedDestId === 'null' || parsedDestId === 'undefined' || parsedDestId === '' || parsedDestId === undefined) parsedDestId = null;

        await sequelize.query(`
            UPDATE services 
            SET service_name = ?, service_type = ?, description = ?, image_url = ?, partner_id = ?, destination_id = ?, unit = ?, base_cost = ?, selling_price = ?, attributes = ?, status = ?
            WHERE service_id = ?
        `, { replacements: [
            service_name || '', normalizeServiceType(service_type), description || '', finalImageUrl, 
            parsedPartnerId, parsedDestId, unit || null, 
            base_cost || 0, selling_price || 0, 
            attributes || '{}', status || 'Active', id
        ], transaction: t });
        
        if (service_type === 'Hotel' || service_type === 'Khách sạn' || service_type === 'Accommodation') {
            const [existingHotelRows] = await sequelize.query(
                `SELECT * FROM hotel_service_details WHERE service_id = ? LIMIT 1`,
                { replacements: [id], transaction: t }
            );
            const cur = existingHotelRows[0] || {};
            await sequelize.query(`
                INSERT INTO hotel_service_details (service_id, max_adults, max_children, max_infants, min_adults, single_room_allowed, single_room_supplement, room_type)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE max_adults=VALUES(max_adults), max_children=VALUES(max_children), max_infants=VALUES(max_infants), min_adults=VALUES(min_adults), single_room_allowed=VALUES(single_room_allowed), single_room_supplement=VALUES(single_room_supplement)
            `, { replacements: [
                id, 
                max_adults !== undefined ? max_adults : (cur.max_adults ?? 2),
                max_children !== undefined ? max_children : (cur.max_children ?? 2),
                max_infants !== undefined ? max_infants : (cur.max_infants ?? 1),
                min_adults !== undefined ? min_adults : (cur.min_adults ?? 1),
                single_room_allowed !== undefined ? single_room_allowed : (cur.single_room_allowed ?? 1),
                single_room_supplement !== undefined ? single_room_supplement : (cur.single_room_supplement ?? 0),
                service_name || cur.room_type || 'Standard'
            ], transaction: t });
        } else if (service_type === 'Vehicle' || service_type === 'Transport' || service_type === 'Xe vận chuyển') {
            await sequelize.query(`
                INSERT INTO vehicle_service_details (service_id, seat_capacity, vehicle_type)
                VALUES (?, ?, ?)
                ON DUPLICATE KEY UPDATE seat_capacity=VALUES(seat_capacity)
            `, { replacements: [
                id, capacity || 0, service_name || ''
            ], transaction: t });
        }

        

        await t.commit();
        invalidateServicesCache();
        res.status(200).json({ success: true, message: 'Cập nhật Dịch vụ thành công!' });
    } catch (error) {
        try { await t.rollback(); } catch {}
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.deleteService = async (req, res) => {
    try {
        const { id } = req.params;
        // Gỡ đăng bán (đổi status = Inactive) thay vì xóa cứng
        await sequelize.query("UPDATE services SET status = 'Inactive' WHERE service_id = ?", { replacements: [id] });
        
        
        invalidateServicesCache();
        res.status(200).json({ success: true, message: 'Đã gỡ đăng bán dịch vụ!' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Tự động dọn dẹp các phòng / dịch vụ khách sạn bị trùng lặp theo từng tỉnh
exports.deduplicateServices = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const scope = req.body?.scope === 'same_destination' ? 'same_destination' : 'same_partner';
        const serviceType = req.body?.service_type || 'Khách sạn';

        const [rows] = await sequelize.query(`
            SELECT s.service_id, s.service_name, s.service_type, s.destination_id, s.partner_id, s.status,
                   (SELECT COUNT(*) FROM service_bookings sb WHERE sb.service_id = s.service_id) AS booking_refs,
                   (SELECT COUNT(*) FROM travel_management.vehicles v WHERE v.service_id = s.service_id) AS vehicle_refs
            FROM services s
            WHERE s.service_type = ?
            ORDER BY s.service_id DESC
        `, { replacements: [serviceType], transaction: t });

        const groups = new Map();
        for (const r of rows) {
            const nameKey = String(r.service_name || '').trim().toLowerCase();
            if (!nameKey) continue;
            const destKey = r.destination_id || 0;
            const partnerKey = scope === 'same_destination' ? 'ANY' : (r.partner_id || 0);
            const key = `${destKey}::${nameKey}::${partnerKey}`;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(r);
        }

        const idsToDelete = [];
        const idsToDeactivate = [];

        for (const [, list] of groups.entries()) {
            if (list.length <= 1) continue;

            // Sắp xếp để chọn bản tốt nhất giữ lại ở vị trí đầu tiên:
            // 1. Có tham chiếu đơn hàng/xe -> 2. Đang Active -> 3. service_id lớn nhất (mới nhất)
            list.sort((a, b) => {
                const aRefs = Number(a.booking_refs || 0) + Number(a.vehicle_refs || 0);
                const bRefs = Number(b.booking_refs || 0) + Number(b.vehicle_refs || 0);
                if (aRefs !== bRefs) return bRefs - aRefs;
                const aActive = a.status === 'Active' ? 1 : 0;
                const bActive = b.status === 'Active' ? 1 : 0;
                if (aActive !== bActive) return bActive - aActive;
                return Number(b.service_id) - Number(a.service_id);
            });

            // Giữ list[0], xử lý các bản trùng còn lại
            for (let i = 1; i < list.length; i++) {
                const dup = list[i];
                const hasRefs = Number(dup.booking_refs || 0) > 0 || Number(dup.vehicle_refs || 0) > 0;
                if (hasRefs) {
                    if (dup.status === 'Active') idsToDeactivate.push(dup.service_id);
                } else {
                    idsToDelete.push(dup.service_id);
                }
            }
        }

        if (idsToDelete.length > 0) {
            await sequelize.query(`DELETE FROM hotel_service_details WHERE service_id IN (?)`, {
                replacements: [idsToDelete],
                transaction: t
            });
            await sequelize.query(`DELETE FROM vehicle_service_details WHERE service_id IN (?)`, {
                replacements: [idsToDelete],
                transaction: t
            });
            await sequelize.query(`DELETE FROM services WHERE service_id IN (?)`, {
                replacements: [idsToDelete],
                transaction: t
            });
        }

        if (idsToDeactivate.length > 0) {
            await sequelize.query(`UPDATE services SET status = 'Inactive' WHERE service_id IN (?)`, {
                replacements: [idsToDeactivate],
                transaction: t
            });
        }

        await t.commit();
        invalidateServicesCache();

        res.status(200).json({
            success: true,
            deletedCount: idsToDelete.length,
            deactivatedCount: idsToDeactivate.length,
            message: idsToDelete.length + idsToDeactivate.length > 0
                ? `Đã dọn dẹp ${idsToDelete.length} phòng trùng lặp (và ẩn ${idsToDeactivate.length} phòng trùng đang có lịch sử đơn)!`
                : 'Không phát hiện phòng nào bị trùng lặp!'
        });
    } catch (error) {
        if (t && !t.finished) await t.rollback();
        console.error('Lỗi deduplicateServices:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};
