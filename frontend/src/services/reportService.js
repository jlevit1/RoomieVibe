import api from './api';

export const REPORT_REASONS = [
  { value: 'SCAM', label: 'Có dấu hiệu lừa đảo', hint: 'Đòi chuyển cọc trước khi xem phòng, giá rẻ bất thường...' },
  { value: 'FAKE_PHOTOS', label: 'Ảnh không đúng thực tế', hint: 'Ảnh mạng, ảnh phòng khác' },
  { value: 'WRONG_INFO', label: 'Sai giá hoặc thông tin', hint: 'Giá, địa chỉ, diện tích, chi phí khác với mô tả' },
  { value: 'ALREADY_RENTED', label: 'Phòng đã cho thuê', hint: 'Chủ nhà nói đã hết phòng nhưng tin vẫn hiện' },
  { value: 'DUPLICATE', label: 'Tin trùng lặp', hint: 'Cùng một phòng đăng nhiều tin' },
  { value: 'OTHER', label: 'Lý do khác', hint: 'Mô tả ngắn vấn đề bạn gặp' },
];

export const REPORT_REASON_LABELS = Object.fromEntries(REPORT_REASONS.map((r) => [r.value, r.label]));

export function reportListing(listingId, reason, details) {
  return api.post(`/listings/${listingId}/reports`, { reason, details });
}

export function getOpenReports() {
  return api.get('/admin/reports').then((res) => res.data);
}

export function getOpenReportCount() {
  return api.get('/admin/reports/count').then((res) => res.data.count);
}

export function dismissReports(listingId) {
  return api.patch(`/admin/reports/listings/${listingId}/dismiss`);
}

export function takeDownListing(listingId, reason) {
  return api.patch(`/admin/reports/listings/${listingId}/take-down`, { reason });
}
