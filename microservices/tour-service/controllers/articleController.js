const sequelize = require('../config/database');
const { resolveUploadedFileUrl } = require('../../shared-cloudinary');

const CATEGORY_MAP = {
  destinations: 'Cẩm nang Điểm Đến',
  tips: 'Mẹo & Kinh nghiệm',
  culture: 'Ẩm thực & Văn hóa',
  company: 'Về TravelVN & Quy định'
};

const SEED_COMPANY_ARTICLES = [
  {
    slug: 'about',
    badge: '🏢 GIỚI THIỆU',
    category: 'Về TravelVN & Quy định',
    category_slug: 'company',
    title: 'Về Chúng Tôi — Hệ Sinh Thái Du Lịch TravelVN',
    subtitle: 'Sứ mệnh kiến tạo những hành trình an toàn, minh bạch và đẳng cấp trên khắp Việt Nam.',
    read_time: '3 phút đọc',
    updated_label: 'Cập nhật: Tháng 12/2026',
    author: 'Ban Điều Hành TravelVN',
    author_role: 'Ban Quản Trị Hệ Thống',
    hero_image: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?q=80&w=1200',
    featured: 0,
    summary: 'Giới thiệu về TravelVN, tầm nhìn, giá trị cốt lõi và cam kết chất lượng dịch vụ lữ hành trọn gói.',
    tour_link: '/tours',
    tour_btn_text: 'Khám phá các Tour nổi bật',
    content_html: ''
  },
  {
    slug: 'guides',
    badge: '🚩 ĐỘI NGŨ HDV',
    category: 'Về TravelVN & Quy định',
    category_slug: 'company',
    title: 'Đội Ngũ Hướng Dẫn Viên Chuyên Nghiệp Tại TravelVN',
    subtitle: 'Tận tâm, am hiểu văn hóa bản địa và luôn đồng hành cùng du khách trên mọi cung đường.',
    read_time: '3 phút đọc',
    updated_label: 'Cập nhật: Tháng 12/2026',
    author: 'Phòng Nhân Sự & Điều Hành',
    author_role: 'TravelVN Care',
    hero_image: 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?q=80&w=1200',
    featured: 0,
    summary: 'Tiêu chuẩn tuyển chọn, đào tạo và quy trình phục vụ của đội ngũ hướng dẫn viên, tài xế TravelVN.',
    tour_link: '/tours',
    tour_btn_text: 'Xem các Tour đang mở bán',
    content_html: ''
  },
  {
    slug: 'privacy',
    badge: '🔒 BẢO MẬT',
    category: 'Về TravelVN & Quy định',
    category_slug: 'company',
    title: 'Chính Sách Bảo Mật Thông Tin Khách Hàng',
    subtitle: 'Cam kết bảo vệ tuyệt đối dữ liệu cá nhân, thông tin thanh toán và hồ sơ đặt tour của quý khách.',
    read_time: '4 phút đọc',
    updated_label: 'Cập nhật: Tháng 12/2026',
    author: 'Bộ Phận Pháp Chế TravelVN',
    author_role: 'An Toàn Thông Tin',
    hero_image: 'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?q=80&w=1200',
    featured: 0,
    summary: 'Quy định thu thập, lưu trữ, mã hóa và bảo vệ thông tin khách hàng khi đặt tour trên TravelVN.',
    tour_link: '/home',
    tour_btn_text: 'Về Trang Chủ',
    content_html: ''
  },
  {
    slug: 'terms',
    badge: '📜 QUY ĐỊNH',
    category: 'Về TravelVN & Quy định',
    category_slug: 'company',
    title: 'Điều Khoản Sử Dụng & Quy Định Đặt Tour',
    subtitle: 'Quy định về thanh toán, điều kiện đặt trước 30 ngày, chính sách đổi lịch và hoàn hủy tour.',
    read_time: '5 phút đọc',
    updated_label: 'Cập nhật: Tháng 12/2026',
    author: 'Bộ Phận Pháp Chế TravelVN',
    author_role: 'Quy Định Dịch Vụ',
    hero_image: 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?q=80&w=1200',
    featured: 0,
    summary: 'Thông tin đầy đủ về quy trình đặt tour, thanh toán VietQR, chính sách hoàn hủy và đổi lịch theo mốc ngày khởi hành.',
    tour_link: '/home',
    tour_btn_text: 'Về Trang Chủ',
    content_html: ''
  },
  {
    slug: 'central-vietnam-cuisine',
    badge: '🍲 ĐẶC SẢN MIỀN TRUNG',
    category: 'Ẩm thực & Văn hóa',
    category_slug: 'culture',
    title: 'Tinh Hoa Ẩm Thực Miền Trung: Từ Bún Bò Huế, Cao Lầu Hội An Đến Mì Quảng Đậm Đà',
    subtitle: 'Hành trình khám phá hương vị cay nồng, mặn mà và nét văn hóa ẩm thực cung đình – phố Hội đặc sắc.',
    read_time: '5 phút đọc',
    updated_label: 'Cập nhật: Tháng 12/2026',
    author: 'Minh Thư',
    author_role: 'Chuyên gia Văn hóa & Ẩm thực',
    hero_image: 'https://images.unsplash.com/photo-1555126634-323283e090fa?q=80&w=1200',
    featured: 0,
    summary: 'Khám phá những món ngon trứ danh dải đất miền Trung: Bún bò Huế chuẩn vị cố đô, Cao lầu Hội An sợi vàng dai giòn và Mì Quảng tôm thịt.',
    tour_link: '/tours?search=Đà Nẵng',
    tour_btn_text: 'Khám phá Tour Miền Trung',
    content_html: ''
  }
];

const SEED_ARTICLES = [
  {
    slug: 'phu-quoc-guide',
    badge: '🔥 HOT TREND',
    category: 'Cẩm nang Điểm Đến',
    category_slug: 'destinations',
    title: 'Cẩm Nang Du Lịch Phú Quốc 2026: Lịch Trình 4N3Đ & Mẹo Tiết Kiệm Chi Phí',
    subtitle: 'Bí kíp vi vu Đảo Ngọc trọn vẹn từ vé máy bay, chọn resort đến điểm ngắm hoàng hôn đẹp mê hồn.',
    read_time: '6 phút đọc',
    updated_label: 'Cập nhật: Tháng 10/2026',
    author: 'Ban Biên Tập TravelVN',
    author_role: 'Chuyên gia Du lịch Biển Đảo',
    hero_image: 'https://images.unsplash.com/photo-1540206395-68808572332f?q=80&w=1200',
    featured: 1,
    summary: 'Kinh nghiệm thực tế từ A-Z: thời điểm đẹp nhất, cách chọn khách sạn, điểm check-in Sunset Sanato, cáp treo Hòn Thơm và thưởng thức ẩm thực đặc sắc Đảo Ngọc.',
    tour_link: '/tours?search=Phú Quốc',
    tour_btn_text: 'Xem các Tour Phú Quốc trọn gói',
    content_html: ''
  },
  {
    slug: 'da-nang-hoi-an',
    badge: '⭐ NỔI BẬT',
    category: 'Cẩm nang Điểm Đến',
    category_slug: 'destinations',
    title: 'Đà Nẵng – Hội An – Bà Nà Hills: Đi Đâu, Ăn Gì Để Không Bỏ Lỡ Trải Nghiệm Đắt Giá?',
    subtitle: 'Khám phá thành phố biển đáng sống nhất Việt Nam và phố cổ đèn lồng rực rỡ về đêm.',
    read_time: '5 phút đọc',
    updated_label: 'Cập nhật: Tháng 10/2026',
    author: 'Ngọc Minh',
    author_role: 'Travel Blogger & Hướng dẫn viên',
    hero_image: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?q=80&w=1200',
    featured: 0,
    summary: 'Từ Cầu Vàng trên đỉnh Bà Nà, biển Mỹ Khê quyến rũ đến phố cổ Hội An cổ kính – cẩm nang chi tiết giúp bạn sắp xếp lịch trình hoàn hảo.',
    tour_link: '/tours?search=Đà Nẵng',
    tour_btn_text: 'Khám phá Tour Đà Nẵng - Hội An',
    content_html: ''
  },
  {
    slug: 'sapa-fansipan',
    badge: '🏔️ SĂN MÂY',
    category: 'Cẩm nang Điểm Đến',
    category_slug: 'destinations',
    title: 'Kinh Nghiệm Săn Mây Sapa & Chinh Phục Đỉnh Fansipan 3N2Đ Chi Tiết Nhất',
    subtitle: 'Hướng dẫn di chuyển xe giường nằm, chọn trang phục giữ ấm và kinh nghiệm đi cáp treo lên Nóc nhà Đông Dương.',
    read_time: '7 phút đọc',
    updated_label: 'Cập nhật: Tháng 10/2026',
    author: 'Hoàng Việt',
    author_role: 'Điều hành Tuyến Tây Bắc',
    hero_image: 'https://images.unsplash.com/photo-1509030450996-dd1a26dda07a?q=80&w=1200',
    featured: 0,
    summary: 'Tất tần tật những điều cần biết trước khi đặt chân đến thị trấn sương mù Sapa: bản Cát Cát, đèo Ô Quy Hồ và ẩm thực lẩu cá hồi.',
    tour_link: '/tours?search=Sapa',
    tour_btn_text: 'Xem Tour Sapa - Fansipan',
    content_html: ''
  },
  {
    slug: 'ha-long-cruise',
    badge: '🚢 DU THUYỀN 5*',
    category: 'Cẩm nang Điểm Đến',
    category_slug: 'destinations',
    title: 'Trải Nghiệm Du Thuyền Vịnh Hạ Long: Nên Chọn Ngủ Đêm Trên Vịnh Hay Đi Trong Ngày?',
    subtitle: 'So sánh chi phí, tiện ích và những lưu ý quan trọng khi đặt du thuyền tham quan kỳ quan thiên nhiên thế giới.',
    read_time: '4 phút đọc',
    updated_label: 'Cập nhật: Tháng 10/2026',
    author: 'Thu Hà',
    author_role: 'Chuyên viên Tư vấn Tour Cao cấp',
    hero_image: 'https://images.unsplash.com/photo-1528127269322-539801943592?q=80&w=1200',
    featured: 0,
    summary: 'Phân tích ưu nhược điểm của từng hạng du thuyền 4-5 sao, lịch trình chèo kayak hang Luồn và tắm biển đảo Titop.',
    tour_link: '/tours?search=Hạ Long',
    tour_btn_text: 'Xem các Tour Vịnh Hạ Long',
    content_html: ''
  },
  {
    slug: 'travel-tips-packing',
    badge: '🎒 BÍ KÍP',
    category: 'Mẹo & Kinh nghiệm',
    category_slug: 'tips',
    title: 'Checklist Hành Lý & 10 Mẹo Du Lịch Thông Minh Giúp Chuyến Đi Nhẹ Nhàng Hơn',
    subtitle: 'Quên nỗi lo mang thừa đồ hay thất lạc giấy tờ với danh sách chuẩn bị từ các hướng dẫn viên kỳ cựu.',
    read_time: '5 phút đọc',
    updated_label: 'Cập nhật: Tháng 10/2026',
    author: 'Ban Điều Hành Tour',
    author_role: 'TravelVN Care',
    hero_image: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=1200',
    featured: 0,
    summary: 'Cách cuộn quần áo tiết kiệm 40% diện tích vali, mẹo chuẩn bị túi thuốc cá nhân, giấy tờ tùy thân và ứng dụng cần có khi đi tour.',
    tour_link: '/tours',
    tour_btn_text: 'Xem tất cả Tour sắp khởi hành',
    content_html: ''
  },
  {
    slug: 'smart-tour-booking',
    badge: '💡 TIẾT KIỆM',
    category: 'Mẹo & Kinh nghiệm',
    category_slug: 'tips',
    title: 'Bí Quyết Đặt Tour Trọn Gói Giá Tốt: Nên Đặt Trước Bao Lâu & Cách Tránh Bẫy Giá Rẻ?',
    subtitle: 'Phân tích thời điểm vàng săn tour ưu đãi và các tiêu chí đánh giá một công ty lữ hành uy tín.',
    read_time: '4 phút đọc',
    updated_label: 'Cập nhật: Tháng 10/2026',
    author: 'Phòng Kinh Doanh TravelVN',
    author_role: 'Chuyên gia Tối ưu Chi phí',
    hero_image: 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?q=80&w=1200',
    featured: 0,
    summary: 'Vì sao nên đặt trước ít nhất 30 ngày? Cách đọc hợp đồng tour minh bạch không phụ thu ẩn và kiểm tra chất lượng khách sạn.',
    tour_link: '/tours',
    tour_btn_text: 'Tìm Tour Giá Tốt Ngay',
    content_html: ''
  },
  {
    slug: 'mientay-cuisine',
    badge: '🍜 ẨM THỰC',
    category: 'Ẩm thực & Văn hóa',
    category_slug: 'culture',
    title: 'Hành Trình Ẩm Thực Miền Tây: 7 Món Ngon Phải Thử Khi Về Vùng Sông Nước Cửu Long',
    subtitle: 'Từ lẩu mắm đậm đà, cá lóc nướng trui đến bánh xèo củ hủ dừa giòn rụm gây thương nhớ.',
    read_time: '5 phút đọc',
    updated_label: 'Cập nhật: Tháng 10/2026',
    author: 'Thanh Tuấn',
    author_role: 'HDV Bản địa Miền Tây',
    hero_image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?q=80&w=1200',
    featured: 0,
    summary: 'Khám phá tinh hoa ẩm thực miệt vườn sông nước Cần Thơ, Tiền Giang, An Giang khiến du khách ăn một lần nhớ mãi.',
    tour_link: '/tours?search=Miền Tây',
    tour_btn_text: 'Khám phá Tour Miền Tây',
    content_html: ''
  }
];

let schemaInitialized = false;
async function ensureArticlesSchemaAndSeed() {
  if (schemaInitialized) return;
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS articles (
      article_id INT AUTO_INCREMENT PRIMARY KEY,
      slug VARCHAR(160) NOT NULL UNIQUE,
      badge VARCHAR(100) DEFAULT '',
      category VARCHAR(120) NOT NULL DEFAULT 'Cẩm nang Điểm Đến',
      category_slug VARCHAR(60) NOT NULL DEFAULT 'destinations',
      title VARCHAR(255) NOT NULL,
      subtitle VARCHAR(500) DEFAULT '',
      read_time VARCHAR(60) DEFAULT '5 phút đọc',
      updated_label VARCHAR(120) DEFAULT '',
      author VARCHAR(120) DEFAULT 'Ban Biên Tập TravelVN',
      author_role VARCHAR(120) DEFAULT 'Chuyên gia Du lịch',
      hero_image VARCHAR(500) DEFAULT '',
      featured TINYINT(1) DEFAULT 0,
      summary TEXT,
      content_html LONGTEXT,
      tour_link VARCHAR(255) DEFAULT '/tours',
      tour_btn_text VARCHAR(160) DEFAULT 'Xem các Tour trọn gói',
      is_published TINYINT(1) DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [countRows] = await sequelize.query(`SELECT COUNT(*) AS cnt FROM articles`);
  const count = Number(countRows[0]?.cnt || 0);
  if (count === 0) {
    for (const a of SEED_ARTICLES) {
      await sequelize.query(
        `INSERT INTO articles (slug, badge, category, category_slug, title, subtitle, read_time, updated_label, author, author_role, hero_image, featured, summary, content_html, tour_link, tour_btn_text, is_published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        {
          replacements: [
            a.slug,
            a.badge,
            a.category,
            a.category_slug,
            a.title,
            a.subtitle,
            a.read_time,
            a.updated_label,
            a.author,
            a.author_role,
            a.hero_image,
            a.featured,
            a.summary,
            a.content_html,
            a.tour_link,
            a.tour_btn_text
          ]
        }
      );
    }
  }

  // Đảm bảo 4 bài thông tin công ty / quy định luôn có trong DB để NVVP có thể chỉnh sửa
  for (const c of SEED_COMPANY_ARTICLES) {
    const [existsRows] = await sequelize.query(`SELECT article_id FROM articles WHERE slug = ? LIMIT 1`, {
      replacements: [c.slug]
    });
    if (existsRows.length === 0) {
      await sequelize.query(
        `INSERT INTO articles (slug, badge, category, category_slug, title, subtitle, read_time, updated_label, author, author_role, hero_image, featured, summary, content_html, tour_link, tour_btn_text, is_published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        {
          replacements: [
            c.slug,
            c.badge,
            c.category,
            c.category_slug,
            c.title,
            c.subtitle,
            c.read_time,
            c.updated_label,
            c.author,
            c.author_role,
            c.hero_image,
            c.featured,
            c.summary,
            c.content_html,
            c.tour_link,
            c.tour_btn_text
          ]
        }
      );
    }
  }
  schemaInitialized = true;
}

function slugifyText(input) {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || `bai-viet-${Date.now()}`;
}

function mapArticleRow(row) {
  return {
    article_id: row.article_id,
    slug: row.slug,
    badge: row.badge || '',
    category: row.category || 'Cẩm nang Điểm Đến',
    categorySlug: row.category_slug || 'destinations',
    category_slug: row.category_slug || 'destinations',
    title: row.title,
    subtitle: row.subtitle || '',
    readTime: row.read_time || '5 phút đọc',
    read_time: row.read_time || '5 phút đọc',
    updated: row.updated_label || '',
    updated_label: row.updated_label || '',
    author: row.author || 'Ban Biên Tập TravelVN',
    authorRole: row.author_role || 'Chuyên gia Du lịch',
    author_role: row.author_role || 'Chuyên gia Du lịch',
    heroImage: row.hero_image || '',
    hero_image: row.hero_image || '',
    featured: Boolean(row.featured),
    summary: row.summary || '',
    content_html: row.content_html || '',
    tourLink: row.tour_link || '/tours',
    tour_link: row.tour_link || '/tours',
    tourBtnText: row.tour_btn_text || 'Xem các Tour trọn gói',
    tour_btn_text: row.tour_btn_text || 'Xem các Tour trọn gói',
    is_published: row.is_published === undefined ? true : Boolean(row.is_published),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

exports.getArticles = async (req, res) => {
  try {
    await ensureArticlesSchemaAndSeed();
    const includeUnpublished = req.query.includeUnpublished === '1' || req.query.includeUnpublished === 'true';
    const [rows] = await sequelize.query(
      `SELECT * FROM articles ${includeUnpublished ? '' : 'WHERE is_published = 1'} ORDER BY CASE slug WHEN 'phu-quoc-guide' THEN 1 WHEN 'mientay-cuisine' THEN 2 WHEN 'smart-tour-booking' THEN 3 WHEN 'sapa-fansipan' THEN 4 WHEN 'travel-tips-packing' THEN 5 WHEN 'ha-long-cruise' THEN 6 WHEN 'da-nang-hoi-an' THEN 8 ELSE 7 END ASC, featured DESC, article_id ASC`
    );
    res.json({ success: true, data: rows.map(mapArticleRow) });
  } catch (error) {
    console.error('❌ [getArticles] Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getArticleBySlug = async (req, res) => {
  try {
    await ensureArticlesSchemaAndSeed();
    const key = String(req.params.slug || '').trim();
    const [rows] = await sequelize.query(
      `SELECT * FROM articles WHERE slug = ? OR article_id = ? LIMIT 1`,
      { replacements: [key, Number(key) || 0] }
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài viết' });
    }
    res.json({ success: true, data: mapArticleRow(rows[0]) });
  } catch (error) {
    console.error('❌ [getArticleBySlug] Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createArticle = async (req, res) => {
  try {
    await ensureArticlesSchemaAndSeed();
    const {
      title,
      subtitle = '',
      slug: rawSlug,
      badge = '',
      category_slug = 'destinations',
      read_time = '5 phút đọc',
      updated_label,
      author = 'Ban Biên Tập TravelVN',
      author_role = 'Chuyên gia Du lịch',
      hero_image = '',
      featured = false,
      summary = '',
      content_html = '',
      tour_link = '/tours',
      tour_btn_text = 'Xem các Tour trọn gói',
      is_published = true
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'Tiêu đề bài viết không được để trống' });
    }

    const catSlug = CATEGORY_MAP[category_slug] ? category_slug : 'destinations';
    const categoryName = CATEGORY_MAP[catSlug];

    let baseSlug = slugifyText(rawSlug || title);
    const [dupRows] = await sequelize.query(`SELECT article_id FROM articles WHERE slug = ? LIMIT 1`, {
      replacements: [baseSlug]
    });
    if (dupRows.length > 0) {
      baseSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
    }

    const finalImageUrl = req.file ? resolveUploadedFileUrl(req.file) : String(hero_image || '').trim();
    const now = new Date();
    const defaultUpdatedLabel = updated_label || `Cập nhật: Tháng ${now.getMonth() + 1}/${now.getFullYear()}`;
    const isFeatured = featured === true || featured === 'true' || featured === 1 || featured === '1' ? 1 : 0;
    const isPublished = is_published === false || is_published === 'false' || is_published === 0 || is_published === '0' ? 0 : 1;

    const [insRes] = await sequelize.query(
      `INSERT INTO articles (slug, badge, category, category_slug, title, subtitle, read_time, updated_label, author, author_role, hero_image, featured, summary, content_html, tour_link, tour_btn_text, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      {
        replacements: [
          baseSlug,
          String(badge || '').trim(),
          categoryName,
          catSlug,
          String(title).trim(),
          String(subtitle || '').trim(),
          String(read_time || '5 phút đọc').trim(),
          defaultUpdatedLabel,
          String(author || 'Ban Biên Tập TravelVN').trim(),
          String(author_role || 'Chuyên gia Du lịch').trim(),
          finalImageUrl,
          isFeatured,
          String(summary || '').trim(),
          String(content_html || ''),
          String(tour_link || '/tours').trim(),
          String(tour_btn_text || 'Xem các Tour trọn gói').trim(),
          isPublished
        ]
      }
    );

    const [createdRows] = await sequelize.query(`SELECT * FROM articles WHERE article_id = ? LIMIT 1`, {
      replacements: [insRes]
    });

    res.status(201).json({
      success: true,
      message: 'Thêm bài viết cẩm nang thành công',
      data: createdRows.length > 0 ? mapArticleRow(createdRows[0]) : null
    });
  } catch (error) {
    console.error('❌ [createArticle] Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateArticle = async (req, res) => {
  try {
    await ensureArticlesSchemaAndSeed();
    const articleId = Number(req.params.id);
    if (!articleId) {
      return res.status(400).json({ success: false, message: 'ID bài viết không hợp lệ' });
    }

    const [existingRows] = await sequelize.query(`SELECT * FROM articles WHERE article_id = ? LIMIT 1`, {
      replacements: [articleId]
    });
    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài viết cần sửa' });
    }
    const existing = existingRows[0];

    const {
      title,
      subtitle,
      badge,
      category_slug,
      read_time,
      updated_label,
      author,
      author_role,
      hero_image,
      featured,
      summary,
      content_html,
      tour_link,
      tour_btn_text,
      is_published
    } = req.body;

    if (title !== undefined && !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'Tiêu đề bài viết không được để trống' });
    }

    const catSlug = category_slug && CATEGORY_MAP[category_slug] ? category_slug : existing.category_slug;
    const categoryName = CATEGORY_MAP[catSlug] || existing.category;
    const finalImageUrl = req.file
      ? resolveUploadedFileUrl(req.file)
      : (hero_image !== undefined ? String(hero_image).trim() : existing.hero_image);

    const now = new Date();
    const nextUpdatedLabel = updated_label !== undefined
      ? String(updated_label).trim()
      : `Cập nhật: Tháng ${now.getMonth() + 1}/${now.getFullYear()}`;

    const isFeatured = featured !== undefined
      ? (featured === true || featured === 'true' || featured === 1 || featured === '1' ? 1 : 0)
      : existing.featured;
    const isPublished = is_published !== undefined
      ? (is_published === false || is_published === 'false' || is_published === 0 || is_published === '0' ? 0 : 1)
      : existing.is_published;

    await sequelize.query(
      `UPDATE articles
       SET badge = ?, category = ?, category_slug = ?, title = ?, subtitle = ?, read_time = ?, updated_label = ?, author = ?, author_role = ?, hero_image = ?, featured = ?, summary = ?, content_html = ?, tour_link = ?, tour_btn_text = ?, is_published = ?
       WHERE article_id = ?`,
      {
        replacements: [
          badge !== undefined ? String(badge).trim() : existing.badge,
          categoryName,
          catSlug,
          title !== undefined ? String(title).trim() : existing.title,
          subtitle !== undefined ? String(subtitle).trim() : existing.subtitle,
          read_time !== undefined ? String(read_time).trim() : existing.read_time,
          nextUpdatedLabel,
          author !== undefined ? String(author).trim() : existing.author,
          author_role !== undefined ? String(author_role).trim() : existing.author_role,
          finalImageUrl,
          isFeatured,
          summary !== undefined ? String(summary).trim() : existing.summary,
          content_html !== undefined ? String(content_html) : existing.content_html,
          tour_link !== undefined ? String(tour_link).trim() : existing.tour_link,
          tour_btn_text !== undefined ? String(tour_btn_text).trim() : existing.tour_btn_text,
          isPublished,
          articleId
        ]
      }
    );

    const [updatedRows] = await sequelize.query(`SELECT * FROM articles WHERE article_id = ? LIMIT 1`, {
      replacements: [articleId]
    });

    res.json({
      success: true,
      message: 'Cập nhật bài viết thành công',
      data: updatedRows.length > 0 ? mapArticleRow(updatedRows[0]) : null
    });
  } catch (error) {
    console.error('❌ [updateArticle] Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteArticle = async (req, res) => {
  try {
    await ensureArticlesSchemaAndSeed();
    const articleId = Number(req.params.id);
    if (!articleId) {
      return res.status(400).json({ success: false, message: 'ID bài viết không hợp lệ' });
    }
    const [existingRows] = await sequelize.query(`SELECT article_id FROM articles WHERE article_id = ? LIMIT 1`, {
      replacements: [articleId]
    });
    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài viết cần xóa' });
    }

    await sequelize.query(`DELETE FROM articles WHERE article_id = ?`, {
      replacements: [articleId]
    });
    res.json({ success: true, message: 'Đã xóa bài viết thành công' });
  } catch (error) {
    console.error('❌ [deleteArticle] Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};
