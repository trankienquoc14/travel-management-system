/**
 * Tiện ích tạo và phân tích Slug thân thiện cho SEO & Bảo mật che giấu ID trần
 * Sử dụng thuật toán Reversible Obfuscation để mã hóa ID sang chuỗi alphanumeric bảo mật
 */

const MULTIPLIER = 7919;
const OFFSET = 104729;
const XOR_KEY = 0x5a3c;

export const encodeTourId = (id) => {
  const num = Number(id);
  if (!num || isNaN(num) || num < 0) return String(id || '');
  const val = (num * MULTIPLIER + OFFSET) ^ XOR_KEY;
  return val.toString(36);
};

export const decodeTourId = (code) => {
  if (!code) return null;
  const val = parseInt(code, 36);
  if (isNaN(val)) return null;
  const unxored = val ^ XOR_KEY;
  const num = (unxored - OFFSET) / MULTIPLIER;
  return Number.isInteger(num) && num > 0 ? String(num) : null;
};

export const createTourSlug = (tour) => {
  if (!tour) return '';
  const rawId = tour.tour_id || tour.id;
  const name = tour.tour_name || tour.name || '';
  if (!name && !rawId) return '';

  const encodedId = rawId ? encodeTourId(rawId) : '';

  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug && encodedId ? `${slug}-${encodedId}` : String(encodedId || slug);
};

export const extractTourId = (param) => {
  if (!param) return null;
  const str = String(param).trim();

  // 1. Trường hợp là số thuần (ví dụ: "50" từ link cũ)
  if (/^\d+$/.test(str)) return str;

  // 2. Tách phần đuôi sau dấu '-' cuối cùng
  const parts = str.split('-');
  const lastPart = parts[parts.length - 1];

  // 2a. Nếu phần đuôi là số (ví dụ: "tour-dong-thap-50" từ cache cũ)
  if (/^\d+$/.test(lastPart)) return lastPart;

  // 2b. Giải mã phần đuôi mã hóa (ví dụ: "b7cr")
  const decoded = decodeTourId(lastPart);
  if (decoded) return decoded;

  // 2c. Thử giải mã toàn bộ chuỗi nếu chuỗi chính là mã (ví dụ: "b7cr")
  const fullDecoded = decodeTourId(str);
  if (fullDecoded) return fullDecoded;

  return str;
};
