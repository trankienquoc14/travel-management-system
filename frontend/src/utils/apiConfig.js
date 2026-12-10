export const GATEWAY_URL = (
  import.meta.env.VITE_BACKEND_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  (typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1'
    ? 'https://travel-management-system-new.onrender.com'
    : 'http://localhost:5000')
).replace(/\/+$/, '');

export const resolveAssetUrl = (path) => {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  const clean = String(path).startsWith('/') ? String(path) : `/${path}`;
  return `${GATEWAY_URL}${clean}`;
};
