/**
 * ERP Database Tools for Gemini Function Calling
 * All queries are strictly read-only, parameterized, bounded, and enforce JWT ownership for personal data.
 */

const { sortPlacesByProximity } = require('./placesCoordinates');

let Type = { OBJECT: 'OBJECT', STRING: 'STRING', NUMBER: 'NUMBER', BOOLEAN: 'BOOLEAN', ARRAY: 'ARRAY' };
try {
  const genai = require('@google/genai');
  if (genai && genai.Type) Type = genai.Type;
} catch (e) {}

const GEMINI_TOOL_DECLARATIONS = [
  {
    name: 'searchTours',
    description:
      'Tìm kiếm danh sách tour du lịch đang hoạt động trong CSDL TravelVN ERP theo địa điểm, từ khóa tên tour, ngân sách tối đa (VNĐ), số ngày hoặc vùng miền. Trả về tối đa 8 tour kèm giá và đợt khởi hành gần nhất.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        destination: {
          type: Type.STRING,
          description: 'Tên địa điểm muốn đi (ví dụ: Đà Lạt, Phú Quốc, Nha Trang, Đà Nẵng, Sapa, Hà Nội, Phan Thiết, Hạ Long).'
        },
        keyword: {
          type: Type.STRING,
          description: 'Từ khóa tìm trong tên tour hoặc mô tả.'
        },
        maxPrice: {
          type: Type.NUMBER,
          description: 'Ngân sách tối đa cho mỗi khách (VNĐ). Bắt buộc truyền nếu khách nêu ngân sách.'
        },
        minPrice: {
          type: Type.NUMBER,
          description: 'Ngân sách tối thiểu cho mỗi khách (VNĐ).'
        },
        minDays: {
          type: Type.INTEGER,
          description: 'Số ngày tối thiểu (ví dụ: du lịch xa, dài ngày thì minDays = 3).'
        },
        maxDays: {
          type: Type.INTEGER,
          description: 'Số ngày tối đa (ví dụ: tour ngắn ngày, trong ngày thì maxDays = 1 hoặc 2).'
        },
        region: {
          type: Type.STRING,
          description: 'Vùng miền: north (miền Bắc), central (miền Trung), highland (Tây Nguyên), south (miền Nam/miền Tây), beach (biển/đảo).'
        },
        onlyPromo: {
          type: Type.BOOLEAN,
          description: 'Đặt true khi khách hỏi về tour đang giảm giá, ưu đãi, khuyến mãi (hệ thống tự động giảm 10% cho đợt khởi hành mở bán còn chỗ cách hôm nay 30-45 ngày).'
        }
      }
    }
  },
  {
    name: 'getTourDetailsAndItinerary',
    description:
      'Lấy thông tin chi tiết của một tour cụ thể gồm mô tả, giá niêm yết, số ngày, lịch trình chi tiết từng ngày và các đợt khởi hành sắp tới.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tourId: {
          type: Type.INTEGER,
          description: 'Mã tour (tour_id) nếu đã biết.'
        },
        tourName: {
          type: Type.STRING,
          description: 'Tên tour hoặc địa điểm của tour cần xem chi tiết.'
        }
      }
    }
  },
  {
    name: 'getTourDeparturesAndSlots',
    description:
      'Kiểm tra lịch khởi hành, ngày về và số chỗ còn trống (available_slots) thực tế của các tour sắp khởi hành.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tourId: {
          type: Type.INTEGER,
          description: 'Mã tour (tour_id) cần kiểm tra chỗ trống.'
        },
        destination: {
          type: Type.STRING,
          description: 'Tên địa điểm cần kiểm tra lịch khởi hành và chỗ trống.'
        }
      }
    }
  },
  {
    name: 'listAvailableVehicles',
    description:
      'Tra cứu các dòng xe du lịch hiện có và đang sẵn sàng phục vụ (4 chỗ, 7 chỗ, 16 chỗ, 29 chỗ, 45 chỗ...).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        minSeats: {
          type: Type.INTEGER,
          description: 'Số chỗ ngồi tối thiểu cần tìm.'
        }
      }
    }
  },
  {
    name: 'getMyBookings',
    description:
      'Tra cứu các đơn đặt tour của CHÍNH khách hàng đang đăng nhập (dựa trên JWT xác thực). Tuyệt đối không dùng để tra cứu đơn hàng của người khác.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        bookingId: {
          type: Type.INTEGER,
          description: 'Mã đơn đặt tour cụ thể (tùy chọn).'
        }
      }
    }
  },
  {
    name: 'prepareCustomTourDraft',
    description:
      'Trích xuất và chuẩn hóa toàn bộ nhu cầu thiết kế tour riêng của khách hàng để tự động điền sẵn vào form Thiết kế Tour (/build-tour). KHÔNG tự ý gửi đơn. Gọi tool này bất cứ khi nào khách muốn thiết kế tour riêng, lên lịch trình theo yêu cầu hoặc nhờ điền sẵn yêu cầu thiết kế tour.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        destination: {
          type: Type.STRING,
          description: 'Tỉnh/thành phố điểm đến (ví dụ: Đà Lạt, Phú Quốc, Nha Trang, Đà Nẵng, Huế, Hội An, Cần Thơ, Vũng Tàu...).'
        },
        pickup_location: {
          type: Type.STRING,
          description: 'Điểm đón khách (ví dụ: TP.HCM, Hà Nội, Đà Nẵng, Cần Thơ, hoặc địa chỉ cụ thể).'
        },
        departure_date: {
          type: Type.STRING,
          description: 'Ngày khởi hành dự kiến dạng YYYY-MM-DD (phải cách ngày hiện tại tối thiểu 10 ngày).'
        },
        departure_time: {
          type: Type.STRING,
          description: 'Giờ khởi hành dự kiến dạng HH:MM (ví dụ: 06:00, 07:30).'
        },
        duration_days: {
          type: Type.INTEGER,
          description: 'Số ngày đi tour (ví dụ: 3N2Đ -> 3, 2N1Đ -> 2).'
        },
        adults: {
          type: Type.INTEGER,
          description: 'Số người lớn (>= 12 tuổi). Mặc định 1 nếu không rõ.'
        },
        children: {
          type: Type.INTEGER,
          description: 'Số trẻ em (5-11 tuổi).'
        },
        toddlers: {
          type: Type.INTEGER,
          description: 'Số trẻ nhỏ (2-4 tuổi).'
        },
        infants: {
          type: Type.INTEGER,
          description: 'Số em bé (< 2 tuổi).'
        },
        budget_estimate: {
          type: Type.NUMBER,
          description: 'Ngân sách dự kiến bằng VNĐ (số nguyên, ví dụ 4000000).'
        },
        budgetIsGroupTotal: {
          type: Type.BOOLEAN,
          description: 'Đặt true nếu số tiền khách nêu là tổng chi phí cho CẢ ĐOÀN; đặt false nếu là ngân sách mỗi khách.'
        },
        hotelMode: {
          type: Type.STRING,
          description: 'Chế độ lưu trú: select (mặc định cho tour >= 2 ngày, kể cả khi khách chỉ nêu hạng sao như "khách sạn 4 sao", "3 sao", "resort" để hệ thống tự chọn khách sạn phù hợp ngân sách), company (CHỈ dùng khi khách nói rõ nhờ công ty sắp xếp/đề xuất hoặc tour 1 ngày), self (khách tự túc).'
        },
        hotelCategory: {
          type: Type.STRING,
          description: 'Phân khúc khách sạn: all, standard (tiêu chuẩn 2-3 sao), luxury (cao cấp 4-5 sao/resort).'
        },
        transportMode: {
          type: Type.STRING,
          description: 'Chế độ phương tiện: select (mặc định khi khách nêu loại xe/máy bay như "xe Limousine", "xe tiêu chuẩn", "máy bay"), company (chỉ dùng khi khách nói rõ để công ty đề xuất), custom (tự túc/yêu cầu riêng).'
        },
        transportCategory: {
          type: Type.STRING,
          description: 'Nhóm phương tiện: standard (xe du lịch tiêu chuẩn), limousine (xe Limousine/VIP), flight (máy bay).'
        },
        guideMode: {
          type: Type.STRING,
          description: 'Hướng dẫn viên: company (công ty bố trí), self (tự túc).'
        },
        mealMode: {
          type: Type.STRING,
          description: 'Ăn uống: company (công ty lo theo lịch trình), self (tự túc).'
        },
        activityKeywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Danh sách tên các điểm tham quan, hoạt động khách muốn đi (ví dụ: ["Bà Nà Hills", "Chùa Linh Ứng"]).'
        },
        note: {
          type: Type.STRING,
          description: 'Ghi chú hoặc yêu cầu đặc biệt khác của khách hàng.'
        },
        feasibilityWarnings: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Danh sách các cảnh báo bằng tiếng Việt nếu phát hiện bất kỳ điểm vô lý, mâu thuẫn hoặc bất khả thi nào trong mô tả của khách (ví dụ: đi >15 ngày, đi 1 ngày cho chặng quá xa, đi xe đường bộ ra đảo, số đêm khách sạn lớn hơn số ngày, không có người lớn, hoặc ngân sách quá thấp phi thực tế dưới 500.000 VNĐ/người/ngày với tour có lưu trú; KHÔNG cảnh báo nếu ngân sách >= 800.000 VNĐ/người/ngày cho tour tiêu chuẩn). Để mảng rỗng nếu hợp lý.'
        },
        isInvalidRequest: {
          type: Type.BOOLEAN,
          description: 'Đặt true nếu mô tả hoàn toàn vô nghĩa, spam, trêu đùa hoặc bất khả thi (ví dụ: du lịch sao Hỏa, 0 ngày, 1000 ngày...).'
        }
      }
    }
  }
];

function formatDateVi(d) {
  if (!d) return null;
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('vi-VN');
}

function extractTourAgePricing(basePrice, rawDesignData) {
  const adultVnd = Math.round(Number(basePrice || 0));
  let parsedDesign = null;
  if (rawDesignData) {
    try {
      parsedDesign = typeof rawDesignData === 'string' ? JSON.parse(rawDesignData) : rawDesignData;
    } catch {
      parsedDesign = null;
    }
  }
  const ageMult = parsedDesign?.costConfig?.ageMultiplier || {};
  const calc = (type, defaultPct) => {
    const cfg = ageMult[type];
    const pct = cfg && cfg.percent !== undefined && cfg.percent !== null ? Number(cfg.percent) : defaultPct;
    const surcharge = cfg && cfg.fixed_surcharge !== undefined && cfg.fixed_surcharge !== null ? Number(cfg.fixed_surcharge) : 0;
    const price = Math.round(adultVnd * (pct / 100) + surcharge);
    return { pct, surcharge, price };
  };

  const child = calc('child', 75);
  const toddler = calc('toddler', 50);
  const infant = calc('infant', 0);
  const singleSupplement = Math.round(Number(parsedDesign?.costConfig?.variable?.singleSupplement || 0));

  return {
    is_custom_configured: Boolean(ageMult.child || ageMult.toddler || ageMult.infant),
    adult_price_vnd: adultVnd,
    child_percent: child.pct,
    child_price_vnd: child.price,
    toddler_percent: toddler.pct,
    toddler_price_vnd: toddler.price,
    infant_percent: infant.pct,
    infant_price_vnd: infant.price,
    single_supplement_vnd: singleSupplement
  };
}

const DESTINATION_ALIAS_GROUPS = [
  ['tp. hồ chí minh', 'hồ chí minh', 'sài gòn', 'vũng tàu', 'bà rịa', 'bà rịa - vũng tàu', 'hồ tràm', 'côn đảo', 'bình dương'],
  ['lâm đồng', 'đà lạt', 'đắk nông'],
  ['bình thuận', 'phan thiết', 'mũi né', 'phú quý'],
  ['khánh hòa', 'nha trang', 'ninh thuận', 'phan rang', 'vĩnh hy'],
  ['đà nẵng', 'quảng nam', 'hội an', 'cù lao chàm'],
  ['an giang', 'kiên giang', 'phú quốc', 'hà tiên', 'nam du', 'rạch giá'],
  ['gia lai', 'pleiku', 'bình định', 'quy nhơn'],
  ['tuyên quang', 'hà giang', 'đồng văn'],
  ['đắk lắk', 'buôn ma thuột', 'phú yên', 'tuy hòa'],
  ['quảng ngãi', 'kon tum', 'măng đen', 'lý sơn'],
  ['cần thơ', 'sóc trăng', 'hậu giang'],
  ['đồng tháp', 'tiền giang', 'mỹ tho'],
  ['cà mau', 'bạc liêu'],
  ['vĩnh long', 'bến tre', 'trà vinh'],
  ['lào cai', 'sapa', 'sa pa', 'yên bái', 'mù cang chải'],
  ['quảng trị', 'quảng bình', 'phong nha'],
  ['ninh bình', 'tràng an', 'hà nam', 'tam chúc', 'nam định'],
  ['phú thọ', 'vĩnh phúc', 'tam đảo', 'hòa bình', 'mai châu'],
  ['hải phòng', 'cát bà', 'hải dương'],
  ['thái nguyên', 'bắc kạn', 'ba bể'],
  ['tây ninh', 'long an']
];

function expandDestinationKeywords(rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return [];
  const expanded = new Set([q]);
  if (q.length < 4) return Array.from(expanded);
  for (const group of DESTINATION_ALIAS_GROUPS) {
    const matched = group.some((term) => term === q || q.includes(term) || (q.length >= 5 && term.includes(q)));
    if (matched) {
      for (const term of group) expanded.add(term);
    }
  }
  return Array.from(expanded);
}

async function searchTours(pool, args = {}) {
  const { destination, keyword, maxPrice, minPrice, minDays, maxDays, region, isFar, isNear, isCheapSort, onlyPromo } = args;
  const where = [`t.status = 'Active'`, `(t.is_custom IS NULL OR t.is_custom = 0)`];
  const params = [];

  if (onlyPromo) {
    where.push(`EXISTS (SELECT 1 FROM departures dp WHERE dp.tour_id = t.tour_id AND dp.status = 'Open' AND dp.available_slots > 0 AND DATEDIFF(dp.departure_date, CURDATE()) BETWEEN 30 AND 45)`);
  }

  if (destination && String(destination).trim()) {
    const terms = expandDestinationKeywords(destination);
    const orClauses = terms.map(() => `(LOWER(t.destination) LIKE ? OR LOWER(t.tour_name) LIKE ?)`).join(' OR ');
    where.push(`(${orClauses})`);
    terms.forEach((term) => params.push(`%${term}%`, `%${term}%`));
  }
  if (keyword && String(keyword).trim()) {
    const like = `%${String(keyword).trim()}%`;
    where.push(`(t.tour_name LIKE ? OR t.destination LIKE ? OR t.description LIKE ?)`);
    params.push(like, like, like);
  }
  if (typeof maxPrice === 'number' && maxPrice > 0) {
    where.push(`t.base_price <= ?`);
    params.push(maxPrice);
  }
  if (typeof minPrice === 'number' && minPrice > 0) {
    where.push(`t.base_price >= ?`);
    params.push(minPrice);
  }
  if (typeof minDays === 'number' && minDays > 0) {
    where.push(`t.duration_days >= ?`);
    params.push(minDays);
  }
  if (typeof maxDays === 'number' && maxDays > 0) {
    where.push(`t.duration_days <= ?`);
    params.push(maxDays);
  }

  // Filter for far/long distance tours
  if (isFar) {
    where.push(`(t.duration_days >= 3 OR t.destination NOT IN ('Vũng Tàu', 'Tây Ninh', 'Đồng Tháp', 'Bến Tre', 'Cần Thơ', 'Mỹ Tho'))`);
  }
  // Filter for near/short tours (cuối tuần, ngắn ngày bao gồm cả tour 2N1Đ hoặc 3N2Đ)
  if (isNear) {
    where.push(`(t.duration_days <= 3 OR t.destination IN ('Vũng Tàu', 'Tây Ninh', 'Đồng Tháp', 'Bến Tre', 'Cần Thơ', 'Mỹ Tho', 'Đà Lạt', 'Phú Quốc'))`);
  }

  // Filter for region
  if (region) {
    const REGION_MAP = {
      north: ['Hà Nội', 'Sapa', 'Hạ Long', 'Ninh Bình', 'Hà Giang', 'Tuyên Quang', 'Tam Chúc', 'Tràng An', 'Lào Cai', 'Hải Phòng', 'Phú Thọ'],
      central: ['Đà Nẵng', 'Hội An', 'Huế', 'Nha Trang', 'Khánh Hòa', 'Quy Nhơn', 'Phú Yên', 'Phan Thiết', 'Mũi Né', 'Quảng Trị', 'Quảng Bình', 'Quảng Ngãi'],
      highland: ['Tây Nguyên', 'Đắk Lắk', 'Đà Lạt', 'Lâm Đồng', 'Pleiku', 'Gia Lai', 'Măng Đen', 'Buôn Ma Thuột', 'Kon Tum'],
      south: ['Cần Thơ', 'Miền Tây', 'Tây Ninh', 'Đồng Tháp', 'Vũng Tàu', 'Hồ Chí Minh', 'Bến Tre', 'Vĩnh Long', 'Cà Mau', 'Mỹ Tho', 'An Giang', 'Phú Quốc'],
      beach: ['Phú Quốc', 'Nha Trang', 'Khánh Hòa', 'Đà Nẵng', 'Vũng Tàu', 'Quy Nhơn', 'Phú Yên', 'Phan Thiết', 'Mũi Né', 'Côn Đảo'],
      mountain: ['Đà Lạt', 'Sapa', 'Hà Giang', 'Mộc Châu', 'Tây Nguyên', 'Măng Đen', 'Đắk Lắk', 'Pleiku', 'Buôn Ma Thuột', 'Kon Tum', 'Lâm Đồng']
    };
    const targetTerms = REGION_MAP[String(region).toLowerCase()];
    if (targetTerms && targetTerms.length > 0) {
      const orClauses = targetTerms.map(() => `(t.destination LIKE ? OR t.tour_name LIKE ?)`).join(' OR ');
      where.push(`(${orClauses})`);
      targetTerms.forEach((term) => params.push(`%${term}%`, `%${term}%`));
    }
  }

  const orderBy = (typeof maxPrice === 'number' && maxPrice > 0) || isCheapSort
    ? 't.base_price ASC, total_available_slots DESC'
    : 'total_available_slots DESC, t.tour_id DESC';

  const sql = `
    SELECT
      t.tour_id,
      t.tour_name,
      t.destination,
      t.duration_days,
      t.base_price,
      t.design_data,
      LEFT(COALESCE(t.description, ''), 240) AS short_description,
      (
        SELECT d.departure_date
        FROM departures d
        WHERE d.tour_id = t.tour_id AND d.departure_date >= DATE_ADD(CURDATE(), INTERVAL 30 DAY) AND d.status = 'Open' AND d.available_slots > 0
        ORDER BY d.departure_date ASC
        LIMIT 1
      ) AS next_departure_date,
      (
        SELECT d.available_slots
        FROM departures d
        WHERE d.tour_id = t.tour_id AND d.departure_date >= DATE_ADD(CURDATE(), INTERVAL 30 DAY) AND d.status = 'Open' AND d.available_slots > 0
        ORDER BY d.departure_date ASC
        LIMIT 1
      ) AS next_departure_slots,
      COALESCE(SUM(CASE WHEN d.departure_date >= DATE_ADD(CURDATE(), INTERVAL 30 DAY) AND d.status = 'Open' AND d.available_slots > 0 THEN d.available_slots ELSE 0 END), 0) AS total_available_slots,
      CASE WHEN EXISTS (
        SELECT 1 FROM departures dp
        WHERE dp.tour_id = t.tour_id AND dp.status = 'Open' AND dp.available_slots > 0
          AND DATEDIFF(dp.departure_date, CURDATE()) BETWEEN 30 AND 45
      ) THEN 10 ELSE 0 END AS promo_discount_percent,
      (
        SELECT dp.departure_date
        FROM departures dp
        WHERE dp.tour_id = t.tour_id AND dp.status = 'Open' AND dp.available_slots > 0
          AND DATEDIFF(dp.departure_date, CURDATE()) BETWEEN 30 AND 45
        ORDER BY dp.departure_date ASC
        LIMIT 1
      ) AS promo_departure_date
    FROM tours t
    LEFT JOIN departures d ON t.tour_id = d.tour_id
    WHERE ${where.join(' AND ')}
    GROUP BY t.tour_id, t.tour_name, t.destination, t.duration_days, t.base_price, t.design_data, t.description
    ORDER BY ${orderBy}
    LIMIT 8
  `;

  const [rows] = await pool.query(sql, params);

  // If no tours match constraint, find closest/alternative active tours
  let suggestedAlternatives = [];
  let minPriceInDb = null;
  if (rows.length === 0) {
    try {
      const altWhere = [`t.status = 'Active'`, `(t.is_custom IS NULL OR t.is_custom = 0)`];
      const altParams = [];
      if (destination && String(destination).trim()) {
        const like = `%${String(destination).trim()}%`;
        altWhere.push(`(t.destination LIKE ? OR t.tour_name LIKE ?)`);
        altParams.push(like, like);
      }
      const altOrder = isNear || (typeof maxDays === 'number' && maxDays > 0)
        ? 't.duration_days ASC, t.base_price ASC'
        : 't.base_price ASC';

      const altSql = `
        SELECT
          t.tour_id,
          t.tour_name,
          t.destination,
          t.duration_days,
          t.base_price,
          t.design_data,
          LEFT(COALESCE(t.description, ''), 240) AS short_description,
          (
            SELECT d.departure_date
            FROM departures d
            WHERE d.tour_id = t.tour_id AND d.departure_date >= DATE_ADD(CURDATE(), INTERVAL 30 DAY) AND d.status = 'Open' AND d.available_slots > 0
            ORDER BY d.departure_date ASC
            LIMIT 1
          ) AS next_departure_date,
          (
            SELECT d.available_slots
            FROM departures d
            WHERE d.tour_id = t.tour_id AND d.departure_date >= DATE_ADD(CURDATE(), INTERVAL 30 DAY) AND d.status = 'Open' AND d.available_slots > 0
            ORDER BY d.departure_date ASC
            LIMIT 1
          ) AS next_departure_slots,
          COALESCE(SUM(CASE WHEN d.departure_date >= DATE_ADD(CURDATE(), INTERVAL 30 DAY) AND d.status = 'Open' AND d.available_slots > 0 THEN d.available_slots ELSE 0 END), 0) AS total_available_slots,
      CASE WHEN EXISTS (
        SELECT 1 FROM departures dp
        WHERE dp.tour_id = t.tour_id AND dp.status = 'Open' AND dp.available_slots > 0
          AND DATEDIFF(dp.departure_date, CURDATE()) BETWEEN 30 AND 45
      ) THEN 10 ELSE 0 END AS promo_discount_percent,
      (
        SELECT dp.departure_date
        FROM departures dp
        WHERE dp.tour_id = t.tour_id AND dp.status = 'Open' AND dp.available_slots > 0
          AND DATEDIFF(dp.departure_date, CURDATE()) BETWEEN 30 AND 45
        ORDER BY dp.departure_date ASC
        LIMIT 1
      ) AS promo_departure_date
        FROM tours t
        LEFT JOIN departures d ON t.tour_id = d.tour_id
        WHERE ${altWhere.join(' AND ')}
        GROUP BY t.tour_id, t.tour_name, t.destination, t.duration_days, t.base_price, t.design_data, t.description
        ORDER BY ${altOrder}
        LIMIT 4
      `;
      const [altRows] = await pool.query(altSql, altParams);
      if (altRows && altRows.length > 0) {
        minPriceInDb = Number(altRows[0].base_price || 0);
        suggestedAlternatives = altRows.map((r) => ({
          tour_id: r.tour_id,
          tour_name: r.tour_name,
          destination: r.destination,
          duration_days: r.duration_days,
          base_price_vnd: Number(r.base_price || 0),
          age_pricing: extractTourAgePricing(r.base_price, r.design_data),
          short_description: r.short_description,
          next_departure_date: formatDateVi(r.next_departure_date),
          next_departure_slots: Number(r.next_departure_slots || 0),
          total_available_slots: Number(r.total_available_slots || 0),
          detail_path: `/tour/${r.tour_id}`
        }));
      }
    } catch (e) {
      console.warn('[searchTours] Could not fetch alternative tours:', e.message);
    }
  }

  return {
    count: rows.length,
    tours: rows.map((r) => {
      const baseVnd = Number(r.base_price || 0);
      const promoPct = Number(r.promo_discount_percent || 0);
      const discountedVnd = promoPct > 0 ? Math.round(baseVnd * (1 - promoPct / 100)) : baseVnd;
      return {
        tour_id: r.tour_id,
        tour_name: r.tour_name,
        destination: r.destination,
        duration_days: r.duration_days,
        base_price_vnd: baseVnd,
        age_pricing: extractTourAgePricing(baseVnd, r.design_data),
        promo_discount_percent: promoPct,
        discounted_price_vnd: discountedVnd,
        promo_departure_date: formatDateVi(r.promo_departure_date),
        short_description: r.short_description,
        next_departure_date: formatDateVi(r.next_departure_date),
        next_departure_slots: Number(r.next_departure_slots || 0),
        total_available_slots: Number(r.total_available_slots || 0),
        detail_path: `/tour/${r.tour_id}`
      };
    }),
    suggestedAlternatives,
    minPriceInDb
  };
}

async function getTourDetailsAndItinerary(pool, args = {}) {
  const { tourId, tourName } = args;
  let tourRows = [];

  if (tourId) {
    const [rows] = await pool.query(
      `SELECT tour_id, tour_name, destination, duration_days, base_price, design_data, description
       FROM tours WHERE tour_id = ? AND status = 'Active' LIMIT 1`,
      [Number(tourId)]
    );
    tourRows = rows;
  } else if (tourName && String(tourName).trim()) {
    const like = `%${String(tourName).trim()}%`;
    const [rows] = await pool.query(
      `SELECT tour_id, tour_name, destination, duration_days, base_price, design_data, description
       FROM tours
       WHERE status = 'Active' AND (is_custom IS NULL OR is_custom = 0)
         AND (tour_name LIKE ? OR destination LIKE ?)
       ORDER BY tour_id DESC LIMIT 1`,
      [like, like]
    );
    tourRows = rows;
  }

  if (!tourRows.length) {
    return { found: false, message: 'Không tìm thấy tour phù hợp trong cơ sở dữ liệu.' };
  }

  const tour = tourRows[0];
  const [itineraries] = await pool.query(
    `SELECT day_number, title, description
     FROM itineraries WHERE tour_id = ? ORDER BY day_number ASC`,
    [tour.tour_id]
  );

  const [departures] = await pool.query(
    `SELECT departure_id, departure_date, return_date, available_slots, max_slots, status
     FROM departures
     WHERE tour_id = ? AND departure_date >= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
     ORDER BY departure_date ASC LIMIT 6`,
    [tour.tour_id]
  );

  const mappedDeps = departures.map((d) => ({
    departure_id: d.departure_id,
    departure_date: formatDateVi(d.departure_date),
    return_date: formatDateVi(d.return_date),
    available_slots: Number(d.available_slots || 0),
    max_slots: Number(d.max_slots || 0),
    status: d.status
  }));
  const openDepsOnly = mappedDeps.filter((d) => d.status === 'Open' && d.available_slots > 0);

  return {
    found: true,
    tour: {
      tour_id: tour.tour_id,
      tour_name: tour.tour_name,
      destination: tour.destination,
      duration_days: tour.duration_days,
      base_price_vnd: Number(tour.base_price || 0),
      age_pricing: extractTourAgePricing(tour.base_price, tour.design_data),
      description: tour.description || '',
      detail_path: `/tour/${tour.tour_id}`
    },
    itinerary: itineraries.map((it) => ({
      day: it.day_number,
      title: it.title,
      description: it.description
    })),
    upcoming_departures: openDepsOnly.length > 0 ? openDepsOnly : mappedDeps
  };
}

async function getTourDeparturesAndSlots(pool, args = {}) {
  const { tourId, destination } = args;
  const where = [`t.status = 'Active'`, `d.departure_date >= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`];
  const params = [];

  if (tourId) {
    where.push(`t.tour_id = ?`);
    params.push(Number(tourId));
  }
  if (destination && String(destination).trim()) {
    const like = `%${String(destination).trim()}%`;
    where.push(`(t.destination LIKE ? OR t.tour_name LIKE ?)`);
    params.push(like, like);
  }

  const [rows] = await pool.query(
    `SELECT d.departure_id, t.tour_id, t.tour_name, t.destination, t.base_price, t.design_data,
            d.departure_date, d.return_date, d.available_slots, d.max_slots, d.status
     FROM departures d
     JOIN tours t ON d.tour_id = t.tour_id
     WHERE ${where.join(' AND ')}
     ORDER BY d.departure_date ASC
     LIMIT 10`,
    params
  );

  const mapped = rows.map((d) => ({
    departure_id: d.departure_id,
    tour_id: d.tour_id,
    tour_name: d.tour_name,
    destination: d.destination,
    base_price_vnd: Number(d.base_price || 0),
    age_pricing: extractTourAgePricing(d.base_price, d.design_data),
    departure_date: formatDateVi(d.departure_date),
    return_date: formatDateVi(d.return_date),
    available_slots: Number(d.available_slots || 0),
    max_slots: Number(d.max_slots || 0),
    status: d.status,
    detail_path: `/tour/${d.tour_id}`
  }));

  // Chỉ trả về các đợt đang mở bán và còn chỗ nếu có; tránh làm rối khách bằng các đợt đã đóng/hết chỗ
  const openOnly = mapped.filter((d) => d.status === 'Open' && d.available_slots > 0);
  if (openOnly.length > 0) {
    return {
      count: openOnly.length,
      departures: openOnly
    };
  }

  return {
    count: mapped.length,
    allClosedOrFull: mapped.length > 0,
    departures: mapped
  };
}

async function listAvailableVehicles(pool, args = {}) {
  const { minSeats } = args;
  const where = [`status = 'Available'`];
  const params = [];
  if (typeof minSeats === 'number' && minSeats > 0) {
    where.push(`seat_capacity >= ?`);
    params.push(minSeats);
  }

  const [rows] = await pool.query(
    `SELECT vehicle_type, seat_capacity, COUNT(*) AS available_count
     FROM vehicles
     WHERE ${where.join(' AND ')}
     GROUP BY vehicle_type, seat_capacity
     ORDER BY seat_capacity ASC`,
    params
  );

  return {
    count: rows.length,
    vehicles: rows.map((v) => ({
      vehicle_type: v.vehicle_type,
      seat_capacity: Number(v.seat_capacity),
      available_count: Number(v.available_count)
    }))
  };
}

async function getMyBookings(pool, args = {}, context = {}) {
  const userId = context.authUser?.user_id || context.authUser?.id;
  if (!userId) {
    return {
      authorized: false,
      error: 'UNAUTHENTICATED',
      message:
        'Người dùng chưa đăng nhập. Không thể tra cứu đơn hàng cá nhân và tuyệt đối không được trả lời thông tin đơn hàng của khách hàng khác.'
    };
  }

  const params = [Number(userId)];
  let extraWhere = '';
  if (args.bookingId) {
    extraWhere = 'AND b.booking_id = ?';
    params.push(Number(args.bookingId));
  }

  const [rows] = await pool.query(
    `SELECT b.booking_id, b.num_people, b.total_price, b.booking_status, b.payment_status, b.booking_date,
            d.departure_date, d.return_date,
            COALESCE(t.tour_name, 'Tour thiết kế riêng') AS tour_name,
            t.destination
     FROM bookings b
     LEFT JOIN departures d ON b.departure_id = d.departure_id
     LEFT JOIN tours t ON d.tour_id = t.tour_id
     WHERE b.customer_id = ? ${extraWhere}
     ORDER BY b.booking_id DESC
     LIMIT 5`,
    params
  );

  return {
    authorized: true,
    count: rows.length,
    bookings: rows.map((b) => ({
      booking_code: `#BKG-${String(b.booking_id).padStart(4, '0')}`,
      tour_name: b.tour_name,
      destination: b.destination || 'Theo yêu cầu',
      num_people: Number(b.num_people || 0),
      total_price_vnd: Number(b.total_price || 0),
      booking_status: b.booking_status,
      payment_status: b.payment_status,
      departure_date: formatDateVi(b.departure_date),
      return_date: formatDateVi(b.return_date)
    }))
  };
}

async function prepareCustomTourDraft(pool, args = {}) {
  const norm = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();

  // 1. Khớp điểm đến với bảng destinations
  let matchedDestination = '';
  let matchedDestinationId = null;
  if (args.destination && String(args.destination).trim()) {
    const [destRows] = await pool.query(`SELECT destination_id, destination_name FROM destinations`);
    const expanded = expandDestinationKeywords(args.destination).map(norm);
    const rawNorm = norm(args.destination);
    const found =
      (destRows || []).find((d) => {
        const dn = norm(d.destination_name);
        return dn === rawNorm || (rawNorm.length >= 3 && (dn.includes(rawNorm) || (dn.length >= 3 && rawNorm.includes(dn))));
      }) ||
      (destRows || []).find((d) => {
        const dn = norm(d.destination_name);
        return expanded.some((k) => dn.includes(k) || k.includes(dn));
      });
    if (found) {
      matchedDestination = found.destination_name;
      matchedDestinationId = found.destination_id;
    } else {
      matchedDestination = String(args.destination).trim();
    }
  }

  // 2. Khớp các điểm tham quan với bảng places của tỉnh đó (hoặc tự gợi ý có ràng buộc ngân sách + cự ly)
  const matchedPlaceIds = [];
  const matchedPlaceNames = [];
  const unmatchedActivities = [];
  const rawActivities = Array.isArray(args.activityKeywords) ? args.activityKeywords : [];

  const adultsForBudget = Math.max(1, Math.round(Number(args.adults || 1)));
  const childrenForBudget = Math.max(0, Math.round(Number(args.children || 0)));
  const toddlersForBudget = Math.max(0, Math.round(Number(args.toddlers || 0)));
  let effectiveBudgetPerPax = Number(args.budget_estimate || 0);
  if (effectiveBudgetPerPax > 0 && args.budgetIsGroupTotal) {
    effectiveBudgetPerPax = Math.round(effectiveBudgetPerPax / Math.max(1, adultsForBudget + childrenForBudget + toddlersForBudget));
  }

  if (matchedDestinationId) {
    const [placeRows] = await pool.query(
      `SELECT place_id, place_name AS name, COALESCE(estimated_price, 0) AS estimated_price
       FROM places
       WHERE destination_id = ?
         AND LOWER(COALESCE(category, '')) NOT IN ('ăn uống', 'nhà hàng', 'ẩm thực', 'restaurant', 'dining')
       ORDER BY place_id ASC`,
      [matchedDestinationId]
    );
    if (rawActivities.length > 0) {
      for (const act of rawActivities) {
        const actNorm = norm(act);
        if (!actNorm) continue;
        const foundPlace = (placeRows || []).find((p) => {
          const pn = norm(p.name);
          return pn.includes(actNorm) || actNorm.includes(pn);
        });
        if (foundPlace) {
          if (!matchedPlaceIds.includes(foundPlace.place_id)) {
            matchedPlaceIds.push(foundPlace.place_id);
            matchedPlaceNames.push(foundPlace.name);
          }
        } else {
          unmatchedActivities.push(String(act).trim());
        }
      }
    }
    if (matchedPlaceIds.length === 0 && placeRows && placeRows.length > 0) {
      const targetLimit = Math.min(5, Math.max(2, (Number(args.duration_days) || 3) + 1));
      const ticketCap = effectiveBudgetPerPax > 0 ? Math.round(effectiveBudgetPerPax * 0.25) : 0;

      // Ràng buộc ngân sách: lọc/ưu tiên các điểm có giá vé phù hợp với ~25% ngân sách/khách
      let candidatePlaces = [...placeRows];
      if (ticketCap > 0) {
        const affordable = candidatePlaces.filter((p) => Number(p.estimated_price || 0) <= ticketCap);
        if (affordable.length >= Math.min(2, candidatePlaces.length)) {
          candidatePlaces = affordable;
        } else {
          candidatePlaces.sort((a, b) => Number(a.estimated_price || 0) - Number(b.estimated_price || 0));
        }
      }

      // Ràng buộc cự ly: sắp xếp theo tuyến đường gần nhau (Nearest Neighbor từ hướng điểm đón)
      const geoSorted = sortPlacesByProximity(
        candidatePlaces,
        matchedDestination,
        false,
        args.pickup_location ? String(args.pickup_location).trim() : ''
      );

      let accumulatedTicketCost = 0;
      for (const p of geoSorted) {
        if (matchedPlaceIds.length >= targetLimit) break;
        const pCost = Number(p.estimated_price || 0);
        if (ticketCap > 0 && matchedPlaceIds.length >= 2 && accumulatedTicketCost + pCost > ticketCap) {
          continue;
        }
        matchedPlaceIds.push(p.place_id);
        matchedPlaceNames.push(p.name);
        accumulatedTicketCost += pCost;
      }

      // Đảm bảo tối thiểu 2 điểm nếu ngân sách quá hẹp khi duyệt theo cự ly
      if (matchedPlaceIds.length < Math.min(2, geoSorted.length)) {
        const byCheapest = [...geoSorted].sort((a, b) => Number(a.estimated_price || 0) - Number(b.estimated_price || 0));
        for (const p of byCheapest) {
          if (matchedPlaceIds.length >= Math.min(2, geoSorted.length)) break;
          if (!matchedPlaceIds.includes(p.place_id)) {
            matchedPlaceIds.push(p.place_id);
            matchedPlaceNames.push(p.name);
          }
        }
      }
    }
  } else if (rawActivities.length > 0) {
    unmatchedActivities.push(...rawActivities.map((a) => String(a).trim()).filter(Boolean));
  }

  // 3. Kiểm tra & chuẩn hóa ngày khởi hành (>= 10 ngày tính từ hôm nay VN)
  const formatIsoToVnDate = (isoDate) => {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(isoDate || '');
  };
  const getVietnameseWeekdayFromISO = (isoDate) => {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    const names = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    return names[dt.getUTCDay()] || '';
  };

  let cleanDate = '';
  let dateWarning = '';
  const todayVN = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  todayVN.setHours(0, 0, 0, 0);
  const minValidDate = new Date(todayVN.getTime() + 10 * 86400000);
  const minValidDateStr = `${minValidDate.getFullYear()}-${String(minValidDate.getMonth() + 1).padStart(2, '0')}-${String(minValidDate.getDate()).padStart(2, '0')}`;
  const minValidDateVn = formatIsoToVnDate(minValidDateStr);

  if (args.departure_date && String(args.departure_date).trim()) {
    let rawDate = String(args.departure_date).trim().split('T')[0];
    const dmy = rawDate.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmy) {
      rawDate = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
    const ymd = rawDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (ymd) {
      const parsed = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
      parsed.setHours(0, 0, 0, 0);
      if (!Number.isNaN(parsed.getTime())) {
        const diffDays = Math.ceil((parsed.getTime() - todayVN.getTime()) / 86400000);
        const normalizedIso = `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
        const vnDate = formatIsoToVnDate(normalizedIso);
        if (diffDays < 10) {
          dateWarning = `Ngày khởi hành (${vnDate}) chỉ còn ${diffDays} ngày. Tour thiết kế riêng yêu cầu đặt trước tối thiểu 10 ngày (từ ${minValidDateVn} trở đi).`;
        } else {
          cleanDate = normalizedIso;
        }
      }
    }
  }

  // 4. Chuẩn hóa số khách & ngân sách
  const adults = Math.max(1, Math.round(Number(args.adults || 1)));
  const children = Math.max(0, Math.round(Number(args.children || 0)));
  const toddlers = Math.max(0, Math.round(Number(args.toddlers || 0)));
  const infants = Math.max(0, Math.round(Number(args.infants || 0)));
  const durationDays = args.duration_days ? Math.min(15, Math.max(1, Math.round(Number(args.duration_days)))) : null;

  let budgetPerPax = '';
  if (args.budget_estimate !== undefined && args.budget_estimate !== null && Number(args.budget_estimate) > 0) {
    let rawBudget = Number(args.budget_estimate);
    if (args.budgetIsGroupTotal) {
      const payingPax = Math.max(1, adults + children + toddlers);
      rawBudget = Math.round(rawBudget / payingPax);
    }
    budgetPerPax = String(Math.round(rawBudget));
  }

  // 5. Chuẩn hóa giờ khởi hành & các mode dịch vụ hợp lệ
  let cleanTime = '';
  if (args.departure_time && String(args.departure_time).trim()) {
    const timeMatch = String(args.departure_time).trim().match(/(\d{1,2})\s*[:hHgG]\s*(\d{0,2})/);
    if (timeMatch) {
      const hh = Math.min(23, Math.max(0, Number(timeMatch[1])));
      const mm = Math.min(59, Math.max(0, Number(timeMatch[2] || 0)));
      cleanTime = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }
  }
  if (!cleanTime) {
    cleanTime = args.transportCategory === 'flight' ? '07:30' : '06:00';
  }

  const validHotelModes = ['self', 'company', 'select'];
  const hotelMode = validHotelModes.includes(args.hotelMode)
    ? args.hotelMode
    : ((durationDays && durationDays <= 1) ? 'company' : 'select');
  const validHotelCats = ['all', 'standard', 'luxury'];
  const hotelCategory = validHotelCats.includes(args.hotelCategory) ? args.hotelCategory : 'all';

  const validTransportModes = ['company', 'select', 'custom'];
  let transportMode = validTransportModes.includes(args.transportMode)
    ? args.transportMode
    : (args.transportCategory ? 'select' : '');
  const validTransportCats = ['standard', 'limousine', 'flight'];
  let transportCategory = validTransportCats.includes(args.transportCategory) ? args.transportCategory : '';

  const guideMode = ['self', 'company'].includes(args.guideMode) ? args.guideMode : '';
  const mealMode = ['self', 'company'].includes(args.mealMode) ? args.mealMode : '';

  const noteParts = [];
  if (args.note && String(args.note).trim()) noteParts.push(String(args.note).trim());
  if (unmatchedActivities.length > 0) {
    noteParts.push(`Điểm tham quan / hoạt động mong muốn thêm: ${unmatchedActivities.join(', ')}`);
  }

  const warnings = [];
  const budgetNum = Number(budgetPerPax || 0);
  const daysForBudget = Math.max(1, durationDays || 1);
  const dailyBudget = budgetNum > 0 ? budgetNum / daysForBudget : 0;

  if (transportCategory === 'flight' && dailyBudget > 0 && dailyBudget < 1200000) {
    transportCategory = 'standard';
    transportMode = 'select';
    warnings.push(
      `Ngân sách dự kiến (${budgetNum.toLocaleString('vi-VN')} đ/khách) chưa phù hợp với vé máy bay khứ hồi, hệ thống tạm đề xuất Xe tiêu chuẩn để cân đối chi phí.`
    );
  }
  const minReasonableDaily =
    hotelCategory === 'luxury' && transportCategory === 'flight'
      ? 2000000
      : (hotelCategory === 'luxury' || transportCategory === 'flight')
        ? 1400000
        : 800000;

  if (Array.isArray(args.feasibilityWarnings)) {
    for (const w of args.feasibilityWarnings) {
      const cleanW = String(w || '').trim();
      if (!cleanW) continue;
      const isFalseLowBudgetWarning =
        dailyBudget >= minReasonableDaily &&
        /(ngan sach|chi phi|muc gia|kinh phi).*(thap|khong du|thieu|kho dam bao|han che)/.test(norm(cleanW));
      if (isFalseLowBudgetWarning) continue;
      if (!warnings.includes(cleanW)) warnings.push(cleanW);
    }
  }
  if (args.destination && String(args.destination).trim() && !matchedDestination) {
    warnings.push(`Điểm đến "${String(args.destination).trim()}" hiện chưa có trong danh sách hỗ trợ của hệ thống. Vui lòng chọn điểm đến phù hợp bên dưới.`);
  }
  if (matchedDestination && args.pickup_location && norm(args.pickup_location) === norm(matchedDestination)) {
    warnings.push(`Điểm đón khách (${String(args.pickup_location).trim()}) đang trùng với điểm đến (${matchedDestination}). Vui lòng kiểm tra lại nơi đón.`);
  }
  if (args.duration_days !== undefined && args.duration_days !== null) {
    const rawDur = Number(args.duration_days);
    if (rawDur > 15) {
      warnings.push(`Số ngày bạn nhập (${rawDur} ngày) vượt quá giới hạn tối đa 15 ngày của form tự thiết kế, hệ thống tạm điều chỉnh về 15 ngày. Nếu cần đi dài ngày hơn, vui lòng liên hệ trực tiếp tư vấn viên.`);
    } else if (rawDur < 1) {
      warnings.push('Số ngày đi tour phải từ 1 ngày trở lên.');
    }
  }
  if (args.adults !== undefined && args.adults !== null && Number(args.adults) < 1) {
    warnings.push('Đoàn bắt buộc phải có ít nhất 1 Người lớn (>= 12 tuổi) đi cùng.');
  }

  const draft = {
    destination: matchedDestination,
    pickup_location: args.pickup_location ? String(args.pickup_location).trim() : '',
    departure_date: cleanDate,
    departure_date_vn: cleanDate ? formatIsoToVnDate(cleanDate) : '',
    departure_weekday: cleanDate ? getVietnameseWeekdayFromISO(cleanDate) : '',
    departure_time: cleanTime,
    duration_days: durationDays,
    budget_estimate: budgetPerPax,
    participants: { adults, children, toddlers, infants },
    hotelMode,
    hotelCategory,
    transportMode,
    transportCategory,
    guideMode,
    mealMode,
    activities: matchedPlaceIds,
    matchedPlaceNames,
    note: noteParts.join('\n'),
    dateWarning,
    warnings,
    isInvalidRequest: Boolean(args.isInvalidRequest),
    minValidDateStr,
    minValidDateVn
  };

  const missingFields = [];
  if (!draft.destination) missingFields.push('Điểm đến');
  if (!draft.duration_days) missingFields.push('Số ngày/đêm');
  if (!draft.pickup_location) missingFields.push('Điểm đón khách');
  if (!draft.departure_date) missingFields.push('Ngày khởi hành (>= 10 ngày)');
  if (!draft.budget_estimate) missingFields.push('Ngân sách ước tính / khách');

  return {
    success: true,
    isCustomTourDraft: true,
    draft,
    missingFields,
    dateWarning
  };
}

async function executeErpTool(pool, toolName, args, context) {
  switch (toolName) {
    case 'searchTours':
      return searchTours(pool, args);
    case 'getTourDetailsAndItinerary':
      return getTourDetailsAndItinerary(pool, args);
    case 'getTourDeparturesAndSlots':
      return getTourDeparturesAndSlots(pool, args);
    case 'listAvailableVehicles':
      return listAvailableVehicles(pool, args);
    case 'getMyBookings':
      return getMyBookings(pool, args, context);
    case 'prepareCustomTourDraft':
      return prepareCustomTourDraft(pool, args);
    default:
      return { error: `Unknown tool: ${toolName}` };
  }
}

module.exports = {
  GEMINI_TOOL_DECLARATIONS,
  executeErpTool,
  prepareCustomTourDraft
};
