import { useEffect, useState } from 'react';
import api from '../services/api';

// Vietnam after the 2025 reform (effective 01/07/2025): 34 provinces, wards directly under them, no quận/huyện.
// The ward list (with the pre-2025 names each ward replaced) is ~95 KB gzipped, so it is fetched on first use
// from the backend, which holds the single copy of the data. Province names are here so selects render at once.
export const PROVINCE_NAMES = [
  'Hà Nội', 'Cao Bằng', 'Tuyên Quang', 'Điện Biên', 'Lai Châu', 'Sơn La', 'Lào Cai', 'Thái Nguyên', 'Lạng Sơn',
  'Quảng Ninh', 'Bắc Ninh', 'Phú Thọ', 'Hải Phòng', 'Hưng Yên', 'Ninh Bình', 'Thanh Hóa', 'Nghệ An', 'Hà Tĩnh',
  'Quảng Trị', 'Huế', 'Đà Nẵng', 'Quảng Ngãi', 'Gia Lai', 'Khánh Hòa', 'Đắk Lắk', 'Lâm Đồng', 'Đồng Nai',
  'TP. Hồ Chí Minh', 'Tây Ninh', 'Đồng Tháp', 'Vĩnh Long', 'An Giang', 'Cần Thơ', 'Cà Mau',
];

/** Lowercase, no diacritics: lets "cau giay" find "Cầu Giấy". */
export function foldVietnamese(text) {
  return (text || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** "Phường Cầu Giấy" -> "Cầu Giấy", "Quận 1" stays "Quận 1" (a bare number means nothing on its own). */
export function stripUnitPrefix(name) {
  if (!name) return '';
  const stripped = name.replace(/^(Phường|Xã|Đặc khu|Thị trấn|Quận|Huyện|Thị xã|Thành phố)\s+/, '');
  return /^\d+$/.test(stripped) ? name : stripped;
}

function buildIndex(data) {
  const provinces = new Map();
  for (const p of data.provinces) {
    const merged = p.oldProvinces.length > 1;
    const districts = p.districts.map(([name, oldProvince]) => ({
      name,
      oldProvince,
      // "Thành phố Thủ Dầu Một (Bình Dương cũ)" - inside a merged province, say which old one it was in.
      label: merged && oldProvince !== p.name ? `${name} (${oldProvince} cũ)` : name,
    }));
    const wards = p.wards.map((w) => ({
      name: w.name,
      legacyDistricts: w.d.map((i) => districts[i]),
      oldWards: w.old.map(([name]) => name),
    }));
    provinces.set(p.name, {
      name: p.name,
      oldProvinces: p.oldProvinces,
      districts,
      wards,
      wardByName: new Map(wards.map((w) => [w.name, w])),
    });
  }
  return { effectiveDate: data.effectiveDate, provinces };
}

let cached = null;
let pending = null;

export function loadAdminUnits() {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = api
      .get('/locations/units')
      .then((res) => {
        cached = buildIndex(res.data);
        return cached;
      })
      .catch((err) => {
        pending = null;
        throw err;
      });
  }
  return pending;
}

/** The ward/old-district index, or null until it has loaded. */
export function useAdminUnits() {
  const [units, setUnits] = useState(cached);
  useEffect(() => {
    if (cached) return undefined;
    let alive = true;
    loadAdminUnits()
      .then((u) => alive && setUnits(u))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return units;
}

/** Options for picking a new ward; old ward names are searchable, so "Dịch Vọng Hậu" finds Phường Cầu Giấy. */
export function wardOptions(units, province) {
  const p = units?.provinces.get(province);
  if (!p) return [];
  return p.wards.map((w) => ({
    value: w.name,
    label: w.name,
    hint: w.legacyDistricts.length > 0 ? `Trước đây: ${w.legacyDistricts.map((d) => d.label).join(', ')}` : '',
    keywords: w.oldWards.join(' '),
  }));
}

/**
 * One search box for an area: a new ward (value "ward:<name>") or an old quận/huyện (value "district:<name>"),
 * since people in 2026 still say "phòng ở Cầu Giấy".
 */
export function areaOptions(units, province) {
  const p = units?.provinces.get(province);
  if (!p) return [];
  const districts = p.districts.map((d) => ({
    value: `district:${d.name}`,
    label: d.name,
    hint:
      d.label !== d.name
        ? `Thuộc ${d.oldProvince} cũ, gồm các phường mới trong khu vực này`
        : 'Gồm các phường mới trong khu vực này',
    badge: 'trước 2025',
  }));
  const wards = wardOptions(units, province).map((o) => ({ ...o, value: `ward:${o.value}` }));
  return [...districts, ...wards];
}

export function areaValue({ ward, district }) {
  if (ward) return `ward:${ward}`;
  if (district) return `district:${district}`;
  return '';
}

export function parseAreaValue(value) {
  if (value?.startsWith('ward:')) return { ward: value.slice(5), district: '' };
  if (value?.startsWith('district:')) return { ward: '', district: value.slice(9) };
  return { ward: '', district: '' };
}

/** Short area for cards: "Cầu Giấy, Hà Nội" (the new ward, or the old district for listings without one). */
export function formatArea(listing) {
  const area = listing.ward || listing.district;
  return [stripUnitPrefix(area), listing.city].filter(Boolean).join(', ');
}

/** Full new-format address: "Ngõ 12 Trần Thái Tông, Phường Cầu Giấy, Hà Nội". */
export function formatAddress(listing) {
  const parts = [listing.address, listing.ward || listing.district, listing.city].filter(Boolean);
  // Addresses picked from autocomplete often already contain the ward and city.
  return parts.filter((part, i) => i === 0 || !foldVietnamese(parts[0]).includes(foldVietnamese(part))).join(', ');
}

/** "Quận Cầu Giấy, Hà Nội" - the pre-2025 area, shown next to the new address. Null when there is nothing to add. */
export function formatLegacyArea(listing) {
  if (!listing.district || !listing.ward) return null;
  const oldCity = listing.legacyCity || listing.city;
  return `${listing.district}, ${oldCity}`;
}
