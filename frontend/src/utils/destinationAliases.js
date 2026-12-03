/**
 * Từ điển ánh xạ 2 chiều giữa địa danh du lịch / tên tỉnh cũ và tên tỉnh mới sau sáp nhập.
 * Chỉ mở rộng khi từ khóa đủ rõ ràng (>= 4 ký tự) để tránh khớp nhầm các chuỗi quá ngắn.
 */
export const DESTINATION_ALIAS_GROUPS = [
  ['tp. hồ chí minh', 'hồ chí minh', 'sài gòn', 'vũng tàu', 'bà rịa', 'bà rịa - vũng tàu', 'hồ tràm', 'côn đảo', 'bình dương'],
  ['lâm đồng', 'đà lạt', 'bình thuận', 'phan thiết', 'mũi né', 'phú quý', 'đắk nông'],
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
  ['hưng yên', 'thái bình'],
  ['bắc ninh', 'bắc giang'],
  ['thái nguyên', 'bắc kạn', 'ba bể'],
  ['tây ninh', 'long an']
];

export function expandDestinationKeywords(rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return [];

  const expanded = new Set([q]);
  if (q.length < 4) {
    return Array.from(expanded);
  }

  for (const group of DESTINATION_ALIAS_GROUPS) {
    const matched = group.some(
      (term) => term === q || q.includes(term) || (q.length >= 5 && term.includes(q))
    );
    if (matched) {
      for (const term of group) {
        expanded.add(term);
      }
    }
  }

  return Array.from(expanded);
}
