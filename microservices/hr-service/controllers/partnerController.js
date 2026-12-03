const sequelize = require('../config/database');

// Lấy danh sách đối tác
exports.getAllPartners = async (req, res) => {
    try {
        const [partners] = await sequelize.query(`
            SELECT *
            FROM partners
            ORDER BY partner_id DESC
        `);

        res.status(200).json({
            success: true,
            data: partners
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const validatePartnerPayload = (body) => {
    const partner_name = String(body.partner_name || '').trim();
    const partner_type = String(body.partner_type || '').trim();
    const contact_name = String(body.contact_name || '').trim();
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim();
    const address = String(body.address || '').trim();
    const status = String(body.status || 'Active').trim();

    if (partner_name.length < 2 || partner_name.length > 150) {
        return { error: 'Tên đối tác phải từ 2 đến 150 ký tự.' };
    }
    if (!partner_type) {
        return { error: 'Vui lòng chọn loại đối tác.' };
    }
    if (contact_name.length < 2 || contact_name.length > 100 || /^\d+$/.test(contact_name)) {
        return { error: 'Người liên hệ phải từ 2 đến 100 ký tự và không được chỉ gồm chữ số.' };
    }
    if (!/^0\d{9,10}$/.test(phone)) {
        return { error: 'Số điện thoại phải bắt đầu bằng số 0 và có đúng 10 hoặc 11 chữ số.' };
    }
    if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120)) {
        return { error: 'Email không đúng định dạng hợp lệ.' };
    }
    if (address.length < 5 || address.length > 255) {
        return { error: 'Địa chỉ phải từ 5 đến 255 ký tự.' };
    }
    if (!['Active', 'Inactive'].includes(status)) {
        return { error: 'Trạng thái đối tác không hợp lệ.' };
    }

    return {
        data: { partner_name, partner_type, contact_name, phone, email, address, status }
    };
};

// Thêm đối tác
exports.createPartner = async (req, res) => {
    try {
        const { error, data } = validatePartnerPayload(req.body);
        if (error) {
            return res.status(400).json({ success: false, message: error });
        }

        const {
            partner_name,
            partner_type,
            contact_name,
            phone,
            email,
            address,
            status
        } = data;

        await sequelize.query(`
            INSERT INTO partners
            (
                partner_name,
                partner_type,
                contact_name,
                phone,
                email,
                address,
                status
            )
            VALUES
            (
                ?, ?, ?, ?, ?, ?, ?
            )
        `, {
            replacements: [
                partner_name,
                partner_type,
                contact_name,
                phone,
                email,
                address,
                status
            ]
        });

        res.status(201).json({
            success: true,
            message: "Thêm đối tác thành công!"
        });

    } catch (error) {

        res.status(500).json({
            success: false,
            message: error.message
        });

    }
};

// Cập nhật đối tác
exports.updatePartner = async (req, res) => {

    try {

        const { id } = req.params;
        const { error, data } = validatePartnerPayload(req.body);
        if (error) {
            return res.status(400).json({ success: false, message: error });
        }

        const {
            partner_name,
            partner_type,
            contact_name,
            phone,
            email,
            address,
            status
        } = data;

        await sequelize.query(`
            UPDATE partners
            SET
                partner_name=?,
                partner_type=?,
                contact_name=?,
                phone=?,
                email=?,
                address=?,
                status=?
            WHERE partner_id=?
        `, {
            replacements: [
                partner_name,
                partner_type,
                contact_name,
                phone,
                email,
                address,
                status,
                id
            ]
        });

        res.status(200).json({
            success: true,
            message: "Cập nhật đối tác thành công!"
        });

    } catch (error) {

        res.status(500).json({
            success: false,
            message: error.message
        });

    }

};

// Xóa đối tác
exports.deletePartner = async (req, res) => {
    try {

        const { id } = req.params;

        await sequelize.query(
            "DELETE FROM partners WHERE partner_id = ?",
            {
                replacements: [id]
            }
        );

        res.status(200).json({
            success: true,
            message: "Xóa đối tác thành công!"
        });

    } catch (error) {

        // Lỗi khóa ngoại
        if (error.original && error.original.errno === 1451) {

            return res.status(400).json({
                success: false,
                message: "Không thể xóa đối tác vì đang được sử dụng trong các dịch vụ."
            });

        }

        res.status(500).json({
            success: false,
            message: error.message
        });

    }
};