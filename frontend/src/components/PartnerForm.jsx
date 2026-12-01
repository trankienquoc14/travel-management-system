import React, { useState, useEffect } from "react";
import axios from "axios";
import "../styles/partner.css";

const PartnerForm = ({ editData, onBack }) => {

    const [formData, setFormData] = useState({
        partner_name: "",
        partner_type: "Hotel",
        contact_name: "",
        phone: "",
        email: "",
        address: "",
        status: "Active"
    });

    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {

        if (editData) {

            setFormData({

                partner_name: editData.partner_name || "",
                partner_type: editData.partner_type || "Hotel",
                contact_name: editData.contact_name || "",
                phone: editData.phone || "",
                email: editData.email || "",
                address: editData.address || "",
                status: editData.status || "Active"

            });

        }

    }, [editData]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        const nextValue = name === "phone" ? value.replace(/\D/g, "").slice(0, 11) : value;

        setFormData({
            ...formData,
            [name]: nextValue
        });
    };

    const handleSubmit = async (e) => {

        e.preventDefault();

        const partnerName = formData.partner_name.trim();
        const contactName = formData.contact_name.trim();
        const phone = formData.phone.trim();
        const email = formData.email.trim();
        const address = formData.address.trim();

        if (partnerName.length < 2 || partnerName.length > 150) {
            return alert("Tên đối tác phải từ 2 đến 150 ký tự.");
        }

        if (contactName.length < 2 || contactName.length > 100 || /^\d+$/.test(contactName)) {
            return alert("Người liên hệ phải từ 2 đến 100 ký tự và không được chỉ gồm chữ số.");
        }

        if (!/^0\d{9,10}$/.test(phone)) {
            return alert("Số điện thoại phải bắt đầu bằng số 0 và có đúng 10 hoặc 11 chữ số.");
        }

        if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120)) {
            return alert("Email không đúng định dạng hợp lệ.");
        }

        if (address.length < 5 || address.length > 255) {
            return alert("Địa chỉ phải từ 5 đến 255 ký tự.");
        }

        const payload = {
            ...formData,
            partner_name: partnerName,
            contact_name: contactName,
            phone,
            email,
            address
        };

        setIsSubmitting(true);

        try {

            const token = localStorage.getItem("token");

            if (editData) {

                await axios.put(

                    `http://localhost:5000/api/partners/${editData.partner_id}`,

                    payload,

                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }

                );

                alert("Cập nhật đối tác thành công!");

            } else {

                await axios.post(

                    "http://localhost:5000/api/partners",

                    payload,

                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }

                );

                alert("Thêm đối tác thành công!");

            }

            onBack();

        } catch (error) {

            console.error(error);

            alert(
                error.response?.data?.message ||
                "Có lỗi xảy ra."
            );

        } finally {

            setIsSubmitting(false);

        }

    };

    return (

        <div className="form-page-container">

            <div className="form-page-header">

                <button
                    className="btn-back"
                    type="button"
                    onClick={onBack}
                >
                    ⬅ Quay lại
                </button>

                <h2>
                    {editData ? "Cập nhật Đối tác" : "Thêm Đối tác"}
                </h2>

            </div>

            <form
                className="full-page-form"
                onSubmit={handleSubmit}
            >

                <div className="form-grid">

                    <div className="form-group full-width">

                        <label>Tên đối tác *</label>

                        <input
                            type="text"
                            name="partner_name"
                            value={formData.partner_name}
                            onChange={handleChange}
                            maxLength={150}
                            placeholder="VD: Khách sạn 4★ Vinpearl Nha Trang"
                            required
                        />

                    </div>

                    <div className="form-group">

                        <label>Loại đối tác</label>

                        <select
                            name="partner_type"
                            value={formData.partner_type}
                            onChange={handleChange}
                        >

                            <option value="Hotel">
                                Hotel
                            </option>

                            <option value="Transport">
                                Transport
                            </option>

                            <option value="Restaurant">
                                Restaurant
                            </option>

                            <option value="Other">
                                Other
                            </option>

                        </select>

                    </div>

                    <div className="form-group">

                        <label>Người liên hệ *</label>

                        <input
                            type="text"
                            name="contact_name"
                            value={formData.contact_name}
                            onChange={handleChange}
                            maxLength={100}
                            placeholder="VD: Nguyễn Văn A"
                            required
                        />

                    </div>

                    <div className="form-group">

                        <label>Số điện thoại *</label>

                        <input
                            type="tel"
                            inputMode="numeric"
                            name="phone"
                            value={formData.phone}
                            onChange={handleChange}
                            maxLength={11}
                            placeholder="VD: 0901234567 (10-11 số)"
                            required
                        />

                    </div>

                    <div className="form-group">

                        <label>Email</label>

                        <input
                            type="email"
                            name="email"
                            value={formData.email}
                            onChange={handleChange}
                            maxLength={120}
                            placeholder="VD: contact@partner.vn"
                        />

                    </div>

                    <div className="form-group full-width">

                        <label>Địa chỉ *</label>

                        <input
                            type="text"
                            name="address"
                            value={formData.address}
                            onChange={handleChange}
                            maxLength={255}
                            placeholder="VD: 123 Trần Phú, Nha Trang, Khánh Hòa"
                            required
                        />

                    </div>

                    <div className="form-group">

                        <label>Trạng thái</label>

                        <select
                            name="status"
                            value={formData.status}
                            onChange={handleChange}
                        >

                            <option value="Active">
                                Hoạt động
                            </option>

                            <option value="Inactive">
                                Tạm ngưng
                            </option>

                        </select>

                    </div>

                </div>

                <div className="form-actions">

                    <button
                        type="button"
                        className="btn-cancel-lg"
                        onClick={onBack}
                    >
                        Hủy bỏ
                    </button>

                    <button
                        type="submit"
                        className="btn-save-lg"
                        disabled={isSubmitting}
                    >
                        {
                            isSubmitting
                                ? "Đang xử lý..."
                                : editData
                                    ? "Lưu thay đổi"
                                    : "Thêm đối tác"
                        }
                    </button>

                </div>

            </form>

        </div>

    );

};

export default PartnerForm;