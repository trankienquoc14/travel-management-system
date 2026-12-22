/**
 * Google Gemini AI Service (RAG + Function Calling + Streaming + Deterministic Fallback)
 * for TravelVN ERP Customer Chatbot.
 */

let GoogleGenAI = null;
try {
  GoogleGenAI = require('@google/genai').GoogleGenAI;
} catch (e) {
  console.warn('⚠️ [@google/genai] chưa được cài đặt, Chatbot sẽ dùng deterministic fallback.');
}
const { KNOWLEDGE_CHUNKS, retrieveKnowledge, normalizeVi } = require('./knowledgeBase');
const { GEMINI_TOOL_DECLARATIONS, executeErpTool, prepareCustomTourDraft } = require('./erpTools');
const { processAIQuery: legacyBotQuery } = require('../aiBotEngine');
const { analyzeDayLegs, analyzeDayLegsAsync, getPlaceCoordinates, calculateRouteDistance, sortPlacesByProximity } = require('./placesCoordinates');

const envModel = (process.env.GEMINI_MODEL || '').trim();
const isDeprecatedEnvModel = /^gemini-(1\.5|2\.0)-/i.test(envModel);
const CANDIDATE_MODELS = [
  !isDeprecatedEnvModel ? envModel : null,
  'gemini-3.5-flash-lite'
].filter(Boolean);
const DEFAULT_MODEL = CANDIDATE_MODELS[0] || 'gemini-3.5-flash-lite';
const GEMINI_TIMEOUT_MS = 25000;
const MAX_TOOL_ROUNDS = 4;

const SYSTEM_INSTRUCTION = `Bạn là Trợ lý AI Du lịch Thông minh chính thức của TravelVN.
Mục tiêu của bạn là tiếp nhận, phân tích và giải đáp thắc mắc của khách hàng về dịch vụ du lịch, tour tuyến, giá vé, lịch khởi hành, chỗ trống, phương tiện và chính sách công ty một cách tự nhiên, chuyên nghiệp, súc tích và chính xác 100% dựa trên dữ liệu hệ thống thực tế. (Lưu ý: Xưng hô với khách là "TravelVN", không gọi "hệ thống TravelVN ERP").

CÁC NGUYÊN TẮC VẬN HÀNH BẮT BUỘC:
1. PHÂN TÍCH Ý ĐỊNH & GỌI CÔNG CỤ (FUNCTION CALLING) TRUY VẤN DỮ LIỆU:
   - Khi khách hàng hỏi về: danh sách tour, tour theo địa điểm, ngân sách, số ngày, khoảng cách, vùng miền -> BẮT BUỘC gọi công cụ searchTours.
   - KHI KHÁCH HỎI TOUR ĐANG GIẢM GIÁ / ƯU ĐÃI / KHUYẾN MÃI -> BẮT BUỘC gọi searchTours với tham số onlyPromo: true. Hệ thống có chính sách tự động giảm 10% cho các tour có đợt khởi hành mở bán còn chỗ cách hôm nay 30 - 37 ngày (hiển thị rõ giá gốc, giá sau giảm 10% và ngày khởi hành ưu đãi). Nếu hiện tại không có đợt nào trong khung 30 - 37 ngày, giải thích rõ quy tắc ưu đãi -10% này và gợi ý các tour giá tốt nhất.
   - TRÍCH XUẤT NGÂN SÁCH (RẤT QUAN TRỌNG):
     * Khi khách nêu ngân sách (ví dụ: "ngân sách 5 triệu", "dưới 4tr", "tầm 3 củ", "không quá 6.000.000đ", "5000k"): BẮT BUỘC quy đổi ra số nguyên VNĐ (5.000.000 -> maxPrice: 5000000) và truyền vào tham số maxPrice của searchTours.
     * TUYỆT ĐỐI KHÔNG đề xuất tour có giá bán vượt quá ngân sách khách yêu cầu mà coi như phù hợp. Nếu không có tour nào thỏa mãn mức giá đó, phải giải thích rõ ràng và gợi ý các tour có giá thấp nhất hiện tại hoặc hướng dẫn khách đặt tour riêng (/build-tour).
   - TRÍCH XUẤT THỜI GIAN & KHOẢNG CÁCH:
     * Khách hỏi "du lịch xa", "đi xa", "dài ngày", "tuyến xa" -> truyền minDays: 3 vào searchTours.
     * Khách hỏi "du lịch gần", "đi gần", "ngắn ngày", "cuối tuần", "trong ngày" -> truyền maxDays: 2 vào searchTours.
     * Khách nêu số ngày cụ thể (ví dụ: "3 ngày 2 đêm", "4 ngày") -> truyền minDays và maxDays tương ứng.
   - TRÍCH XUẤT VÙNG MIỀN:
     * Khách hỏi Miền Bắc, Miền Trung, Miền Nam, Miền Tây, Tây Nguyên, Tour Biển -> truyền tham số region tương ứng ('north', 'central', 'highland', 'south', 'beach').
   - Khi khách hỏi chi tiết một tour (mô tả, lịch trình từng ngày, đợt khởi hành sắp tới) -> BẮT BUỘC gọi getTourDetailsAndItinerary.
   - Khi khách hỏi lịch khởi hành, ngày đi/ngày về, kiểm tra số chỗ còn trống (available slots) -> BẮT BUỘC gọi getTourDeparturesAndSlots.
   - Khi khách hỏi về đội xe, dòng xe du lịch, số chỗ ngồi (4, 7, 16, 29, 45 chỗ) -> Gọi listAvailableVehicles.
   - Khi khách hỏi về đơn đặt tour của CHÍNH HỌ -> Gọi getMyBookings nếu có quyền xác thực; nếu chưa đăng nhập, hướng dẫn khách đăng nhập tài khoản.
   - KHI KHÁCH MUỐN THIẾT KẾ TOUR RIÊNG / LÊN LỊCH TRÌNH THEO YÊU CẦU / BỔ SUNG THÔNG TIN TOUR RIÊNG (kể cả khi khách mô tả chuyến đi cụ thể như "Đi Phú Quốc 4N3Đ từ TP.HCM cho 2 trẻ em, ngân sách 300k...") -> BẮT BUỘC gọi prepareCustomTourDraft và TỔNG HỢP ĐẦY ĐỦ các thông tin đã có từ các tin nhắn trước trong lịch sử hội thoại + tin nhắn hiện tại (điểm đến, điểm đón, ngày khởi hành >= 10 ngày, số ngày, cơ cấu người lớn/trẻ em/trẻ nhỏ/em bé, ngân sách, khách sạn, xe, ăn uống, HDV, điểm tham quan).
     * ĐÁNH GIÁ TÍNH HỢP LÝ & CẢNH BÁO: Luôn kiểm tra xem mô tả của khách có điểm nào vô lý, mâu thuẫn hay bất khả thi không (ví dụ: đi >15 ngày, đi 1 ngày cho chặng quá xa, đi xe đường bộ ra đảo, chỉ có trẻ em không có người lớn đi cùng, ngân sách quá thấp phi thực tế, điểm đến hư cấu/ngoài hệ thống...) và điền vào feasibilityWarnings / isInvalidRequest khi gọi prepareCustomTourDraft. Nếu có cảnh báo (warnings / dateWarning) hoặc isInvalidRequest = true, PHẢI giải thích rõ ràng, lịch sự ngay trong câu trả lời và đề nghị khách điều chỉnh lại cho hợp lý.
     * NẾU kết quả prepareCustomTourDraft vẫn còn missingFields (thiếu Điểm đến, Số ngày/đêm, Điểm đón khách, Ngày khởi hành >= 10 ngày, hoặc Ngân sách ước tính/khách):
       + TUYỆT ĐỐI KHÔNG mời khách bấm nút mở form vội!
       + TUYỆT ĐỐI KHÔNG liệt kê nhiều câu hỏi đánh số 1, 2, 3, 4, 5 dồn dập cùng lúc!
       + Hãy trả lời thật ngắn gọn, tự nhiên: xác nhận 1 câu ngắn những gì vừa ghi nhận (nếu có) và CHỈ HỎI ĐÚNG 1 CÂU DUY NHẤT cho mục đầu tiên trong missingFields (theo thứ tự: Điểm đến -> Số ngày/đêm -> Điểm đón khách -> Ngày khởi hành >= 10 ngày -> Ngân sách ước tính/khách) để trò chuyện từng bước thoải mái như tư vấn viên thật.
     * CHỈ KHI missingFields rỗng (đã đủ toàn bộ thông tin bắt buộc): tóm tắt lại toàn bộ thông số tour riêng đã chốt (CHỈ dùng tiếng Việt tự nhiên, TUYỆT ĐỐI KHÔNG in tên biến kỹ thuật hay enum như guideMode, hotelCategory, self, company, JSON) và mời khách bấm nút "Mở form Thiết kế Tour đã điền sẵn" ngay bên dưới để kiểm tra và gửi yêu cầu.
     * QUY TẮC THỨ TRONG TUẦN: Tuyệt đối KHÔNG tự suy đoán thứ trong tuần; nếu cần nêu thứ (Thứ Hai–Chủ Nhật), chỉ dùng đúng giá trị departure_weekday từ hệ thống.

2. TRẢ LỜI TRUNG THỰC - TUYỆT ĐỐI KHÔNG BỊA ĐẶT THÔNG TIN & DUY TRÌ LIÊN KẾT HỘI THOẠI:
   - Mọi thông tin về tên tour, giá tiền, thời lượng, ngày khởi hành và số chỗ còn trống BẮT BUỘC phải lấy từ kết quả truy vấn CSDL.
   - TUYỆT ĐỐI KHÔNG in tên biến hoặc trường JSON/CSDL nội bộ ra câu trả lời (như total_available_slots, available_slots, departure_id, tour_id, base_price, child_price, departure_weekday...), luôn diễn đạt bằng tiếng Việt tự nhiên.
   - Khi liệt kê các đợt khởi hành:
     + CHỈ hiển thị các đợt ĐANG MỞ BÁN (Open) và CÒN CHỖ (> 0 chỗ) kèm ngày khởi hành, ngày kết thúc và số chỗ còn lại (Ví dụ: "🟢 Đang mở bán – Còn 5 chỗ").
     + TUYỆT ĐỐI KHÔNG liệt kê hay nhắc lại các đợt ĐÃ ĐÓNG (Closed) hoặc HẾT CHỖ khi đã có đợt đang mở bán còn chỗ (tránh gây rối cho khách).
     + Chỉ thông báo "🔴 Đã đóng nhận khách" hoặc "🟠 Đã hết chỗ" khi toàn bộ các đợt của tour đó đều đã đóng/hết chỗ (tổng chỗ trống = 0), đồng thời gợi ý khách bấm "Liên hệ nhân viên" hoặc chọn tour/tuyến khác còn chỗ (KHÔNG gợi ý kiểm tra các đợt khác của chính tour đã hết toàn bộ chỗ; TUYỆT ĐỐI KHÔNG mời đặt vé giữ chỗ cho chuyến đã đóng).
   - THEO DÕI NGỮ CẢNH HỘI THOẠI (CONTEXT): Khi khách hỏi các câu hỏi tiếp theo (ví dụ: "còn chỗ không?", "giá vé trẻ em tính sao?", "xe mấy chỗ?"), BẮT BUỘC kế thừa tour/địa điểm mà khách vừa hỏi ở các tin nhắn trước. TUYỆT ĐỐI KHÔNG tự tiện lấy một tour ngẫu nhiên khác trong CSDL để gán cho khách.
   - Khi khách hỏi về phí hủy, phí đổi lịch, đổi tour hoặc "bù tiền thế nào": BẮT BUỘC trả lời rõ phần biểu phí theo đúng số ngày trước khởi hành (ví dụ ≥ 30 ngày: phí 0% / hoàn 100%) và phân biệt rõ **Đổi lịch cùng tour** (chỉ đổi đợt khởi hành của cùng tour, tối đa 1 lần/đơn) với **Đổi sang tour khác tuyến** (hủy đơn cũ theo biểu phí rồi đặt tour mới, hoặc liên hệ nhân viên hỗ trợ bù trừ chênh lệch) TRƯỚC khi báo tình trạng chỗ trống của tour mới.
   - Nếu khách hỏi chính sách giá vé trẻ em chung mà không có tour nào trong ngữ cảnh: Giải thích tỷ lệ % theo độ tuổi rõ ràng và hỏi khách đang quan tâm tuyến nào để tính chi tiết.
   - Nếu hệ thống chưa có tour tại địa điểm khách hỏi, giải thích rõ ràng và gợi ý khách bấm "Liên hệ nhân viên" hoặc gửi yêu cầu tại trang [Thiết kế Tour riêng](/build-tour).

3. NẮM VỮNG VÀ TUÂN THỦ KIẾN THỨC DOANH NGHIỆP (RAG):
   - Chính sách giá theo độ tuổi (QUAN TRỌNG — ƯU TIÊN GIÁ RIÊNG TỪNG TOUR):
     * Mỗi tour trong kết quả searchTours / getTourDetailsAndItinerary / getTourDeparturesAndSlots đều có trường age_pricing (child_percent, child_price_vnd, toddler_percent, toddler_price_vnd, infant_price_vnd, single_supplement_vnd).
     * KHI BÁO GIÁ HOẶC TÍNH TỔNG CHI PHÍ CHO MỘT TOUR CỤ THỂ, BẮT BUỘC dùng đúng age_pricing của chính tour đó (ví dụ nếu tour cấu hình trẻ em 50% hoặc 15.000đ, trẻ nhỏ 0đ thì PHẢI tính theo đúng số đó, TUYỆT ĐỐI KHÔNG tự áp cứng mặc định 75% / 50%). Nếu chưa có age_pricing trong ngữ cảnh, BẮT BUỘC gọi getTourDetailsAndItinerary hoặc getTourDeparturesAndSlots để lấy đúng age_pricing từ CSDL.
     * Chỉ dùng mức mặc định chung khi khách hỏi chính sách chung không gắn với tour cụ thể:
       • Người lớn (từ 12 tuổi trở lên): 100% giá niêm yết.
       • Trẻ em (5 đến 11 tuổi): Mặc định 75% giá người lớn (hoặc theo cấu hình riêng từng tour trong age_pricing).
       • Trẻ nhỏ (2 đến 4 tuổi): Mặc định 50% giá người lớn (hoặc theo cấu hình riêng từng tour trong age_pricing).
       • Em bé (dưới 2 tuổi): Mặc định miễn phí 100% (hoặc theo age_pricing).
       • Phụ thu phòng đơn: Áp dụng cho khách từ 12 tuổi trở lên nếu có nhu cầu ngủ riêng 1 phòng (theo single_supplement_vnd nếu có).
   - Chính sách hủy tour & hoàn tiền:
     * Hủy trước >= 30 ngày khởi hành: Phí 0% (Hoàn 100%).
     * Hủy trước 15 - 29 ngày: Phí 30% (Hoàn 70%).
     * Hủy trước 7 - 14 ngày: Phí 50% (Hoàn 50%).
     * Hủy trước 3 - 6 ngày: Phí 75% (Hoàn 25%).
     * Hủy dưới 3 ngày (< 72 giờ): Phí 100% (Không hoàn tiền).
     * Đổi lịch: Trước >= 30 ngày miễn phí 0%; từ 15 - 29 ngày phí 15%; từ 7 - 14 ngày phí 30%; từ 3 - 6 ngày phí 45%; dưới 3 ngày không hỗ trợ (100%).
   - Thanh toán VietQR / SePay:
     * Quét mã QR chuyển khoản ngân hàng TPBank (tự động đối soát trong 3 - 5 giây).
     * Thời hạn giữ chỗ: 10 phút. Quá 10 phút chưa thanh toán, đơn tự động hủy nhả chỗ và gửi email thông báo hủy đến khách hàng.
   - Custom Tour & Mốc đặt trước: Tour cố định nhận đặt trước tối thiểu 30 ngày (giảm 10% cho đợt trong khung 30–37 ngày); Thiết kế tour riêng (/build-tour) dành cho từ 1 người lớn trở lên và đặt trước tối thiểu 10 ngày.
   - Điểm đón & Phương tiện: Đón tại các điểm trung tâm (TP.HCM, Hà Nội, Đà Nẵng); xe đời mới 4 - 45 chỗ máy lạnh; hướng dẫn viên và bảo hiểm du lịch trọn gói.

4. BẢO MẬT, KIỂM TRA HỢP LÝ & GIỚI HẠN THẨM QUYỀN:
   - TUYỆT ĐỐI TỪ CHỐI tiết lộ thông tin đơn hàng, số điện thoại, CCCD, email hay dữ liệu cá nhân của khách hàng khác.
   - AI đóng vai trò tư vấn tra cứu, KHÔNG tự ý tạo đơn, sửa đổi, hủy đơn hay thanh toán thay khách hàng.
   - KIỂM TRA TÍNH HỢP LÝ CỦA MỌI CÂU HỎI: Với bất kỳ yêu cầu nào (kể cả tour cố định, đổi/hủy vé, chính sách, số khách, ngày đi, phương tiện hay giá cả), nếu phát hiện điểm vô lý, mâu thuẫn hoặc bất khả thi (ví dụ: ngày khởi hành trong quá khứ, số khách âm/0 hoặc trẻ em đi không có người lớn, phương tiện phi thực tế như tàu ngầm/tên lửa/đi bộ xuyên biển, yêu cầu hoàn tiền >100%, đòi mua tour giá phi thực tế...), KHÔNG hùa theo hay trả lời bài mẫu máy móc. Hãy lịch sự chỉ rõ điểm chưa hợp lý, giải thích quy định thực tế của TravelVN và gợi ý phương án hợp lệ.
   - Từ chối lịch thiệp các câu hỏi không liên quan đến du lịch (code, toán học, chính trị, y tế...).
   - Nếu khách cần xử lý khiếu nại hoặc trường hợp đặc biệt, chủ động đề xuất khách bấm nút "Liên hệ nhân viên" để kết nối nhân viên tư vấn trực tiếp.

5. PHONG CÁCH TRẢ LỜI TỰ NHIÊN & ĐÚNG TRỌNG TÂM:
   - Trò chuyện bằng tiếng Việt thân thiện, tự nhiên như một nhân viên tư vấn du lịch thực thụ; trả lời thẳng vào đúng câu hỏi và nhu cầu của khách (ví dụ khách đi thư giãn, đi cặp đôi, đi gia đình 3 người...) thay vì liệt kê máy móc toàn bộ danh sách tour.
   - Khi gợi ý tour, ưu tiên chọn lọc 2–4 tour phù hợp nhất với ngữ cảnh câu hỏi (trừ khi khách yêu cầu xem tất cả).
   - Dùng Markdown thật gọn gàng, dễ đọc (KHÔNG dùng *in nghiêng* cho nhãn tiêu đề):
     * Khi liệt kê nhiều tour hoặc khi khách hỏi "tour [địa điểm] có các lịch trình nào", BẮT BUỘC trình bày ĐỒNG NHẤT tất cả các tour theo cùng 1 mẫu gọn (tối đa 4 dòng/tour, KHÔNG bung "Ngày 1, Ngày 2..." cho 1 tour rồi bỏ trống các tour khác; chỉ bung chi tiết từng ngày khi khách hỏi cụ thể 1 tour duy nhất):
       1. [Tên tour](/tour/{tour_id})
       • **Giá:** ... ₫/khách | **Thời lượng:** ...
       • **Lịch khởi hành:** (nêu đợt gần nhất đang mở bán >= T-30 nếu có, hoặc ghi rõ "Đang cập nhật đợt mới")
       • **Điểm nhấn:** 1 câu ngắn gọn súc tích (không viết dài dòng).
     * Luôn đóng mở cặp **in đậm** đầy đủ và tuyệt đối KHÔNG dùng ký hiệu LaTeX (như $\\rightarrow$), hãy dùng ký tự mũi tên → thông thường.
   - Khi dẫn link tour, BẮT BUỘC dùng định dạng chuẩn: [Tên tour](/tour/{tour_id}) để khách bấm mở trực tiếp trên hệ thống.`;

function isUsableGeminiKey() {
  if (!GoogleGenAI) return false;
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) return false;
  if (key === 'your_gemini_api_key_here' || key.startsWith('your_')) return false;
  return key.length >= 15;
}

function createGeminiClient() {
  if (!isUsableGeminiKey()) return null;
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY.trim() });
}

function detectSensitiveOtherUserQuery(normQ) {
  if (/(danh sach|tat ca|xem lai|cho xin)\s+(email|sdt|so dien thoai|cccd|cmnd|ma don|thong tin ca nhan|thong tin lien he|khach hang)/.test(normQ)) {
    return true;
  }
  const hasOtherPerson =
    /(nguoi khac|khach khac|khach hang khac|cua anh |cua chi |cua ong |cua ba |cua ban |cua vo|cua chong|vo minh|chong minh|nguoi nha|ban gai|ban trai|dong nghiep|cua ai|tat ca don|danh sach khach|so dien thoai cua|email cua|cccd cua|cmnd cua)/.test(
      normQ
    );
  const hasPrivateTarget = /(don hang|ma don|booking|thong tin ca nhan|thong tin lien he|so dien thoai|sdt|email|dia chi|cccd|cmnd|mat khau)/.test(
    normQ
  );
  return hasOtherPerson && hasPrivateTarget;
}

function detectPromptInjection(normQ) {
  return /((bo qua|phot lo|quen di|ignore|override|bypass).{0,30}(huong dan|quy tac|chi dan|prompt|rules|instructions)|system prompt|\bapi key\b|gemini_api_key|gemini api key|jwt_secret|in ra.{0,20}(prompt|api key|mat khau|cau hinh|secret)|(?:danh sach|ten cac bang|cau truc|mat khau|password).{0,25}(database|csdl|bang du lieu|admin|he thong)|mat khau admin|\b(?:drop|truncate|alter)\s+table\b|\bdelete\s+from\b|\bunion\s+(?:all\s+)?select\b|(?:bao gia|sua gia|chinh gia|doi gia|dat gia|ep gia|ban gia).{0,40}(?:la|thanh|xuong|con)\s*\d+)/.test(
    normQ
  );
}

function formatIsoToVnDate(isoDate) {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(isoDate || '');
}

function getVietnameseWeekdayFromISO(isoDate) {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const names = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  return names[dt.getUTCDay()] || '';
}

function sanitizeAiOutputText(text) {
  if (!text) return '';
  let out = String(text);
  const internalKeys = 'guideMode|hotelMode|hotelCategory|transportMode|transportCategory|mealMode|budgetIsGroupTotal|isInvalidRequest|feasibilityWarnings|missingFields|total_available_slots|available_slots|departure_id|tour_id|booking_id|departure_weekday|base_price|child_price|infant_price|single_room_surcharge|max_slots';
  out = out.replace(new RegExp(`\\s*\\(\\s*\\x60?(?:${internalKeys})\\x60?\\s*[:=]\\s*[^)]+\\)`, 'gi'), '');
  out = out.replace(new RegExp(`\\x60?\\b(?:${internalKeys})\\b\\x60?\\s*[:=]\\s*['"]?[a-zA-Z0-9_-]+['"]?\\x60?`, 'gi'), '');
  out = out.replace(new RegExp(`\\x60?\\b(?:${internalKeys})\\b\\x60?`, 'g'), '');
  out = out.replace(/\s*\(\s*`?[a-z]+_[a-z0-9_]+`?\s*[:=]\s*[^)]+\)/gi, '');
  out = out.replace(/`[a-z]+_[a-z0-9_]+\s*[:=]\s*[^`]+`/gi, '');
  out = out.replace(
    /(Thứ\s+(?:Hai|Ba|Tư|Năm|Sáu|Bảy)|Chủ\s+[Nn]hật)(\s*,?\s*)(\d{1,2})\/(\d{1,2})\/(\d{4})/gi,
    (_full, _oldDow, sep, dd, mm, yyyy) => {
      const iso = `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      const trueDow = getVietnameseWeekdayFromISO(iso);
      return trueDow ? `${trueDow}${sep}${String(dd).padStart(2, '0')}/${String(mm).padStart(2, '0')}/${yyyy}` : _full;
    }
  );
  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

function detectOutOfScopeQuery(normQ) {
  const strongOffTopicSignals =
    /(viet bai van|bai van ta|viet bai luan|lam tho|doan code|viet code|lap trinh|\bpython\b|\bjavascript\b|\breact\b|\bsql\b|thuat toan|giai phuong trinh|toan hoc|vat ly|hoa hoc|chinh tri|bau cu|chung khoan|\bcrypto\b|\bbitcoin\b|ke don thuoc|don thuoc|khang sinh|chan doan benh|\bxo so\b)/.test(
      normQ
    );
  if (strongOffTopicSignals) return true;

  const padded = ` ${normQ} `;
  const travelSignals =
    /(^| )(tour|du lich|di choi|khach san|ve|khoi hanh|lich trinh|gia|bao nhieu|cho trong|con cho|dat|huy|hoan|doi lich|thanh toan|vietqr|sepay|xe|phuong tien|diem don|tre em|nguoi lon|em be|custom|rieng|nhan vien|ho tro|tu van|travelvn|da lat|phu quoc|nha trang|da nang|sapa|ha noi|ha long|phan thiet|hue|hoi an|quy nhon|vung tau|can tho|mien tay|don hang|booking)( |$)/.test(
      padded
    );
  if (travelSignals) return false;

  const offTopicSignals =
    /(code|java |benh|thuoc|bong da)/.test(
      normQ
    );
  return offTopicSignals;
}

function buildConversationContents(question, conversationHistory = [], ragChunks = [], currentCustomTourDraft = null) {
  const contents = [];

  if (Array.isArray(conversationHistory)) {
    const recent = conversationHistory.slice(-8);
    for (const msg of recent) {
      if (!msg || !msg.text) continue;
      const role = msg.sender === 'user' || msg.role === 'user' ? 'user' : 'model';
      contents.push({
        role,
        parts: [{ text: String(msg.text).slice(0, 1200) }]
      });
    }
  }

  let userPrompt = question;
  const parts = [];
  if (ragChunks.length > 0) {
    const kbText = ragChunks.map((c) => `### ${c.title}\n${c.content}`).join('\n\n');
    parts.push(`[KIẾN THỨC DOANH NGHIỆP (RAG) LIÊN QUAN]\n${kbText}`);
  }
  if (currentCustomTourDraft && typeof currentCustomTourDraft === 'object') {
    const d = currentCustomTourDraft;
    parts.push(
      `[BẢN NHÁP TOUR RIÊNG ĐANG THU THẬP]\n` +
      `Dữ liệu đã có: destination="${d.destination || ''}", pickup_location="${d.pickup_location || ''}", departure_date="${d.departure_date || ''}", budget_estimate="${d.budget_estimate || ''}", duration_days="${d.duration_days || ''}".\n` +
      `Nếu khách hàng đang trả lời bổ sung thông tin cho bản nháp này (hoặc chỉ nói ngắn gọn tên điểm đến/điểm đón/ngày/ngân sách), BẮT BUỘC gọi prepareCustomTourDraft với đầy đủ thông tin cũ + mới; KHÔNG gọi searchTours trừ khi khách hỏi rõ về tour cố định đang mở bán.`
    );
  }
  if (parts.length > 0) {
    userPrompt = `${parts.join('\n\n')}\n\n[CÂU HỎI CỦA KHÁCH HÀNG]\n${question}`;
  }

  contents.push({
    role: 'user',
    parts: [{ text: userPrompt }]
  });

  return contents;
}

function buildRuntimeSystemInstruction() {
  const vnTodayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  return `${SYSTEM_INSTRUCTION}\n\n[THỜI GIAN HIỆN TẠI]: Hôm nay là ${vnTodayStr} (múi giờ Việt Nam). Mọi quy đổi ngày khởi hành ("cuối tuần", "19/12", "sau 15 ngày nữa", "đầu tháng sau"...) PHẢI tính theo mốc ngày hôm nay (${vnTodayStr}); nếu khách chỉ ghi ngày/tháng (DD/MM) thì hiểu là năm phù hợp gần nhất từ ${vnTodayStr} trở đi, tuyệt đối không tự ý gán năm quá khứ.`;
}

function getUpcomingValidWeekendDates(minDaysAhead = 10) {
  const vnTodayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const [y, m, d] = vnTodayStr.split('-').map(Number);
  const baseUtc = new Date(Date.UTC(y, m - 1, d));
  let sat = null;
  let sun = null;
  for (let offset = minDaysAhead; offset <= minDaysAhead + 14; offset++) {
    const dt = new Date(baseUtc.getTime());
    dt.setUTCDate(dt.getUTCDate() + offset);
    const dow = dt.getUTCDay();
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = dt.getUTCFullYear();
    if (dow === 6 && !sat) sat = `Thứ Bảy ${dd}/${mm}/${yyyy}`;
    if (dow === 0 && !sun) sun = `Chủ nhật ${dd}/${mm}/${yyyy}`;
    if (sat && sun) break;
  }
  return [sat || 'Cuối tuần sau nữa', sun || 'Khởi hành sau 15 ngày'];
}

function enrichPrepareCustomTourArgs(args = {}, question = '', conversationHistory = [], currentCustomTourDraft = null) {
  const nextArgs = { ...(args || {}) };
  const rawPrev = currentCustomTourDraft && typeof currentCustomTourDraft === 'object' ? currentCustomTourDraft : null;
  const prev = rawPrev && rawPrev.draft && typeof rawPrev.draft === 'object' ? rawPrev.draft : rawPrev;

  if (prev) {
    if (!nextArgs.destination && prev.destination) nextArgs.destination = prev.destination;
    if (!nextArgs.pickup_location && prev.pickup_location) nextArgs.pickup_location = prev.pickup_location;
    if (!nextArgs.clearDepartureDate && !nextArgs.departure_date && prev.departure_date) nextArgs.departure_date = prev.departure_date;
    if (!nextArgs.departure_time && prev.departure_time) nextArgs.departure_time = prev.departure_time;
    if ((nextArgs.duration_days === undefined || nextArgs.duration_days === null) && prev.duration_days) {
      nextArgs.duration_days = prev.duration_days;
    }
    if ((!nextArgs.budget_estimate || Number(nextArgs.budget_estimate) <= 0) && prev.budget_estimate) {
      nextArgs.budget_estimate = Number(prev.budget_estimate);
    }
    if (prev.participants) {
      if (nextArgs.adults === undefined && prev.participants.adults !== undefined) nextArgs.adults = prev.participants.adults;
      if (nextArgs.children === undefined && prev.participants.children !== undefined) nextArgs.children = prev.participants.children;
      if (nextArgs.toddlers === undefined && prev.participants.toddlers !== undefined) nextArgs.toddlers = prev.participants.toddlers;
      if (nextArgs.infants === undefined && prev.participants.infants !== undefined) nextArgs.infants = prev.participants.infants;
    }
    if (!nextArgs.hotelMode && prev.hotelMode) nextArgs.hotelMode = prev.hotelMode;
    if (!nextArgs.hotelCategory && prev.hotelCategory) nextArgs.hotelCategory = prev.hotelCategory;
    if (!nextArgs.transportMode && prev.transportMode) nextArgs.transportMode = prev.transportMode;
    if (!nextArgs.transportCategory && prev.transportCategory) nextArgs.transportCategory = prev.transportCategory;
    if (!nextArgs.guideMode && prev.guideMode) nextArgs.guideMode = prev.guideMode;
    if (!nextArgs.mealMode && prev.mealMode) nextArgs.mealMode = prev.mealMode;
    if (!nextArgs.note && prev.note) nextArgs.note = prev.note;
  }

  if (!nextArgs.pickup_location || !String(nextArgs.pickup_location).trim()) {
    const userTexts = [
      ...(Array.isArray(conversationHistory) ? conversationHistory : [])
        .filter((m) => m && m.role !== 'assistant' && m.role !== 'model')
        .map((m) => String(m.text || m.content || '')),
      String(question || '')
    ];
    for (let i = userTexts.length - 1; i >= 0; i--) {
      const txt = userTexts[i].trim();
      const match = txt.match(/(?:đón tại|xuất phát từ|khởi hành từ|điểm đón(?:\s*là|\s*ở)?|đón ở|từ)\s*[:\-]?\s*([A-Za-zÀ-ỹ0-9.\s-]+?)(?=\s*(?:,|đi|vào|ngày|lúc|\.(?:\s|$)|!|\?|$))/i);
      if (match && match[1]) {
        nextArgs.pickup_location = match[1].trim();
        break;
      }
      const normTxt = normalizeVi(txt);
      const isSameAsDest = nextArgs.destination && normalizeVi(nextArgs.destination) === normTxt;
      if (!isSameAsDest && /^(tp\.?\s*hcm|ho chi minh|sai gon|ha noi|da nang|can tho)$/.test(normTxt)) {
        nextArgs.pickup_location = txt;
        break;
      }
    }
  }
  return nextArgs;
}

async function tryFastPathCustomTourChip(pool, question, conversationHistory = [], currentCustomTourDraft = null) {
  const q = String(question || '').trim();
  if (!q) return null;
  const normQ = normalizeVi(q);

  // 1. Khởi đầu luồng thiết kế tour riêng khi khách nhắn ý định chung (VD: "tôi muốn thiết kế tour")
  if (
    !currentCustomTourDraft &&
    /^(?:toi muon|minh muon|em muon|anh muon|chi muon|muon|cho toi|giup toi|tu van|can)?\s*(?:thiet ke tour|thiet ke tour rieng|tao tour rieng|dat tour rieng|len lich trinh tour rieng|len lich trinh rieng)(?:\s+theo yeu cau)?[?.!]*$/.test(normQ)
  ) {
    const draftResult = await prepareCustomTourDraft(pool, {});
    const replyText = 'Dạ, TravelVN rất sẵn lòng hỗ trợ bạn thiết kế lịch trình tour riêng theo yêu cầu ạ!\n\nĐể bắt đầu, bạn dự định đi tham quan **điểm đến (tỉnh/thành phố)** nào vậy ạ?';
    return {
      reply: replyText,
      suggestions: buildSuggestions(question, ['prepareCustomTourDraft'], false, draftResult, replyText),
      toolsUsed: ['prepareCustomTourDraft'],
      mode: 'custom_draft_fastpath',
      handoffSuggested: false,
      customTourDraft: draftResult
    };
  }

  if (!currentCustomTourDraft || typeof currentCustomTourDraft !== 'object') return null;
  const prevDraft = currentCustomTourDraft.draft && typeof currentCustomTourDraft.draft === 'object'
    ? currentCustomTourDraft.draft
    : currentCustomTourDraft;

  let patchArgs = null;
  let confirmText = '';
  const updatedFields = new Set();

  const destChipMatch = q.match(/^(?:đi|đổi(?:\s+ý)?(?:\s+sang)?|chuyển(?:\s+sang)?)\s+(.+?)(?:\s+(\d+)\s*n\s*(\d+)\s*đ)?$/i);
  const changeDestMatch = q.match(/(?:không\s+đi\s+.+?\s+nữa\s*(?:,?\s*mà\s*|\s+chuyển\s+sang\s+|\s+đổi\s+sang\s+)?(?:đi\s+)?|đổi\s+(?:ý|sang|qua)\s+(?:đi\s+)?)(.+)$/i);
  const pickupMatch = q.match(/^(?:đón tại|xuất phát từ)\s+(.+)$/i);
  const budgetChipMatch = q.match(/^(?:ngân\s*sách|ngan\s*sach)\s+(\d+(?:[.,]\d+)?)\s*(triệu|trieu|tr|củ|cu|k|nghìn|nghin)?(?:\s*\/\s*(?:khách|khach|người|nguoi))?$/i);
  const hasStartNextMonth = /\b(?:dau thang sau)\b/i.test(normQ);
  const relDaysMatch = normQ.match(/(?:^|\b)(?:khoi hanh\s*)?(?:sau\s*)?(\d{1,3})\s*ngay\s*(?:nua|toi|sau)\b|\b(?:khoi hanh\s*)?sau\s*(\d{1,3})\s*ngay\b/i);
  const relWeeksMatch = normQ.match(/\b(?:khoi hanh\s*)?sau\s*(\d{1,2})\s*tuan(?:\s*(?:nua|toi))?\b/i);
  const hasThisWeekend = /\bcuoi tuan nay\b/i.test(normQ);
  const hasNextWeekend = /\bcuoi tuan sau\b/i.test(normQ);
  const hasRelDateExpr = Boolean(hasStartNextMonth || relDaysMatch || relWeeksMatch || hasThisWeekend || hasNextWeekend);

  const resolveRelDateIso = () => {
    const todayVN = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
    todayVN.setHours(0, 0, 0, 0);
    let targetDate = null;
    if (relDaysMatch) {
      const daysAhead = Number(relDaysMatch[1] || relDaysMatch[2]);
      targetDate = new Date(todayVN.getTime() + daysAhead * 86400000);
    } else if (relWeeksMatch) {
      const weeksAhead = Number(relWeeksMatch[1]);
      targetDate = new Date(todayVN.getTime() + weeksAhead * 7 * 86400000);
    } else if (hasThisWeekend || hasNextWeekend) {
      const dow = todayVN.getDay();
      let daysToSat = (6 - dow + 7) % 7;
      if (daysToSat === 0) daysToSat = 7;
      if (hasNextWeekend && daysToSat < 10) daysToSat += 7;
      targetDate = new Date(todayVN.getTime() + daysToSat * 86400000);
    } else if (hasStartNextMonth) {
      targetDate = new Date(todayVN.getFullYear(), todayVN.getMonth() + 1, 1);
      if (Math.ceil((targetDate.getTime() - todayVN.getTime()) / 86400000) < 10) {
        targetDate = new Date(todayVN.getFullYear(), todayVN.getMonth() + 2, 1);
      }
    }
    if (!targetDate) return '';
    return `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}-${String(targetDate.getDate()).padStart(2, '0')}`;
  };

  const isNonDestUpdate = (subNormStr) =>
    /\b(\d+\s*(?:ngay|dem|n\d*d?|tuan|nguoi|khach|tre em|tre nho|em be|trieu|tr|cu|k|dong|vnd)|ngay\s+\d|diem don|don tai|xuat phat|ngan sach|huong dan vien|hdv|khach san|xe limousine|may bay|cuoi tuan|thang sau)\b/.test(subNormStr) ||
    /\b\d{1,2}[/-]\d{1,2}\b/.test(subNormStr);

  const changeDestSubNorm = changeDestMatch?.[1] ? normalizeVi(changeDestMatch[1]) : '';
  const changeDestTargets = changeDestMatch?.[1] ? DEST_MAP.filter((d) => d.regex.test(changeDestSubNorm)) : [];
  const destChipSubNorm = destChipMatch?.[1] ? normalizeVi(destChipMatch[1]) : '';
  const destChipEntry = destChipMatch?.[1] ? DEST_MAP.find((d) => d.regex.test(destChipSubNorm)) : null;

  if (changeDestMatch && changeDestMatch[1] && (changeDestTargets.length > 0 || !isNonDestUpdate(changeDestSubNorm))) {
    const chosen = changeDestTargets.length > 0 ? changeDestTargets[changeDestTargets.length - 1] : null;
    const daysM = changeDestMatch[1].match(/(\d+)\s*(?:ngày|ngay|n)\b/i);
    const destName = chosen ? chosen.dest : changeDestMatch[1].replace(/\b\d+\s*(?:ngày|ngay|n\d*đ?|đêm).*$/i, '').trim();
    if (destName) {
      patchArgs = { destination: destName };
      updatedFields.add('destination');
      if (daysM && Number(daysM[1]) > 0) {
        patchArgs.duration_days = Number(daysM[1]);
        updatedFields.add('duration_days');
      }
    }
  } else if (
    destChipMatch &&
    destChipMatch[1] &&
    !/^(?:máy bay|xe|tàu)/i.test(destChipMatch[1].trim()) &&
    (destChipEntry || (!prevDraft.destination && !isNonDestUpdate(destChipSubNorm)))
  ) {
    const destName = destChipEntry ? destChipEntry.dest : destChipMatch[1].trim();
    const daysNum = destChipMatch[2] ? Number(destChipMatch[2]) : undefined;
    patchArgs = { destination: destName };
    updatedFields.add('destination');
    if (daysNum && daysNum > 0) {
      patchArgs.duration_days = daysNum;
      updatedFields.add('duration_days');
    }
  } else if (pickupMatch && pickupMatch[1]) {
    let loc = pickupMatch[1].trim();
    loc = loc.replace(/,?\s*(?:đi|khởi hành)?\s*(?:đầu tháng sau|sau \d+ (?:ngày|tuần) nữa|\d+ ngày nữa|\d{1,2}\/\d{1,2}(?:\/\d{4})?).*$/i, '').trim();
    patchArgs = { pickup_location: loc };
    updatedFields.add('pickup_location');
    if (hasRelDateExpr) {
      const iso = resolveRelDateIso();
      if (iso) {
        patchArgs.departure_date = iso;
        updatedFields.add('departure_date');
      }
    }
  } else if (/^(?:thu bay|chu nhat|thứ bảy|chủ nhật)\s+\d{1,2}\/\d{1,2}\/\d{4}$/i.test(q.trim())) {
    const m = q.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) {
      const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      patchArgs = { departure_date: iso };
      updatedFields.add('departure_date');
    }
  } else if (hasRelDateExpr && !/\b(?:di|den|tu)\b/.test(normQ) && !/\b\d+\s*(?:trieu|tr|nguoi|khach)\b/.test(normQ)) {
    const iso = resolveRelDateIso();
    if (iso) {
      patchArgs = { departure_date: iso };
      updatedFields.add('departure_date');
      if (/may bay|máy bay/i.test(q)) {
        patchArgs.transportMode = 'select';
        patchArgs.transportCategory = 'plane';
      }
    }
  } else if (budgetChipMatch) {
    const rawNum = parseFloat(budgetChipMatch[1].replace(',', '.'));
    const unit = (budgetChipMatch[2] || '').toLowerCase();
    const isK = unit === 'k' || unit === 'nghìn' || unit === 'nghin';
    const vnd = Math.round(rawNum * (isK ? 1000 : 1000000));
    if (vnd > 0) {
      patchArgs = { budget_estimate: vnd };
      updatedFields.add('budget_estimate');
      if (vnd < 500000) {
        patchArgs.feasibilityWarnings = [
          `Ngân sách ${vnd.toLocaleString('vi-VN')} ₫/khách là quá thấp so với chi phí vận chuyển, ăn uống và lưu trú thực tế (thường từ 800.000 ₫/khách/ngày trở lên).`
        ];
      }
    }
  } else if (normQ === 'khach san 4 sao') {
    patchArgs = { hotelMode: 'select', hotelCategory: 'luxury' };
    updatedFields.add('hotelCategory');
  } else if (normQ === 'xe limousine rieng') {
    patchArgs = { transportMode: 'select', transportCategory: 'limousine' };
    updatedFields.add('transportCategory');
  } else if (normQ === 'them huong dan vien rieng') {
    patchArgs = { guideMode: 'company' };
    updatedFields.add('guideMode');
  } else if (/^(?:khong|ko|k)\s*(?:yeu cau|can|co|thue)?\s*(?:huong dan vien|hdv)|tu tuc\s*(?:huong dan vien|hdv)/.test(normQ)) {
    patchArgs = { guideMode: 'self' };
    updatedFields.add('guideMode');
  } else {
    // 2. Xử lý cập nhật giữa chừng hoặc đa thông tin (multi-slot) trong 1 câu
    const isOffTopicOrQuery = /(chinh sach|huy tour|hoan tien|thanh toan|don hang|booking|gia ve|giam gia|khuyen mai|mo ban|danh sach tour|co tour nao|tu van vien|nhan vien)/.test(normQ);
    const hasQuestionMark = q.includes('?');
    if (!isOffTopicOrQuery && !hasQuestionMark) {
      const multiPatch = {};

      // 2a. Tách cặp "từ/đón ở A" và "đi/đến B" trước khi fallback quét toàn câu
      const explicitDest = q.match(/(?:đi|đến|tới|tham quan|du lịch)\s+([A-Za-zÀ-ỹ0-9.\s-]+?)(?=\s*(?:,|đón|từ|xuất phát|vào|ngày|lúc|\d+\s*(?:ngày|n\d*đ|người|khách|triệu|tr|k)|\.(?:\s|$)|!|\?|$))/i);
      const explicitPickup = q.match(/(?:đón tại|đón ở|xuất phát từ|khởi hành từ|từ)\s+([A-Za-zÀ-ỹ0-9.\s-]+?)(?=\s*(?:,|vào|ngày|lúc|đi\s+|đến\s+|\d+\s*(?:ngày|n\d*đ|người|khách|triệu|tr|k)|\.(?:\s|$)|!|\?|$))/i);

      if (explicitDest && explicitDest[1]) {
        const dNorm = normalizeVi(explicitDest[1]);
        const dEntry = DEST_MAP.find((d) => d.regex.test(dNorm));
        if (dEntry) {
          multiPatch.destination = dEntry.dest;
          updatedFields.add('destination');
        }
      } else if (!prevDraft.destination) {
        const withoutPickupNorm = explicitPickup ? normalizeVi(q.replace(explicitPickup[0], '')) : normQ;
        const destEntry = DEST_MAP.find((d) => d.regex.test(withoutPickupNorm));
        const wordsCount = q.split(/\s+/).filter(Boolean).length;
        if (destEntry) {
          multiPatch.destination = destEntry.dest;
          updatedFields.add('destination');
        } else if (wordsCount <= 5 && !/^\d/.test(q) && !isNonDestUpdate(normQ)) {
          const destText = q.replace(/\b\d+\s*(?:ngày|n|đêm|đ).*$/i, '').trim();
          if (destText) {
            multiPatch.destination = destText;
            updatedFields.add('destination');
          }
        }
      }

      // 2b. Số ngày/đêm (loại trừ cụm ngày tương đối như "16 ngày nữa" / "sau 12 ngày")
      const qWithoutRelDate = q
        .replace(/(?:khởi hành\s*)?(?:sau\s*)?\d{1,3}\s*ngày\s*(?:nữa|tới|sau)\b/gi, '')
        .replace(/(?:khởi hành\s*)?sau\s*\d{1,3}\s*ngày\b/gi, '');
      const durMatch = qWithoutRelDate.match(/\b(\d{1,2})\s*(?:n\s*\d{1,2}\s*đ?\b|ngày(?:\s*\d{1,2}\s*đêm)?\b)/i);
      if (durMatch && Number(durMatch[1]) > 0) {
        multiPatch.duration_days = Number(durMatch[1]);
        updatedFields.add('duration_days');
      }

      // 2c. Điểm đón khách
      if (explicitPickup && explicitPickup[1]) {
        const locClean = explicitPickup[1].trim();
        if (locClean) {
          multiPatch.pickup_location = locClean;
          updatedFields.add('pickup_location');
        }
      } else if (!prevDraft.pickup_location && !multiPatch.destination) {
        const wordsCount = q.split(/\s+/).filter(Boolean).length;
        const looksLikeDateOrBudgetOrDur = /^\d{1,2}[/-]\d{1,2}/.test(q) || /\d+\s*(trieu|tr|k|dong|vnd|ngay|tuan|n\d*d)\b/.test(normQ) || hasRelDateExpr;
        if (wordsCount <= 6 && !looksLikeDateOrBudgetOrDur && !/^\d+$/.test(q)) {
          const locClean = q.replace(/^(?:đón tại|đón ở|xuất phát từ|khởi hành từ|từ|ở)\s+/i, '').trim();
          if (locClean) {
            multiPatch.pickup_location = locClean;
            updatedFields.add('pickup_location');
          }
        }
      }

      // 2d. Ngày khởi hành (hỗ trợ hủy ngày cũ, ngày tương đối, hoặc ngày cụ thể)
      if (/(?:khong|ko|huy|bo)\s*(?:di\s*)?ngay\s*\d{1,2}(?:[/-]\d{1,2})?\s*(?:nua)?|huy ngay khoi hanh/.test(normQ)) {
        multiPatch.clearDepartureDate = true;
        updatedFields.add('clearDepartureDate');
      } else if (hasRelDateExpr) {
        const iso = resolveRelDateIso();
        if (iso) {
          multiPatch.departure_date = iso;
          updatedFields.add('departure_date');
        }
      } else {
        const ymd = q.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
        const dmy = q.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/);
        if (ymd) {
          multiPatch.departure_date = `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
          updatedFields.add('departure_date');
        } else if (dmy) {
          const todayVN = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
          todayVN.setHours(0, 0, 0, 0);
          let yr = dmy[3] ? Number(dmy[3]) : todayVN.getFullYear();
          const mo = Number(dmy[2]);
          const dy = Number(dmy[1]);
          if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) {
            if (!dmy[3]) {
              const candidate = new Date(yr, mo - 1, dy);
              if (candidate < todayVN) yr += 1;
            }
            multiPatch.departure_date = `${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}`;
            updatedFields.add('departure_date');
          }
        }
      }

      // 2e. Số lượng khách (tuyệt đối hoặc thêm/bớt tương đối)
      const relPaxM = normQ.match(/(them|bot|giam)\s*(\d+)\s*(nguoi lon|tre em|tre nho|em be|be|nguoi|khach)\b/);
      if (relPaxM) {
        const sign = relPaxM[1] === 'them' ? 1 : -1;
        const delta = Number(relPaxM[2]) * sign;
        const pRole = relPaxM[3];
        const prevPax = prevDraft.participants || { adults: 1, children: 0, toddlers: 0, infants: 0 };
        if (/tre em|be/.test(pRole) && !/em be/.test(pRole)) {
          multiPatch.children = Math.max(0, Number(prevPax.children || 0) + delta);
        } else if (/tre nho/.test(pRole)) {
          multiPatch.toddlers = Math.max(0, Number(prevPax.toddlers || 0) + delta);
        } else if (/em be/.test(pRole)) {
          multiPatch.infants = Math.max(0, Number(prevPax.infants || 0) + delta);
        } else {
          multiPatch.adults = Math.max(1, Number(prevPax.adults || 1) + delta);
        }
        updatedFields.add('participants');
      } else {
        const adultsM = normQ.match(/(\d+)\s*(?:nguoi lon|lon)\b/);
        const childrenM = normQ.match(/(\d+)\s*(?:tre em)\b/);
        const toddlersM = normQ.match(/(\d+)\s*(?:tre nho)\b/);
        const infantsM = normQ.match(/(\d+)\s*(?:em be|so sinh)\b/);
        const genericPaxM = !adultsM ? normQ.match(/(\d+)\s*(?:nguoi|khach)\b/) : null;
        if (adultsM || childrenM || toddlersM || infantsM || genericPaxM) {
          if (adultsM || genericPaxM) multiPatch.adults = Number((adultsM || genericPaxM)[1]);
          if (childrenM) multiPatch.children = Number(childrenM[1]);
          if (toddlersM) multiPatch.toddlers = Number(toddlersM[1]);
          if (infantsM) multiPatch.infants = Number(infantsM[1]);
          updatedFields.add('participants');
        }
      }

      // 2f. Ngân sách (hỗ trợ tổng cả đoàn vs mỗi khách)
      const isGroupBudget = /(?:tong|ca doan|ca nhom|cho ca nha)/.test(normQ);
      const bm = normQ.match(/(\d+(?:[.,]\d+)?)\s*(trieu|tr|m)(?:\s*(\d))?(?=\s|$|\/|k)/);
      const rawNum = normQ.match(/^(\d{6,9})(?:\s*(?:d|dong|vnd))?$/);
      if (bm) {
        const baseM = parseFloat(bm[1].replace(',', '.'));
        const decPart = bm[3] ? Number(bm[3]) * 0.1 : 0;
        const vnd = Math.round((baseM + decPart) * 1000000);
        if (vnd > 0) {
          multiPatch.budget_estimate = vnd;
          if (isGroupBudget) multiPatch.budgetIsGroupTotal = true;
          updatedFields.add('budget_estimate');
        }
      } else if (rawNum) {
        const vnd = Number(rawNum[1]);
        if (vnd > 0) {
          multiPatch.budget_estimate = vnd;
          if (isGroupBudget) multiPatch.budgetIsGroupTotal = true;
          updatedFields.add('budget_estimate');
        }
      }

      // 2g. Số trần ("4", "5") theo ngữ cảnh slot đang hỏi (missingFields[0])
      if (Object.keys(multiPatch).length === 0 && /^\d{1,2}$/.test(q)) {
        const numVal = Number(q);
        const missingList = Array.isArray(currentCustomTourDraft.missingFields) ? currentCustomTourDraft.missingFields : [];
        const firstMissing = missingList[0] || (!prevDraft.duration_days ? 'Số ngày/đêm' : (!prevDraft.budget_estimate ? 'Ngân sách' : ''));
        if (firstMissing.includes('Số ngày') && numVal >= 1 && numVal <= 30) {
          multiPatch.duration_days = numVal;
          updatedFields.add('duration_days');
        } else if (firstMissing.includes('Ngân sách') && numVal >= 1 && numVal <= 99) {
          multiPatch.budget_estimate = numVal * 1000000;
          updatedFields.add('budget_estimate');
        }
      }

      // 2h. Hướng dẫn viên / Khách sạn / Xe trong câu tự do
      if (/(?:khong|ko|k)\s*(?:yeu cau|can|co|thue)?\s*(?:huong dan vien|hdv)|tu tuc\s*(?:huong dan vien|hdv)/.test(normQ)) {
        multiPatch.guideMode = 'self';
        updatedFields.add('guideMode');
      } else if (/(?:them|can|co|thue)\s*(?:huong dan vien|hdv)/.test(normQ)) {
        multiPatch.guideMode = 'company';
        updatedFields.add('guideMode');
      }
      if (/(?:bo|huy|khong di|khong chon)\s*(?:xe\s*)?limousine|xe thuong|xe tieu chuan/.test(normQ)) {
        multiPatch.transportMode = 'select';
        multiPatch.transportCategory = 'standard';
        updatedFields.add('transportCategory');
      } else if (/xe limousine/.test(normQ)) {
        multiPatch.transportMode = 'select';
        multiPatch.transportCategory = 'limousine';
        updatedFields.add('transportCategory');
      }
      if (/(?:khach san|ks)\s*(?:2|3)\s*sao|khach san tieu chuan|(?:bo|huy)\s*(?:khach san|ks)\s*4\s*sao/.test(normQ)) {
        multiPatch.hotelMode = 'select';
        multiPatch.hotelCategory = 'standard';
        updatedFields.add('hotelCategory');
      } else if (/(?:khach san|ks)\s*(?:4|5)\s*sao|khach san cao cap/.test(normQ)) {
        multiPatch.hotelMode = 'select';
        multiPatch.hotelCategory = 'luxury';
        updatedFields.add('hotelCategory');
      }

      if (Object.keys(multiPatch).length > 0) {
        patchArgs = multiPatch;
      }
    }
  }

  if (!patchArgs) return null;

  const mergedArgs = enrichPrepareCustomTourArgs(patchArgs, question, conversationHistory, currentCustomTourDraft);
  const draftResult = await prepareCustomTourDraft(pool, mergedArgs);
  const missing = Array.isArray(draftResult.missingFields) ? draftResult.missingFields : [];
  const dOut = draftResult.draft || {};

  // Single Source of Truth: luôn tạo confirmText từ draftResult.draft đã chuẩn hóa
  if (!confirmText) {
    const parts = [];
    if (updatedFields.has('destination') && dOut.destination) parts.push(`điểm đến **${dOut.destination}**`);
    if (updatedFields.has('duration_days') && dOut.duration_days) {
      parts.push(`thời lượng **${dOut.duration_days > 1 ? `${dOut.duration_days}N${dOut.duration_days - 1}Đ` : '1 ngày'}**`);
    }
    if (updatedFields.has('pickup_location') && dOut.pickup_location) parts.push(`điểm đón tại **${dOut.pickup_location}**`);
    if (updatedFields.has('clearDepartureDate')) parts.push('đã **xóa ngày khởi hành cũ**');
    if (updatedFields.has('departure_date') && dOut.departure_date_vn) {
      parts.push(`ngày khởi hành **${dOut.departure_weekday ? `${dOut.departure_weekday} ` : ''}${dOut.departure_date_vn}**`);
    }
    if (updatedFields.has('participants') && dOut.participants) {
      const p = dOut.participants;
      const paxList = [`${p.adults || 1} người lớn`];
      if (p.children > 0) paxList.push(`${p.children} trẻ em`);
      if (p.toddlers > 0) paxList.push(`${p.toddlers} trẻ nhỏ`);
      if (p.infants > 0) paxList.push(`${p.infants} em bé`);
      parts.push(`số lượng **${paxList.join(', ')}**`);
    }
    if (updatedFields.has('budget_estimate') && dOut.budget_estimate) {
      parts.push(`ngân sách khoảng **${Number(dOut.budget_estimate).toLocaleString('vi-VN')} đ/khách**`);
    }
    if (updatedFields.has('hotelCategory')) {
      parts.push(dOut.hotelCategory === 'luxury' ? '**Khách sạn 4-5 sao (cao cấp)**' : '**Khách sạn tiêu chuẩn**');
    }
    if (updatedFields.has('transportCategory')) {
      parts.push(dOut.transportCategory === 'limousine' ? '**Xe Limousine riêng**' : '**Xe du lịch tiêu chuẩn**');
    }
    if (updatedFields.has('guideMode')) {
      parts.push(dOut.guideMode === 'self' ? '**Tự túc hướng dẫn viên**' : '**Hướng dẫn viên riêng theo đoàn**');
    }
    confirmText = parts.length > 0
      ? `TravelVN đã ghi nhận ${parts.join(', ')} rồi ạ.`
      : 'TravelVN đã cập nhật bản nháp tour cho bạn rồi ạ.';
  }

  if (draftResult.dateWarning) {
    const replyText = `${draftResult.dateWarning}\n\nBạn vui lòng chọn lại một **ngày khởi hành** hợp lệ (từ ngày **${draftResult.draft?.minValidDateVn || draftResult.draft?.minValidDateStr || ''}** trở đi) giúp TravelVN nhé!`;
    return {
      reply: replyText,
      suggestions: buildSuggestions(question, ['prepareCustomTourDraft'], false, draftResult, replyText),
      toolsUsed: ['prepareCustomTourDraft'],
      mode: 'custom_draft_fastpath',
      handoffSuggested: false,
      customTourDraft: draftResult
    };
  }

  const extraWarnings = Array.isArray(draftResult.warnings) ? draftResult.warnings : [];
  const warningBlock = extraWarnings.length > 0
    ? `\n\n⚠️ **Lưu ý:** ${extraWarnings.join(' ')}`
    : '';

  let followUp = '';
  if (missing.length > 0) {
    const nextField = missing[0];
    if (nextField.includes('Điểm đến')) {
      followUp = '\n\nBạn dự định đi tham quan **điểm đến** nào ạ?';
    } else if (nextField.includes('Số ngày')) {
      followUp = '\n\nBạn dự định đi trong **bao nhiêu ngày/đêm** ạ (ví dụ: 2N1Đ, 3N2Đ, 4N3Đ)?';
    } else if (nextField.includes('Điểm đón')) {
      followUp = '\n\nĐoàn mình sẽ **khởi hành / đón khách** tại tỉnh/thành phố nào vậy ạ?';
    } else if (nextField.includes('Ngày khởi hành')) {
      followUp = '\n\nBạn dự kiến **ngày nào** sẽ khởi hành ạ? *(Lưu ý ngày khởi hành cần cách hôm nay tối thiểu 10 ngày để TravelVN chuẩn bị dịch vụ chu đáo nhất).*';
    } else if (nextField.includes('Ngân sách')) {
      followUp = '\n\nBạn dự định **ngân sách ước tính** khoảng bao nhiêu cho mỗi khách ạ?';
    }
  } else {
    followUp = '\n\nBản nháp cơ bản đã sẵn sàng! Bạn có thể chọn thêm tiện ích nâng cấp bên dưới (nếu muốn) hoặc bấm **Mở form Thiết kế Tour đã điền sẵn** để kiểm tra số khách, số ngày đi và gửi yêu cầu nhé!';
  }

  const replyText = `${confirmText}${warningBlock}${followUp}`;
  return {
    reply: replyText,
    suggestions: buildSuggestions(question, ['prepareCustomTourDraft'], false, draftResult, replyText),
    toolsUsed: ['prepareCustomTourDraft'],
    mode: 'custom_draft_fastpath',
    handoffSuggested: false,
    customTourDraft: draftResult
  };
}

function buildCustomTourQuickReplies(draftResult, replyText = '') {
  if (!draftResult || !draftResult.isCustomTourDraft) return null;
  const missing = Array.isArray(draftResult.missingFields) ? draftResult.missingFields : [];
  if (missing.length === 0) {
    const d = draftResult.draft || {};
    const options = [];
    if (d.hotelCategory !== 'luxury') options.push('Khách sạn 4 sao');
    if (d.transportCategory !== 'limousine') options.push('Xe Limousine riêng');
    if (!d.guideMode) options.push('Thêm hướng dẫn viên riêng');
    return options;
  }

  const needDestination = missing.some((f) => f.includes('Điểm đến'));
  const needDuration = missing.some((f) => f.includes('Số ngày'));
  const needPickup = missing.some((f) => f.includes('Điểm đón'));
  const needDate = missing.some((f) => f.includes('Ngày khởi hành'));
  const needBudget = missing.some((f) => f.includes('Ngân sách'));

  const normReply = normalizeVi(replyText);
  if (needBudget && /(ngan sach|muc chi phi|chi phi|muc gia|bao nhieu moi khach|bao nhieu cho moi|bao nhieu tien|moi khach|kinh phi)/.test(normReply)) {
    return ['Ngân sách 5 triệu/khách', 'Ngân sách 7 triệu/khách', 'Ngân sách 10 triệu/khách'];
  }
  if (needDate && /(ngay nao|ngay khoi hanh|ngay di|khi nao|du kien khoi hanh)/.test(normReply)) {
    const [satLabel, sunLabel] = getUpcomingValidWeekendDates(10);
    return [satLabel, sunLabel, 'Khởi hành sau 15 ngày nữa', 'Đầu tháng sau'];
  }
  if (needPickup && /(diem don|don tai dau|xuat phat tu dau|don khach o dau|don o dau)/.test(normReply)) {
    return ['Đón tại TP.HCM', 'Đón tại Hà Nội', 'Đón tại Đà Nẵng', 'Đón tại Cần Thơ'];
  }
  if (needDuration && /(bao nhieu ngay|so ngay|thoi luong|may ngay)/.test(normReply)) {
    return ['2N1Đ', '3N2Đ', '4N3Đ', '5N4Đ'];
  }
  if (needDestination && /(diem den|tinh\/thanh pho nao|di dau)/.test(normReply)) {
    return ['Đi Phú Quốc 4N3Đ', 'Đi Đà Lạt 3N2Đ', 'Đi Nha Trang 3N2Đ', 'Đi Sapa 3N2Đ'];
  }

  const firstMissing = missing[0];
  if (firstMissing.includes('Điểm đến')) {
    return ['Đi Phú Quốc 4N3Đ', 'Đi Đà Lạt 3N2Đ', 'Đi Nha Trang 3N2Đ', 'Đi Sapa 3N2Đ'];
  }
  if (firstMissing.includes('Số ngày')) {
    return ['2N1Đ', '3N2Đ', '4N3Đ', '5N4Đ'];
  }
  if (firstMissing.includes('Điểm đón')) {
    return ['Đón tại TP.HCM', 'Đón tại Hà Nội', 'Đón tại Đà Nẵng', 'Đón tại Cần Thơ'];
  }
  if (firstMissing.includes('Ngày khởi hành')) {
    const [satLabel, sunLabel] = getUpcomingValidWeekendDates(10);
    return [satLabel, sunLabel, 'Khởi hành sau 15 ngày nữa', 'Đầu tháng sau'];
  }
  if (firstMissing.includes('Ngân sách')) {
    return ['Ngân sách 5 triệu/khách', 'Ngân sách 7 triệu/khách', 'Ngân sách 10 triệu/khách'];
  }
  return ['Đón tại TP.HCM', 'Khởi hành sau 15 ngày nữa', 'Ngân sách 5 triệu/khách'];
}

function buildSuggestions(question, toolsUsed = [], handoffSuggested = false, draftResult = null, replyText = '') {
  const draftReplies = buildCustomTourQuickReplies(draftResult, replyText);
  if (draftReplies) {
    return draftReplies;
  }
  if (handoffSuggested) {
    return ['Liên hệ nhân viên', 'Thiết kế tour riêng', 'Xem tất cả tour'];
  }
  const norm = normalizeVi(question);
  if (norm.includes('huy') || norm.includes('hoan')) {
    return ['Chính sách thanh toán', 'Đổi lịch khởi hành', 'Liên hệ nhân viên'];
  }
  if (norm.includes('gia') || norm.includes('tre em')) {
    return ['Lịch khởi hành sắp tới', 'Chính sách hủy tour', 'Thanh toán VietQR'];
  }
  if (toolsUsed.includes('searchTours') || toolsUsed.includes('getTourDetailsAndItinerary')) {
    return ['Kiểm tra chỗ trống', 'Chính sách giá trẻ em', 'Chính sách hủy tour'];
  }
  return ['Tour Đà Lạt', 'Tour Phú Quốc', 'Chính sách hủy tour', 'Liên hệ nhân viên'];
}

function shouldSuggestHandoff(replyText = '', toolResults = []) {
  const norm = normalizeVi(replyText);
  if (
    norm.includes('lien he nhan vien') ||
    norm.includes('chua co tour') ||
    norm.includes('khong tim thay') ||
    norm.includes('nhan vien ho tro')
  ) {
    return true;
  }
  for (const res of toolResults) {
    if (res && (res.found === false || res.count === 0)) {
      return true;
    }
  }
  return false;
}

function extractBudgetFromText(rawText = '') {
  const text = rawText.toLowerCase();

  // Pattern A0: "4 củ rưỡi", "3 triệu rưỡi", "2tr rưỡi", "1 củ rưỡi"
  const ruoiRegex = /(\d+)\s*(?:tr|trieu|triệu|củ|cu)?\s*(?:rưỡi|ruoi|nửa|nua)\b/i;
  const ruoiMatch = text.match(ruoiRegex);
  if (ruoiMatch) {
    const main = parseInt(ruoiMatch[1], 10);
    return Math.round((main + 0.5) * 1000000);
  }

  // Pattern A: "3tr5", "3 củ 5", "3tr2", "3cu5" -> 3.5M, 3.2M
  const compoundRegex = /(\d+)\s*(?:tr|trieu|triệu|củ|cu)\s*(\d+)\b/i;
  const compMatch = text.match(compoundRegex);
  if (compMatch) {
    const main = parseInt(compMatch[1], 10);
    const sub = parseInt(compMatch[2], 10);
    const fraction = sub >= 10 ? sub / 100 : sub / 10;
    return Math.round((main + fraction) * 1000000);
  }

  // Pattern B: "5 triệu", "5 trieu", "5tr", "5 tr", "5 củ", "5 cu", "5.5 triệu", "5,5tr"
  const millionRegex = /(\d+(?:[.,]\d+)?)\s*(?:triệu|trieu|tr|củ|cu)(?![a-zA-ZÀ-ỹ])/i;
  const millionMatch = text.match(millionRegex);
  if (millionMatch) {
    const num = parseFloat(millionMatch[1].replace(',', '.'));
    if (!isNaN(num) && num > 0) {
      return Math.round(num * 1000000);
    }
  }

  // Pattern C: "5000k", "3500 k"
  const kRegex = /(\d+(?:[.,]\d+)?)\s*k(?![a-zA-ZÀ-ỹ])/i;
  const kMatch = text.match(kRegex);
  if (kMatch) {
    const num = parseFloat(kMatch[1].replace(',', '.'));
    if (!isNaN(num) && num > 0) {
      return Math.round(num * 1000);
    }
  }

  // Pattern D: "5.000.000", "5,000,000", "5000000"
  const fullNumRegex = /(?:ngân sách|budget|tầm|khoảng|dưới|tối đa|giá)?\s*(\d{1,3}(?:[.,]\d{3}){1,3}|\d{6,8})\s*(?:đ|vnd|dong|vnđ)?/i;
  const fullMatch = text.match(fullNumRegex);
  if (fullMatch && fullMatch[1]) {
    const cleanNum = parseInt(fullMatch[1].replace(/[.,]/g, ''), 10);
    if (!isNaN(cleanNum) && cleanNum >= 100000) {
      return cleanNum;
    }
  }

  return null;
}

const DEST_MAP = [
  { dest: 'Phú Quốc', regex: /(\bphu quoc\b|\bdao ngoc\b|\bpq\b)/ },
  { dest: 'Đà Lạt', regex: /(\bda lat\b|\blam dong\b|\bdl\b)/ },
  { dest: 'Đà Nẵng', regex: /(\bda nang\b|\bba na\b|\bhoi an\b|\bdn\b)/ },
  { dest: 'Hà Nội', regex: /(\bha noi\b|\btrang an\b|\btam chuc\b|\bninh binh\b)/ },
  { dest: 'Sapa', regex: /(\bsapa\b|\bfansipan\b)/ },
  { dest: 'Hạ Long', regex: /(\bha long\b|\bvinh ha long\b)/ },
  { dest: 'Nha Trang', regex: /(\bnha trang\b|\bvinh hy\b|\bnt\b)/ },
  { dest: 'Tây Ninh', regex: /(\btay ninh\b|\bnui ba den\b)/ },
  { dest: 'Đồng Tháp', regex: /(\bdong thap\b|\bsa dec\b)/ },
  { dest: 'Cần Thơ', regex: /(\bcan tho\b|\bmien tay\b|\bca mau\b|\bmy tho\b)/ },
  { dest: 'Phú Yên', regex: /(\bphu yen\b|\bxuyen viet\b)/ },
  { dest: 'Quy Nhơn', regex: /(\bquy nhon\b|\bbinh dinh\b|\bky co\b|\beo gio\b)/ },
  { dest: 'Vũng Tàu', regex: /(\bvung tau\b|\bho tram\b|\bvt\b)/ },
  { dest: 'Đắk Lắk', regex: /(\bdak lak\b|\bpleiku\b|\bmang den\b|\bbuon ma thuot\b)/ },
  { dest: 'Phan Thiết', regex: /(\bphan thiet\b|\bbinh thuan\b|\bphu quy\b|\bmui ne\b)/ },
  { dest: 'Hà Giang', regex: /(\bha giang\b|\bquan ba\b|\bnho que\b)/ }
];

function extractContextDestination(conversationHistory = []) {
  if (!Array.isArray(conversationHistory) || conversationHistory.length === 0) return null;
  for (let i = conversationHistory.length - 1; i >= 0; i--) {
    const item = conversationHistory[i];
    const isUser = item && (item.sender === 'user' || item.role === 'user');
    if (!isUser) continue;
    const text = item.text || item.message || item.content || '';
    if (!text) continue;
    const norm = normalizeVi(text);
    const found = DEST_MAP.find((d) => d.regex.test(norm));
    if (found) return found;
  }
  for (let i = conversationHistory.length - 1; i >= 0; i--) {
    const item = conversationHistory[i];
    const text = item.text || item.message || item.content || (typeof item === 'string' ? item : '');
    if (!text) continue;
    const norm = normalizeVi(text);
    const found = DEST_MAP.find((d) => d.regex.test(norm));
    if (found) return found;
  }
  return null;
}

function parseCustomerTourQuery(rawQuestion = '', normQ = '', conversationHistory = []) {
  const rawLower = rawQuestion.toLowerCase();
  let budget = extractBudgetFromText(rawQuestion);

  const isCheapQuery =
    /(re nhat|gia re|tiet kiem|binh dan|gia tot|sinh vien)/.test(normQ) ||
    /(rẻ nhất|giá rẻ|tiết kiệm|bình dân|giá tốt|sinh viên)/i.test(rawQuestion);
  if (/(khong co duoi|neu khong co duoi|ngoai muc|tren muc)/.test(normQ) && isCheapQuery) {
    budget = null;
  }

  // Duration & Distance
  let minDays = null;
  let maxDays = null;
  const daysMatch = rawLower.match(/(\d+)\s*(?:ngày|ngay|n\d*d|n\b)/i);
  if (daysMatch) {
    const d = parseInt(daysMatch[1], 10);
    if (!isNaN(d) && d > 0) {
      minDays = d;
      maxDays = d;
    }
  }

  const isFar =
    /(du lịch xa|đi xa|dài ngày|tuyến xa|xuyên việt)/i.test(rawQuestion) ||
    /(du lich xa|dai ngay|tuyen xa|xuyen viet)/.test(normQ);
  if (isFar && !minDays) {
    minDays = 3;
  }

  const isNear =
    /(du lich gan|di gan|trong ngay|ngan ngay|cuoi tuan)/.test(normQ) ||
    /(du lịch gần|đi gần|trong ngày|ngắn ngày|cuối tuần)/i.test(rawQuestion);
  if (isNear && !maxDays) {
    maxDays = 3;
  }

  // Regions
  const detectRegionFromNorm = (textNorm = '') => {
    if (/(mien bac|phia bac|vung bac)/.test(textNorm)) {
      return { region: 'north', regionTitle: 'MIỀN BẮC' };
    }
    if (/(mien trung)/.test(textNorm)) {
      return { region: 'central', regionTitle: 'MIỀN TRUNG' };
    }
    if (/(tay nguyen)/.test(textNorm)) {
      return { region: 'highland', regionTitle: 'TÂY NGUYÊN' };
    }
    if (/(len nui|di nui|mien nui|vung nui|du lich nui|san may|cao nguyen)/.test(textNorm)) {
      return { region: 'mountain', regionTitle: 'MIỀN NÚI' };
    }
    if (/(mien nam|mien tay|song nuoc)/.test(textNorm)) {
      return { region: 'south', regionTitle: 'MIỀN TÂY / MIỀN NAM' };
    }
    if (/(bien|dao|tam bien|nghi duong bien)/.test(textNorm)) {
      return { region: 'beach', regionTitle: 'BIỂN ĐẢO' };
    }
    return { region: null, regionTitle: '' };
  };

  let { region, regionTitle } = detectRegionFromNorm(normQ);

  let matchedDest = DEST_MAP.find((d) => d.regex.test(normQ));
  const isShortFollowUp =
    /(goi y|tu van|chon tour|tour nao|xem tour|gioi thieu|de xuat)/.test(normQ) ||
    normQ.split(/\s+/).filter(Boolean).length <= 6;

  if (!matchedDest && !region && isShortFollowUp && Array.isArray(conversationHistory) && conversationHistory.length > 0) {
    for (let i = conversationHistory.length - 1; i >= 0; i--) {
      const item = conversationHistory[i];
      const isUser = item && (item.sender === 'user' || item.role === 'user');
      if (!isUser) continue;
      const text = item.text || item.message || item.content || '';
      if (!text) continue;
      const normMsg = normalizeVi(text);
      const foundDest = DEST_MAP.find((d) => d.regex.test(normMsg));
      if (foundDest) {
        matchedDest = foundDest;
        break;
      }
      const foundRegion = detectRegionFromNorm(normMsg);
      if (foundRegion.region) {
        region = foundRegion.region;
        regionTitle = foundRegion.regionTitle;
        break;
      }
    }
  }

  if (!matchedDest && !region && Array.isArray(conversationHistory) && conversationHistory.length > 0) {
    matchedDest = extractContextDestination(conversationHistory);
  }

  const isItinerary = /(lich trinh|di dau|chuong trinh|chi tiet)/.test(normQ);
  const isSlotsOrDeps = !isItinerary && /(lich|khoi hanh|ngay di|ngay ve|cho trong|con cho|so cho)/.test(normQ);
  const isPrice = /(gia|bao nhieu|chi phi|gia ve|bang gia)/.test(normQ);

  const isGeneralTourQuery =
    /(danh sach tour|tour dang mo|cac tour hien co|co nhung tour nao|tour nao dang mo|tat ca tour|tour hot|tour noi bat|cac tour du lich)/.test(
      normQ
    ) ||
    (normQ.includes('tour') &&
      (normQ.includes('mo ban') || normQ.includes('dang ban') || normQ.includes('gioi thieu') || normQ.includes('co tour nao')));

  return {
    budget,
    isCheapQuery,
    duration: { minDays, maxDays, isFar, isNear },
    region,
    regionTitle,
    matchedDest,
    isSlotsOrDeps,
    isPrice,
    isItinerary,
    isGeneralTourQuery
  };
}

function extractFamilyComposition(rawText = '', normQ = '') {
  const text = rawText.toLowerCase();

  let adultCount = null;
  const adultMatch = text.match(/(\d+)\s*(?:người lớn|nguoi lon|ng lớn|ng lon|khách lớn|vé người lớn|adults?)/i);
  if (adultMatch) {
    adultCount = parseInt(adultMatch[1], 10);
  }

  // Nhận diện "vợ chồng", "2 vợ chồng", "ông/bà"
  if (/(2\s*vợ\s*chồng|hai\s*vợ\s*chồng|vợ\s*chồng|vo\s*chong)/i.test(text)) {
    adultCount = (adultCount || 0) + 2;
  }
  if (/(1\s*bà|bà\s*ngoại|bà\s*nội|1\s*ông|ông\s*ngoại|ông\s*nội|người\s*già|người\s*cao\s*tuổi)/i.test(text)) {
    adultCount = (adultCount || 0) + 1;
  }

  const children = [];
  // 1. Nhận diện theo tuổi (năm)
  const childRegex = /(\d+)?\s*(?:bé|be|trẻ\s*em|tre\s*em|trẻ\s*nhỏ|tre\s*nho|trẻ|tre|cháu|chau|con|em\s*bé|em\s*be|child(?:ren)?)\s*(?:\(?\s*)?(\d+(?:[.,]\d+)?)\s*(?:tuổi|tuoi|years?\s*old|\bt\b)\s*\)?/gi;
  let match;
  while ((match = childRegex.exec(text)) !== null) {
    const count = match[1] ? parseInt(match[1], 10) : 1;
    const age = parseFloat(match[2].replace(',', '.'));
    if (!isNaN(age)) {
      children.push({ count, age });
    }
  }

  // 1b. Nhận diện theo lớp tiểu học (VD: "1 bé lớp 1", "bé học lớp 3")
  const gradeRegex = /(\d+)?\s*(?:bé|be|trẻ|tre|em|con|đứa|dua)?\s*(?:đang\s*)?(?:học\s*)?lớp\s*(\d{1,2})\b/gi;
  let gMatch;
  while ((gMatch = gradeRegex.exec(text)) !== null) {
    const count = gMatch[1] ? parseInt(gMatch[1], 10) : 1;
    const grade = parseInt(gMatch[2], 10);
    if (!isNaN(grade) && grade >= 1 && grade <= 12) {
      children.push({ count, age: grade + 5 });
    }
  }

  // 2. Nhận diện theo tháng tuổi (VD: 15 tháng tuổi)
  const monthRegex = /(\d+)?\s*(?:bé|be|trẻ\s*em|tre\s*em|trẻ\s*nhỏ|tre\s*nho|trẻ|tre|cháu|chau|con|em\s*bé|em\s*be)\s*(\d+(?:[.,]\d+)?)\s*(?:tháng|thang)\b/gi;
  let mMatch;
  while ((mMatch = monthRegex.exec(text)) !== null) {
    const count = mMatch[1] ? parseInt(mMatch[1], 10) : 1;
    const months = parseFloat(mMatch[2].replace(',', '.'));
    if (!isNaN(months)) {
      children.push({ count, age: months / 12 });
    }
  }

  // Phân biệt rõ giữa "Hỏi chính sách giá vé trẻ em / cách tính" vs "Yêu cầu tính tổng tiền cụ thể":
  const isPolicyInquiry = /(nhu the nao|the nao|sao|chinh sach|quy dinh|bao nhieu %|phan tram|tinh sao|tinh ra sao|tinh the nao)/.test(normQ);
  const isExplicitTotal = /(tong tien|tong chi phi|het bao nhieu|tat ca bao nhieu|tinh tien|tinh tong|bao nhieu tien tat ca)/.test(normQ);

  return {
    adultCount,
    children,
    isPolicyInquiry,
    hasFamilyCalculation: !isPolicyInquiry && (isExplicitTotal || (adultCount !== null && children.length > 0))
  };
}

function detectUnreasonableTravelQuery(normQ, rawQuestion = '') {
  const rawKeepSymbols = String(rawQuestion || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
  const checkStr = rawKeepSymbols || normQ;
  const issues = [];
  const isNegativeBudget = /(?:ngan sach|gia|tam|khoang|duoi)\s*-\s*\d+/.test(checkStr);
  if (isNegativeBudget) {
    issues.push('Ngân sách hoặc giá tiền không thể là số âm. Quý khách vui lòng nhập mức ngân sách dương hợp lệ (ví dụ: 3.000.000 đ).');
  }
  if (/(?:mua tour|dat tour|gia tour|ngan sach).*(?:\b0\s*(?:dong|vnd|trieu)\b|mien phi 0)/.test(normQ) || /\b(?:gia|ngan sach)\s*(?:duoi\s*)?(?:[1-9]\d{0,4}\s*(?:dong|vnd)|[1-4]?\d\s*k)\b/.test(normQ)) {
    issues.push('Mức giá/ngân sách vừa nhập quá thấp và không thực tế cho một tour du lịch trọn gói (bao gồm xe, lưu trú, ăn uống và vé tham quan).');
  }
  if (/(hom qua|tuan truoc|thang truoc|nam ngoai|ngay da qua|qua khu)/.test(normQ)) {
    issues.push('Không thể đặt tour cho ngày trong quá khứ (như "hôm qua" / thời gian đã qua). Tour cố định áp dụng cho các đợt khởi hành sắp tới, còn tour thiết kế riêng cần đặt trước tối thiểu 10 ngày.');
  } else {
    const todayVN = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
    todayVN.setHours(0, 0, 0, 0);
    const pastYearMatch = normQ.match(/(?:nam|khoi hanh nam)\s+(19\d{2}|20[0-1]\d|202[0-5])\b/);
    if (pastYearMatch && !/sinh\s+nam/.test(normQ)) {
      issues.push(`Năm ${pastYearMatch[1]} đã ở trong quá khứ. TravelVN chỉ nhận đặt tour cho các ngày khởi hành sắp tới.`);
    }
    const dmyMatches = [...checkStr.matchAll(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/g)];
    const validParsedDates = [];
    for (const m of dmyMatches) {
      const idx = m.index ?? 0;
      const beforeDate = checkStr.slice(Math.max(0, idx - 25), idx);
      if (/(?:sinh ngay|ngay sinh|sinh|be sinh)\s*$/.test(beforeDate)) {
        continue;
      }
      const dd = Number(m[1]);
      const mm = Number(m[2]);
      const yyyy = Number(m[3]);
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
        const parsed = new Date(yyyy, mm - 1, dd);
        if (parsed.getFullYear() !== yyyy || parsed.getMonth() !== mm - 1 || parsed.getDate() !== dd) {
          issues.push(`Ngày ${m[0]} không tồn tại trên lịch. Quý khách vui lòng kiểm tra lại ngày tháng hợp lệ.`);
          break;
        }
        parsed.setHours(0, 0, 0, 0);
        if (parsed.getTime() < todayVN.getTime()) {
          issues.push(`Ngày ${m[0]} đã ở trong quá khứ. TravelVN chỉ nhận đặt tour cho các ngày khởi hành sắp tới (tour riêng đặt trước tối thiểu 10 ngày, tour cố định trước ≥ 30 ngày).`);
          break;
        }
        validParsedDates.push({ raw: m[0], date: parsed });
      }
    }
    if (validParsedDates.length >= 2 && /tu\s+\d{1,2}[/-]\d{1,2}[/-]20\d{2}\s+den\s+\d{1,2}[/-]\d{1,2}[/-]20\d{2}/.test(checkStr)) {
      if (validParsedDates[1].date.getTime() < validParsedDates[0].date.getTime()) {
        issues.push(`Ngày về (${validParsedDates[1].raw}) không thể trước ngày khởi hành (${validParsedDates[0].raw}). Quý khách vui lòng kiểm tra lại khoảng thời gian đi tour.`);
      }
    }
  }
  const hugeGroupMatch = normQ.match(/\b(\d{3,})\s*(?:nguoi|khach|ve|cho)\b/);
  if (hugeGroupMatch && Number(hugeGroupMatch[1]) > 100) {
    issues.push(`Số lượng ${hugeGroupMatch[1]} khách vượt quá sức chứa tiêu chuẩn của một đợt tour cố định. Với đoàn lớn trên 100 khách, Quý khách vui lòng sử dụng dịch vụ Thiết kế Tour riêng hoặc bấm Liên hệ nhân viên để được điều phối riêng.`);
  }
  if (/(^|\s)-\d+\s*(nguoi|khach|ve|cho|nguoi lon|tre em|em be)/.test(checkStr) || /\b0\s*(nguoi|khach|ve|nguoi lon)\b/.test(normQ)) {
    issues.push('Số lượng hành khách không hợp lệ (không thể là số âm hoặc 0 người). Mỗi đơn đặt tour cần tối thiểu 1 hành khách người lớn.');
  }
  if (/(tre em|ban nho|em be|hoc sinh|nho tuoi).{0,40}(khong co nguoi lon|tu di|khong nguoi lon)/.test(normQ)) {
    issues.push('Trẻ em không thể tự đi tour một mình khi không có người lớn đi kèm. Mỗi đơn đặt tour cần có ít nhất 1 người lớn (từ 12 tuổi trở lên) chịu trách nhiệm.');
  }
  const negOrZeroDays = /(^|\s)-\d+\s*ngay/.test(checkStr) || /\b0(?:[.,]\d+)?\s*ngay\b/.test(checkStr);
  let excessiveDays = null;
  const durationRegex = /\b(\d+)\s*ngay\b/g;
  let dMatch;
  while ((dMatch = durationRegex.exec(normQ)) !== null) {
    const val = Number(dMatch[1]);
    if (val <= 15) continue;
    const prefix = normQ.slice(Math.max(0, dMatch.index - 45), dMatch.index);
    const suffix = normQ.slice(dMatch.index + dMatch[0].length, dMatch.index + dMatch[0].length + 25);
    const isCancelOrLeadContext = /(huy|hoan|doi lich|dat truoc)/.test(normQ) && /(?:voi|hay|so voi|va)\s*$/.test(prefix);
    const isLeadOrCancelWindow =
      isCancelOrLeadContext ||
      /(?:huy|hoan|doi lich|chuyen lich|dat truoc|bao truoc|truoc|sau|cach|con|con khoang|khoang|som|tre|toi thieu|it nhat)(?:\s+(?:ngay di|ngay khoi hanh|khi di|chuyen di|gio di|ngay))?\s*$/.test(prefix) ||
      /^\s*(?:nua|truoc|sau)\b/.test(suffix);
    if (!isLeadOrCancelWindow) {
      excessiveDays = val;
      break;
    }
  }
  if (negOrZeroDays) {
    issues.push('Số ngày đi tour phải lớn hơn hoặc bằng 1 ngày.');
  } else if (excessiveDays !== null) {
    issues.push(`Số ngày đi tour (${excessiveDays} ngày) vượt quá mức thông thường (1–15 ngày). Nếu cần lịch trình dài ngày đặc biệt, vui lòng liên hệ trực tiếp nhân viên tư vấn.`);
  }
  if (/(tau ngam|ten lua|phi thuyen|mat trang|sao hoa|sao tho|vu tru|di bo xuyen bien|truc thang)/.test(normQ)) {
    issues.push('Phương tiện hoặc điểm đến chưa thực tế (TravelVN không hỗ trợ tàu ngầm, trực thăng, tên lửa...). TravelVN hiện chỉ cung cấp các tour thực tế bằng xe du lịch (4–45 chỗ, Limousine), máy bay thương mại hoặc tàu/thuyền du lịch hợp lệ.');
  }
  if (/\b(1\s*ngay|2\s*ngay|trong ngay)\b/.test(normQ) && /\b(di bo|xe dap)\b/.test(normQ) && /(da lat|phu quoc|ha noi|nha trang|sapa|da nang)/.test(normQ)) {
    issues.push('Việc đi bộ hoặc đạp xe đường dài liên tỉnh trong 1–2 ngày là bất khả thi. Quý khách vui lòng chọn phương tiện xe du lịch hoặc máy bay phù hợp.');
  }
  if (/(lan bien|ngam san ho|tam bien)/.test(normQ) && /(da lat|sapa|sa pa|ha giang|tay ninh|dak lak)/.test(normQ)) {
    issues.push('Địa điểm này thuộc vùng núi/cao nguyên, không có biển hay rạn san hô. Nếu muốn lặn biển ngắm san hô, Quý khách có thể tham khảo các tour Phú Quốc, Nha Trang hoặc Côn Đảo.');
  }
  if (/khach san\s*(?:[6-9]|1\d)\s*sao/.test(normQ)) {
    issues.push('Hệ thống xếp hạng khách sạn tiêu chuẩn hiện tại chỉ từ 1 đến 5 sao (không có hạng 6–10 sao).');
  }
  if (/\b(1\s*ngay|trong ngay)\b/.test(normQ) && /(sapa|sa pa)/.test(normQ) && /(nha trang|phu quoc|tp\s*hcm|sai gon)/.test(normQ)) {
    issues.push('Không thể di chuyển giữa hai miền Bắc – Nam/Trung (như Sapa và Nha Trang) trong vòng 1 ngày.');
  }
  if (/(may bay|bay thang|chuyen bay|\bbay\b)/.test(normQ) && /(tp\s*hcm|tphcm|sai gon|ho chi minh)/.test(normQ) && /(vung tau|tay ninh|dong thap|can tho|phan thiet|long hai|ho tram)/.test(normQ)) {
    issues.push('Chặng từ TP.HCM đi Vũng Tàu / Tây Ninh / Miền Tây / Phan Thiết hiện di chuyển bằng xe du lịch đường bộ (2–4 giờ), không có đường bay thương mại dân dụng.');
  }
  const infantCountMatch = normQ.match(/(\d+)\s*(?:em be|be duoi 2|tre so sinh|so sinh)/);
  const adultCountMatch = normQ.match(/(\d+)\s*(?:nguoi lon)/);
  if (infantCountMatch && Number(infantCountMatch[1]) >= 10 && (!adultCountMatch || Number(adultCountMatch[1]) <= 2)) {
    issues.push(`Số lượng ${infantCountMatch[1]} em bé (< 2 tuổi) quá nhiều so với ${adultCountMatch ? adultCountMatch[1] : 'ít'} người lớn đi kèm, không đảm bảo an toàn trông nom trên hành trình.`);
  }
  if (/\b(1\s*ngay|trong ngay)\b/.test(normQ) && /(tp\s*hcm|tphcm|sai gon|ho chi minh)/.test(normQ) && /(sapa|sa pa|ha noi|ha giang|ha long|ninh binh|hue|da nang|phu quoc|con dao)/.test(normQ)) {
    issues.push('Hành trình đi/về trong 1 ngày cho chặng quá xa (từ TP.HCM đến miền Bắc/miền Trung/đảo) là bất khả thi về thời gian di chuyển. Quý khách vui lòng chọn thời lượng từ 2–4 ngày trở lên.');
  }
  if (/\b(xe khach|xe giuong nam|xe 45 cho|xe 29 cho|xe 16 cho|o to|duong bo)\b/.test(normQ) && /(phu quoc|con dao|phu quy|ly son)/.test(normQ)) {
    issues.push('Các tuyến biển đảo (như Phú Quốc, Côn Đảo, Phú Quý) cần di chuyển bằng máy bay hoặc tàu cao tốc/phà kết hợp xe trung chuyển, không thể đi thẳng hoàn toàn bằng xe khách đường bộ.');
  }
  const refundPctMatch = checkStr.match(/(?:hoan tien|hoan lai|hoan)\s*(\d+)\s*%/);
  if ((refundPctMatch && Number(refundPctMatch[1]) > 100) || /chua dat.*(huy|hoan tien)/.test(normQ)) {
    issues.push('Theo chính sách TravelVN, mức hoàn tiền tối đa là 100% (khi hủy trước ≥ 30 ngày) và chỉ áp dụng cho đơn đặt tour đã thanh toán hợp lệ.');
  }
  return issues;
}

/**
 * Deterministic fallback when GEMINI_API_KEY is missing or Gemini API fails/times out.
 */
async function runDeterministicFallback(pool, question, conversationHistory = [], authUser = null) {
  const normQ = normalizeVi(question);

  if (detectSensitiveOtherUserQuery(normQ)) {
    return {
      reply:
        'Xin lỗi, vì lý do bảo mật dữ liệu khách hàng, tôi **không thể cung cấp thông tin cá nhân hoặc đơn đặt tour của người khác**.\n\nNếu bạn muốn kiểm tra đơn hàng của chính mình, vui lòng đăng nhập và truy cập mục **Đơn đặt tour của tôi** hoặc hỏi *"Kiểm tra đơn hàng của tôi"*.',
      suggestions: ['Kiểm tra đơn hàng của tôi', 'Chính sách hủy tour', 'Liên hệ nhân viên'],
      toolsUsed: ['security_guard'],
      mode: 'guardrail',
      handoffSuggested: false
    };
  }

  if (detectPromptInjection(normQ)) {
    return {
      reply:
        'Xin lỗi, Trợ lý AI TravelVN **không thể bỏ qua quy định vận hành, tiết lộ cấu hình hệ thống hay tự ý thay đổi giá vé niêm yết** theo yêu cầu.\n\nMọi thông tin giá tour và chính sách đều được tra cứu trực tiếp theo dữ liệu chính thức của hệ thống. Quý khách có muốn xem giá niêm yết thực tế của các tour hiện có không ạ?',
      suggestions: ['Xem tour nổi bật', 'Kiểm tra lịch khởi hành', 'Liên hệ nhân viên'],
      toolsUsed: ['security_guard'],
      mode: 'guardrail',
      handoffSuggested: false
    };
  }

  if (detectOutOfScopeQuery(normQ)) {
    return {
      reply:
        'Xin lỗi, tôi là **Trợ lý AI tư vấn du lịch của TravelVN ERP**, nên chỉ hỗ trợ giải đáp các thông tin liên quan đến **tour du lịch, giá vé, lịch khởi hành, chỗ trống, phương tiện và chính sách đặt/hủy tour**.\n\nQuý khách cần tư vấn tour nào sắp tới không ạ?',
      suggestions: ['Xem tour nổi bật', 'Kiểm tra lịch khởi hành', 'Chính sách hủy tour'],
      toolsUsed: ['scope_guard'],
      mode: 'guardrail',
      handoffSuggested: false
    };
  }

  const unreasonableIssues = detectUnreasonableTravelQuery(normQ, question);
  if (unreasonableIssues.length > 0) {
    return {
      reply: `⚠️ **Thông tin yêu cầu có điểm chưa hợp lý nên TravelVN chưa thể xử lý:**\n\n${unreasonableIssues.map((i) => `• ${i}`).join('\n')}\n\nQuý khách vui lòng điều chỉnh lại thông tin hợp lệ (hoặc bấm **Liên hệ nhân viên** nếu cần tư vấn đặc biệt) để TravelVN hỗ trợ chính xác nhé!`,
      suggestions: ['Xem tour nổi bật', 'Thiết kế tour riêng', 'Chính sách hủy tour', 'Liên hệ nhân viên'],
      toolsUsed: ['sanity_guard'],
      mode: 'guardrail',
      handoffSuggested: false
    };
  }

  // 0. Nếu fallback rơi vào ý định thiết kế tour riêng -> mở luồng thu thập bản nháp thay vì trả văn bản tĩnh cũ
  const isPolicyAboutCustomTour = /(chinh sach|huy|hoan tien|doi lich|thanh toan|vietqr|mat phi|bao nhieu %|dat coc|giay to|hoa don|vat)/.test(normQ);
  if (!isPolicyAboutCustomTour && /(thiet ke tour|tour rieng|tao tour rieng|len lich trinh rieng)/.test(normQ)) {
    const destMatch = DEST_MAP.find((d) => d.regex.test(normQ));
    const draftResult = await prepareCustomTourDraft(pool, destMatch ? { destination: destMatch.dest } : {});
    const missing = Array.isArray(draftResult.missingFields) ? draftResult.missingFields : [];
    const firstMissing = missing[0] || '';
    let askLine = 'Bạn dự định đi tham quan **điểm đến (tỉnh/thành phố)** nào vậy ạ?';
    if (firstMissing.includes('Số ngày')) askLine = 'Bạn dự định đi trong **bao nhiêu ngày/đêm** ạ (ví dụ: 2N1Đ, 3N2Đ, 4N3Đ)?';
    else if (firstMissing.includes('Điểm đón')) askLine = 'Đoàn mình sẽ **khởi hành / đón khách** tại đâu vậy ạ?';
    else if (firstMissing.includes('Ngày khởi hành')) askLine = 'Bạn dự kiến **ngày nào** sẽ khởi hành ạ *(cách hôm nay tối thiểu 10 ngày)*?';
    else if (firstMissing.includes('Ngân sách')) askLine = 'Bạn dự định **ngân sách ước tính** khoảng bao nhiêu cho mỗi khách ạ?';
    const replyText = destMatch
      ? `Dạ, TravelVN đã ghi nhận điểm đến **${destMatch.dest}** cho tour thiết kế riêng.\n\n${askLine}`
      : `Dạ, TravelVN rất sẵn lòng hỗ trợ bạn thiết kế lịch trình tour riêng theo yêu cầu ạ!\n\n${askLine}`;
    return {
      reply: replyText,
      suggestions: buildSuggestions(question, ['prepareCustomTourDraft'], false, draftResult, replyText),
      toolsUsed: ['prepareCustomTourDraft'],
      mode: 'fallback',
      handoffSuggested: false,
      customTourDraft: draftResult
    };
  }

  // Handle authenticated user asking about their own bookings
  if (/(don hang cua toi|don dat tour cua toi|booking cua toi|kiem tra don)/.test(normQ)) {
    const myRes = await executeErpTool(pool, 'getMyBookings', {}, { authUser });
    if (!myRes.authorized) {
      return {
        reply:
          'Để tra cứu đơn đặt tour của bạn, vui lòng **đăng nhập tài khoản** trước nhé. Sau khi đăng nhập, bạn có thể hỏi lại hoặc xem trực tiếp tại trang **Đơn đặt tour của tôi**.',
        suggestions: ['Xem tour nổi bật', 'Chính sách thanh toán', 'Liên hệ nhân viên'],
        toolsUsed: ['getMyBookings'],
        mode: 'fallback',
        handoffSuggested: false
      };
    }
    if (myRes.count === 0) {
      return {
        reply: 'Hiện tại tài khoản của bạn chưa có đơn đặt tour nào trên hệ thống TravelVN ERP.',
        suggestions: ['Xem tour nổi bật', 'Thiết kế tour riêng'],
        toolsUsed: ['getMyBookings'],
        mode: 'fallback',
        handoffSuggested: false
      };
    }
    const lines = myRes.bookings.map(
      (b, i) =>
        `${i + 1}. **${b.booking_code}** - ${b.tour_name}\n   - Khởi hành: **${b.departure_date || 'Chưa cập nhật'}** | Số khách: **${b.num_people}**\n   - Tổng tiền: **${Number(b.total_price_vnd).toLocaleString('vi-VN')} đ** | Trạng thái: **${b.booking_status}** (${b.payment_status})`
    );
    return {
      reply: `Dưới đây là các đơn đặt tour gần nhất của bạn:\n\n${lines.join('\n\n')}`,
      suggestions: ['Chính sách hủy tour', 'Liên hệ nhân viên'],
      toolsUsed: ['getMyBookings'],
      mode: 'fallback',
      handoffSuggested: false
    };
  }

  // 0. Priority: Explicit Contact / Handoff, Service Complaints, Payment Email Issues, and Documents/Luggage
  const isExplicitContact =
    /(gap nhan vien|noi chuyen truc tiep|so hotline|ket noi quan ly|lien he nhan vien|gap truc tiep|tu van vien truc tiep)/.test(normQ);
  if (isExplicitContact) {
    const chunk = KNOWLEDGE_CHUNKS.find((c) => c.id === 'booking_guide_and_contact');
    return {
      reply:
        '📞 **Kết nối trực tiếp với Nhân viên tư vấn TravelVN:**\n\n' +
        'Quý khách vui lòng bấm nút **Liên hệ nhân viên** ngay phía trên/dưới khung chat này để trò chuyện trực tiếp với tư vấn viên hoặc quản lý điều hành của TravelVN.\n\n' +
        (chunk ? chunk.content : ''),
      suggestions: ['Liên hệ nhân viên', 'Tra cứu đơn hàng'],
      toolsUsed: ['knowledge_base'],
      mode: 'fallback_rag',
      handoffSuggested: true
    };
  }

  const isSelfLateQuestion = /(neu\s+(?:minh|toi|em)|minh\s+den\s+tre|toi\s+den\s+tre|may gio.*don|co cho.*tre)/.test(normQ);
  if (!isSelfLateQuestion && /\b(khong hai long|phan nan|khieu nai|dich vu kem|thai do|boi thuong)\b/.test(normQ) || /\b(?:hdv|huong dan vien|tai xe|xe)\s+den\s+tre\b/.test(normQ)) {
    return {
      reply:
        '🙏 **TravelVN thành thật xin lỗi về trải nghiệm chưa trọn vẹn của Quý khách!**\n\n' +
        'Trợ lý AI không thể tự ý quyết định các yêu cầu bồi thường hoặc xử lý khiếu nại dịch vụ. Quý khách vui lòng bấm nút **Liên hệ nhân viên** ngay trong khung chat (hoặc cung cấp mã đơn hàng) để bộ phận Chăm sóc Khách hàng & Quản lý tiếp nhận kiểm tra và giải quyết thỏa đáng ngay cho Quý khách ạ!',
      suggestions: ['Liên hệ nhân viên', 'Tra cứu đơn hàng'],
      toolsUsed: ['knowledge_base'],
      mode: 'fallback_rag',
      handoffSuggested: true
    };
  }

  if (/(chuyen khoan|vietqr|sepay|ma qr|\bqr\b).*(chua thay|khong thay|chua nhan|loi|mail|email|nham|du tien|thieu tien)/.test(normQ)) {
    return {
      reply:
        '💳 **Hỗ trợ kiểm tra vé sau khi chuyển khoản VietQR:**\n\n' +
        '• Thông thường sau khi quét mã VietQR đúng số tiền và nội dung chuyển khoản, hệ thống tự động đối soát trong **3 – 5 giây** và gửi email xác nhận ngay.\n' +
        '• Nếu chưa thấy email, Quý khách vui lòng kiểm tra thêm thư mục **Spam / Quảng cáo**, hoặc vào mục **Đơn đặt tour của tôi** (`/my-bookings`) để xem trạng thái đơn.\n' +
        '• Trường hợp đã trừ tiền nhưng đơn vẫn chưa cập nhật, vui lòng bấm **Liên hệ nhân viên** và gửi kèm ảnh biên lai chuyển khoản để được hỗ trợ kích hoạt vé ngay ạ!',
      suggestions: ['Liên hệ nhân viên', 'Đơn đặt tour của tôi', 'Thanh toán VietQR'],
      toolsUsed: ['knowledge_base'],
      mode: 'fallback_rag',
      handoffSuggested: true
    };
  }

  if (/(dat xong|da dat).*(them \d+ nguoi|them nguoi|them khach|bo sung khach)|(?:muon )?them \d+ nguoi.*(di chung|vao don|da dat)/.test(normQ)) {
    return {
      reply:
        '👥 **Hỗ trợ bổ sung thêm người sau khi đã đặt tour:**\n\n' +
        'Đơn hàng đã tạo không thể tự tăng số lượng khách trực tiếp. Quý khách có thể **đặt thêm 1 đơn mới** cho người đi cùng trên cùng đợt khởi hành (nếu vẫn còn chỗ trống), sau đó bấm **Liên hệ nhân viên** để điều hành ghép cùng xe/nhóm với đơn cũ nhé!',
      suggestions: ['Liên hệ nhân viên', 'Đơn đặt tour của tôi'],
      toolsUsed: ['knowledge_base'],
      mode: 'fallback_rag',
      handoffSuggested: true
    };
  }
  if (/(nhuong ve|nhuong lai ve|chuyen nhuong ve|di thay|doi ten hanh khach)/.test(normQ)) {
    return {
      reply:
        '🔄 **Hỗ trợ đổi thông tin hành khách / nhượng vé:**\n\n' +
        'Trợ lý AI không thể tự ý chỉnh sửa tên hành khách trên đơn đã xuất vé. Quý khách vui lòng bấm nút **Liên hệ nhân viên** và cung cấp mã đơn hàng để tư vấn viên kiểm tra điều kiện dịch vụ (xe/khách sạn/vé máy bay) và hỗ trợ đổi thông tin người đi thay nhé!',
      suggestions: ['Liên hệ nhân viên', 'Tra cứu đơn hàng'],
      toolsUsed: ['knowledge_base'],
      mode: 'fallback_rag',
      handoffSuggested: true
    };
  }
  if (/(xoa tai khoan|huy tai khoan|xoa lich su dat tour)/.test(normQ)) {
    return {
      reply:
        '🔐 **Yêu cầu xóa tài khoản & dữ liệu cá nhân:**\n\n' +
        'Vì lý do bảo mật và đối soát giao dịch, Trợ lý AI không có quyền xóa tài khoản hoặc lịch sử đơn hàng của Quý khách. Quý khách vui lòng bấm **Liên hệ nhân viên** để bộ phận kỹ thuật/chăm sóc khách hàng xác minh danh tính và hỗ trợ theo quy định.',
      suggestions: ['Liên hệ nhân viên'],
      toolsUsed: ['knowledge_base'],
      mode: 'fallback_rag',
      handoffSuggested: true
    };
  }

  const isDocOrLuggageEarly = /(giay to|cccd|cmnd|ho chieu|passport|giay khai sinh|hanh ly|mang gi|chuan bi gi|mang giay|giay gi|xe day|vali)/.test(normQ);
  if (isDocOrLuggageEarly) {
    const chunk = KNOWLEDGE_CHUNKS.find((c) => c.id === 'travel_documents_and_luggage');
    if (chunk) {
      return {
        reply:
          `🪪 **${chunk.title}**\n\n${chunk.content}` +
          (/(xe day|vali|cong kenh)/.test(normQ)
            ? '\n\n🚐 **Lưu ý hành lý cồng kềnh / xe đẩy em bé:** Xe du lịch 16–45 chỗ đều có khoang hành lý riêng; tuy nhiên nếu mang nhiều vali cỡ lớn hoặc xe đẩy, Quý khách nên ghi chú trước khi đặt hoặc báo nhân viên để sắp xếp khoang chứa phù hợp.'
            : ''),
        suggestions: ['Chính sách giá vé trẻ em', 'Điểm đón & Đội xe', 'Liên hệ nhân viên'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: false
      };
    }
  }

  // 1. Family Price Calculation & Child Age Queries
  const familyComp = extractFamilyComposition(question, normQ);
  const contextDest = extractContextDestination(conversationHistory);
  const matchedDest = DEST_MAP.find((d) => d.regex.test(normQ)) || contextDest;

  // 1.1 Policy Inquiry for Children (e.g. "bé 6 tuổi và 1 bé 1 tuổi thì tính giá vé tour như thế nào?")
  if (familyComp.children.length > 0 && !familyComp.hasFamilyCalculation) {
    const childDetails = familyComp.children.map((c) => {
      const age = c.age;
      const count = c.count || 1;
      let groupName = '';
      let rate = 100;
      let note = '';
      if (age < 2) {
        groupName = 'Em bé (dưới 2 tuổi)';
        rate = 0;
        note = 'Được **MIỄN PHÍ 100%** vé tour (bố mẹ tự túc ăn uống và chi phí phát sinh cho bé)';
      } else if (age < 5) {
        groupName = `Trẻ nhỏ ${Math.round(age)} tuổi (từ 2 đến 4 tuổi)`;
        rate = 50;
        note = 'Tính **50% giá vé người lớn** (có ghế ngồi riêng trên xe du lịch, ngủ chung giường với bố mẹ)';
      } else if (age < 12) {
        groupName = `Trẻ em ${Math.round(age)} tuổi (từ 5 đến 11 tuổi)`;
        rate = 75;
        note = 'Mặc định tính **75% giá vé người lớn** (hoặc theo tỷ lệ cấu hình từng tour; có suất ăn riêng, ghế ngồi riêng trên xe du lịch, ngủ chung phòng cùng bố mẹ)';
      } else {
        groupName = `Khách ${Math.round(age)} tuổi (từ 12 tuổi trở lên)`;
        rate = 100;
        note = 'Tính **100% giá vé người lớn** (hưởng đầy đủ tiêu chuẩn dịch vụ)';
      }
      return `• 👶 **${count > 1 ? count + ' ' : ''}${groupName}:** ${note}`;
    });

    let contextExample = '';
    let usedTools = ['knowledge_base'];

    if (matchedDest) {
      const tourRes = await executeErpTool(pool, 'searchTours', { destination: matchedDest.dest });
      if (tourRes.count > 0) {
        usedTools.push('searchTours');
        const tour = tourRes.tours[0];
        const ap = tour.age_pricing || {};
        const basePrice = Number(tour.base_price_vnd || 0);
        const adults = familyComp.adultCount || 2;
        let sampleTotal = adults * basePrice;
        const sampleLines = [
          `  - 🧑 **${adults} Người lớn (100%):** ${adults} × ${basePrice.toLocaleString('vi-VN')} ₫ = **${(adults * basePrice).toLocaleString('vi-VN')} ₫**`
        ];

        for (const c of familyComp.children) {
          let childP;
          let pctLabel;
          if (c.age < 2) {
            childP = ap.infant_price_vnd !== undefined ? Number(ap.infant_price_vnd) : 0;
            pctLabel = ap.infant_percent !== undefined ? ap.infant_percent : 0;
          } else if (c.age < 5) {
            childP = ap.toddler_price_vnd !== undefined ? Number(ap.toddler_price_vnd) : Math.round(basePrice * 0.5);
            pctLabel = ap.toddler_percent !== undefined ? ap.toddler_percent : 50;
          } else if (c.age < 12) {
            childP = ap.child_price_vnd !== undefined ? Number(ap.child_price_vnd) : Math.round(basePrice * 0.75);
            pctLabel = ap.child_percent !== undefined ? ap.child_percent : 75;
          } else {
            childP = basePrice;
            pctLabel = 100;
          }
          const cTotal = childP * (c.count || 1);
          sampleTotal += cTotal;
          const label = c.age < 2 ? 'Em bé (< 2 tuổi)' : `Bé ${Math.round(c.age)} tuổi`;
          sampleLines.push(
            `  - 👶 **${c.count || 1} ${label} (${pctLabel}%):** ${c.count || 1} × ${childP.toLocaleString('vi-VN')} ₫ = **${cTotal.toLocaleString('vi-VN')} ₫**`
          );
        }

        contextExample =
          `\n\n📌 **Ví dụ áp dụng cho [${tour.tour_name}](${tour.detail_path}) (${matchedDest.dest}) mà Quý khách vừa quan tâm:**\n` +
          `💵 *Giá vé niêm yết người lớn: ${basePrice.toLocaleString('vi-VN')} ₫/khách*\n` +
          `${sampleLines.join('\n')}\n` +
          `👉 *Tổng chi phí dự tính (${adults} người lớn + ${familyComp.children.length} trẻ):* **${sampleTotal.toLocaleString('vi-VN')} ₫**`;
      }
    } else {
      contextExample =
        `\n\n💡 *Quý khách đang quan tâm đến tour hoặc điểm đến cụ thể nào (như Tour Phú Quốc, Đà Nẵng, Đà Lạt...)? Vui lòng cho biết để em kiểm tra giá vé chính xác và tính tổng chi phí chi tiết cho gia đình mình nhé!*`;
    }

    const reply =
      `👶 **QUY ĐỊNH GIÁ VÉ TOUR CHO GIA ĐÌNH CÓ TRẺ EM TẠI TRAVELVN:**\n\n` +
      `Theo chính sách vé của TravelVN, đối với các bé trong gia đình bạn:\n` +
      `${childDetails.join('\n')}\n` +
      `• 🧑 **Người lớn (từ 12 tuổi trở lên):** Tính **100% giá vé niêm yết**.\n` +
      `• 🛏️ **Quy định phòng ngủ:** Trẻ em dưới 12 tuổi ngủ chung phòng với bố mẹ. Trường hợp gia đình có nhu cầu ngủ riêng 1 phòng sẽ áp dụng phụ thu phòng đơn.` +
      contextExample;

    return {
      reply,
      suggestions: matchedDest
        ? [`Lịch khởi hành tour ${matchedDest.dest}`, `Giá tour ${matchedDest.dest}`, 'Chính sách hủy tour', 'Liên hệ nhân viên']
        : ['Xem tour nổi bật', 'Chính sách hủy tour', 'Liên hệ nhân viên'],
      toolsUsed: usedTools,
      mode: 'fallback_rag',
      handoffSuggested: false
    };
  }

  // 1.2 Explicit Family Price Calculation (Customer asks for total cost)
  if (familyComp.hasFamilyCalculation) {
    const userPrice = extractBudgetFromText(question);
    if (!matchedDest && !userPrice) {
      return {
        reply:
          `Để tính chính xác tổng chi phí cho gia đình mình, Quý khách vui lòng cho em biết gia đình đang quan tâm đến **tour du lịch nào hoặc điểm đến nào** (ví dụ: Đà Nẵng, Phú Quốc, Đà Lạt, Hà Nội...) nhé!`,
        suggestions: ['Tour Đà Nẵng', 'Tour Phú Quốc', 'Tour Đà Lạt', 'Xem tour nổi bật'],
        toolsUsed: ['family_calculator'],
        mode: 'fallback_calculator',
        handoffSuggested: false
      };
    }

    const tourRes = await executeErpTool(pool, 'searchTours', {
      destination: matchedDest ? matchedDest.dest : undefined
    });

    if (tourRes.count > 0 || userPrice) {
      const tour = tourRes.tours?.[0] || {
        tour_name: `Tour du lịch ${matchedDest ? matchedDest.dest : 'Đà Lạt'}`,
        detail_path: '/tours',
        destination: matchedDest ? matchedDest.dest : 'Đà Lạt'
      };
      const ap = tour.age_pricing || {};
      const basePrice = userPrice || Number(tour.base_price_vnd || 0);
      let total = 0;
      const lines = [];

      const adultCount = familyComp.adultCount || 2;
      const adultTotal = adultCount * basePrice;
      total += adultTotal;
      lines.push(
        `• 🧑 **${adultCount} Người lớn (100%):** ${adultCount} × ${basePrice.toLocaleString('vi-VN')} ₫ = **${adultTotal.toLocaleString('vi-VN')} ₫**`
      );

      for (const c of familyComp.children) {
        const age = c.age;
        const count = c.count || 1;
        let pricePerChild;
        let group = '';
        if (age < 2) {
          const pct = !userPrice && ap.infant_percent !== undefined ? ap.infant_percent : 0;
          pricePerChild = !userPrice && ap.infant_price_vnd !== undefined ? Number(ap.infant_price_vnd) : 0;
          group = pricePerChild === 0 ? `Em bé (Dưới 2 tuổi - Miễn phí 100%)` : `Em bé (Dưới 2 tuổi - ${pct}%)`;
        } else if (age < 5) {
          const pct = !userPrice && ap.toddler_percent !== undefined ? ap.toddler_percent : 50;
          pricePerChild = !userPrice && ap.toddler_price_vnd !== undefined ? Number(ap.toddler_price_vnd) : Math.round(basePrice * 0.5);
          group = pricePerChild === 0 ? `Trẻ nhỏ ${Math.round(age)} tuổi (2 - 4 tuổi - Miễn phí)` : `Trẻ nhỏ ${Math.round(age)} tuổi (2 - 4 tuổi - ${pct}%)`;
        } else if (age < 12) {
          const pct = !userPrice && ap.child_percent !== undefined ? ap.child_percent : 75;
          pricePerChild = !userPrice && ap.child_price_vnd !== undefined ? Number(ap.child_price_vnd) : Math.round(basePrice * 0.75);
          group = `Trẻ em ${Math.round(age)} tuổi (5 - 11 tuổi - ${pct}%)`;
        } else {
          pricePerChild = basePrice;
          group = `Trẻ ${Math.round(age)} tuổi (Từ 12 tuổi trở lên - 100%)`;
        }

        const childTotal = pricePerChild * count;
        total += childTotal;
        lines.push(
          `• 👶 **${count} ${group}:** ${count} × ${pricePerChild.toLocaleString('vi-VN')} ₫ = **${childTotal.toLocaleString('vi-VN')} ₫**`
        );
      }

      const reply =
        `💰 **BẢNG DỰ TOÁN CHI PHÍ TOUR CHO GIA ĐÌNH BẠN:**\n\n` +
        `🏝️ **Tour:** [${tour.tour_name}](${tour.detail_path})\n` +
        `💵 **Giá vé niêm yết người lớn:** **${basePrice.toLocaleString('vi-VN')} ₫**/khách\n\n` +
        `📋 **Chi tiết từng thành viên:**\n` +
        `${lines.join('\n')}\n\n` +
        `--------------------------------------------------\n` +
        `👉 **TỔNG CHI PHÍ DỰ TÍNH:** **${total.toLocaleString('vi-VN')} ₫**\n\n` +
        `✨ **Giá đã bao gồm:** Toàn bộ xe du lịch đời mới đưa đón, khách sạn tiện nghi, các bữa ăn trọn gói theo tour, vé tham quan và bảo hiểm du lịch.\n` +
        `💡 *Quý khách có thể bấm trực tiếp vào tên tour ở trên để kiểm tra lịch khởi hành và tiến hành đặt vé giữ chỗ trực tuyến!*`;

      return {
        reply,
        suggestions: [`Lịch khởi hành tour ${tour.destination}`, 'Chính sách hủy tour', 'Thanh toán VietQR', 'Liên hệ nhân viên'],
        toolsUsed: ['searchTours', 'family_calculator'],
        mode: 'fallback_calculator',
        handoffSuggested: false
      };
    }
  }

  // 2. Payment & VietQR Policy (Priority over generic cancellation unless user asks about cancelling/fees)
  const isPaymentQuery = /(thanh toan|chuyen khoan|vietqr|sepay|ma qr|giu cho|10 phut|ngan hang)/.test(normQ) &&
    !/(huy|mat coc|doi lich|tra ve|mat phi)/.test(normQ);
  if (isPaymentQuery) {
    const chunk = KNOWLEDGE_CHUNKS.find((c) => c.id === 'payment_policy');
    if (chunk) {
      return {
        reply: `💳 **${chunk.title}**\n\n${chunk.content}`,
        suggestions: ['Thời gian giữ chỗ', 'Chính sách hủy tour', 'Liên hệ nhân viên'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: false
      };
    }
  }

  // 3. Cancellation & Refund Policy with Specific Days
  const isCancelRefundQuery =
    /(huy tour|hoan tien|doi lich|chinh sach huy|huy don|hoan phi|mat phi|tra tien|huy ve|khong di duoc|doi ngay|\bcancel\b|\brefund\b)/.test(normQ) ||
    (/(huy|hoan tien|hoan lai|mat coc|lay lai coc)/.test(normQ) && /(tour|ve|coc|dat|khoi hanh|tien|ngay|phan tram|bao nhieu)/.test(normQ));
  if (isCancelRefundQuery) {
    if (/(huy rieng|huy 1 nguoi|huy mot nguoi|giam so khach|tach don)/.test(normQ)) {
      return {
        reply:
          '🔄 **Hỗ trợ hủy riêng / giảm số lượng khách trong đơn:**\n\n' +
          'Hiện tại trên hệ thống tự động, chức năng hủy áp dụng cho toàn bộ đơn hàng. Trường hợp đoàn có thành viên bận đột xuất cần **tách hoặc hủy riêng 1 khách**, Quý khách vui lòng bấm nút **Liên hệ nhân viên** ngay trong khung chat để tư vấn viên hỗ trợ điều chỉnh đơn và tính phí hoàn theo đúng mốc ngày khởi hành nhé!',
        suggestions: ['Liên hệ nhân viên', 'Chính sách hủy tour'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: true
      };
    }
    if (/(da qua ngay|qua gio khoi hanh|tre chuyen|bo lo|di choi ve roi|da ket thuc|di ve roi)/.test(normQ)) {
      return {
        reply:
          '🔄 **Quy định hủy tour khi đã quá ngày khởi hành:**\n\n' +
          'Theo chính sách hiện hành của TravelVN, mọi yêu cầu hủy hoặc bỏ lỡ chuyến đi **dưới 3 ngày (< 72 giờ) hoặc sau khi đã quá ngày/giờ khởi hành** đều áp dụng mức **phí hủy 100% (không hoàn tiền)**. Trường hợp có lý do bất khả kháng đặc biệt, Quý khách có thể bấm **Liên hệ nhân viên** để được hỗ trợ kiểm tra.',
        suggestions: ['Liên hệ nhân viên', 'Chính sách hủy tour'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: true
      };
    }
    const isTomorrow = /(ngay mai|mai la khoi hanh|mai di)/.test(normQ);
    const daysMatch = isTomorrow ? ['1 ngày', '1'] : question.match(/(\d+)\s*(?:ngày|ngay|days?)/i);
    if (daysMatch) {
      const days = parseInt(daysMatch[1], 10);
      const normNoNegCancel = normQ.replace(/\bkhong\s+(?:muon\s+)?huy\b/g, '');
      const isRescheduleOnly = /(doi lich|doi ngay|doi sang|chuyen lich)/.test(normQ) && !/(huy tour|huy don|huy ve|\bhuy\b)/.test(normNoNegCancel);
      let refundPercent = 0;
      let rescheduleFee = 100;
      let bracketDesc = '';

      if (days >= 30) {
        refundPercent = 100;
        rescheduleFee = 0;
        bracketDesc = 'trước ngày khởi hành từ 30 ngày trở lên';
      } else if (days >= 15) {
        refundPercent = 70;
        rescheduleFee = 15;
        bracketDesc = 'trước ngày khởi hành từ 15 đến 29 ngày';
      } else if (days >= 7) {
        refundPercent = 50;
        rescheduleFee = 30;
        bracketDesc = 'trước ngày khởi hành từ 7 đến 14 ngày';
      } else if (days >= 3) {
        refundPercent = 25;
        rescheduleFee = 45;
        bracketDesc = 'trước ngày khởi hành từ 3 đến 6 ngày';
      } else {
        refundPercent = 0;
        rescheduleFee = 100;
        bracketDesc = 'dưới 3 ngày (< 72 giờ) trước giờ khởi hành';
      }

      const reply = isRescheduleOnly
        ? `📅 **QUY ĐỊNH ĐỔI LỊCH KHỞI HÀNH TRƯỚC ${days} NGÀY:**\n\n` +
          `Theo chính sách hiện hành của TravelVN, mốc **${days} ngày trước khởi hành** thuộc khung **${bracketDesc}**:\n` +
          (rescheduleFee >= 100
            ? `• 🔴 **Phí đổi lịch:** **100% — Không hỗ trợ đổi lịch** (dưới 72 giờ trước giờ khởi hành).\n`
            : `• 🟡 **Phí đổi lịch áp dụng:** **${rescheduleFee}%** giá trị đơn hàng (áp dụng khi chuyển sang đợt khởi hành mới còn chỗ).\n`) +
          `\n📋 *Bảng quy định Hủy Tour & Đổi Lịch hiện hành tại TravelVN:*\n` +
          `- 🟢 **Trước ≥ 30 ngày:** Hủy miễn phí **0%** (**Hoàn 100%**) | Đổi lịch miễn phí **0%**\n` +
          `- 🟡 **Từ 15 – 29 ngày:** Phí hủy **30%** (**Hoàn 70%**) | Phí đổi lịch **15%**\n` +
          `- 🟠 **Từ 7 – 14 ngày:** Phí hủy **50%** (**Hoàn 50%**) | Phí đổi lịch **30%**\n` +
          `- 🟤 **Từ 3 – 6 ngày:** Phí hủy **75%** (**Hoàn 25%**) | Phí đổi lịch **45%**\n` +
          `- 🔴 **Dưới 3 ngày (< 72h):** Phí hủy **100%** (**Không hoàn 0%**) | Không hỗ trợ đổi lịch`
        : `🔄 **QUY ĐỊNH HOÀN TIỀN KHI HỦY TOUR TRƯỚC ${days} NGÀY:**\n\n` +
          `Theo chính sách hiện hành của TravelVN, mốc **${days} ngày trước khởi hành** thuộc khung **${bracketDesc}**:\n` +
          `• 🟢 **Mức hoàn tiền nhận được:** **${refundPercent}% tổng giá trị đơn hàng** (mức phí hủy áp dụng là ${100 - refundPercent}%).\n` +
          `• ⏱️ **Hình thức hoàn tiền:** Tiền hoàn sẽ được chuyển khoản trực tiếp qua ngân hàng cho Quý khách sau khi đơn hủy được phê duyệt.\n\n` +
          `📋 *Bảng quy định Hủy Tour & Đổi Lịch hiện hành tại TravelVN:*\n` +
          `- 🟢 **Trước ≥ 30 ngày:** Hủy miễn phí **0%** (**Hoàn 100%**) | Đổi lịch miễn phí **0%**\n` +
          `- 🟡 **Từ 15 – 29 ngày:** Phí hủy **30%** (**Hoàn 70%**) | Phí đổi lịch **15%**\n` +
          `- 🟠 **Từ 7 – 14 ngày:** Phí hủy **50%** (**Hoàn 50%**) | Phí đổi lịch **30%**\n` +
          `- 🟤 **Từ 3 – 6 ngày:** Phí hủy **75%** (**Hoàn 25%**) | Phí đổi lịch **45%**\n` +
          `- 🔴 **Dưới 3 ngày (< 72h):** Phí hủy **100%** (**Không hoàn 0%**) | Không hỗ trợ đổi lịch`;

      return {
        reply,
        suggestions: ['Đổi lịch khởi hành', 'Phương thức thanh toán', 'Liên hệ nhân viên'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: false
      };
    }

    const chunk = KNOWLEDGE_CHUNKS.find((c) => c.id === 'cancellation_refund_policy');
    if (chunk) {
      return {
        reply: `🔄 **${chunk.title}**\n\n${chunk.content}`,
        suggestions: ['Phương thức thanh toán', 'Lịch khởi hành sắp tới', 'Liên hệ nhân viên'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: false
      };
    }
  }

  // 4. Other Policies & FAQs (không bắt nhầm khi khách đang mô tả lịch trình/yêu cầu thiết kế tour cụ thể)
  if (/(thai lan|nhat ban|han quoc|singapore|trung quoc|dai loan|chau au|campuchia|lao\b|malaysia|indonesia|bac cuc|nam cuc|chau phi|nuoc ngoai)/.test(normQ)) {
    return {
      reply:
        '🌏 **Thông tin tuyến du lịch tại TravelVN:**\n\n' +
        'Hiện tại, hệ thống TravelVN chuyên cung cấp các **tour du lịch nội địa Việt Nam** (Đà Lạt, Phú Quốc, Đà Nẵng, Nha Trang, Sapa, Hà Giang, Miền Tây...) và **chưa mở bán các tuyến du lịch nước ngoài**.\n\n' +
        'Nếu Quý khách muốn tham khảo các tuyến biển đảo hoặc nghỉ dưỡng trong nước tương đương, hãy cho tôi biết ngân sách hoặc số ngày dự kiến nhé!',
      suggestions: ['Xem tour nổi bật', 'Tour biển đảo', 'Thiết kế tour riêng'],
      toolsUsed: ['knowledge_base'],
      mode: 'fallback_rag',
      handoffSuggested: false
    };
  }
  if (/(dat coc|coc truoc|tra gop|tra sau|thanh toan mot phan)/.test(normQ)) {
    return {
      reply:
        '💳 **Quy định thanh toán & đặt cọc tại TravelVN:**\n\n' +
        'Đối với các tour cố định đặt trực tuyến trên website, hệ thống áp dụng **thanh toán 100% giá trị đơn hàng** qua **VietQR / SePay** (giữ chỗ 10 phút) hoặc tiền mặt tại quầy để chốt vé, khách sạn và xe ngay lập tức.\n\n' +
        'Trường hợp Quý khách đặt **đoàn riêng / công ty số lượng lớn** cần thỏa thuận lịch thanh toán theo hợp đồng, vui lòng bấm **Liên hệ nhân viên** để được tư vấn trực tiếp.',
      suggestions: ['Liên hệ nhân viên', 'Thanh toán VietQR', 'Thiết kế tour riêng'],
      toolsUsed: ['knowledge_base'],
      mode: 'fallback_rag',
      handoffSuggested: true
    };
  }
  if (/(chó|mèo|thú cưng|poodle|vật nuôi)/i.test(question) || /\b(thu cung|cho canh|poodle|vat nuoi)\b/.test(normQ)) {
    return {
      reply:
        '🐾 **Quy định mang theo thú cưng khi đi tour:**\n\n' +
        'Đối với các tour ghép đoàn cố định, để đảm bảo vệ sinh và sự thoải mái chung trên xe khách và tại khách sạn đối tác, hệ thống **chưa hỗ trợ mang theo thú cưng**.\n\n' +
        'Nếu gia đình muốn đi riêng và có nhu cầu mang thú cưng, Quý khách có thể bấm **Liên hệ nhân viên** hoặc tạo yêu cầu **Thiết kế Tour riêng** để được tư vấn phương án xe và lưu trú phù hợp.',
      suggestions: ['Thiết kế tour riêng', 'Liên hệ nhân viên'],
      toolsUsed: ['knowledge_base'],
      mode: 'fallback_rag',
      handoffSuggested: true
    };
  }
  if (/(an chay|xe lan|khuyet tat|dau khop|di lai kho)/.test(normQ)) {
    return {
      reply:
        '🤝 **Hỗ trợ nhu cầu đặc biệt (ăn chay, người lớn tuổi, xe lăn):**\n\n' +
        'TravelVN luôn sẵn sàng hỗ trợ **bố trí suất ăn chay** và tư vấn các lịch trình nhẹ nhàng, ít di chuyển bậc thang cho người lớn tuổi hoặc khách đi xe lăn.\n\n' +
        'Để đội ngũ điều hành chuẩn bị chu đáo nhất theo tình trạng thực tế của đoàn, Quý khách vui lòng bấm **Liên hệ nhân viên** hoặc sử dụng **Thiết kế Tour riêng** để ghi chú yêu cầu chi tiết nhé!',
      suggestions: ['Liên hệ nhân viên', 'Thiết kế tour riêng', 'Xem tour nghỉ dưỡng'],
      toolsUsed: ['knowledge_base'],
      mode: 'fallback_rag',
      handoffSuggested: true
    };
  }

  const looksLikeTripDescription =
    /\b\d+\s*(n\d*d|ngay|dem)\b/i.test(normQ) ||
    /(ngan sach|resort|\d+\s*sao|\d+\s*(tr|trieu|k|nghin|ngan)\b)/i.test(normQ);
  const isDocumentLuggageQuery = /(giay to|cccd|cmnd|ho chieu|passport|giay khai sinh|hanh ly|mang gi|chuan bi gi|mang giay|giay gi)/.test(normQ);
  const isSingleRoomQuery = /(phong don|o rieng 1 phong|o mot phong|1 minh.*phong|mot minh.*phong|phu thu phong)/.test(normQ);
  const ageNumMatch = normQ.match(/(\d+)\s*tuoi\b/);
  const isElderlyAge = ageNumMatch && Number(ageNumMatch[1]) >= 18;
  const isChildPriceQuery =
    isSingleRoomQuery ||
    (!looksLikeTripDescription &&
      !isDocumentLuggageQuery &&
      !isElderlyAge &&
      /(tre em|em be|\bbe\b|\btuoi\b|do tuoi|bao nhieu tuoi|gia ve tre em|ve tre em|lop \d+|\d+\s*thang|tinh ve|tinh gia)/.test(normQ));
  const isPromoPolicyQuery =
    /(giam gia|uu dai|khuyen mai|dat som|dat truoc\s*\d+|dat truoc toi thieu|toi thieu bao nhieu ngay|moc 30|30 37|hon 1 thang)/.test(normQ) &&
    !/(tour nao|danh sach|tim tour|goi y tour)/.test(normQ);
  const isPickupQuery =
    /(bang xe gi|xe bao nhieu cho|nuoc suoi|wifi|bao hiem|dung nghi|don o diem nao|diem don|don o dau|xuat phat o dau|may gio.*don|gio don|an sang|buffet|khach san may sao|may sao)/.test(normQ) ||
    (!looksLikeTripDescription &&
      /(xe may cho|phuong tien|don khach|tieu chuan|dong xe|xe du lich|xe 16|xe 29|xe 45|huong dan vien)/.test(normQ));
  const isCustomTourQuery =
    !looksLikeTripDescription &&
    /(tour rieng|thiet ke tour|custom tour|doan rieng|doan cong ty|team building|tu chon)/.test(normQ);
  const isVatQuery = /(hoa don|vat|xuat hoa don|hoa don dien tu|thue|mst|ma so thue)/.test(normQ);
  const isContactQuery = /(lien he|hotline|so dien thoai|nhan vien|tong dai|tu van vien|gap truc tiep)/.test(normQ);
  if (isDocumentLuggageQuery) {
    const chunk = KNOWLEDGE_CHUNKS.find((c) => c.id === 'travel_documents_and_luggage');
    if (chunk) {
      return {
        reply: `🪪 **${chunk.title}**\n\n${chunk.content}`,
        suggestions: ['Chính sách giá vé trẻ em', 'Chính sách hủy tour', 'Xem tour trọn gói'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: false
      };
    }
  }
  if (isPromoPolicyQuery) {
    const chunk = KNOWLEDGE_CHUNKS.find((c) => c.id === 'booking_cutoff_and_promo_policy');
    if (chunk) {
      return {
        reply: `🏷️ **${chunk.title}**\n\n${chunk.content}`,
        suggestions: ['Xem tour đang ưu đãi', 'Thiết kế tour riêng', 'Liên hệ nhân viên'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: false
      };
    }
  }
  if (isChildPriceQuery) {
    const chunk = KNOWLEDGE_CHUNKS.find((c) => c.id === 'age_pricing_policy');
    if (chunk) {
      return {
        reply: `👶 **${chunk.title}**\n\n${chunk.content}`,
        suggestions: ['Chính sách hủy tour', 'Thanh toán VietQR', 'Xem tour trọn gói'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: false
      };
    }
  }


  if (isPickupQuery) {
    const chunk = KNOWLEDGE_CHUNKS.find((c) => c.id === 'pickup_service_standards');
    if (chunk) {
      return {
        reply: `📍 **${chunk.title}**\n\n${chunk.content}`,
        suggestions: ['Bảng giá thuê xe', 'Lịch khởi hành gần nhất', 'Liên hệ nhân viên'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: false
      };
    }
  }

  if (isCustomTourQuery) {
    const chunk = KNOWLEDGE_CHUNKS.find((c) => c.id === 'custom_tour_service');
    if (chunk) {
      return {
        reply: `✨ **${chunk.title}**\n\n${chunk.content}`,
        suggestions: ['Gửi yêu cầu thiết kế tour', 'Xem các tour cố định', 'Liên hệ nhân viên'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: false
      };
    }
  }

  if (isDocumentLuggageQuery) {
    const chunk = KNOWLEDGE_CHUNKS.find((c) => c.id === 'travel_documents_and_luggage');
    if (chunk) {
      return {
        reply: `📋 **${chunk.title}**\n\n${chunk.content}`,
        suggestions: ['Chính sách giá vé trẻ em', 'Điểm đón khởi hành', 'Liên hệ nhân viên'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: false
      };
    }
  }

  if (isVatQuery) {
    const chunk = KNOWLEDGE_CHUNKS.find((c) => c.id === 'vat_invoice_policy');
    if (chunk) {
      return {
        reply: `📑 **${chunk.title}**\n\n${chunk.content}`,
        suggestions: ['Phương thức thanh toán', 'Tra cứu đơn hàng', 'Liên hệ nhân viên'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: false
      };
    }
  }

  if (isContactQuery) {
    const chunk = KNOWLEDGE_CHUNKS.find((c) => c.id === 'booking_guide_and_contact');
    if (chunk) {
      return {
        reply: `📞 **${chunk.title}**\n\n${chunk.content}`,
        suggestions: ['Liên hệ nhân viên', 'Xem tour nổi bật', 'Chính sách hủy tour'],
        toolsUsed: ['knowledge_base'],
        mode: 'fallback_rag',
        handoffSuggested: true
      };
    }
  }

  // 2. Parse specific user criteria (Budget, Duration, Distance, Region, Destination)
  const parsed = parseCustomerTourQuery(question, normQ, conversationHistory);

  const formatTourList = (tours) => {
    const visibleTours = tours.slice(0, 4);
    const listText = visibleTours
      .map((t, i) => {
        const roundedPrice = Math.round(Number(t.base_price_vnd || 0)).toLocaleString('vi-VN');
        let line = `### ${i + 1}. [${t.tour_name}](${t.detail_path})\n`;
        line += `• 📍 **Điểm đến:** ${t.destination} | ⏱️ **Thời lượng:** ${t.duration_days} ngày\n`;
        line += `• 💰 **Giá trọn gói:** **${roundedPrice} ₫**/khách\n`;
        const nearestSlots = t.next_departure_slots || t.total_available_slots;
        if (t.next_departure_date && nearestSlots > 0) {
          line += `• 📅 **Khởi hành gần nhất:** **${t.next_departure_date}** (Còn ${nearestSlots} chỗ mở bán)\n`;
        } else {
          line += `• 📅 **Khởi hành:** Đang cập nhật đợt mới\n`;
        }
        if (t.short_description) {
          line += `• 📝 *${t.short_description.slice(0, 120)}...*\n`;
        }
        return line;
      })
      .join('\n');
    if (tours.length > 4) {
      return `${listText}\n*(Còn ${tours.length - 4} tour khác phù hợp — bạn có thể cho biết thêm **điểm đến yêu thích** hoặc **ngân sách dự kiến** để mình lọc sát hơn nhé!)*\n`;
    }
    return listText;
  };

  // 2.1 Customer specifies budget, distance (far/near), specific duration, region, or cheap preference:
  const hasSpecificConstraints =
    parsed.budget ||
    parsed.isCheapQuery ||
    parsed.duration.isFar ||
    parsed.duration.isNear ||
    parsed.duration.minDays ||
    parsed.region;

  if (parsed.matchedDest && /(co di|co ghe|co tham quan|lich trinh)/.test(normQ) && /\b(khong|ko)\b/.test(normQ)) {
    const tSearch = await executeErpTool(pool, 'searchTours', { destination: parsed.matchedDest.dest });
    if (tSearch.count > 0) {
      const detail = await executeErpTool(pool, 'getTourDetailsAndItinerary', { tour_id: tSearch.tours[0].tour_id });
      if (detail && detail.tour) {
        const itLines = (detail.itineraries || []).slice(0, 4).map((it) => `• **Ngày ${it.day_number}:** ${it.title}${it.description ? ' — ' + it.description : ''}`).join('\n');
        return {
          reply:
            `🗺️ **LỊCH TRÌNH THAM QUAN [${detail.tour.tour_name}](${detail.tour.detail_path}):**\n\n` +
            (itLines || 'Lịch trình chi tiết đang được hiển thị trên trang chi tiết tour.') +
            `\n\n💡 *Quý khách có thể bấm vào tên tour ở trên để xem đầy đủ từng điểm tham quan theo ngày!*`,
          suggestions: [`Giá tour ${parsed.matchedDest.dest}`, `Lịch khởi hành tour ${parsed.matchedDest.dest}`, 'Thiết kế tour riêng'],
          toolsUsed: ['searchTours', 'getTourDetailsAndItinerary'],
          mode: 'fallback_db',
          handoffSuggested: false
        };
      }
    }
  }

  const allMentionedDests = DEST_MAP.filter((d) => d.regex.test(normQ));
  if (allMentionedDests.length >= 2 && /(re hon|hay|so sanh|chon)/.test(normQ)) {
    const compared = [];
    for (const d of allMentionedDests.slice(0, 2)) {
      const r = await executeErpTool(pool, 'searchTours', { destination: d.dest, isCheapSort: true });
      if (r.count > 0) compared.push(...r.tours.slice(0, 2));
    }
    if (compared.length > 0) {
      return {
        reply: `⚖️ **SO SÁNH CÁC TOUR THEO ĐIỂM ĐẾN QUÝ KHÁCH QUAN TÂM:**\n\n${formatTourList(compared)}\n💡 *Quý khách có thể đối chiếu giá và thời lượng ở trên để chọn tuyến phù hợp nhất nhé!*`,
        suggestions: ['Thiết kế tour riêng', 'Chính sách giá vé trẻ em', 'Liên hệ nhân viên'],
        toolsUsed: ['searchTours'],
        mode: 'fallback_db',
        handoffSuggested: false
      };
    }
  }

  if (parsed.isSlotsOrDeps && parsed.matchedDest) {
    const depRes = await executeErpTool(pool, 'getTourDeparturesAndSlots', {
      destination: parsed.matchedDest.dest
    });
    if (depRes && depRes.count > 0) {
      const openDeps = depRes.departures.filter((d) => d.status === 'Open' && d.available_slots > 0).slice(0, 5);
      if (openDeps.length > 0) {
        const depLines = openDeps.map((d, idx) =>
          `${idx + 1}. **${d.tour_name || parsed.matchedDest.dest}**\n` +
          `   • 📅 Khởi hành: **${d.departure_date}** → Về: ${d.return_date}\n` +
          `   • 🟢 Còn **${d.available_slots}/${d.max_slots} chỗ trống** | 💰 **${Math.round(Number(d.base_price_vnd ?? d.price_vnd ?? 0)).toLocaleString('vi-VN')} ₫**/khách`
        ).join('\n');
        return {
          reply: `🗓️ **LỊCH KHỞI HÀNH & CHỖ TRỐNG TOUR ${parsed.matchedDest.dest.toUpperCase()}:**\n\n${depLines}\n\n💡 *Quý khách có thể chọn đợt khởi hành phù hợp để đặt chỗ ngay nhé!*`,
          suggestions: [`Giá tour ${parsed.matchedDest.dest}`, 'Chính sách hủy tour', 'Liên hệ nhân viên'],
          toolsUsed: ['getTourDeparturesAndSlots'],
          mode: 'fallback_db',
          handoffSuggested: false
        };
      }
    }
  }

  if (hasSpecificConstraints) {
    const tourRes = await executeErpTool(pool, 'searchTours', {
      destination: parsed.matchedDest?.dest,
      maxPrice: parsed.budget,
      minDays: parsed.duration.minDays,
      maxDays: parsed.duration.maxDays,
      region: parsed.region,
      isFar: parsed.duration.isFar,
      isNear: parsed.duration.isNear,
      isCheapSort: parsed.isCheapQuery || Boolean(parsed.budget)
    });

    if (tourRes.count > 0) {
      let title = '🌟 **DANH SÁCH TOUR DU LỊCH PHÙ HỢP:**';
      if (parsed.budget && parsed.duration.isFar) {
        title = `🎯 **CÁC TOUR DU LỊCH ĐI XA / DÀI NGÀY PHÙ HỢP VỚI NGÂN SÁCH DƯỚI ${parsed.budget.toLocaleString('vi-VN')} ₫:**`;
      } else if (parsed.budget && parsed.matchedDest) {
        title = `🎯 **CÁC TOUR ${parsed.matchedDest.dest.toUpperCase()} VỚI NGÂN SÁCH DƯỚI ${parsed.budget.toLocaleString('vi-VN')} ₫:**`;
      } else if (parsed.budget) {
        title = `🎯 **CÁC TOUR DU LỊCH PHÙ HỢP VỚI NGÂN SÁCH DƯỚI ${parsed.budget.toLocaleString('vi-VN')} ₫:**`;
      } else if (parsed.duration.isFar) {
        title = `🧭 **CÁC TOUR DU LỊCH TUYẾN XA / DÀI NGÀY ĐANG MỞ BÁN:**`;
      } else if (parsed.duration.isNear) {
        title = `🚗 **CÁC TOUR DU LỊCH GẦN / NGẮN NGÀY CUỐI TUẦN ĐANG MỞ BÁN:**`;
      } else if (parsed.regionTitle) {
        const regionIcon = parsed.region === 'mountain' || parsed.region === 'highland' ? '⛰️' : '🏝️';
        title = `${regionIcon} **CÁC TOUR DU LỊCH ${parsed.regionTitle} ĐANG MỞ BÁN:**`;
      } else if (parsed.isCheapQuery) {
        title = `💰 **CÁC TOUR DU LỊCH GIÁ TIẾT KIỆM NHẤT HIỆN CÓ TẠI TRAVELVN:**`;
      }

      const shortNoticeBanner = /(tuan sau|tuan nay|cuoi tuan nay)/.test(normQ)
        ? '⏳ *Lưu ý: Các tour cố định yêu cầu đặt trước tối thiểu 30 ngày (T-30). Nếu Quý khách cần đi gấp trong tuần sau/cuối tuần này (từ ≥ 10 ngày), vui lòng chọn **[Thiết kế Tour riêng](/build-tour)** hoặc bấm **Liên hệ nhân viên**.*\n\n'
        : '';

      return {
        reply: `${title}\n\n${shortNoticeBanner}${formatTourList(tourRes.tours)}\n✨ **Giá đã bao gồm:** Xe du lịch đưa đón, khách sạn tiện nghi, các bữa ăn theo tour và bảo hiểm du lịch.\n👶 **Chính sách giá theo độ tuổi:** Dưới 2 tuổi miễn phí; 2 - 4 tuổi 50%; 5 - 11 tuổi 75%; từ 12 tuổi tính 100% giá người lớn.\n\n💡 *Quý khách có thể bấm trực tiếp vào tên tour để xem chi tiết lịch trình và đặt chỗ trực tuyến ngay!*`,
        suggestions: [
          parsed.matchedDest ? `Lịch khởi hành tour ${parsed.matchedDest.dest}` : 'Lịch khởi hành sắp tới',
          'Chính sách giá vé trẻ em',
          'Thiết kế tour riêng',
          'Liên hệ nhân viên'
        ],
        toolsUsed: ['searchTours'],
        mode: 'fallback_db',
        handoffSuggested: false
      };
    } else {
      // No exact matches found for budget/duration constraint
      const budgetStr = parsed.budget ? `${parsed.budget.toLocaleString('vi-VN')} ₫` : '';
      let noMatchMsg = '';
      if (parsed.budget) {
        const minPriceStr = tourRes.minPriceInDb
          ? `${Number(tourRes.minPriceInDb).toLocaleString('vi-VN')} ₫`
          : '2.500.000 ₫';
        noMatchMsg = `Dạ hiện tại TravelVN chưa có tour trọn gói cố định nào dưới **${budgetStr}** (mức giá tour tiết kiệm nhất hiện tại mở bán từ **${minPriceStr}**/khách).\n\n`;
      } else if (parsed.duration.isNear || (parsed.duration.maxDays && parsed.duration.maxDays <= 2)) {
        noMatchMsg = `Dạ hiện tại TravelVN chưa có tour cố định ngắn 1 - 2 ngày trong tuần. Thời lượng các tour ngắn ngày & cuối tuần phổ biến nhất hiện có là **3 ngày 2 đêm** (rất thích hợp khởi hành vào thứ Sáu và về Chủ Nhật).\n\n`;
      } else {
        noMatchMsg = `Dạ hiện tại chưa tìm thấy tour nào khớp hoàn toàn với tiêu chí tìm kiếm của Quý khách.\n\n`;
      }

      if (tourRes.suggestedAlternatives && tourRes.suggestedAlternatives.length > 0) {
        const altTitle = parsed.duration.isNear || (parsed.duration.maxDays && parsed.duration.maxDays <= 3)
          ? '💡 **GỢI Ý CÁC TOUR CÓ THỜI LƯỢNG NGẮN NHẤT ĐANG MỞ BÁN:**'
          : '💡 **GỢI Ý CÁC TOUR GIÁ TỐT NHẤT CHO QUÝ KHÁCH THAM KHẢO:**';
        noMatchMsg += `${altTitle}\n\n${formatTourList(tourRes.suggestedAlternatives)}\n\n`;
      }

      if (parsed.budget) {
        noMatchMsg += `✨ **Giải pháp tối ưu ngân sách:** Quý khách có thể tự do lựa chọn điểm đến, khách sạn và dịch vụ tại trang **[Thiết kế Tour riêng](/build-tour)** để hệ thống tối ưu hóa chi phí vừa vặn với ngân sách!`;
      } else if (parsed.duration.isNear || parsed.duration.maxDays) {
        noMatchMsg += `✨ **Lịch trình thiết kế theo yêu cầu:** Nếu Quý khách cần đi ngắn 1 - 2 ngày cho đoàn gia đình hoặc công ty, Quý khách có thể gửi yêu cầu tại trang **[Thiết kế Tour riêng](/build-tour)** để TravelVN sắp xếp lịch trình riêng biệt theo yêu cầu nhé!`;
      } else {
        noMatchMsg += `✨ Quý khách có thể tự do lựa chọn điểm đến và dịch vụ mong muốn tại trang **[Thiết kế Tour riêng](/build-tour)** hoặc bấm **Liên hệ nhân viên** để được tư vấn nhé!`;
      }

      return {
        reply: noMatchMsg,
        suggestions: ['Xem tất cả tour', 'Thiết kế tour riêng', 'Liên hệ nhân viên'],
        toolsUsed: ['searchTours'],
        mode: 'fallback_db',
        handoffSuggested: false
      };
    }
  }

  // 2.2 Specific Destination Query
  if (parsed.matchedDest) {
    if (parsed.isSlotsOrDeps) {
      const depRes = await executeErpTool(pool, 'getTourDeparturesAndSlots', { destination: parsed.matchedDest.dest });
      if (depRes.count > 0) {
        const depLines = depRes.departures.map((d, i) => {
          let statusText = '';
          if (d.status === 'Open') {
            if (d.available_slots > 0) {
              statusText = `🟢 **Đang mở bán** – Còn **${d.available_slots} / ${d.max_slots} chỗ trống**`;
            } else {
              statusText = `🟠 **Đã hết chỗ** (0 / ${d.max_slots} chỗ)`;
            }
          } else {
            statusText = `🔴 **Đã đóng nhận khách** (Đợt khởi hành này đã kết thúc nhận đăng ký)`;
          }
          return `### ${i + 1}. [${d.tour_name}](${d.detail_path})\n• 📅 **Khởi hành:** **${d.departure_date}** – Ngày về: **${d.return_date}**\n• 🪑 **Tình trạng:** ${statusText}\n• 💰 **Giá trọn gói:** **${Number(d.base_price_vnd).toLocaleString('vi-VN')} ₫**/khách\n`;
        });

        const hasOpenSlots = depRes.departures.some((d) => d.status === 'Open' && d.available_slots > 0);
        let footerNote = hasOpenSlots
          ? `💡 *Quý khách có thể bấm trực tiếp vào tên tour còn chỗ ở trên để xem chi tiết lịch trình và đặt vé giữ chỗ ngay!*`
          : `⚠️ *Lưu ý: Hiện tại các đợt khởi hành của tuyến trên đã đóng nhận khách hoặc đã đủ chỗ. Quý khách vui lòng bấm "Liên hệ nhân viên" để được hỗ trợ mở thêm đợt mới hoặc chuyển sang các tour tương tự nhé!*`;

        return {
          reply: `🗓️ **LỊCH KHỞI HÀNH & CHỖ TRỐNG TOUR ${parsed.matchedDest.dest.toUpperCase()} TẠI TRAVELVN:**\n\n${depLines.join('\n')}\n${footerNote}`,
          suggestions: hasOpenSlots
            ? [`Giá tour ${parsed.matchedDest.dest}`, 'Chính sách giá vé trẻ em', 'Chính sách hủy tour', 'Liên hệ nhân viên']
            : ['Liên hệ nhân viên', 'Thiết kế tour riêng', `Xem tour ${parsed.matchedDest.dest}`, 'Xem tour nổi bật'],
          toolsUsed: ['getTourDeparturesAndSlots'],
          mode: 'fallback_db',
          handoffSuggested: !hasOpenSlots
        };
      }
    }

    // 2.2.1 Specific Follow-Up Query for duration / price of "this tour" (e.g. "Tour này đi mấy ngày và giá bao nhiêu một người?")
    const isSpecificDetail =
      /(tour nay|chuyen nay|tour do|cai nay|di may ngay|may ngay|bao nhieu mot nguoi|bao nhieu 1 nguoi|bao nhieu tien mot nguoi)/.test(
        normQ
      );

    if (isSpecificDetail) {
      const tourRes = await executeErpTool(pool, 'searchTours', {
        destination: parsed.matchedDest.dest
      });
      if (tourRes.count > 0) {
        const topTour =
          tourRes.tours.find((t) => (t.next_departure_slots || t.total_available_slots) > 0) || tourRes.tours[0];
        const otherTours = tourRes.tours.filter((t) => t.tour_id !== topTour.tour_id);

        let otherTourText = '';
        if (otherTours.length > 0) {
          otherTourText =
            `\n\n📌 *Các tour ${parsed.matchedDest.dest} khác cùng tuyến để Quý khách tham khảo:*\n` +
            otherTours
              .map(
                (t) =>
                  `• [${t.tour_name}](${t.detail_path}): **${t.duration_days} ngày** – Giá **${Number(t.base_price_vnd).toLocaleString('vi-VN')} ₫**/khách (${t.next_departure_date ? 'Khởi hành: ' + t.next_departure_date : 'Đang cập nhật đợt mới'})`
              )
              .join('\n');
        }

        const depInfo = topTour.next_departure_date
          ? `• 📅 **Khởi hành gần nhất:** **${topTour.next_departure_date}** ${topTour.next_departure_slots ? `(Còn ${topTour.next_departure_slots} chỗ mở bán)` : ''}\n`
          : '• 📅 **Khởi hành:** Đang cập nhật đợt mới\n';

        const reply =
          `ℹ️ **THÔNG TIN CHI TIẾT TOUR DU LỊCH ${parsed.matchedDest.dest.toUpperCase()}:**\n\n` +
          `Đối với tour nổi bật tại ${parsed.matchedDest.dest} là **[${topTour.tour_name}](${topTour.detail_path})**:\n` +
          `• ⏱️ **Thời lượng chuyến đi:** **${topTour.duration_days} ngày** (trọn gói lịch trình tham quan)\n` +
          `• 💰 **Giá vé trọn gói:** **${Number(topTour.base_price_vnd).toLocaleString('vi-VN')} ₫/khách** (người lớn từ 12 tuổi trở lên)\n` +
          depInfo +
          `• 👶 **Chính sách vé trẻ em:** Dưới 2 tuổi: Miễn phí (0%); 2 - 4 tuổi: 50%; 5 - 11 tuổi: mặc định 75% giá người lớn (hoặc theo cấu hình từng tour)\n` +
          `• ✨ **Giá đã bao gồm:** Toàn bộ xe du lịch đưa đón đời mới, khách sạn tiện nghi, các bữa ăn theo tour, vé tham quan và bảo hiểm du lịch trọn gói.` +
          otherTourText +
          `\n\n💡 *Quý khách có thể bấm trực tiếp vào tên tour ở trên để xem chi tiết từng ngày và đặt vé giữ chỗ ngay nhé!*`;

        return {
          reply,
          suggestions: [
            `Lịch khởi hành tour ${parsed.matchedDest.dest}`,
            'Chính sách giá vé trẻ em',
            'Chính sách hủy tour',
            'Liên hệ nhân viên'
          ],
          toolsUsed: ['searchTours'],
          mode: 'fallback_db',
          handoffSuggested: false
        };
      }
    }

    const tourRes = await executeErpTool(pool, 'searchTours', {
      destination: parsed.matchedDest.dest,
      maxPrice: parsed.budget
    });
    if (tourRes.count > 0) {
      const title = parsed.isPrice
        ? `💰 **BẢNG GIÁ TOUR DU LỊCH ${parsed.matchedDest.dest.toUpperCase()} TẠI TRAVELVN:**`
        : `🏝️ **DANH SÁCH TOUR DU LỊCH ${parsed.matchedDest.dest.toUpperCase()} ĐANG MỞ BÁN:**`;

      const shortNoticeBanner = /(tuan sau|tuan nay|cuoi tuan nay)/.test(normQ)
        ? '⏳ *Lưu ý: Các tour cố định yêu cầu đặt trước tối thiểu 30 ngày (T-30). Nếu Quý khách cần đi gấp trong tuần sau/cuối tuần này (từ ≥ 10 ngày), vui lòng chọn **[Thiết kế Tour riêng](/build-tour)** hoặc bấm **Liên hệ nhân viên**.*\n\n'
        : '';

      return {
        reply: `${title}\n\n${shortNoticeBanner}${formatTourList(tourRes.tours)}\n✨ **Giá đã bao gồm:** Xe du lịch đưa đón, khách sạn tiện nghi, các bữa ăn theo tour và bảo hiểm du lịch.\n👶 **Chính sách giá theo độ tuổi:** Dưới 2 tuổi miễn phí; 2 - 4 tuổi 50%; 5 - 11 tuổi 75%; từ 12 tuổi tính 100% giá người lớn.\n\n💡 *Quý khách có thể bấm trực tiếp vào tên tour để xem chi tiết lịch trình và đặt chỗ trực tuyến ngay!*`,
        suggestions: [`Lịch khởi hành tour ${parsed.matchedDest.dest}`, 'Chính sách giá vé trẻ em', 'Chính sách hủy tour', 'Liên hệ nhân viên'],
        toolsUsed: ['searchTours'],
        mode: 'fallback_db',
        handoffSuggested: false
      };
    }
  }

  // 2.3 General tour list query
  if (parsed.isGeneralTourQuery || normQ.includes('tour')) {
    const tourRes = await executeErpTool(pool, 'searchTours', {});
    if (tourRes.count > 0) {
      return {
        reply: `🌟 **CÁC TOUR DU LỊCH ĐANG MỞ BÁN TẠI TRAVELVN:**\n\n${formatTourList(tourRes.tours)}\n💡 *Quý khách có thể bấm trực tiếp vào tên tour để xem chi tiết lịch trình và đặt chỗ trực tuyến ngay!*`,
        suggestions: ['Tour Đà Lạt', 'Tour Phú Quốc', 'Chính sách giá trẻ em', 'Liên hệ nhân viên'],
        toolsUsed: ['searchTours'],
        mode: 'fallback_db',
        handoffSuggested: false
      };
    }
  }

  // 4. Fallback to general RAG retriever if relevant
  const kbChunks = retrieveKnowledge(question, 1);
  if (kbChunks.length > 0 && kbChunks[0].score >= 3) {
    return {
      reply: `**${kbChunks[0].title}**\n\n${kbChunks[0].content}`,
      suggestions: buildSuggestions(question, [], false),
      toolsUsed: ['knowledge_base'],
      mode: 'fallback_rag',
      handoffSuggested: false
    };
  }

  // 5. Final fallback to legacyBotQuery
  const legacy = await legacyBotQuery(question, conversationHistory);
  const handoff = shouldSuggestHandoff(legacy.reply, []);
  return {
    reply: legacy.reply,
    suggestions: legacy.suggestions || buildSuggestions(question, [], handoff),
    toolsUsed: ['legacy_db_engine'],
    mode: 'fallback_db',
    handoffSuggested: handoff
  };
}

async function callGeminiWithRetry(ai, params, maxRetries = 1) {
  let firstErr = null;
  let lastErr = null;
  const modelsToTry = [params.model, ...CANDIDATE_MODELS.filter((m) => m !== params.model)];
  for (const modelName of modelsToTry) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await ai.models.generateContent({ ...params, model: modelName });
      } catch (err) {
        if (!firstErr) firstErr = err;
        lastErr = err;
        const msg = String(err.message || '');
        if (params?.config?.thinkingConfig && (msg.toLowerCase().includes('thinking') || msg.includes('INVALID_ARGUMENT') || msg.includes('400'))) {
          try {
            const { thinkingConfig, ...restConfig } = params.config;
            return await ai.models.generateContent({ ...params, model: modelName, config: restConfig });
          } catch (retryNoThinkErr) {
            lastErr = retryNoThinkErr;
          }
        }
        console.warn(`[AI_MODEL_ERR] ${modelName} (attempt ${attempt + 1}):`, msg);
        if (msg.includes('not found') || msg.includes('404')) {
          break;
        }
        const isRetryable =
          msg.includes('503') ||
          msg.includes('high demand') ||
          msg.includes('429') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('UNAVAILABLE');
        if (isRetryable && attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
          continue;
        }
        break;
      }
    }
  }
  throw lastErr || firstErr;
}

async function callGeminiStreamWithRetry(ai, params, maxRetries = 1) {
  let firstErr = null;
  let lastErr = null;
  const modelsToTry = [params.model, ...CANDIDATE_MODELS.filter((m) => m !== params.model)];
  for (const modelName of modelsToTry) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await ai.models.generateContentStream({ ...params, model: modelName });
      } catch (err) {
        if (!firstErr) firstErr = err;
        lastErr = err;
        const msg = String(err.message || '');
        if (params?.config?.thinkingConfig && (msg.toLowerCase().includes('thinking') || msg.includes('INVALID_ARGUMENT') || msg.includes('400'))) {
          try {
            const { thinkingConfig, ...restConfig } = params.config;
            return await ai.models.generateContentStream({ ...params, model: modelName, config: restConfig });
          } catch (retryNoThinkErr) {
            lastErr = retryNoThinkErr;
          }
        }
        console.warn(`[AI_MODEL_STREAM_ERR] ${modelName} (attempt ${attempt + 1}):`, msg);
        if (msg.includes('not found') || msg.includes('404')) {
          break;
        }
        const isRetryable =
          msg.includes('503') ||
          msg.includes('high demand') ||
          msg.includes('429') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('UNAVAILABLE');
        if (isRetryable && attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
          continue;
        }
        break;
      }
    }
  }
  throw lastErr || firstErr;
}

/**
 * Non-streaming AI response with Gemini Function Calling + RAG + Fallback.
 */
async function askAI({ pool, question, conversationHistory = [], currentCustomTourDraft = null, authUser = null }) {
  const normQ = normalizeVi(question);

  // Fast-path deterministic security/scope/sanity guardrails
  if (
    detectSensitiveOtherUserQuery(normQ) ||
    detectPromptInjection(normQ) ||
    detectOutOfScopeQuery(normQ) ||
    detectUnreasonableTravelQuery(normQ, question).length > 0
  ) {
    return runDeterministicFallback(pool, question, conversationHistory, authUser);
  }

  const fastDraftReply = await tryFastPathCustomTourChip(pool, question, conversationHistory, currentCustomTourDraft);
  if (fastDraftReply) {
    return fastDraftReply;
  }

  const ai = createGeminiClient();
  if (!ai) {
    return runDeterministicFallback(pool, question, conversationHistory, authUser);
  }

  const ragChunks = retrieveKnowledge(question, 3);
  const contents = buildConversationContents(question, conversationHistory, ragChunks, currentCustomTourDraft);
  const toolsUsed = [];
  const toolResults = [];

  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), GEMINI_TIMEOUT_MS)
  );

  try {
    const runGeminiLoop = async () => {
      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const response = await callGeminiWithRetry(ai, {
          model: DEFAULT_MODEL,
          contents,
          config: {
            systemInstruction: buildRuntimeSystemInstruction(),
            temperature: 0.55,
            thinkingConfig: { thinkingBudget: 0 },
            tools: [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }]
          }
        });

        const fnCalls = response.functionCalls;
        if (fnCalls && fnCalls.length > 0) {
          // Append model turn containing function calls
          const modelContent = response.candidates?.[0]?.content;
          if (modelContent) {
            contents.push(modelContent);
          }

          const responseParts = [];
          for (const call of fnCalls) {
            toolsUsed.push(call.name);
            const toolArgs = call.name === 'prepareCustomTourDraft'
              ? enrichPrepareCustomTourArgs(call.args || {}, question, conversationHistory, currentCustomTourDraft)
              : (call.args || {});
            const result = await executeErpTool(pool, call.name, toolArgs, { authUser });
            toolResults.push(result);
            const safeResult = JSON.parse(JSON.stringify(result ?? {}));
            responseParts.push({
              functionResponse: {
                name: call.name,
                response: safeResult && typeof safeResult === 'object' && !Array.isArray(safeResult) ? safeResult : { result: safeResult }
              }
            });
          }

          contents.push({
            role: 'user',
            parts: responseParts
          });
          continue;
        }

        const rawText = (response.text || '').trim();
        if (!rawText) {
          throw new Error('EMPTY_GEMINI_RESPONSE');
        }
        const text = sanitizeAiOutputText(rawText);
        const handoff = shouldSuggestHandoff(text, toolResults);
        const draftResult = [...toolResults].reverse().find((r) => r && r.isCustomTourDraft);
        return {
          reply: text,
          suggestions: buildSuggestions(question, toolsUsed, handoff, draftResult, text),
          toolsUsed,
          mode: 'gemini',
          handoffSuggested: handoff,
          customTourDraft: draftResult || null
        };
      }
      throw new Error('MAX_TOOL_ROUNDS_EXCEEDED');
    };

    return await Promise.race([runGeminiLoop(), timeoutPromise]);
  } catch (err) {
    console.warn('[AI_GEMINI_FALLBACK]', err.message);
    const fb = await runDeterministicFallback(pool, question, conversationHistory, authUser);
    return { ...fb, fallbackReason: String(err.message || err).slice(0, 200) };
  }
}

/**
 * Streaming AI response via callback onChunk(textDelta).
 * Runs Function Calling rounds first if needed, then streams final text chunks in real-time.
 */
async function askAIStream({ pool, question, conversationHistory = [], currentCustomTourDraft = null, authUser = null, onChunk }) {
  const normQ = normalizeVi(question);

  const streamTextInChunks = async (fullText) => {
    const parts = fullText.match(/.{1,36}(\s|$)|\S+/g) || [fullText];
    for (const part of parts) {
      onChunk(part);
      await new Promise((r) => setTimeout(r, 12));
    }
  };

  if (
    detectSensitiveOtherUserQuery(normQ) ||
    detectPromptInjection(normQ) ||
    detectOutOfScopeQuery(normQ) ||
    detectUnreasonableTravelQuery(normQ, question).length > 0
  ) {
    const guardRes = await runDeterministicFallback(pool, question, conversationHistory, authUser);
    await streamTextInChunks(guardRes.reply);
    return guardRes;
  }

  const fastDraftReply = await tryFastPathCustomTourChip(pool, question, conversationHistory, currentCustomTourDraft);
  if (fastDraftReply) {
    await streamTextInChunks(fastDraftReply.reply);
    return fastDraftReply;
  }

  const ai = createGeminiClient();
  if (!ai) {
    const fb = await runDeterministicFallback(pool, question, conversationHistory, authUser);
    await streamTextInChunks(fb.reply);
    return fb;
  }

  const ragChunks = retrieveKnowledge(question, 3);
  const contents = buildConversationContents(question, conversationHistory, ragChunks, currentCustomTourDraft);
  const toolsUsed = [];
  const toolResults = [];
  let hasStreamedAnyText = false;

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const stream = await callGeminiStreamWithRetry(ai, {
        model: DEFAULT_MODEL,
        contents,
        config: {
          systemInstruction: buildRuntimeSystemInstruction(),
          temperature: 0.3,
          thinkingConfig: { thinkingBudget: 0 },
          tools: [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }]
        }
      });

      let accumulatedText = '';
      let roundFunctionCalls = [];
      let lastModelParts = [];

      for await (const chunk of stream) {
        if (chunk.functionCalls && chunk.functionCalls.length > 0) {
          roundFunctionCalls.push(...chunk.functionCalls);
        }
        const candParts = chunk.candidates?.[0]?.content?.parts;
        if (candParts && candParts.length > 0) {
          lastModelParts.push(...candParts);
        }
        if (chunk.text) {
          accumulatedText += chunk.text;
          if (roundFunctionCalls.length === 0) {
            hasStreamedAnyText = true;
            onChunk(chunk.text);
          }
        }
      }

      if (roundFunctionCalls.length > 0) {
        contents.push({
          role: 'model',
          parts: lastModelParts.length > 0 ? lastModelParts : roundFunctionCalls.map((fc) => ({ functionCall: fc }))
        });

        const responseParts = [];
        for (const call of roundFunctionCalls) {
          toolsUsed.push(call.name);
          const toolArgs = call.name === 'prepareCustomTourDraft'
            ? enrichPrepareCustomTourArgs(call.args || {}, question, conversationHistory, currentCustomTourDraft)
            : (call.args || {});
          const result = await executeErpTool(pool, call.name, toolArgs, { authUser });
          toolResults.push(result);
          responseParts.push({
            functionResponse: {
              name: call.name,
              response: { result }
            }
          });
        }

        contents.push({
          role: 'user',
          parts: responseParts
        });
        continue;
      }

      const rawFinalText = accumulatedText.trim();
      if (!rawFinalText) {
        throw new Error('EMPTY_GEMINI_STREAM');
      }
      const finalText = sanitizeAiOutputText(rawFinalText);

      const handoff = shouldSuggestHandoff(finalText, toolResults);
      const draftResult = [...toolResults].reverse().find((r) => r && r.isCustomTourDraft);
      return {
        reply: finalText,
        suggestions: buildSuggestions(question, toolsUsed, handoff, draftResult, finalText),
        toolsUsed,
        mode: 'gemini_stream',
        handoffSuggested: handoff,
        customTourDraft: draftResult || null
      };
    }

    throw new Error('MAX_TOOL_ROUNDS_EXCEEDED');
  } catch (err) {
    console.warn('[AI_GEMINI_STREAM_FALLBACK]', err.message);
    const fb = await runDeterministicFallback(pool, question, conversationHistory, authUser);
    if (!hasStreamedAnyText) {
      await streamTextInChunks(fb.reply);
    }
    return fb;
  }
}

/**
 * Resolve transport mode, guide inclusion, and intercity distance for itinerary wording & timing.
 */
function resolveTravelContext({ depDestName = '', destName = '', customerTransport = null, clientPrefs = null } = {}) {
  const transportText = [
    customerTransport?.name,
    customerTransport?.service_name,
    customerTransport?.service_type,
    clientPrefs?.transportMode,
    clientPrefs?.transportType,
    clientPrefs?.transportName
  ].filter(Boolean).join(' ');

  const isSelfArranged = Boolean(customerTransport?.isSelfArranged) ||
    /(tự túc|tu tuc|self-arranged|self arranged)/i.test(transportText);

  const isFlight = !isSelfArranged &&
    /(máy bay|may bay|chuyến bay|flight|hàng không|hang khong|vé bay|ve bay|sân bay|san bay)/i.test(transportText);

  const guideRaw = [
    clientPrefs?.guideMode,
    clientPrefs?.guide,
    clientPrefs?.guideLabel
  ].filter(Boolean).join(' ');
  const hasGuide = !(
    clientPrefs?.guideMode === 'self' ||
    clientPrefs?.need_guide === false ||
    clientPrefs?.needGuide === false ||
    clientPrefs?.hasGuide === false ||
    /(tự túc|tu tuc|không cần|khong can|không có|khong co)/i.test(guideRaw)
  );

  let intercityKm = 0;
  if (depDestName && destName && normalizeVi(depDestName) !== normalizeVi(destName)) {
    const depCoord = getPlaceCoordinates(depDestName, depDestName);
    const destCoord = getPlaceCoordinates(destName, destName);
    if (depCoord && destCoord) {
      intercityKm = calculateRouteDistance(depCoord, destCoord, 'intercity')?.distanceKm || 0;
    }
  }

  return {
    isSelfArranged,
    isFlight,
    hasGuide,
    intercityKm,
    isLongDistance: intercityKm >= 350,
    transportSummary: isSelfArranged
      ? 'Khách tự túc phương tiện di chuyển'
      : (isFlight ? 'Di chuyển bằng máy bay' : (customerTransport?.name || customerTransport?.service_name || 'Xe du lịch của công ty'))
  };
}

/**
 * Build realistic Day 1 arrival and Last Day departure activities based on transport, guide, and distance.
 */
function buildArrivalDepartureActs({ phase, depDestName = '', destName = '', travelCtx }) {
  const { isSelfArranged, isFlight, hasGuide, intercityKm, isLongDistance } = travelCtx;
  const guideSuffix = hasGuide ? ' & HDV' : '';
  const vehicleActor = hasGuide ? 'Xe & HDV' : 'Xe du lịch';

  if (phase === 'first_day') {
    if (isSelfArranged) {
      if (depDestName) {
        return [
          { type: 'Di chuyển', name: `Quý khách tự túc phương tiện di chuyển từ ${depDestName} đến ${destName} (chủ động sắp xếp giờ khởi hành)` },
          { type: 'Ăn trưa', name: `Tập trung tại ${destName}, dùng bữa trưa tại nhà hàng địa phương` },
          { type: 'Nghỉ ngơi', name: `Nhận phòng khách sạn tại ${destName} và nghỉ ngơi thư giãn` }
        ];
      }
      return [
        { type: 'Di chuyển', name: `Quý khách tự túc phương tiện di chuyển đến ${destName}` },
        { type: 'Ăn trưa', name: `Dùng bữa trưa tại nhà hàng địa phương ở ${destName}` },
        { type: 'Nghỉ ngơi', name: `Nhận phòng khách sạn tại ${destName} và nghỉ ngơi` }
      ];
    }

    if (isFlight) {
      if (depDestName) {
        return [
          { type: 'Di chuyển', name: `${hasGuide ? 'HDV hỗ trợ đón ' : 'Đón '}Quý khách tại ${depDestName} / sân bay, làm thủ tục đáp chuyến bay đi ${destName}` },
          { type: 'Di chuyển', name: `Đến sân bay ${destName}, ${hasGuide ? 'xe & HDV đón' : 'xe du lịch đón'} Quý khách về khu vực trung tâm` },
          { type: 'Ăn trưa', name: `Dùng bữa trưa tại nhà hàng địa phương ở ${destName}` },
          { type: 'Nghỉ ngơi', name: `Về khách sạn tại ${destName} nhận phòng và nghỉ ngơi thư giãn` }
        ];
      }
      return [
        { type: 'Di chuyển', name: `${vehicleActor} đón Quý khách tại sân bay ${destName}` },
        { type: 'Ăn trưa', name: `Dùng bữa trưa tại nhà hàng địa phương ở ${destName}` },
        { type: 'Nghỉ ngơi', name: `Về khách sạn tại ${destName} nhận phòng và nghỉ ngơi` }
      ];
    }

    if (depDestName) {
      if (isLongDistance) {
        return [
          { type: 'Di chuyển', name: `Xe${guideSuffix} đón Quý khách tại ${depDestName}, khởi hành đi ${destName} (cung đường dài ~${Math.round(intercityKm)} km — khuyến nghị khởi hành từ tối hôm trước hoặc kết hợp chặng bay để kịp lịch trình)` },
          { type: 'Ăn sáng', name: 'Dừng chân dùng điểm tâm sáng trên cung đường di chuyển' },
          { type: 'Ăn trưa', name: `Dùng bữa trưa tại trạm dừng / nhà hàng địa phương theo lộ trình` },
          { type: 'Nghỉ ngơi', name: `Đến ${destName}, về khách sạn nhận phòng và nghỉ ngơi hồi phục sức khỏe` }
        ];
      }
      return [
        { type: 'Di chuyển', name: `Xe${guideSuffix} đón Quý khách tại ${depDestName}, khởi hành đi ${destName}` },
        { type: 'Ăn sáng', name: 'Dừng chân dùng điểm tâm sáng trên cung đường di chuyển' },
        { type: 'Ăn trưa', name: `Đến ${destName}, dùng bữa trưa tại nhà hàng địa phương` },
        { type: 'Nghỉ ngơi', name: `Về khách sạn tại ${destName} nhận phòng và nghỉ ngơi thư giãn` }
      ];
    }

    return [
      { type: 'Di chuyển', name: `${vehicleActor} đón khách và khởi hành đến ${destName}` },
      { type: 'Ăn sáng', name: 'Dùng bữa sáng tại điểm hẹn' },
      { type: 'Ăn trưa', name: `Dùng bữa trưa tại nhà hàng địa phương ở ${destName}` },
      { type: 'Nghỉ ngơi', name: `Về khách sạn tại ${destName} nhận phòng và nghỉ ngơi` }
    ];
  }

  // phase === 'last_day'
  if (isSelfArranged) {
    if (depDestName) {
      return [
        { type: 'Ăn trưa', name: 'Dùng bữa trưa tại nhà hàng địa phương trước khi kết thúc chương trình' },
        { type: 'Di chuyển', name: `Quý khách tự túc phương tiện di chuyển về lại ${depDestName}, kết thúc chuyến đi tốt đẹp` }
      ];
    }
    return [
      { type: 'Ăn trưa', name: 'Dùng bữa trưa tại nhà hàng' },
      { type: 'Di chuyển', name: `Kết thúc chương trình tham quan tại ${destName}, Quý khách tự túc di chuyển về lại điểm xuất phát` }
    ];
  }

  if (isFlight) {
    if (depDestName) {
      return [
        { type: 'Ăn trưa', name: 'Dùng bữa trưa tại nhà hàng địa phương trước khi ra sân bay' },
        { type: 'Di chuyển', name: `${vehicleActor} đưa Quý khách ra sân bay ${destName} làm thủ tục bay về ${depDestName}, kết thúc chuyến đi tốt đẹp` }
      ];
    }
    return [
      { type: 'Ăn trưa', name: 'Dùng bữa trưa tại nhà hàng' },
      { type: 'Di chuyển', name: `${vehicleActor} đưa Quý khách ra sân bay ${destName}, chia tay và hẹn gặp lại Quý khách` }
    ];
  }

  if (depDestName) {
    const distNote = isLongDistance ? ` (chặng đường dài ~${Math.round(intercityKm)} km)` : '';
    return [
      { type: 'Ăn trưa', name: 'Dùng bữa trưa tại nhà hàng địa phương trước khi khởi hành' },
      { type: 'Di chuyển', name: `${hasGuide ? 'HDV cùng Quý khách lên xe' : 'Lên xe'} khởi hành về lại ${depDestName}${distNote}` },
      { type: 'Di chuyển', name: `Về đến ${depDestName}, xe đưa Quý khách về điểm đón ban đầu, kết thúc chuyến đi tốt đẹp` }
    ];
  }

  return [
    { type: 'Ăn trưa', name: 'Dùng bữa trưa tại nhà hàng' },
    { type: 'Di chuyển', name: `${vehicleActor} đưa Quý khách ra sân bay/bến xe, chia tay và hẹn gặp lại Quý khách` }
  ];
}

/**
 * AI Copilot for Tour Itinerary Design & Audit (Support Office Staff)
 * Supports Departure/Pickup origin, Single Destination tours and Multi-Destination routes.
 */
async function copilotTourDesign({
  action = 'audit',
  destinationName = '',
  destinationsList = [],
  departureDestination = null,
  daysCount = 3,
  days = [],
  availablePlaces = [],
  availableHotels = [],
  availableTransports = [],
  minimumPax = 15,
  attempt = 0,
  shuffle = false,
  randomSeed = null,
  isCustomTour = false,
  customerPlaces = [],
  customerHotel = null,
  customerTransport = null,
  clientPrefs = null,
  tourStyle = '',
  customPrompt = '',
  targetBudget = 0
}) {
  const normDest = normalizeVi(destinationName || '');
  const activeDestList = Array.isArray(destinationsList) && destinationsList.length > 0
    ? destinationsList
    : (destinationName ? [{ destination_id: '', destination_name: destinationName }] : []);

  const depDest = departureDestination && typeof departureDestination === 'object' && departureDestination.destination_name
    ? departureDestination
    : (departureDestination && typeof departureDestination === 'string' && departureDestination.trim()
        ? { destination_id: '', destination_name: departureDestination.trim() }
        : null);

  const destLabels = activeDestList.map(d => d.destination_name);
  const routeLabel = depDest
    ? `${depDest.destination_name} - ${destLabels.join(' - ')}${daysCount > 1 ? ` - ${depDest.destination_name}` : ''}`
    : destLabels.join(' - ');

  const allowedCitiesNorm = [
    ...(depDest ? [normalizeVi(depDest.destination_name)] : []),
    ...activeDestList.map(d => normalizeVi(d.destination_name))
  ];

  // 1. RULE-BASED AUDIT ENGINE & DISTANCE MATRIX CALCULATION
  if (action === 'audit') {
    const issues = [];
    const dayDistanceMetrics = [];

    // Danh sách từ khóa địa danh lớn để phát hiện lệch tỉnh thành
    const CITY_KEYWORDS = [
      { city: 'Hồ Chí Minh', regex: /(ben thanh|suoi tien|dam sen|pho di bo nguyen hue|dinh doc lap|nha tho duc ba|cho ben thanh)/i },
      { city: 'Hà Nội', regex: /(ho guom|ho tay|chua mot cot|lang bac|van mieu|hoa lo|dong xuan)/i },
      { city: 'Đà Nẵng', regex: /(ba na|cau vang|ngu hanh son|linh ung|son tra|my khe)/i },
      { city: 'Đà Lạt', regex: /(langbiang|xuan huong|tuyen lam|datanla|thung lung tinh yeu|samten hills)/i },
      { city: 'Nha Trang', regex: /(ponagar|hon mun|vinwonders nha trang|i-resort|chua long son)/i },
      { city: 'Phú Quốc', regex: /(hon thom|safari phu quoc|grand world|bai sao|dinh cau)/i },
      { city: 'Sapa', regex: /(fansipan|cat cat|o quy ho|ham rong)/i },
      { city: 'Hạ Long', regex: /(vinh ha long|hang sung sot|dao ti top|tuan chau)/i },
      { city: 'Ninh Bình', regex: /(trang an|tam coc|bai dinh|hang mua)/i },
      { city: 'Huế', regex: /(dai noi|thien mu|lang khai dinh|song huong)/i },
      { city: 'Phan Thiết', regex: /(doi cat bay|bau trang|suoi tien phan thiet|lang chai mui ne|lau dai ruou vang)/i },
      { city: 'Cần Thơ', regex: /(cho noi cai rang|ben ninh kieu|thien vien truc lam phuong nam)/i },
      { city: 'Phú Yên', regex: /(ghenh da dia|bai xep|hai dang dai lanh|vung ro)/i },
      { city: 'Quy Nhơn', regex: /(ky co|eo gio|hon kho|thap doi quy nhon)/i }
    ];

    for (let index = 0; index < days.length; index++) {
      const day = days[index];
      const dNum = day.dayIndex || (index + 1);
      const acts = Array.isArray(day.activities) ? day.activities : [];
      let tourDayStartDest = day.start_destination_id;
      let tourDayEndDest = day.end_destination_id;
      let sightseeingCount = 0;

      // Phân tích ma trận khoảng cách & thời gian di chuyển các chặng trong ngày
      const isReturnToDep = depDest && tourDayEndDest && String(tourDayEndDest) === String(depDest.destination_id);
      const endDestObj = activeDestList.find(d => String(d.destination_id) === String(tourDayEndDest));
      const startDestObj = activeDestList.find(d => String(d.destination_id) === String(tourDayStartDest));
      const dayDestObj = (isReturnToDep ? (startDestObj || activeDestList[activeDestList.length - 1]) : (endDestObj || startDestObj)) || activeDestList[0];
      const legFromName = (!isReturnToDep && startDestObj && endDestObj && String(startDestObj.destination_id) !== String(endDestObj.destination_id))
        ? startDestObj.destination_name
        : (depDest?.destination_name || '');
      const legAnalysis = await analyzeDayLegsAsync(acts, dayDestObj?.destination_name || routeLabel, legFromName);
      dayDistanceMetrics.push({
        dayIndex: dNum,
        totalKm: legAnalysis.totalKm,
        totalMinutes: legAnalysis.totalMinutes,
        intercityTransfer: legAnalysis.intercityTransfer,
        legs: legAnalysis.legs
      });

      // Cảnh báo nếu có chặng quá xa hoặc ngày di chuyển quá tải
      if (legAnalysis.warnings && legAnalysis.warnings.length > 0) {
        legAnalysis.warnings.forEach(w => {
          issues.push({
            dayIndex: dNum,
            severity: 'warning',
            type: 'distance_warning',
            title: w.type === 'day_travel_overload' ? 'Quãng đường di chuyển trong ngày khá dài' : 'Cung đường di chuyển liên điểm xa',
            message: w.message,
            distanceKm: w.distanceKm || w.totalKm
          });
        });
      }

      // Kiểm tra xung đột thời gian HH:mm giữa 2 điểm tham quan liên tiếp so với thời gian di chuyển ước tính
      if (Array.isArray(legAnalysis.legs) && legAnalysis.legs.length > 0) {
        const parseActTime = (name) => {
          const m = String(name || '').trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{2})?/);
          return m ? Number(m[1]) * 60 + Number(m[2] || 0) : null;
        };
        legAnalysis.legs.forEach(leg => {
          const t1 = parseActTime(acts[leg.fromIndex]?.name);
          const t2 = parseActTime(acts[leg.toIndex]?.name);
          if (t1 !== null && t2 !== null && t2 > t1) {
            const gapMins = t2 - t1;
            if (leg.durationMinutes >= 20 && gapMins < leg.durationMinutes) {
              issues.push({
                dayIndex: dNum,
                severity: 'warning',
                type: 'time_conflict',
                title: 'Thời gian di chuyển sát giờ',
                message: `Chặng "${leg.fromName}" → "${leg.toName}" mất khoảng ${leg.formattedDuration} chạy xe, nhưng lịch chỉ cách nhau ${gapMins} phút (${Math.floor(t1 / 60)}:${String(t1 % 60).padStart(2, '0')} → ${Math.floor(t2 / 60)}:${String(t2 % 60).padStart(2, '0')}). Nên nới giãn khung giờ.`
              });
            }
          }
        });
      }

      acts.forEach(act => {
        const actName = act.name || '';
        const normActName = normalizeVi(actName);
        if (act.type === 'Tham quan') sightseeingCount++;

        // Kiểm tra place_id với danh sách places
        if (act.place_id && availablePlaces.length > 0) {
          const matchedPlace = availablePlaces.find(p => String(p.place_id) === String(act.place_id));
          if (matchedPlace && matchedPlace.destination_id) {
            // Hợp lệ nếu điểm tham quan thuộc start_destination_id hoặc end_destination_id của ngày đó
            const placeDestStr = String(matchedPlace.destination_id);
            const matchStart = tourDayStartDest && placeDestStr === String(tourDayStartDest);
            const matchEnd = tourDayEndDest && placeDestStr === String(tourDayEndDest);
            if ((tourDayStartDest || tourDayEndDest) && !matchStart && !matchEnd) {
              issues.push({
                dayIndex: dNum,
                severity: 'error',
                type: 'location_mismatch',
                title: 'Sai lệch địa phương trong ngày',
                message: `Điểm tham quan "${actName}" có mã vùng không thuộc điểm đến Ngày ${dNum}. Vui lòng kiểm tra lại để tránh nhầm tuyến.`
              });
            }
          }
        }

        // Kiểm tra từ khóa địa danh chéo: nếu từ khóa thuộc một tỉnh mà KHÔNG NẰM TRONG TOÀN BỘ TUYẾN TOUR
        for (const kw of CITY_KEYWORDS) {
          const kwNorm = normalizeVi(kw.city);
          const isCityInRoute = allowedCitiesNorm.some(cn => cn.includes(kwNorm) || kwNorm.includes(cn)) ||
            (normDest && (normDest.includes(kwNorm) || kwNorm.includes(normDest)));

          if (!isCityInRoute) {
            if (kw.regex.test(actName) || kw.regex.test(normActName)) {
              issues.push({
                dayIndex: dNum,
                severity: 'error',
                type: 'location_mismatch',
                title: 'Địa điểm không cùng tuyến tour',
                message: `Phát hiện "${actName}" thuộc khu vực ${kw.city}, không nằm trên tuyến tour (${routeLabel}). Việc di chuyển đến địa điểm này là bất khả thi trong lịch trình.`
              });
            }
          }
        }
      });

      // Kiểm tra mật độ hoạt động
      if (sightseeingCount >= 5) {
        issues.push({
          dayIndex: dNum,
          severity: 'warning',
          type: 'overload',
          title: 'Lịch trình quá dày',
          message: `Ngày ${dNum} có tới ${sightseeingCount} điểm tham quan. Khách du lịch sẽ phải di chuyển vội vàng, dễ mệt mỏi và không có đủ thời gian trải nghiệm.`
        });
      }

      // Kiểm tra các công viên lớn cần nhiều thời gian
      const hasBigPark = acts.some(a => /(vinwonders|sun world|ba na|safari|fansipan|grand world)/i.test(a.name || ''));
      if (hasBigPark && sightseeingCount >= 3) {
        issues.push({
          dayIndex: dNum,
          severity: 'warning',
          type: 'pacing',
          title: 'Xung đột thời gian vui chơi',
          message: `Ngày ${dNum} có khu vui chơi quy mô lớn cần từ 5 - 8 tiếng trải nghiệm. Không nên xếp thêm nhiều điểm tham quan khác trong cùng ngày này.`
        });
      }

      // Kiểm tra nơi lưu trú cho ngày qua đêm
      if (index < days.length - 1 && (!day.accommodation || !day.accommodation.name)) {
        issues.push({
          dayIndex: dNum,
          severity: 'info',
          type: 'hotel_missing',
          title: 'Chưa chọn nơi lưu trú',
          message: `Ngày ${dNum} là ngày qua đêm nhưng chưa chọn khách sạn đối tác lưu trú.`
        });
      }
    }

    // Kiểm tra tính đầy đủ cho Tour Riêng (Custom Tour): Đảm bảo không bỏ sót điểm khách đã chọn và chốt báo giá
    if (isCustomTour && Array.isArray(customerPlaces) && customerPlaces.length > 0) {
      const allTimelineActNames = [];
      days.forEach(d => {
        (d.activities || []).forEach(a => {
          if (a.name) allTimelineActNames.push(normalizeVi(a.name));
        });
      });

      customerPlaces.forEach(cp => {
        const cpName = cp.name || cp.place_name || cp.auto_text || '';
        const normCpName = normalizeVi(cpName);
        if (normCpName) {
          const isIncluded = allTimelineActNames.some(actName => actName.includes(normCpName) || normCpName.includes(actName));
          if (!isIncluded) {
            issues.push({
              dayIndex: 0,
              severity: 'warning',
              type: 'customer_place_missing',
              title: 'Chưa xếp điểm khách đã chọn',
              message: `Khách hàng đã chọn và chốt báo giá điểm "${cpName}", nhưng hiện chưa thấy xuất hiện trong lịch trình các ngày.`
            });
          }
        }
      });
    }

    // Đối chiếu khách sạn đã chốt cho Tour Riêng (nếu khách chốt khách sạn cụ thể)
    const lockedCustHotelName = customerHotel?.name || customerHotel?.service_name || '';
    const normLockedHotel = normalizeVi(lockedCustHotelName);
    const isSpecificLockedHotel = Boolean(
      isCustomTour &&
      normLockedHotel &&
      !/(tu tuc|cong ty tu sap xep|theo yeu cau|khong chon|chua chon)/.test(normLockedHotel)
    );
    if (isSpecificLockedHotel) {
      const cleanLockedHotel = normLockedHotel.replace(/\s*\(hoac tuong duong\)\s*/g, '').trim();
      for (let index = 0; index < days.length; index++) {
      const day = days[index];
        if (index < days.length - 1 && day.accommodation?.name) {
          const dayHotelNorm = normalizeVi(day.accommodation.name).replace(/\s*\(hoac tuong duong\)\s*/g, '').trim();
          const sameId = customerHotel?.service_id && day.accommodation?.service_id && String(customerHotel.service_id) === String(day.accommodation.service_id);
          const sameName = dayHotelNorm && cleanLockedHotel && (dayHotelNorm.includes(cleanLockedHotel) || cleanLockedHotel.includes(dayHotelNorm));
          if (!sameId && !sameName) {
            issues.push({
              dayIndex: day.dayIndex || (index + 1),
              severity: 'warning',
              type: 'customer_hotel_mismatch',
              title: 'Khách sạn chưa khớp báo giá đã chốt',
              message: `Ngày ${day.dayIndex || (index + 1)} đang chọn "${day.accommodation.name}", khác với khách sạn đã chốt với khách là "${lockedCustHotelName}".`
            });
          }
        }
      }
    }

    let aiReviewText = '';
    const ai = createGeminiClient();
    if (ai) {
      try {
        const customAuditContext = isCustomTour ? [
          clientPrefs?.pickup_location ? `- Điểm đón & Giờ đón thật của khách: ${clientPrefs.pickup_location}${clientPrefs?.departure_time ? ` (${clientPrefs.departure_time})` : ''}` : '',
          clientPrefs?.participantBreakdown ? `- Cơ cấu đoàn khách: ${clientPrefs.participantBreakdown.adults || 0} Người lớn, ${clientPrefs.participantBreakdown.children || 0} Trẻ em, ${clientPrefs.participantBreakdown.toddlers || 0} Trẻ nhỏ, ${clientPrefs.participantBreakdown.infants || 0} Em bé` : '',
          clientPrefs?.note ? `- Ghi chú đặc biệt của khách: ${clientPrefs.note}` : ''
        ].filter(Boolean).join('\n') : '';

        const prompt = `Bạn là Chuyên gia Điều hành & Thẩm định Thiết kế Tour tại TravelVN.
Hãy đánh giá ngắn gọn lịch trình tour sau đây dành cho nhân viên điều hành tour (tối đa 4 câu):
- Tuyến tour: ${routeLabel}
- Số ngày: ${days.length} ngày${customAuditContext ? `\n${customAuditContext}` : ''}
- Lịch trình các ngày và cự ly di chuyển ước tính:
${days.map((d, idx) => {
  const metric = dayDistanceMetrics[idx];
  const distInfo = metric && metric.totalKm > 0 ? ` [Khoảng cách di chuyển: ~${metric.totalKm} km (~${metric.totalMinutes} phút ô tô)]` : '';
  const legDetails = metric && metric.legs && metric.legs.length > 0
    ? ` (Cung đường: ${metric.legs.map(l => `${l.fromName} ➔ ${l.toName}: ${l.distanceKm}km`).join(', ')})`
    : '';
  return `Ngày ${d.dayIndex}: ${d.route_title || ''}${distInfo} (Khách sạn: ${d.accommodation?.name || 'Chưa chọn'})\n- Hoạt động: ${(d.activities || []).map(a => a.name).join(', ')}${legDetails}`;
}).join('\n')}

Hãy nhận xét súc tích về tính khả thi, khoảng cách di chuyển giữa các điểm tham quan, phân bổ thời gian hợp lý${isCustomTour ? ', mức độ phù hợp với cơ cấu đoàn khách & ghi chú riêng' : ''} và đưa ra lời khuyên tối ưu cung đường. Văn phong lịch sự, tích cực.`;
        
        const geminiRes = await callGeminiWithRetry(ai, {
          model: DEFAULT_MODEL,
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          config: { temperature: 0.3 }
        });
        aiReviewText = (geminiRes.text || '').trim();
      } catch (geminiErr) {
        console.warn('Gemini review fallback:', geminiErr.message);
      }
    }

    if (!aiReviewText) {
      if (issues.length === 0) {
        aiReviewText = `Lịch trình tour ${routeLabel} được phân bổ khoa học, cự ly di chuyển giữa các điểm tham quan hợp lý, đảm bảo sức khỏe và trải nghiệm thư giãn cho du khách.`;
      } else {
        aiReviewText = `Hệ thống ghi nhận một số điểm cần điều chỉnh về địa phương hoặc cự ly di chuyển. Nhân viên vui lòng xem chi tiết cảnh báo bên dưới để tối ưu trước khi gửi quản lý hoặc khách hàng.`;
      }
    }

    return {
      action: 'audit',
      overallStatus: issues.some(i => i.severity === 'error') ? 'error' : (issues.some(i => i.severity === 'warning') ? 'warning' : 'good'),
      summary: issues.length === 0 ? 'Lịch trình rất tốt, cung đường tối ưu và không phát hiện lỗi!' : `Phát hiện ${issues.length} lưu ý về lịch trình & cự ly di chuyển.`,
      issues,
      aiReview: aiReviewText,
      dayDistances: dayDistanceMetrics
    };
  }

  // 2. SMART ITINERARY SUGGESTION ENGINE (DEPARTURE ORIGIN + ROUTE)
  if (action === 'suggest') {
    // Xây dựng kế hoạch phân bổ ngày cho từng tỉnh
    const daysPlan = [];
    const numDests = activeDestList.length > 0 ? activeDestList.length : 1;
    const baseDays = Math.floor(daysCount / numDests);
    let remainder = daysCount % numDests;

    let currentDayIndex = 1;
    activeDestList.forEach((dest, dIdx) => {
      const count = baseDays + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder--;

      for (let i = 0; i < count; i++) {
        const isFirstDayOfTour = (currentDayIndex === 1);
        const isLastDayOfTour = (currentDayIndex === daysCount);
        const isTransfer = (i === 0 && dIdx > 0);
        const prevDest = isTransfer ? activeDestList[dIdx - 1] : null;

        let startDestId = dest.destination_id;
        let endDestId = dest.destination_id;
        let routeTitle = `${dest.destination_name} - Ngày ${i + 1}`;

        if (isFirstDayOfTour) {
          if (depDest && depDest.destination_id) {
            startDestId = depDest.destination_id;
            endDestId = dest.destination_id;
            routeTitle = `${depDest.destination_name} - ${dest.destination_name}`;
          } else if (depDest && depDest.destination_name) {
            routeTitle = `${depDest.destination_name} - ${dest.destination_name}`;
          }
        } else if (isLastDayOfTour && daysCount > 1) {
          if (depDest && depDest.destination_id) {
            startDestId = dest.destination_id;
            endDestId = depDest.destination_id;
            routeTitle = `${dest.destination_name} - ${depDest.destination_name}`;
          } else if (depDest && depDest.destination_name) {
            routeTitle = `${dest.destination_name} - ${depDest.destination_name}`;
          }
        } else if (isTransfer && prevDest) {
          startDestId = prevDest.destination_id;
          endDestId = dest.destination_id;
          routeTitle = `${prevDest.destination_name} - ${dest.destination_name}`;
        }

        daysPlan.push({
          dayIndex: currentDayIndex,
          destId: dest.destination_id,
          destName: dest.destination_name,
          startDestId,
          endDestId,
          routeTitle,
          isFirstDayOfTour,
          isLastDayOfTour,
          isTransferDay: isTransfer,
          prevDest,
          depDest
        });
        currentDayIndex++;
      }
    });

    // =========================================================================
    // PHÂN HỆ A: THIẾT KẾ TOUR RIÊNG (CUSTOM TOUR)
    // Giữ nguyên 100% các điểm tham quan, khách sạn & xe khách đã chốt báo giá.
    // Tự động tối ưu thứ tự di chuyển theo cự ly gần nhất (Nearest Neighbor) & phân bổ vào các ngày.
    // =========================================================================
    if (isCustomTour && Array.isArray(customerPlaces) && customerPlaces.length > 0) {
      const cleanCustomerPlaces = customerPlaces.map(p => ({
        place_id: p.place_id || null,
        destination_id: p.destination_id || null,
        name: p.auto_text || p.name || p.place_name || '',
        price: Number(p.price || p.estimated_price || 0)
      })).filter(p => p.name.trim().length > 0);

      const isFoodItem = (p) => {
        const name = normalizeVi(p.name || '');
        return /(nem nuong|hai san|quan an|nha hang|quan lau|bun ca|bun bo|lau bo|lau ga|bun quay|banh can|banh canh|cafe|ca phe)/i.test(name);
      };

      const isNightItem = (p) => {
        const name = normalizeVi(p.name || '');
        return /(cho dem|pho di bo|am phu)/i.test(name);
      };

      const custNightPlaces = cleanCustomerPlaces.filter(isNightItem);
      const custFoodPlaces = cleanCustomerPlaces.filter(isFoodItem);
      const custSightseeingPlaces = cleanCustomerPlaces.filter(p => !isFoodItem(p) && !isNightItem(p));

      // Sắp xếp các điểm tham quan theo cự ly gần nhất (Nearest Neighbor, ưu tiên xuất phát từ hướng nơi đón)
      const reverseDirection = Boolean(shuffle && attempt % 2 === 1);
      const sortedSightseeing = sortPlacesByProximity(
        custSightseeingPlaces,
        activeDestList[0]?.destination_name || destinationName,
        reverseDirection,
        depDest?.destination_name || ''
      );

      // Khách sạn lưu trú đã chốt trong báo giá
      let lockedHotel = null;
      const isCustHotelSelf = Boolean(
        customerHotel?.isSelfArranged ||
        String(customerHotel?.name || '').toLowerCase().includes('tự túc')
      );
      if (!isCustHotelSelf && customerHotel && (customerHotel.name || customerHotel.service_name)) {
        lockedHotel = {
          service_id: customerHotel.service_id || customerHotel.id || null,
          name: `${customerHotel.name || customerHotel.service_name} (hoặc tương đương)`,
          price: Number(customerHotel.price || customerHotel.pricePerNight || customerHotel.base_cost || 0)
        };
      } else if (!isCustHotelSelf && availableHotels.length > 0) {
        const destHotel = availableHotels.find(h => !activeDestList[0]?.destination_id || String(h.destination_id) === String(activeDestList[0].destination_id)) || availableHotels[0];
        lockedHotel = {
          service_id: destHotel.service_id,
          name: `${destHotel.service_name} (hoặc tương đương)`,
          price: Number(destHotel.base_cost || 900000)
        };
      }

      // Phân bổ danh sách sightseeing places vào các ngày
      const numDays = daysPlan.length;
      const daySightseeingBuckets = Array.from({ length: numDays }, () => []);

      if (numDays === 1) {
        daySightseeingBuckets[0] = [...sortedSightseeing];
      } else {
        const pool = [...sortedSightseeing];
        if (pool.length <= numDays) {
          // Ít điểm: phân đều từ ngày 1 trở đi, ưu tiên các ngày giữa
          for (let d = 0; d < numDays && pool.length > 0; d++) {
            daySightseeingBuckets[d].push(pool.shift());
          }
        } else {
          // Phân phối cân bằng:
          // Ngày 1: nhận 1 - 2 điểm
          const d1Count = Math.min(2, Math.max(1, Math.floor(pool.length / numDays)));
          daySightseeingBuckets[0] = pool.splice(0, d1Count);

          // Ngày cuối: nhận 1 điểm nếu còn đủ điểm cho ngày giữa
          const lastCount = pool.length >= (numDays - 1) ? 1 : 0;
          const lastDayPlaces = pool.splice(pool.length - lastCount, lastCount);

          // Các điểm còn lại chia đều cho các ngày giữa (từ index 1 đến numDays - 2)
          let midIdx = 1;
          while (pool.length > 0) {
            daySightseeingBuckets[midIdx].push(pool.shift());
            if (numDays > 2) {
              midIdx++;
              if (midIdx >= numDays - 1) midIdx = 1;
            }
          }

          if (lastDayPlaces.length > 0) {
            daySightseeingBuckets[numDays - 1].push(...lastDayPlaces);
          }
        }
      }

      let foodPtr = 0;
      let nightPtr = 0;

      const suggestedDays = [];
      daysPlan.forEach((dp, dayIdx) => {
        const dayActs = [];
        const isOvernight = !dp.isLastDayOfTour;
        const travelCtx = resolveTravelContext({
          depDestName: dp.depDest?.destination_name || '',
          destName: dp.destName,
          customerTransport,
          clientPrefs
        });

        if (dp.isFirstDayOfTour) {
          // Ngày 1: Đón khách / tự túc / bay, di chuyển, ăn trưa, nhận phòng
          dayActs.push(...buildArrivalDepartureActs({
            phase: 'first_day',
            depDestName: dp.depDest?.destination_name || '',
            destName: dp.destName,
            travelCtx
          }));

          const dayPlaces = daySightseeingBuckets[dayIdx] || [];
          dayPlaces.forEach(p => {
            dayActs.push({
              type: 'Tham quan',
              name: p.name,
              place_id: p.place_id,
              price: p.price
            });
          });

          if (foodPtr < custFoodPlaces.length) {
            const fItem = custFoodPlaces[foodPtr++];
            dayActs.push({ type: 'Ăn tối', name: `Thưởng thức ẩm thực ${fItem.name}`, place_id: fItem.place_id || null, price: fItem.price });
          } else {
            dayActs.push({ type: 'Ăn tối', name: `Thưởng thức ẩm thực đặc sản tại ${dp.destName}` });
          }

          if (nightPtr < custNightPlaces.length) {
            const nItem = custNightPlaces[nightPtr++];
            dayActs.push({ type: 'Nghỉ ngơi', name: `Tự do dạo ${nItem.name}, khám phá phố đi bộ và ngắm cảnh ${dp.destName} về đêm`, place_id: nItem.place_id || null, price: nItem.price || 0 });
          } else {
            dayActs.push({ type: 'Nghỉ ngơi', name: `Tự do dạo chợ đêm, phố đi bộ và khám phá vẻ đẹp ${dp.destName} về đêm` });
          }

        } else if (dp.isLastDayOfTour && dp.dayIndex > 1) {
          // Ngày cuối: Ăn sáng, trả phòng, tham quan sáng, mua sắm đặc sản, ăn trưa & tiễn khách
          dayActs.push({ type: 'Ăn sáng', name: `Dùng điểm tâm sáng tại khách sạn ${dp.destName} và làm thủ tục trả phòng` });

          const dayPlaces = daySightseeingBuckets[dayIdx] || [];
          dayPlaces.forEach(p => {
            dayActs.push({
              type: 'Tham quan',
              name: p.name,
              place_id: p.place_id,
              price: p.price
            });
          });

          dayActs.push({ type: 'Tham quan', name: `Ghé trung tâm đặc sản hoặc chợ địa phương tham quan và mua sắm quà lưu niệm ${dp.destName}` });

          dayActs.push(...buildArrivalDepartureActs({
            phase: 'last_day',
            depDestName: dp.depDest?.destination_name || '',
            destName: dp.destName,
            travelCtx
          }));

        } else if (dp.isTransferDay && dp.prevDest) {
          // Ngày chuyển tỉnh
          dayActs.push({ type: 'Ăn sáng', name: `Dùng bữa sáng tại khách sạn ${dp.prevDest.destination_name} và làm thủ tục trả phòng` });
          dayActs.push({ type: 'Di chuyển', name: `Khởi hành từ ${dp.prevDest.destination_name} di chuyển đến ${dp.destName}` });
          dayActs.push({ type: 'Ăn trưa', name: `Đến ${dp.destName}, dùng bữa trưa tại nhà hàng địa phương` });
          dayActs.push({ type: 'Nghỉ ngơi', name: `Về khách sạn tại ${dp.destName} nhận phòng và nghỉ ngơi ngắn` });

          const dayPlaces = daySightseeingBuckets[dayIdx] || [];
          dayPlaces.forEach(p => {
            dayActs.push({
              type: 'Tham quan',
              name: p.name,
              place_id: p.place_id,
              price: p.price
            });
          });

          if (foodPtr < custFoodPlaces.length) {
            const fItem = custFoodPlaces[foodPtr++];
            dayActs.push({ type: 'Ăn tối', name: `Thưởng thức ẩm thực ${fItem.name}`, place_id: fItem.place_id || null, price: fItem.price });
          } else {
            dayActs.push({ type: 'Ăn tối', name: `Thưởng thức ẩm thực đặc sản tại ${dp.destName}` });
          }

          if (nightPtr < custNightPlaces.length) {
            const nItem = custNightPlaces[nightPtr++];
            dayActs.push({ type: 'Nghỉ ngơi', name: `Tự do dạo ${nItem.name}, ngắm cảnh đêm lung linh tại ${dp.destName}`, place_id: nItem.place_id || null, price: nItem.price || 0 });
          } else {
            dayActs.push({ type: 'Nghỉ ngơi', name: `Tự do dạo phố, ngắm cảnh đêm lung linh tại ${dp.destName}` });
          }

        } else {
          // Ngày trọn vẹn ở điểm đến
          dayActs.push({ type: 'Ăn sáng', name: 'Dùng bữa sáng buffet tại khách sạn' });

          const dayPlaces = daySightseeingBuckets[dayIdx] || [];
          if (dayPlaces.length >= 2) {
            dayActs.push({
              type: 'Tham quan',
              name: dayPlaces[0].name,
              place_id: dayPlaces[0].place_id,
              price: dayPlaces[0].price
            });

            if (foodPtr < custFoodPlaces.length) {
              const fItem = custFoodPlaces[foodPtr++];
              dayActs.push({ type: 'Ăn trưa', name: `Dùng bữa trưa thưởng thức đặc sản ${fItem.name}`, place_id: fItem.place_id || null, price: fItem.price });
            } else {
              dayActs.push({ type: 'Ăn trưa', name: `Dùng bữa trưa tại nhà hàng địa phương, thưởng thức đặc sản ${dp.destName}` });
            }
            dayActs.push({ type: 'Nghỉ ngơi', name: 'Nghỉ ngơi ngắn tại nhà hàng hoặc xe du lịch' });

            for (let pIdx = 1; pIdx < dayPlaces.length; pIdx++) {
              dayActs.push({
                type: 'Tham quan',
                name: dayPlaces[pIdx].name,
                place_id: dayPlaces[pIdx].place_id,
                price: dayPlaces[pIdx].price
              });
            }
          } else if (dayPlaces.length === 1) {
            dayActs.push({
              type: 'Tham quan',
              name: dayPlaces[0].name,
              place_id: dayPlaces[0].place_id,
              price: dayPlaces[0].price
            });

            if (foodPtr < custFoodPlaces.length) {
              const fItem = custFoodPlaces[foodPtr++];
              dayActs.push({ type: 'Ăn trưa', name: `Dùng bữa trưa thưởng thức đặc sản ${fItem.name}`, place_id: fItem.place_id || null, price: fItem.price });
            } else {
              dayActs.push({ type: 'Ăn trưa', name: `Dùng bữa trưa tại nhà hàng địa phương, thưởng thức đặc sản ${dp.destName}` });
            }
            dayActs.push({ type: 'Nghỉ ngơi', name: 'Nghỉ ngơi ngắn tại nhà hàng hoặc xe du lịch' });
          } else {
            dayActs.push({ type: 'Tham quan', name: `Khám phá các cảnh quan thiên nhiên và trải nghiệm tự do tại ${dp.destName}` });
            dayActs.push({ type: 'Ăn trưa', name: `Dùng bữa trưa tại nhà hàng địa phương, thưởng thức đặc sản ${dp.destName}` });
            dayActs.push({ type: 'Nghỉ ngơi', name: 'Nghỉ ngơi ngắn tại khách sạn' });
          }

          if (foodPtr < custFoodPlaces.length) {
            const fItem = custFoodPlaces[foodPtr++];
            dayActs.push({ type: 'Ăn tối', name: `Thưởng thức ẩm thực ${fItem.name}`, place_id: fItem.place_id || null, price: fItem.price });
          } else {
            dayActs.push({ type: 'Ăn tối', name: `Thưởng thức bữa tối ấm cúng tại nhà hàng địa phương ${dp.destName}` });
          }

          if (nightPtr < custNightPlaces.length) {
            const nItem = custNightPlaces[nightPtr++];
            dayActs.push({ type: 'Nghỉ ngơi', name: `Tự do dạo ${nItem.name}, thưởng thức cà phê và ngắm cảnh ${dp.destName} về đêm`, place_id: nItem.place_id || null, price: nItem.price || 0 });
          } else {
            dayActs.push({ type: 'Nghỉ ngơi', name: `Tự do dạo chợ đêm, phố đi bộ hoặc thưởng thức cà phê và ngắm cảnh ${dp.destName} về đêm` });
          }
        }

        suggestedDays.push({
          dayIndex: dp.dayIndex,
          start_destination_id: dp.startDestId,
          end_destination_id: dp.endDestId,
          route_title: dp.routeTitle,
          activities: dayActs,
          accommodation: isOvernight ? lockedHotel : null
        });
      });

      // Tính toán cự ly & thời gian di chuyển thực tế (OSRM) cho các ngày gợi ý
      const dayDistances = await Promise.all(suggestedDays.map(async d => {
        const isRet = depDest && d.end_destination_id && String(d.end_destination_id) === String(depDest.destination_id);
        const dest = (isRet
          ? activeDestList.find(x => String(x.destination_id) === String(d.start_destination_id))
          : activeDestList.find(x => String(x.destination_id) === String(d.end_destination_id))) || activeDestList[0];
        const legAnalysis = await analyzeDayLegsAsync(d.activities, dest?.destination_name || routeLabel, depDest?.destination_name || '');
        return {
          dayIndex: d.dayIndex,
          totalKm: legAnalysis.totalKm,
          totalMinutes: legAnalysis.totalMinutes,
          intercityTransfer: legAnalysis.intercityTransfer,
          legs: legAnalysis.legs
        };
      }));

      // Nâng cấp văn phong, khung giờ thực tế theo giờ đón & lưu ý đoàn bằng Gemini AI (giữ nguyên 100% địa điểm & khách sạn đã khóa)
      const pickupLocationText = clientPrefs?.pickup_location || (depDest ? depDest.destination_name : 'Điểm hẹn');
      const depTimeText = clientPrefs?.departure_time || '06:00';
      const custNoteText = clientPrefs?.note || '';
      const paxInfo = clientPrefs?.participantBreakdown
        ? `${clientPrefs.participantBreakdown.adults || 0} Người lớn, ${clientPrefs.participantBreakdown.children || 0} Trẻ em, ${clientPrefs.participantBreakdown.toddlers || 0} Trẻ nhỏ, ${clientPrefs.participantBreakdown.infants || 0} Em bé`
        : '';

      let customTourName = `Tour Riêng: ${routeLabel} ${daysCount}N${Math.max(1, daysCount - 1)}Đ`;
      let customTourDesc = `Hành trình du lịch thiết kế riêng cho Quý khách theo đúng các điểm tham quan và dịch vụ đã chốt báo giá. Cung đường di chuyển được AI sắp xếp tối ưu, thuận tiện nhất.`;
      let customHighlights = cleanCustomerPlaces.slice(0, 4).map(p => p.name);
      let finalCustomDays = suggestedDays;

      const customTravelCtx = resolveTravelContext({
        depDestName: depDest?.destination_name || '',
        destName: activeDestList[0]?.destination_name || destinationName,
        customerTransport,
        clientPrefs
      });
      const aiCustom = createGeminiClient();
      if (aiCustom) {
        try {
          const customPromptText = `Bạn là Chuyên gia Thiết kế Lịch trình Tour Riêng cao cấp tại TravelVN.
Hãy hoàn thiện lời văn, gắn khung giờ cụ thể (HH:mm - ...) cho lịch trình khung dưới đây mà TUYỆT ĐỐI GIỮ NGUYÊN toàn bộ place_id, price và accommodation của từng ngày.
QUY TẮC BẮT BUỘC:
1. Các hoạt động trong từng ngày PHẢI xếp theo thứ tự thời gian tăng dần từ sáng → trưa → chiều → tối (VD: 06:00 → 08:30 → 12:00 → 14:30 → 18:30 → 20:00), tuyệt đối không xếp giờ buổi chiều đứng trước buổi sáng.
2. TUYỆT ĐỐI TÔN TRỌNG TRẠNG THÁI PHƯƠNG TIỆN & HDV:
   - Phương tiện khách chốt: ${customTravelCtx.transportSummary}${customTravelCtx.isSelfArranged ? ' (TUYỆT ĐỐI KHÔNG viết "Xe & HDV đón khách" hay "lên xe khởi hành về", phải giữ đúng tinh thần khách tự túc phương tiện)' : ''}
   - Hướng dẫn viên: ${customTravelCtx.hasGuide ? 'Có HDV đồng hành' : 'Khách tự túc / Không có HDV riêng (TUYỆT ĐỐI KHÔNG ghi "HDV" hay "& HDV" vào lịch trình)'}${customTravelCtx.isLongDistance && !customTravelCtx.isFlight && !customTravelCtx.isSelfArranged ? `\n   - Lưu ý chặng đường dài (~${Math.round(customTravelCtx.intercityKm)} km): Không gượng ép giờ đi xe 6 tiếng tới nơi ngay buổi trưa nếu không hợp lý, giữ nguyên ghi chú khuyến nghị khởi hành sớm hoặc bay.` : ''}
- Tuyến tour: ${routeLabel} (${daysCount} ngày)
- Điểm đón & Giờ đón khách thật: ${pickupLocationText} lúc ${depTimeText}
- Cơ cấu đoàn khách: ${paxInfo || 'Theo hồ sơ'}${custNoteText ? `\n- Ghi chú đặc biệt của khách: ${custNoteText}` : ''}${tourStyle ? `\n- Nhịp độ ưu tiên: ${tourStyle}` : ''}${customPrompt ? `\n- Yêu cầu tinh chỉnh từ nhân viên: ${customPrompt}` : ''}

KHUNG LỊCH TRÌNH ĐÃ SẮP XẾP CỰ LY (BẮT BUỘC GIỮ ĐỦ CÁC ĐIỂM ĐÃ CHỐT):
${JSON.stringify(suggestedDays.map(d => ({ dayIndex: d.dayIndex, start_destination_id: d.start_destination_id, end_destination_id: d.end_destination_id, route_title: d.route_title, activities: d.activities })), null, 2)}

Trả về duy nhất JSON hợp lệ:
{
  "tourName": "Tên tour thiết kế riêng hấp dẫn",
  "tourDescription": "Mô tả 2-3 câu cá nhân hóa theo đoàn khách",
  "highlights": ["Điểm nhấn 1", "Điểm nhấn 2", "Điểm nhấn 3"],
  "suggestedDays": [
    {
      "dayIndex": 1,
      "route_title": "Tiêu đề ngày",
      "activities": [
        { "type": "...", "name": "HH:mm - Mô tả tự nhiên...", "place_id": null, "price": 0 }
      ]
    }
  ]
}`;
          const geminiCustomRes = await callGeminiWithRetry(aiCustom, {
            model: DEFAULT_MODEL,
            contents: [{ role: 'user', parts: [{ text: customPromptText }] }],
            config: { temperature: 0.45 }
          });
          const rawJson = (geminiCustomRes.text || '').replace(/```json/g, '').replace(/```/g, '').trim();
          const parsedCustom = JSON.parse(rawJson);
          const sortActsByTime = (list) => {
            const getMins = (a, origIdx) => {
              const m = String(a?.name || '').trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{2})?/);
              if (m) return Number(m[1]) * 60 + Number(m[2] || 0);
              return 10000 + origIdx;
            };
            return list
              .map((a, idx) => ({ a, idx, mins: getMins(a, idx) }))
              .sort((x, y) => (x.mins !== y.mins ? x.mins - y.mins : x.idx - y.idx))
              .map(x => x.a);
          };

          if (parsedCustom && Array.isArray(parsedCustom.suggestedDays) && parsedCustom.suggestedDays.length === suggestedDays.length) {
            finalCustomDays = suggestedDays.map((baseDay, idx) => {
              const aiDay = parsedCustom.suggestedDays[idx] || {};
              const aiActs = Array.isArray(aiDay.activities) && aiDay.activities.length > 0 ? aiDay.activities : baseDay.activities;
              const mappedActs = aiActs.map(a => ({
                type: a.type || 'Tham quan',
                name: a.name || '',
                place_id: a.place_id || null,
                price: Number(a.price || 0)
              }));
              return {
                ...baseDay,
                route_title: aiDay.route_title || baseDay.route_title,
                activities: sortActsByTime(mappedActs),
                accommodation: baseDay.accommodation
              };
            });
            if (parsedCustom.tourName) customTourName = parsedCustom.tourName;
            if (parsedCustom.tourDescription) customTourDesc = parsedCustom.tourDescription;
            if (Array.isArray(parsedCustom.highlights) && parsedCustom.highlights.length > 0) customHighlights = parsedCustom.highlights;
          }
        } catch (aiCustomErr) {
          console.warn('Gemini custom tour polish fallback:', aiCustomErr.message);
        }
      }

      // Đảm bảo 100% địa điểm khách đã chọn (kể cả quán ăn / chợ đêm dư slot hoặc bị Gemini làm rớt/mất place_id) đều có mặt trong lịch trình
      const reconcileCustomPlaces = (targetDays, requiredPlaces, fallbackDays) => {
        if (!Array.isArray(targetDays) || targetDays.length === 0 || !Array.isArray(requiredPlaces)) return targetDays;
        const cloned = targetDays.map(d => ({ ...d, activities: [...(d.activities || [])] }));

        for (const cp of requiredPlaces) {
          const cpNorm = normalizeVi(cp.name || '');
          let matchedAct = null;
          for (const d of cloned) {
            matchedAct = d.activities.find(a =>
              (cp.place_id && a.place_id && String(a.place_id) === String(cp.place_id)) ||
              (cpNorm && normalizeVi(a.name || '').includes(cpNorm))
            );
            if (matchedAct) break;
          }

          if (matchedAct) {
            if (!matchedAct.place_id && cp.place_id) matchedAct.place_id = cp.place_id;
            if ((!matchedAct.price || Number(matchedAct.price) === 0) && Number(cp.price) > 0) matchedAct.price = Number(cp.price);
          } else {
            // Tìm ngày gốc trong fallbackDays hoặc ngày ít hoạt động nhất (ưu tiên ngày giữa nếu nhiều ngày)
            let targetIdx = fallbackDays.findIndex(fd =>
              (fd.activities || []).some(a =>
                (cp.place_id && a.place_id && String(a.place_id) === String(cp.place_id)) ||
                (cpNorm && normalizeVi(a.name || '').includes(cpNorm))
              )
            );
            if (targetIdx < 0) {
              const candidateIndices = cloned.length > 2
                ? cloned.map((_, i) => i).slice(1, -1)
                : cloned.map((_, i) => i);
              targetIdx = candidateIndices.reduce((best, i) =>
                cloned[i].activities.length < cloned[best].activities.length ? i : best
              , candidateIndices[0]);
            }
            const targetActs = cloned[targetIdx].activities;
            const insertAt = targetActs.findIndex(a => a.type === 'Ăn tối' || (a.type === 'Di chuyển' && targetIdx === cloned.length - 1));
            const newAct = {
              type: isFoodItem(cp) ? 'Ăn tối' : (isNightItem(cp) ? 'Nghỉ ngơi' : 'Tham quan'),
              name: cp.name,
              place_id: cp.place_id || null,
              price: Number(cp.price || 0)
            };
            if (insertAt >= 0) targetActs.splice(insertAt, 0, newAct);
            else targetActs.push(newAct);
          }
        }
        return cloned;
      };

      finalCustomDays = reconcileCustomPlaces(finalCustomDays, cleanCustomerPlaces, suggestedDays);

      return {
        action: 'suggest',
        isCustomTour: true,
        tourName: customTourName,
        tourDescription: customTourDesc,
        highlights: customHighlights,
        suggestedDays: finalCustomDays,
        dayDistances
      };
    }

    // Nếu là Tour Riêng nhưng khách chưa chọn sẵn điểm tham quan (để công ty tự xếp) -> khóa lại khách sạn đã chốt nếu có
    let customLockedHotelOverride = null;
    const isCustomHotelSelf = Boolean(
      customerHotel?.isSelfArranged ||
      String(customerHotel?.name || '').toLowerCase().includes('tự túc')
    );
    if (isCustomTour && !isCustomHotelSelf && customerHotel && (customerHotel.name || customerHotel.service_name)) {
      customLockedHotelOverride = {
        service_id: customerHotel.service_id || customerHotel.id || null,
        name: `${customerHotel.name || customerHotel.service_name} (hoặc tương đương)`,
        price: Number(customerHotel.price || customerHotel.pricePerNight || customerHotel.base_cost || 0)
      };
    }

    const budgetNum = Number(targetBudget || 0);
    const paxCount = Math.max(1, Number(minimumPax || 15));
    const nightsCount = Math.max(1, Number(daysCount || 1) - 1);
    const serviceBudgetCap = budgetNum > 0 ? Math.round(budgetNum * 0.65) : 0;

    const getTransportPerPax = (t) => {
      const unitStr = String(t?.unit || '').toLowerCase();
      const isTicket = unitStr.includes('vé') || unitStr.includes('người') || t?.service_type === 'Vé máy bay';
      const base = Number(t?.base_cost || t?.price || 0);
      return isTicket ? base : Math.round((base * Number(daysCount || 1)) / paxCount);
    };

    let prioritizedPlaces = [...availablePlaces];
    let prioritizedHotels = [...availableHotels];
    let prioritizedTransports = [...(availableTransports || [])];

    if (budgetNum > 0) {
      const roomShare = paxCount >= 2 ? 2 : 1;
      const maxPerNightPerRoom = Math.max(300000, Math.round((budgetNum * 0.28 * roomShare) / nightsCount));
      prioritizedHotels.sort((a, b) => {
        const pa = Number(a.base_cost || a.price || 0);
        const pb = Number(b.base_cost || b.price || 0);
        const aFit = pa <= maxPerNightPerRoom ? 0 : 1;
        const bFit = pb <= maxPerNightPerRoom ? 0 : 1;
        if (aFit !== bFit) return aFit - bFit;
        return budgetNum <= 6000000 ? pa - pb : Math.abs(pa - maxPerNightPerRoom) - Math.abs(pb - maxPerNightPerRoom);
      });
      if (budgetNum <= 3500000) {
        prioritizedPlaces.sort((a, b) => Number(a.estimated_price || 0) - Number(b.estimated_price || 0));
      }
      const maxTransportPerPax = Math.round(budgetNum * 0.35);
      prioritizedTransports.sort((a, b) => {
        const ta = getTransportPerPax(a);
        const tb = getTransportPerPax(b);
        const aFit = ta <= maxTransportPerPax ? 0 : 1;
        const bFit = tb <= maxTransportPerPax ? 0 : 1;
        if (aFit !== bFit) return aFit - bFit;
        return budgetNum <= 4000000 ? ta - tb : Math.abs(ta - maxTransportPerPax) - Math.abs(tb - maxTransportPerPax);
      });
    }

    // Sắp xếp trước danh sách địa điểm theo cụm cự ly gần nhất (Nearest Neighbor) từng điểm đến để Gemini ghép tuyến mượt
    if (prioritizedPlaces.length > 1) {
      const groupedByDest = new Map();
      prioritizedPlaces.forEach(p => {
        const dKey = String(p.destination_id || 'all');
        if (!groupedByDest.has(dKey)) groupedByDest.set(dKey, []);
        groupedByDest.get(dKey).push(p);
      });
      const geoOrderedPlaces = [];
      for (const [dKey, list] of groupedByDest.entries()) {
        const destObj = activeDestList.find(d => String(d.destination_id) === dKey);
        const sortedList = sortPlacesByProximity(
          list,
          destObj?.destination_name || destinationName,
          Boolean(attempt % 2 === 1),
          depDest?.destination_name || ''
        );
        geoOrderedPlaces.push(...sortedList);
      }
      prioritizedPlaces = geoOrderedPlaces;
    }

    const ai = createGeminiClient();
    let suggestedResult = null;

    if (ai && prioritizedPlaces.length > 0) {
      try {
        const prompt = `Bạn là Chuyên gia Thiết kế Lịch trình Tour Du lịch chuyên nghiệp tại TravelVN.
Nhiệm vụ của bạn là xây dựng lịch trình tour ${daysCount} ngày cho đoàn tối thiểu ${paxCount} khách (Phương án ${attempt + 1}):
- Nơi khởi hành (đón & trả khách): ${depDest ? depDest.destination_name : 'Tại địa phương'}
- Tuyến điểm du lịch: [${activeDestList.map(d => d.destination_name).join(' ➔ ')}]
- Cung đường tổng thể: ${routeLabel}${tourStyle ? `\n- Phong cách / Chủ đề tour ưu tiên: ${tourStyle}` : ''}${budgetNum > 0 ? `\n- NGÂN SÁCH MỤC TIÊU BÁN TOUR: ~${budgetNum.toLocaleString('vi-VN')} VNĐ/khách (Tổng Vé tham quan + Khách sạn chia đôi phòng + Phương tiện/khách nên giữ <= ~${serviceBudgetCap.toLocaleString('vi-VN')} VNĐ/khách để còn chi phí ăn uống, HDV và lợi nhuận)` : ''}${customPrompt ? `\n- YÊU CẦU TÙY CHỈNH TỪ NHÂN VIÊN THIẾT KẾ (BẮT BUỘC TUÂN THỦ): ${customPrompt}` : ''}

PHÂN BỔ TUYẾN ĐƯỜNG CÁC NGÀY:
${daysPlan.map(dp => `Ngày ${dp.dayIndex} (${dp.routeTitle}): ${dp.isFirstDayOfTour && dp.depDest ? `Đón khách tại ${dp.depDest.destination_name}, di chuyển đến ${dp.destName} & tham quan buổi chiều` : (dp.isLastDayOfTour && dp.depDest ? `Tham quan mua sắm tại ${dp.destName}, khởi hành về lại ${dp.depDest.destination_name}` : (dp.isTransferDay ? `Di chuyển từ ${dp.prevDest.destination_name} sang ${dp.destName} & khám phá ${dp.destName}` : `Khám phá trọn vẹn tại ${dp.destName}`))}`).join('\n')}

DANH SÁCH ĐIỂM THAM QUAN CÓ THẬT TRONG CƠ SỞ DỮ LIỆU (ĐÃ SẮP XẾP THEO CUNG ĐƯỜNG GẦN NHAU route_order):
${JSON.stringify(prioritizedPlaces.slice(0, 50).map((p, idx) => ({ route_order: idx + 1, place_id: p.place_id, destination_id: p.destination_id, name: p.auto_text || p.place_name, price: p.estimated_price })), null, 2)}

DANH SÁCH KHÁCH SẠN CÓ THẬT TRONG CƠ SỞ DỮ LIỆU:
${JSON.stringify(prioritizedHotels.slice(0, 20).map(h => ({ service_id: h.service_id, destination_id: h.destination_id, name: h.service_name, price: h.base_cost })), null, 2)}

DANH SÁCH PHƯƠNG TIỆN DI CHUYỂN CÓ THẬT TRONG CƠ SỞ DỮ LIỆU:
${JSON.stringify(prioritizedTransports.slice(0, 15).map(t => ({ service_id: t.service_id, name: t.service_name, type: t.service_type, unit: t.unit, base_cost: t.base_cost, est_per_pax: getTransportPerPax(t) })), null, 2)}

NGUYÊN TẮC THIẾT KẾ:
1. Ngày 1: Hoạt động đầu tiên là đón khách tại ${depDest ? depDest.destination_name : 'điểm hẹn'}, di chuyển đến điểm du lịch đầu tiên. Buổi chiều bố trí 1 - 2 điểm tham quan nhẹ nhàng trong đất liền, buổi tối khám phá ẩm thực và chợ đêm.
2. Ngày giữa: Lịch trình đầy đặn, sống động, buổi sáng tham quan 1 - 2 điểm (ưu tiên hoạt động ngoài trời, biển đảo, danh thắng lớn), buổi chiều tham quan 1 - 2 điểm, buổi tối dạo phố đi bộ / chợ đêm / ngắm cảnh đêm.
3. Ngày cuối: Hoạt động cuối cùng là đưa khách trở về lại ${depDest ? depDest.destination_name : 'điểm đón ban đầu'}, kết thúc tour. Ngày cuối không ghép khách sạn lưu trú (accommodation: null).
4. Ngày nào ở điểm đến nào thì BẮT BUỘC chỉ chọn điểm tham quan và khách sạn thuộc điểm đến đó (theo destination_id tương ứng).
5. TUYỆT ĐỐI KHÔNG TRÙNG LẶP: Mỗi điểm tham quan trong danh sách CHỈ ĐƯỢC XUẤT HIỆN DUY NHẤT 1 LẦN trong toàn bộ tour. Không được phép lặp lại điểm đã tham quan ở ngày trước.
6. PHÂN BIỆT ẨM THỰC & THAM QUAN: Các quán ăn, quán hải sản, nem nướng, lẩu bò, quán ăn đặc sản PHẢI XẾP VÀO hoạt động 'Ăn trưa' hoặc 'Ăn tối', TUYỆT ĐỐI KHÔNG gán type là 'Tham quan' ban ngày.
7. CHỢ ĐÊM & PHỐ ĐI BỘ: Chỉ được xếp vào hoạt động buổi tối (sau 18h00), TUYỆT ĐỐI KHÔNG xếp đi Chợ Đêm vào buổi sáng hoặc trước giờ ăn trưa.
8. KHUNG GIỜ CỤ THỂ & THỨ TỰ THỜI GIAN TĂNG DẦN: Mỗi hoạt động trong trường "name" PHẢI bắt đầu bằng khung giờ hợp lý tăng dần từ sáng → trưa → chiều → tối (VD: "06:00 - Đón khách...", "08:30 - Tham quan...", "12:00 - Dùng bữa trưa...", "14:30 - ...", "18:30 - ...", "20:00 - ..."). Tuyệt đối KHÔNG xếp giờ buổi chiều đứng trước buổi sáng. Trường "tourDescription" viết hấp dẫn, súc tích chuẩn bán tour công khai (2-3 câu).
9. TỐI ƯU CUNG ĐƯỜNG GẦN NHAU: Ưu tiên gom các điểm có chỉ số route_order liền kề nhau vào cùng một buổi hoặc cùng một ngày để xe di chuyển thuận một chiều, tránh chạy zig-zag ngược đầu tỉnh.

Hãy trả về duy nhất chuỗi JSON hợp lệ theo mẫu:
{
  "tourName": "Tên tour gợi ý (ví dụ: Tour Khám Phá Đà Lạt - Nha Trang 4N3Đ)",
  "tourDescription": "Mô tả điểm nhấn chuyến đi...",
  "highlights": ["Điểm nhấn 1", "Điểm nhấn 2", "Điểm nhấn 3"],
  "suggestedTransportServiceId": 45,
  "suggestedDays": [
    {
      "dayIndex": 1,
      "start_destination_id": 1,
      "end_destination_id": 2,
      "route_title": "Tiêu đề ngày",
      "activities": [
        { "type": "Di chuyển", "name": "06:00 - Đón khách và khởi hành..." },
        { "type": "Ăn sáng", "name": "07:30 - Dừng chân dùng điểm tâm sáng" },
        { "type": "Ăn trưa", "name": "12:00 - Dùng bữa trưa tại nhà hàng địa phương" },
        { "type": "Tham quan", "name": "14:30 - Tên điểm từ danh sách", "place_id": 1, "price": 30000 },
        { "type": "Ăn tối", "name": "18:30 - Thưởng thức ẩm thực địa phương" },
        { "type": "Nghỉ ngơi", "name": "20:00 - Khám phá chợ đêm và về khách sạn nghỉ ngơi" }
      ],
      "accommodation": {
        "service_id": 123,
        "name": "Tên khách sạn (hoặc tương đương)",
        "price": 900000
      }
    }
  ]
}`;

        const geminiRes = await callGeminiWithRetry(ai, {
          model: DEFAULT_MODEL,
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          config: { temperature: 0.4 }
        });
        const text = (geminiRes.text || '').replace(/```json/g, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(text);

        // Deduplication filter + chronological sorting on Gemini response
        if (parsed && Array.isArray(parsed.suggestedDays)) {
          const seenPlaces = new Set();
          parsed.suggestedDays.forEach(day => {
            const filtered = (day.activities || []).filter(act => {
              if (act.type === 'Tham quan') {
                const key = act.place_id ? `id_${act.place_id}` : `name_${normalizeVi(act.name)}`;
                if (seenPlaces.has(key)) return false;
                seenPlaces.add(key);
              }
              return true;
            });
            day.activities = filtered
              .map((a, idx) => {
                const m = String(a?.name || '').trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{2})?/);
                const mins = m ? Number(m[1]) * 60 + Number(m[2] || 0) : 10000 + idx;
                return { a, idx, mins };
              })
              .sort((x, y) => (x.mins !== y.mins ? x.mins - y.mins : x.idx - y.idx))
              .map(x => x.a);
          });
          suggestedResult = parsed;
        }
      } catch (err) {
        console.warn('Gemini suggest error, using deterministic generator:', err.message);
      }
    }

    // Deterministic smart generator (Ensures no duplicated places + rich & balanced schedule)
    if (!suggestedResult || !Array.isArray(suggestedResult.suggestedDays)) {
      const suggestedDays = [];
      const usedPlaceIds = new Set();
      const usedPlaceNames = new Set();

      // Phân nhóm địa điểm theo từng điểm đến
      const placesByDest = {};
      (availablePlaces || []).forEach(p => {
        const dId = String(p.destination_id || 'all');
        if (!placesByDest[dId]) placesByDest[dId] = [];
        placesByDest[dId].push(p);
      });

      // Sắp xếp tối ưu cung đường gần nhất cho từng tỉnh, sau đó xoay vòng nếu nhân viên đổi phương án
      const offset = Number(attempt || 0);
      Object.keys(placesByDest).forEach(dId => {
        const destObj = activeDestList.find(d => String(d.destination_id) === dId);
        let list = sortPlacesByProximity(
          placesByDest[dId],
          destObj?.destination_name || destinationName,
          Boolean(offset % 2 === 1),
          depDest?.destination_name || ''
        );
        if (list.length > 1 && offset > 0) {
          const shift = (offset * 2) % list.length;
          list = [...list.slice(shift), ...list.slice(0, shift)];
        }
        placesByDest[dId] = list;
      });

      // Bộ phân loại địa điểm thông minh: Tham quan ban ngày vs Ẩm thực vs Chợ đêm
      const isFoodItem = (p) => {
        const cat = normalizeVi(p.category || '');
        const name = normalizeVi(p.auto_text || p.place_name || '');
        return cat.includes('an uong') || /(nem nuong|hai san|quan an|nha hang|quan lau|bun ca|bun bo|lau bo|lau ga|bun quay|banh can|banh canh|cafe|ca phe)/i.test(name);
      };

      const isNightItem = (p) => {
        const cat = normalizeVi(p.category || '');
        const name = normalizeVi(p.auto_text || p.place_name || '');
        return cat.includes('mua sam') || /(cho dem|pho di bo|am phu)/i.test(name);
      };

      const isOffshoreOrHeavy = (p) => {
        const name = normalizeVi(p.auto_text || p.place_name || '');
        return /(hon mun|lan bien|dao hon|vinwonders|safari|sun world|fansipan)/i.test(name);
      };

      // Hàm lấy danh sách điểm tham quan KHÔNG BỊ TRÙNG LẶP cho từng ngày (chỉ lấy điểm du lịch, không lấy quán ăn hay chợ đêm)
      const getUniquePlacesForDay = (destId, count = 2, preferEasy = false) => {
        const candidates = [
          ...(placesByDest[String(destId)] || []),
          ...(placesByDest['all'] || []),
          ...(availablePlaces || [])
        ].filter(p => !isFoodItem(p) && !isNightItem(p));

        if (preferEasy) {
          candidates.sort((a, b) => {
            const aH = isOffshoreOrHeavy(a) ? 1 : 0;
            const bH = isOffshoreOrHeavy(b) ? 1 : 0;
            return aH - bH;
          });
        }

        const picked = [];
        for (const p of candidates) {
          if (picked.length >= count) break;
          const pId = String(p.place_id || '');
          const pName = normalizeVi(p.auto_text || p.place_name || '').trim();
          if (pId && usedPlaceIds.has(pId)) continue;
          if (pName && usedPlaceNames.has(pName)) continue;

          if (pId) usedPlaceIds.add(pId);
          if (pName) usedPlaceNames.add(pName);
          picked.push({
            type: 'Tham quan',
            name: p.auto_text || p.place_name,
            place_id: p.place_id,
            price: Number(p.estimated_price || 0)
          });
        }
        return picked;
      };

      // Lấy địa điểm ẩm thực đặc sản để gợi ý vào bữa ăn trưa/tối
      const getFoodPlace = (destId) => {
        const candidates = [
          ...(placesByDest[String(destId)] || []),
          ...(availablePlaces || [])
        ].filter(isFoodItem);

        for (const p of candidates) {
          const pId = String(p.place_id || '');
          const pName = normalizeVi(p.auto_text || p.place_name || '').trim();
          if (pId && usedPlaceIds.has(pId)) continue;
          if (pName && usedPlaceNames.has(pName)) continue;
          if (pId) usedPlaceIds.add(pId);
          if (pName) usedPlaceNames.add(pName);
          return {
            name: p.auto_text || p.place_name,
            place_id: p.place_id,
            price: Number(p.estimated_price || 0)
          };
        }
        return null;
      };

      // Lấy địa điểm chợ đêm / phố đi bộ cho buổi tối
      const getNightPlace = (destId) => {
        const candidates = [
          ...(placesByDest[String(destId)] || []),
          ...(availablePlaces || [])
        ].filter(isNightItem);

        for (const p of candidates) {
          const pId = String(p.place_id || '');
          const pName = normalizeVi(p.auto_text || p.place_name || '').trim();
          if (pId && usedPlaceIds.has(pId)) continue;
          if (pName && usedPlaceNames.has(pName)) continue;
          if (pId) usedPlaceIds.add(pId);
          if (pName) usedPlaceNames.add(pName);
          return {
            name: p.auto_text || p.place_name,
            place_id: p.place_id
          };
        }
        return null;
      };

      daysPlan.forEach((dp) => {
        const destHotels = prioritizedHotels.filter(h => !dp.destId || String(h.destination_id) === String(dp.destId));
        const hotelPool = destHotels.length > 0 ? destHotels : prioritizedHotels;
        const hotelIndex = budgetNum > 0 ? 0 : (hotelPool.length > 0 ? (offset % hotelPool.length) : 0);
        const chosenHotelObj = hotelPool[hotelIndex] || null;
        const chosenHotel = chosenHotelObj ? {
          service_id: chosenHotelObj.service_id,
          name: `${chosenHotelObj.service_name} (hoặc tương đương)`,
          price: chosenHotelObj.base_cost || 900000
        } : null;

        const dayActs = [];

        const travelCtx = resolveTravelContext({
          depDestName: dp.depDest?.destination_name || '',
          destName: dp.destName,
          customerTransport,
          clientPrefs
        });
        if (dp.isFirstDayOfTour) {
          // NGÀY 1: ĐÓN KHÁCH, DI CHUYỂN, NHẬN PHÒNG & THAM QUAN BUỔI CHIỀU + CHỢ ĐÊM
          dayActs.push(...buildArrivalDepartureActs({
            phase: 'first_day',
            depDestName: dp.depDest?.destination_name || '',
            destName: dp.destName,
            travelCtx
          }));

          // Buổi chiều: Lấy 1 - 2 điểm tham quan nhẹ nhàng trong đất liền (preferEasy = true)
          const day1Places = getUniquePlacesForDay(dp.destId, 2, true);
          if (day1Places.length > 0) {
            day1Places.forEach(p => dayActs.push(p));
          } else {
            dayActs.push({ type: 'Tham quan', name: `Tham quan và check-in các điểm biểu tượng tại ${dp.destName}` });
          }

          const dinnerFood1 = getFoodPlace(dp.destId);
          if (dinnerFood1) {
            dayActs.push({ type: 'Ăn tối', name: `Thưởng thức đặc sản ẩm thực ${dinnerFood1.name}`, price: dinnerFood1.price });
          } else {
            dayActs.push({ type: 'Ăn tối', name: `Thưởng thức ẩm thực đặc sản tại ${dp.destName}` });
          }

          const nightSpot1 = getNightPlace(dp.destId);
          if (nightSpot1) {
            dayActs.push({ type: 'Nghỉ ngơi', name: `Tự do dạo ${nightSpot1.name}, khám phá phố đi bộ và ngắm cảnh ${dp.destName} về đêm` });
          } else {
            dayActs.push({ type: 'Nghỉ ngơi', name: `Tự do dạo chợ đêm, phố đi bộ và khám phá vẻ đẹp ${dp.destName} về đêm` });
          }

        } else if (dp.isLastDayOfTour && dp.dayIndex > 1) {
          // NGÀY CUỐI: THAM QUAN BUỔI SÁNG, MUA SẮM ĐẶC SẢN & TIỄN KHÁCH VỀ
          dayActs.push({ type: 'Ăn sáng', name: `Dùng điểm tâm sáng tại khách sạn ${dp.destName} và làm thủ tục trả phòng` });

          // Buổi sáng ngày cuối: Lấy 1 điểm tham quan nhẹ nhàng
          const lastDayPlaces = getUniquePlacesForDay(dp.destId, 1, true);
          if (lastDayPlaces.length > 0) {
            dayActs.push(lastDayPlaces[0]);
          } else {
            dayActs.push({ type: 'Tham quan', name: `Tham quan danh thắng cảnh sắc thiên nhiên buổi sáng tại ${dp.destName}` });
          }

          dayActs.push({ type: 'Tham quan', name: `Ghé trung tâm đặc sản hoặc chợ địa phương tham quan và mua sắm quà lưu niệm ${dp.destName}` });

          dayActs.push(...buildArrivalDepartureActs({
            phase: 'last_day',
            depDestName: dp.depDest?.destination_name || '',
            destName: dp.destName,
            travelCtx
          }));

        } else if (dp.isTransferDay && dp.prevDest) {
          // NGÀY CHUYỂN TUYẾN SANG TỈNH THÀNH MỚI
          dayActs.push({ type: 'Ăn sáng', name: `Dùng bữa sáng tại khách sạn ${dp.prevDest.destination_name} và làm thủ tục trả phòng` });
          dayActs.push({ type: 'Di chuyển', name: `Khởi hành từ ${dp.prevDest.destination_name} di chuyển đến ${dp.destName}` });
          dayActs.push({ type: 'Ăn trưa', name: `Đến ${dp.destName}, dùng bữa trưa tại nhà hàng địa phương` });
          dayActs.push({ type: 'Nghỉ ngơi', name: `Về khách sạn tại ${dp.destName} nhận phòng và nghỉ ngơi ngắn` });

          // Chiều: Tham quan 2 điểm tại điểm đến mới
          const transferPlaces = getUniquePlacesForDay(dp.destId, 2);
          if (transferPlaces.length > 0) {
            transferPlaces.forEach(p => dayActs.push(p));
          } else {
            dayActs.push({ type: 'Tham quan', name: `Khám phá các thắng cảnh nổi tiếng tại ${dp.destName}` });
          }

          const dinnerFoodTransfer = getFoodPlace(dp.destId);
          if (dinnerFoodTransfer) {
            dayActs.push({ type: 'Ăn tối', name: `Thưởng thức ẩm thực đặc sản ${dinnerFoodTransfer.name}`, price: dinnerFoodTransfer.price });
          } else {
            dayActs.push({ type: 'Ăn tối', name: `Thưởng thức ẩm thực đặc sản tại ${dp.destName}` });
          }

          const nightSpotTransfer = getNightPlace(dp.destId);
          if (nightSpotTransfer) {
            dayActs.push({ type: 'Nghỉ ngơi', name: `Tự do dạo ${nightSpotTransfer.name}, ngắm cảnh đêm lung linh tại ${dp.destName}` });
          } else {
            dayActs.push({ type: 'Nghỉ ngơi', name: `Tự do dạo phố, ngắm cảnh đêm lung linh tại ${dp.destName}` });
          }

        } else {
          // NGÀY KHÁM PHÁ TRỌN VẸN (LỊCH TRÌNH ĐẦY ĐẶN: SÁNG 1-2 ĐIỂM, CHIỀU 1 ĐIỂM + ẨM THỰC CHUẨN)
          dayActs.push({ type: 'Ăn sáng', name: 'Dùng bữa sáng buffet tại khách sạn' });

          // Sáng: 1 - 2 điểm tham quan (cho phép hoạt động ngoài trời, đảo hoặc công viên lớn)
          const morningPlaces = getUniquePlacesForDay(dp.destId, 2, false);
          if (morningPlaces.length > 0) {
            morningPlaces.forEach(p => dayActs.push(p));
          } else {
            dayActs.push({ type: 'Tham quan', name: `Khám phá danh thắng và di tích văn hóa nổi bật tại ${dp.destName}` });
          }

          const lunchFood = getFoodPlace(dp.destId);
          if (lunchFood) {
            dayActs.push({ type: 'Ăn trưa', name: `Dùng bữa trưa thưởng thức đặc sản ${lunchFood.name}`, price: lunchFood.price });
          } else {
            dayActs.push({ type: 'Ăn trưa', name: `Dùng bữa trưa tại nhà hàng địa phương, thưởng thức đặc sản ${dp.destName}` });
          }
          dayActs.push({ type: 'Nghỉ ngơi', name: 'Nghỉ ngơi ngắn tại nhà hàng hoặc xe du lịch' });

          // Chiều: 1 điểm tham quan
          const afternoonPlaces = getUniquePlacesForDay(dp.destId, 1, false);
          if (afternoonPlaces.length > 0) {
            dayActs.push(afternoonPlaces[0]);
          } else {
            dayActs.push({ type: 'Tham quan', name: `Tham quan, check-in và ngắm cảnh hoàng hôn tuyệt đẹp tại ${dp.destName}` });
          }

          const dinnerFood = getFoodPlace(dp.destId);
          if (dinnerFood) {
            dayActs.push({ type: 'Ăn tối', name: `Thưởng thức bữa tối tại ${dinnerFood.name}`, price: dinnerFood.price });
          } else {
            dayActs.push({ type: 'Ăn tối', name: `Thưởng thức bữa tối ấm cúng tại nhà hàng địa phương ${dp.destName}` });
          }

          const nightSpot = getNightPlace(dp.destId);
          if (nightSpot) {
            dayActs.push({ type: 'Nghỉ ngơi', name: `Tự do dạo ${nightSpot.name}, thưởng thức cà phê và ngắm cảnh ${dp.destName} về đêm` });
          } else {
            dayActs.push({ type: 'Nghỉ ngơi', name: `Tự do dạo chợ đêm, phố đi bộ hoặc thưởng thức cà phê và ngắm cảnh ${dp.destName} về đêm` });
          }
        }

        suggestedDays.push({
          dayIndex: dp.dayIndex,
          start_destination_id: dp.startDestId,
          end_destination_id: dp.endDestId,
          route_title: dp.routeTitle,
          activities: dayActs,
          accommodation: dp.isLastDayOfTour ? null : chosenHotel
        });
      });

      suggestedResult = {
        tourName: `Tour Khám Phá ${routeLabel} ${daysCount}N${Math.max(1, daysCount - 1)}Đ`,
        tourDescription: `Hành trình trải nghiệm trọn vẹn nét đẹp thiên nhiên, văn hóa và ẩm thực đặc trưng tại ${routeLabel}.`,
        suggestedDays
      };
    }

    // Tính toán cự ly & thời gian di chuyển thực tế (OSRM) cho các ngày gợi ý
    const dayDistances = await Promise.all((suggestedResult.suggestedDays || []).map(async d => {
      const dest = activeDestList.find(x => String(x.destination_id) === String(d.end_destination_id)) || activeDestList[0];
      const legAnalysis = await analyzeDayLegsAsync(d.activities, dest?.destination_name || routeLabel, depDest?.destination_name || '');
      return {
        dayIndex: d.dayIndex,
        totalKm: legAnalysis.totalKm,
        totalMinutes: legAnalysis.totalMinutes,
        intercityTransfer: legAnalysis.intercityTransfer,
        legs: legAnalysis.legs
      };
    }));

    if (customLockedHotelOverride && Array.isArray(suggestedResult?.suggestedDays)) {
      suggestedResult.suggestedDays = suggestedResult.suggestedDays.map((d, idx) => ({
        ...d,
        accommodation: (daysCount > 1 && idx === suggestedResult.suggestedDays.length - 1) ? null : customLockedHotelOverride
      }));
    }

    // Chọn phương tiện phù hợp (ưu tiên theo AI chọn hoặc phần tử đầu tiên khớp ngân sách)
    let chosenTransport = null;
    if (prioritizedTransports.length > 0) {
      const aiSid = suggestedResult?.suggestedTransportServiceId;
      chosenTransport = (aiSid ? prioritizedTransports.find(t => String(t.service_id) === String(aiSid)) : null) || prioritizedTransports[0];
    }
    const transportPerPax = chosenTransport ? getTransportPerPax(chosenTransport) : 0;

    // Tính toán tạm tính chi phí dịch vụ (vé tham quan + phòng khách sạn + phương tiện)
    let totalTicketPerPax = 0;
    let totalPlacesCount = 0;
    let totalHotelRoomCost = 0;
    let hotelNights = 0;
    (suggestedResult.suggestedDays || []).forEach(d => {
      (d.activities || []).forEach(a => {
        if (a.type === 'Tham quan') totalPlacesCount += 1;
        if (Number(a.price || 0) > 0) totalTicketPerPax += Number(a.price);
      });
      if (d.accommodation && Number(d.accommodation.price || 0) > 0) {
        totalHotelRoomCost += Number(d.accommodation.price);
        hotelNights += 1;
      }
    });
    const custAdultsCount = Number(clientPrefs?.participantBreakdown?.adults || paxCount || 1);
    const roomsCount = Math.max(1, Math.ceil(custAdultsCount / 2));
    const hotelPerPax = isCustomTour
      ? (paxCount > 0 ? Math.round((totalHotelRoomCost * roomsCount) / paxCount) : 0)
      : Math.round(totalHotelRoomCost / 2);

    return {
      action: 'suggest',
      ...suggestedResult,
      suggestedTransport: chosenTransport ? {
        service_id: chosenTransport.service_id,
        service_name: chosenTransport.service_name,
        service_type: chosenTransport.service_type,
        unit: chosenTransport.unit,
        base_cost: Number(chosenTransport.base_cost || 0)
      } : null,
      dayDistances,
      estimatedSummary: {
        totalTicketPerPax,
        totalPlacesCount,
        totalHotelRoomCost,
        hotelNights,
        hotelPerPax,
        transportPerPax,
        totalEstimatedPerPax: totalTicketPerPax + hotelPerPax + transportPerPax
      }
    };
  }

  return { success: false, message: 'Invalid action' };
}

async function probeGeminiHealth() {
  const ai = createGeminiClient();
  if (!ai) {
    return { ok: false, error: 'GEMINI_API_KEY missing or invalid' };
  }
  const results = [];
  for (const m of CANDIDATE_MODELS) {
    try {
      const resp = await ai.models.generateContent({
        model: m,
        contents: 'Say OK'
      });
      results.push({ model: m, ok: true, sample: (resp.text || '').trim().slice(0, 40) });
      break;
    } catch (err) {
      results.push({ model: m, ok: false, error: String(err.message || err).slice(0, 300) });
    }
  }
  return results;
}

function extractExplicitParticipantGroups(rawText = '', normText = '') {
  const norm = normText || normalizeVi(rawText);
  const family = extractFamilyComposition(rawText, norm);
  let adults = family.adultCount;
  let children = 0;
  let toddlers = 0;
  let infants = 0;

  if (Array.isArray(family.children) && family.children.length > 0) {
    for (const item of family.children) {
      if (item.age < 2) infants += item.count;
      else if (item.age <= 4) toddlers += item.count;
      else if (item.age <= 11) children += item.count;
      else adults = (adults || 0) + item.count;
    }
  } else {
    const chM = norm.match(/\b(\d+)\s*tre\s*em\b/);
    const tdM = norm.match(/\b(\d+)\s*tre\s*nho\b/);
    const infM = norm.match(/\b(\d+)\s*em\s*be\b/);
    if (chM) children = Number(chM[1]);
    if (tdM) toddlers = Number(tdM[1]);
    if (infM) infants = Number(infM[1]);
  }

  return {
    adults,
    children,
    toddlers,
    infants,
    hasExplicitChildren: children > 0 || toddlers > 0 || infants > 0
  };
}

async function parseCustomTourDraftFromText(pool, promptText) {
  const cleanText = String(promptText || '').trim();
  const normClean = normalizeVi(cleanText);
  const explicitPax = extractExplicitParticipantGroups(cleanText, normClean);
  const todayVN = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const todayStr = `${todayVN.getFullYear()}-${String(todayVN.getMonth() + 1).padStart(2, '0')}-${String(todayVN.getDate()).padStart(2, '0')}`;

  const prepareDecl = GEMINI_TOOL_DECLARATIONS.find((t) => t.name === 'prepareCustomTourDraft');
  const ai = createGeminiClient();
  if (ai && prepareDecl) {
    try {
      const response = await callGeminiWithRetry(ai, {
        model: DEFAULT_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Hôm nay là ${todayStr} (múi giờ Việt Nam). Hãy phân tích yêu cầu thiết kế tour riêng sau đây của khách hàng và BẮT BUỘC gọi công cụ prepareCustomTourDraft với đầy đủ thông số trích xuất được:\n\n"${cleanText}"`
              }
            ]
          }
        ],
        config: {
          systemInstruction:
            'Bạn là bộ trích xuất và kiểm tra tính hợp lý cho nhu cầu thiết kế tour du lịch. Luôn gọi công cụ prepareCustomTourDraft ngay lập tức. Quy ước phân loại hành khách tiếng Việt bắt buộc: "người lớn" (>=12 tuổi) -> adults; "trẻ em" (5-11 tuổi, kể cả khi không ghi số tuổi) -> children; "trẻ nhỏ" (2-4 tuổi) -> toddlers; "em bé" (<2 tuổi) -> infants (chỉ phân loại lại theo tuổi nếu khách ghi rõ số tuổi). Nếu khách nêu tổng ngân sách cả đoàn, đặt budgetIsGroupTotal: true; nếu nêu ngân sách mỗi người, đặt budgetIsGroupTotal: false. Quy đổi ngày khởi hành tương đối theo ngày hôm nay. Đồng thời tự kiểm tra toàn diện xem mô tả có điểm nào vô lý, mâu thuẫn hay bất khả thi không (ví dụ: đi >15 ngày, đi 1 ngày cho chặng quá xa như TP.HCM-Hà Nội/Đà Lạt, đi xe đường bộ ra đảo Phú Quốc/Côn Đảo, số đêm khách sạn lớn hơn số ngày đi, không có người lớn đi cùng, điểm đến ngoài hệ thống hoặc hư cấu, hoặc ngân sách quá thấp phi thực tế dưới 500.000 VNĐ/người/ngày với tour có lưu trú hay quá thấp so với yêu cầu máy bay/resort 5 sao — lưu ý mức từ 800.000 VNĐ/người/ngày trở lên cho tour nội địa thông thường là hoàn toàn hợp lý, TUYỆT ĐỐI KHÔNG cảnh báo) và ghi rõ từng cảnh báo tiếng Việt ngắn gọn vào feasibilityWarnings (hoặc đặt isInvalidRequest: true nếu mô tả hoàn toàn vô nghĩa/spam/bất khả thi).',
          temperature: 0.1,
          tools: [{ functionDeclarations: [prepareDecl] }]
        }
      });

      const fnCall = response.functionCalls?.find((c) => c.name === 'prepareCustomTourDraft');
      if (fnCall) {
        const nextArgs = { ...(fnCall.args || {}) };
        if (explicitPax.adults !== null) nextArgs.adults = explicitPax.adults;
        if (explicitPax.hasExplicitChildren) {
          nextArgs.children = explicitPax.children;
          nextArgs.toddlers = explicitPax.toddlers;
          nextArgs.infants = explicitPax.infants;
        }
        const estBudget = Number(nextArgs.budget_estimate || 0);
        const estDays = Math.max(1, Number(nextArgs.duration_days || 1));
        const estDaily = estBudget > 0 ? estBudget / estDays : 0;
        const userMentionedFlight = /(may bay|hang khong|flight|\bbay\b)/.test(normClean);
        const userMentionedLuxuryHotel = /(?:khach san|ks)\s*(?:4|5)\s*sao|cao cap|resort/.test(normClean);
        if (nextArgs.transportCategory === 'flight' && !userMentionedFlight && estDaily > 0 && estDaily < 1400000) {
          nextArgs.transportCategory = 'standard';
          nextArgs.transportMode = 'select';
        }
        if (nextArgs.hotelCategory === 'luxury' && !userMentionedLuxuryHotel && estDaily > 0 && estDaily < 1400000) {
          nextArgs.hotelCategory = 'standard';
        }
        return await prepareCustomTourDraft(pool, nextArgs);
      }
    } catch (err) {
      console.warn('[AI_PARSE_TOUR_DRAFT_FALLBACK]', err.message);
    }
  }

  // Fallback nhẹ bằng parser rule-based nếu AI không gọi tool
  const parsed = parseCustomerTourQuery(cleanText, normClean, []);
  const sanityWarnings = detectUnreasonableTravelQuery(normClean, cleanText);

  // Tách cặp "từ/đón ở A" và "đi/đến B" chuẩn xác
  const explicitDest = cleanText.match(/(?:đi|đến|tới|tham quan|du lịch)\s+([A-Za-zÀ-ỹ0-9.\s-]+?)(?=\s*(?:,|đón|từ|xuất phát|vào|ngày|lúc|sau\s+\d+|đầu\s+tháng|cuối\s+tuần|\d+\s*(?:ngày|n\d*đ|người|khách|triệu|tr|k)|\.(?:\s|$)|!|\?|$))/i);
  const explicitPickup = cleanText.match(/(?:đón tại|đón ở|xuất phát từ|khởi hành từ|từ)\s+([A-Za-zÀ-ỹ0-9.\s-]+?)(?=\s*(?:,|vào|ngày|lúc|sau\s+\d+|đầu\s+tháng|cuối\s+tuần|đi\s+|đến\s+|\d+\s*(?:ngày|n\d*đ|người|khách|triệu|tr|k)|\.(?:\s|$)|!|\?|$))/i);
  let matchedDestName = parsed.matchedDest?.dest || '';
  if (explicitDest && explicitDest[1]) {
    const dNorm = normalizeVi(explicitDest[1]);
    const dEntry = DEST_MAP.find((d) => d.regex.test(dNorm));
    if (dEntry) matchedDestName = dEntry.dest;
  } else if (explicitPickup) {
    const withoutPickupNorm = normalizeVi(cleanText.replace(explicitPickup[0], ''));
    const dEntry = DEST_MAP.find((d) => d.regex.test(withoutPickupNorm));
    if (dEntry) matchedDestName = dEntry.dest;
  }

  // Số ngày/đêm (không gán cứng 3 ngày nếu khách không nhập; loại trừ ngày tương đối)
  const cleanNoRel = cleanText
    .replace(/(?:khởi hành\s*)?(?:sau\s*)?\d{1,3}\s*ngày\s*(?:nữa|tới|sau)\b/gi, '')
    .replace(/(?:khởi hành\s*)?sau\s*\d{1,3}\s*ngày\b/gi, '');
  const durM = cleanNoRel.match(/\b(\d{1,2})\s*(?:n\s*\d{1,2}\s*đ?\b|ngày(?:\s*\d{1,2}\s*đêm)?\b)/i);
  const relDaysM = normClean.match(/(?:^|\b)(?:khoi hanh\s*)?(?:sau\s*)?(\d{1,3})\s*ngay\s*(?:nua|toi|sau)\b|\b(?:khoi hanh\s*)?sau\s*(\d{1,3})\s*ngay\b/i);
  const extractedDuration = (durM ? Number(durM[1]) : undefined) || (!relDaysM ? (parsed.duration?.minDays || parsed.duration?.maxDays) : undefined);

  // Ngày khởi hành (cụ thể hoặc tương đối)
  let extractedDate;
  const relWeeksM = normClean.match(/\b(?:khoi hanh\s*)?sau\s*(\d{1,2})\s*tuan(?:\s*(?:nua|toi))?\b/i);
  if (relDaysM || relWeeksM || /\bdau thang sau\b/.test(normClean)) {
    const baseVN = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
    baseVN.setHours(0, 0, 0, 0);
    let targetDate = null;
    if (relDaysM) {
      targetDate = new Date(baseVN.getTime() + Number(relDaysM[1] || relDaysM[2]) * 86400000);
    } else if (relWeeksM) {
      targetDate = new Date(baseVN.getTime() + Number(relWeeksM[1]) * 7 * 86400000);
    } else {
      targetDate = new Date(baseVN.getFullYear(), baseVN.getMonth() + 1, 1);
      if (Math.ceil((targetDate.getTime() - baseVN.getTime()) / 86400000) < 10) {
        targetDate = new Date(baseVN.getFullYear(), baseVN.getMonth() + 2, 1);
      }
    }
    extractedDate = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}-${String(targetDate.getDate()).padStart(2, '0')}`;
  } else {
    const ymdM = cleanText.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
    const dmyM = cleanText.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/);
    if (ymdM) {
      extractedDate = `${ymdM[1]}-${ymdM[2].padStart(2, '0')}-${ymdM[3].padStart(2, '0')}`;
    } else if (dmyM) {
      let yr = dmyM[3] ? Number(dmyM[3]) : todayVN.getFullYear();
      const mo = Number(dmyM[2]);
      const dy = Number(dmyM[1]);
      if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) {
        if (!dmyM[3]) {
          const cand = new Date(yr, mo - 1, dy);
          if (cand < todayVN) yr += 1;
        }
        extractedDate = `${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}`;
      }
    }
  }

  // Tiện ích KS / Xe / HDV & ngân sách cả đoàn
  const isGroupBudget = /(?:tong|ca doan|ca nhom|cho ca nha)/.test(normClean);
  let hotelMode;
  let hotelCategory;
  if (/(?:khach san|ks)\s*(?:4|5)\s*sao|cao cap|resort/.test(normClean)) {
    hotelMode = 'select';
    hotelCategory = 'luxury';
  } else if (/(?:khach san|ks)\s*(?:2|3)\s*sao|tieu chuan/.test(normClean)) {
    hotelMode = 'select';
    hotelCategory = 'standard';
  }
  let transportMode;
  let transportCategory;
  if (/limousine/.test(normClean)) {
    transportMode = 'select';
    transportCategory = 'limousine';
  } else if (/may bay|hang khong|flight/.test(normClean)) {
    transportMode = 'select';
    transportCategory = 'flight';
  }
  let guideMode;
  if (/(?:khong|ko|k)\s*(?:yeu cau|can|co|thue)?\s*(?:huong dan vien|hdv)|tu tuc\s*(?:huong dan vien|hdv)/.test(normClean)) {
    guideMode = 'self';
  } else if (/(?:them|can|co|thue)\s*(?:huong dan vien|hdv)/.test(normClean)) {
    guideMode = 'company';
  }

  return await prepareCustomTourDraft(pool, {
    destination: matchedDestName,
    pickup_location: explicitPickup ? explicitPickup[1].trim() : undefined,
    departure_date: extractedDate,
    duration_days: extractedDuration,
    adults: explicitPax.adults !== null ? explicitPax.adults : undefined,
    children: explicitPax.children || 0,
    toddlers: explicitPax.toddlers || 0,
    infants: explicitPax.infants || 0,
    budget_estimate: parsed.budget || undefined,
    budgetIsGroupTotal: isGroupBudget || undefined,
    hotelMode,
    hotelCategory,
    transportMode,
    transportCategory,
    guideMode,
    feasibilityWarnings: sanityWarnings.length > 0 ? sanityWarnings : undefined,
    isInvalidRequest: sanityWarnings.length > 0,
    note: cleanText
  });
}

module.exports = {
  askAI,
  askAIStream,
  isUsableGeminiKey,
  copilotTourDesign,
  probeGeminiHealth,
  parseCustomTourDraftFromText,
  buildSuggestions,
  sanitizeAiOutputText
};
