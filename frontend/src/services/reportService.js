import api from './api';
import { t } from '../i18n';

export const REPORT_REASONS = [
  { value: 'SCAM', label: t('Có dấu hiệu lừa đảo'), hint: t('Đòi chuyển cọc trước khi xem phòng, giá rẻ bất thường...') },
  { value: 'FAKE_PHOTOS', label: t('Ảnh không đúng thực tế'), hint: t('Ảnh mạng, ảnh phòng khác') },
  { value: 'WRONG_INFO', label: t('Sai giá hoặc thông tin'), hint: t('Giá, địa chỉ, diện tích, chi phí khác với mô tả') },
  { value: 'ALREADY_RENTED', label: t('Phòng đã cho thuê'), hint: t('Chủ nhà nói đã hết phòng nhưng tin vẫn hiện') },
  { value: 'DUPLICATE', label: t('Tin trùng lặp'), hint: t('Cùng một phòng đăng nhiều tin') },
  { value: 'OTHER', label: t('Lý do khác'), hint: t('Mô tả ngắn vấn đề bạn gặp') },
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
