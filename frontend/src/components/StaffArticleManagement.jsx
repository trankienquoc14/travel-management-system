import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useRealtime } from '../services/realtimeService';
import { BookOpen, Plus, Search, Pencil, Trash2, X, Star, Eye, EyeOff, Upload } from 'lucide-react';
import { getImageUrl } from '../utils/imageUrl';

const API_BASE_URL = (
  import.meta.env.VITE_BACKEND_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
    ? 'https://travel-management-system-new.onrender.com'
    : 'http://localhost:5000')
).replace(/\/+$/, '');

const CATEGORY_OPTIONS = [
  { value: 'destinations', label: '🏝️ Cẩm nang Điểm Đến' },
  { value: 'tips', label: '🎒 Mẹo & Kinh nghiệm' },
  { value: 'culture', label: '🍜 Ẩm thực & Văn hóa' },
  { value: 'company', label: '🏢 Về TravelVN & Quy định' }
];

const EMPTY_FORM = {
  title: '',
  subtitle: '',
  badge: '📖 CẨM NANG',
  category_slug: 'destinations',
  read_time: '5 phút đọc',
  author: 'Ban Biên Tập TravelVN',
  author_role: 'Chuyên gia Du lịch',
  hero_image: '',
  summary: '',
  content_html: '',
  tour_link: '/tours',
  tour_btn_text: 'Xem các Tour trọn gói',
  featured: false,
  is_published: true
};

const StaffArticleManagement = () => {
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const fetchArticles = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await axios.get(`${API_BASE_URL}/api/articles?includeUnpublished=1`);
      if (res.data?.success && Array.isArray(res.data.data)) {
        setArticles(res.data.data);
      }
    } catch (err) {
      console.error('Lỗi tải danh sách bài viết:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchArticles();
  }, []);

  useRealtime('realtime:dashboard', () => {
    fetchArticles(true);
  });

  const openCreateModal = () => {
    setEditingArticle(null);
    setFormData(EMPTY_FORM);
    setImageFile(null);
    setImagePreview('');
    setIsModalOpen(true);
  };

  const openEditModal = (art) => {
    setEditingArticle(art);
    setFormData({
      title: art.title || '',
      subtitle: art.subtitle || '',
      badge: art.badge || '',
      category_slug: art.category_slug || art.categorySlug || 'destinations',
      read_time: art.read_time || art.readTime || '5 phút đọc',
      author: art.author || 'Ban Biên Tập TravelVN',
      author_role: art.author_role || art.authorRole || 'Chuyên gia Du lịch',
      hero_image: art.hero_image || art.heroImage || '',
      summary: art.summary || '',
      content_html: art.content_html || '',
      tour_link: art.tour_link || art.tourLink || '/tours',
      tour_btn_text: art.tour_btn_text || art.tourBtnText || 'Xem các Tour trọn gói',
      featured: Boolean(art.featured),
      is_published: art.is_published !== false
    });
    setImageFile(null);
    setImagePreview(art.hero_image || art.heroImage || '');
    setIsModalOpen(true);
  };

  const handleImageFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      alert('Vui lòng nhập tiêu đề bài viết!');
      return;
    }

    try {
      setIsSaving(true);
      const token = localStorage.getItem('token');
      const payload = new FormData();
      Object.entries(formData).forEach(([key, val]) => {
        payload.append(key, val === null || val === undefined ? '' : String(val));
      });
      if (imageFile) {
        payload.append('image', imageFile);
      }

      const config = {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      };

      if (editingArticle?.article_id) {
        await axios.put(`${API_BASE_URL}/api/articles/${editingArticle.article_id}`, payload, config);
        localStorage.removeItem('travelvn_articles_cache_v1');
        alert('Cập nhật bài viết cẩm nang thành công!');
      } else {
        await axios.post(`${API_BASE_URL}/api/articles`, payload, config);
        localStorage.removeItem('travelvn_articles_cache_v1');
        alert('Thêm bài viết cẩm nang mới thành công!');
      }

      setIsModalOpen(false);
      fetchArticles();
    } catch (err) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi lưu bài viết!');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (art) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa bài viết "${art.title}" không?`)) return;
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API_BASE_URL}/api/articles/${art.article_id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      localStorage.removeItem('travelvn_articles_cache_v1');
      alert('Đã xóa bài viết thành công!');
      fetchArticles();
    } catch (err) {
      alert(err.response?.data?.message || 'Không thể xóa bài viết!');
    }
  };

  const filteredArticles = articles.filter((art) => {
    const cat = art.category_slug || art.categorySlug;
    const matchCat = categoryFilter === 'all' || cat === categoryFilter;
    const q = searchTerm.trim().toLowerCase();
    const matchSearch =
      !q ||
      (art.title || '').toLowerCase().includes(q) ||
      (art.summary || '').toLowerCase().includes(q) ||
      (art.category || '').toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  return (
    <div style={{ padding: '24px', maxWidth: '1320px', margin: '0 auto' }}>
      {/* HEADER */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '18px',
          padding: '22px 26px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
          marginBottom: '22px'
        }}
      >
        <div>
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
            Quản trị nội dung trang chủ
          </div>
          <h2 style={{ margin: 0, fontSize: '22px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BookOpen size={24} color="#16a34a" />
            Quản Lý Cẩm Nang & Kinh Nghiệm Du Lịch
          </h2>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '11px 20px',
            borderRadius: '12px',
            border: 'none',
            background: 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: '700',
            cursor: 'pointer',
            boxShadow: '0 6px 16px rgba(22, 163, 74, 0.25)'
          }}
        >
          <Plus size={18} />
          Thêm bài viết mới
        </button>
      </div>

      {/* FILTER BAR */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          padding: '16px 20px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
          marginBottom: '20px'
        }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            style={{
              padding: '8px 14px',
              borderRadius: '10px',
              border: categoryFilter === 'all' ? 'none' : '1px solid #e2e8f0',
              background: categoryFilter === 'all' ? '#0f172a' : '#f8fafc',
              color: categoryFilter === 'all' ? '#ffffff' : '#475569',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer'
            }}
          >
            Tất cả ({articles.length})
          </button>
          {CATEGORY_OPTIONS.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setCategoryFilter(c.value)}
              style={{
                padding: '8px 14px',
                borderRadius: '10px',
                border: categoryFilter === c.value ? 'none' : '1px solid #e2e8f0',
                background: categoryFilter === c.value ? '#16a34a' : '#f8fafc',
                color: categoryFilter === c.value ? '#ffffff' : '#475569',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', minWidth: '260px', flex: '0 1 320px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tiêu đề, chuyên mục..."
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '9px 14px 9px 36px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '13.5px',
              outline: 'none'
            }}
          />
        </div>
      </div>

      {/* ARTICLES TABLE */}
      <div style={{ background: '#ffffff', borderRadius: '18px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>⏳ Đang tải danh sách bài viết...</div>
        ) : filteredArticles.length === 0 ? (
          <div style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>Chưa có bài viết nào phù hợp.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontSize: '12.5px', color: '#475569', textTransform: 'uppercase' }}>
                  <th style={{ padding: '14px 16px' }}>Bài viết</th>
                  <th style={{ padding: '14px 16px' }}>Chuyên mục</th>
                  <th style={{ padding: '14px 16px' }}>Tác giả & Thời gian</th>
                  <th style={{ padding: '14px 16px' }}>Trạng thái</th>
                  <th style={{ padding: '14px 16px', textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredArticles.map((art) => (
                  <tr key={art.article_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '14px 16px', maxWidth: '420px' }}>
                      <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                        <img
                          src={getImageUrl(art.heroImage || art.hero_image)}
                          alt={art.title}
                          style={{ width: '76px', height: '54px', borderRadius: '10px', objectFit: 'cover', flexShrink: 0, background: '#f1f5f9' }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px', flexWrap: 'wrap' }}>
                            {art.featured && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', background: '#fef3c7', color: '#b45309', padding: '2px 8px', borderRadius: '8px', fontSize: '11px', fontWeight: '700' }}>
                                <Star size={11} /> Nổi bật
                              </span>
                            )}
                            {art.badge && (
                              <span style={{ background: '#f1f5f9', color: '#334155', padding: '2px 8px', borderRadius: '8px', fontSize: '11px', fontWeight: '700' }}>
                                {art.badge}
                              </span>
                            )}
                          </div>
                          <div style={{ fontWeight: '700', color: '#0f172a', fontSize: '14px', lineHeight: '1.35' }}>{art.title}</div>
                          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            /{art.slug}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: '13px', fontWeight: '600', color: '#0284c7' }}>
                      {art.category}
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: '13px', color: '#475569' }}>
                      <div style={{ fontWeight: '600', color: '#1e293b' }}>{art.author}</div>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>
                        {art.readTime || art.read_time} • {art.updated || art.updated_label}
                      </div>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      {art.is_published !== false ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#dcfce7', color: '#166534', padding: '4px 10px', borderRadius: '10px', fontSize: '12px', fontWeight: '700' }}>
                          <Eye size={13} /> Đang hiển thị
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#f1f5f9', color: '#64748b', padding: '4px 10px', borderRadius: '10px', fontSize: '12px', fontWeight: '700' }}>
                          <EyeOff size={13} /> Đang ẩn
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        onClick={() => openEditModal(art)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '8px',
                          border: '1px solid #bae6fd',
                          background: '#f0f9ff',
                          color: '#0369a1',
                          fontWeight: '700',
                          fontSize: '12.5px',
                          cursor: 'pointer',
                          marginRight: '8px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                      >
                        <Pencil size={13} /> Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(art)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '8px',
                          border: '1px solid #fecdd3',
                          background: '#fff1f2',
                          color: '#be123c',
                          fontWeight: '700',
                          fontSize: '12.5px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                      >
                        <Trash2 size={13} /> Xóa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ADD / EDIT MODAL */}
      {isModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              width: '100%',
              maxWidth: '760px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 25px 50px rgba(0,0,0,0.25)'
            }}
          >
            <div style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                {editingArticle ? '✏️ Chỉnh sửa bài viết cẩm nang' : '➕ Thêm bài viết cẩm nang mới'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                style={{ border: 'none', background: '#f1f5f9', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ padding: '22px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Tiêu đề bài viết *
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="VD: Kinh nghiệm du lịch Đà Lạt mùa hoa anh đào..."
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Mô tả ngắn (Subtitle)
                </label>
                <input
                  type="text"
                  value={formData.subtitle}
                  onChange={(e) => setFormData({ ...formData, subtitle: e.target.value })}
                  placeholder="Dòng mô tả ngắn hiển thị dưới tiêu đề lớn..."
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Chuyên mục
                  </label>
                  <select
                    value={formData.category_slug}
                    onChange={(e) => setFormData({ ...formData, category_slug: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px', background: '#fff' }}
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Nhãn (Badge)
                  </label>
                  <input
                    type="text"
                    value={formData.badge}
                    onChange={(e) => setFormData({ ...formData, badge: e.target.value })}
                    placeholder="VD: 🔥 HOT TREND"
                    style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Thời gian đọc
                  </label>
                  <input
                    type="text"
                    value={formData.read_time}
                    onChange={(e) => setFormData({ ...formData, read_time: e.target.value })}
                    placeholder="VD: 5 phút đọc"
                    style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Tác giả
                  </label>
                  <input
                    type="text"
                    value={formData.author}
                    onChange={(e) => setFormData({ ...formData, author: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Link Tour gợi ý
                  </label>
                  <input
                    type="text"
                    value={formData.tour_link}
                    onChange={(e) => setFormData({ ...formData, tour_link: e.target.value })}
                    placeholder="/tours?search=Đà Lạt"
                    style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Ảnh bìa (Tải ảnh lên hoặc dán URL ảnh)
                </label>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '9px 14px',
                      borderRadius: '10px',
                      background: '#f1f5f9',
                      color: '#334155',
                      fontSize: '13px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      border: '1px solid #cbd5e1'
                    }}
                  >
                    <Upload size={15} /> Chọn ảnh từ máy
                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageFileChange} />
                  </label>
                  <input
                    type="text"
                    value={formData.hero_image}
                    onChange={(e) => {
                      setFormData({ ...formData, hero_image: e.target.value });
                      setImageFile(null);
                      setImagePreview(e.target.value);
                    }}
                    placeholder="Hoặc dán URL ảnh (https://...)"
                    style={{ flex: 1, minWidth: '220px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px' }}
                  />
                </div>
                {imagePreview && (
                  <img
                    src={imageFile ? imagePreview : getImageUrl(imagePreview)}
                    alt="Preview"
                    style={{ marginTop: '10px', width: '100%', maxHeight: '160px', objectFit: 'cover', borderRadius: '12px', border: '1px solid #e2e8f0' }}
                  />
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Tóm tắt nội dung (hiển thị trên thẻ bài viết)
                </label>
                <textarea
                  rows={2}
                  value={formData.summary}
                  onChange={(e) => setFormData({ ...formData, summary: e.target.value })}
                  placeholder="Tóm tắt 1-2 câu về bài viết..."
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px', fontFamily: 'inherit' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Nội dung chi tiết bài viết
                </label>
                <textarea
                  rows={6}
                  value={formData.content_html}
                  onChange={(e) => setFormData({ ...formData, content_html: e.target.value })}
                  placeholder="Nhập nội dung bài viết (hỗ trợ xuống dòng tự nhiên hoặc thẻ HTML cơ bản)..."
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px', fontFamily: 'inherit' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '20px', alignItems: 'center', flexWrap: 'wrap' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', fontWeight: '600', color: '#1e293b', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formData.featured}
                    onChange={(e) => setFormData({ ...formData, featured: e.target.checked })}
                  />
                  Đánh dấu bài viết nổi bật
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', fontWeight: '600', color: '#1e293b', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formData.is_published}
                    onChange={(e) => setFormData({ ...formData, is_published: e.target.checked })}
                  />
                  Hiển thị trên trang khách hàng
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px', paddingTop: '14px', borderTop: '1px solid #e2e8f0' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontWeight: '700', cursor: 'pointer' }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  style={{
                    padding: '10px 22px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#16a34a',
                    color: '#ffffff',
                    fontWeight: '700',
                    cursor: isSaving ? 'not-allowed' : 'pointer',
                    opacity: isSaving ? 0.7 : 1
                  }}
                >
                  {isSaving ? 'Đang lưu...' : (editingArticle ? 'Lưu thay đổi' : 'Đăng bài viết')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StaffArticleManagement;
