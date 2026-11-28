import { t } from '../i18n';
export const WATER_UNIT_LABELS = { PER_M3: t('đ/m³'), PER_PERSON: t('đ/người/tháng') };

// Rough monthly usage per person, only for the estimate shown to renters.
export const DEFAULT_KWH_PER_PERSON = 50;
export const M3_WATER_PER_PERSON = 4;

export function formatMoney(value) {
  return new Intl.NumberFormat('vi-VN').format(Math.round(value)) + t('đ');
}

// Past these a water price is almost always a typo (an extra zero) or the wrong unit; warn, don't block.
const WATER_UNUSUAL = { PER_M3: 50000, PER_PERSON: 300000 };

/** A warning for a water price far outside what rooms charge, or null. */
export function waterPriceWarning(price, unit) {
  if (price == null || !(price > WATER_UNUSUAL[unit])) return null;
  return unit === 'PER_M3'
    ? t(
    'Cao bất thường: nước theo m³ thường khoảng 15.000–35.000đ. Nếu thu theo đầu người, chọn đ/người/tháng.'
  )
    : t(
    'Cao bất thường: nước theo người thường khoảng 50.000–150.000đ/tháng, kiểm tra lại.'
  );
}

/**
 * Monthly cost lines for `people` tenants using `kwh` electricity and parking `vehicles`.
 * Lines the landlord left blank come back with amount null so the UI can say "chưa ghi".
 */
export function estimateMonthly(listing, { people, kwh, vehicles }) {
  const num = (v) => (v == null ? null : Number(v));
  const electricity = num(listing.electricityPrice);
  const water = num(listing.waterPrice);
  const lines = [
    { key: 'rent', label: t('Tiền phòng'), amount: Number(listing.price) },
    {
      key: 'electricity',
      label: t('Điện (~{0} kWh)', [kwh]),
      amount: electricity == null ? null : electricity * kwh,
    },
    {
      key: 'water',
      label: listing.waterPriceUnit === 'PER_PERSON' ? t('Nước ({0} người)', [people]) : t('Nước (~{0} m³)', [people * M3_WATER_PER_PERSON]),
      amount:
        water == null ? null : water * (listing.waterPriceUnit === 'PER_PERSON' ? people : people * M3_WATER_PER_PERSON),
    },
    { key: 'internet', label: 'Internet', amount: num(listing.internetFee) },
    { key: 'service', label: t('Phí dịch vụ'), amount: num(listing.serviceFee) },
    {
      key: 'parking',
      label: vehicles > 0 ? t('Gửi xe ({0} xe)', [vehicles]) : t('Gửi xe'),
      amount: listing.parkingFee == null ? null : num(listing.parkingFee) * vehicles,
    },
  ];
  const total = lines.reduce((sum, l) => sum + (l.amount || 0), 0);
  const missing = lines.filter((l) => l.amount == null).map((l) => l.key);
  return { lines, total, missing };
}

/** True when the landlord filled in at least one running cost, so the breakdown is worth showing. */
export function hasCostInfo(listing) {
  return ['electricityPrice', 'waterPrice', 'internetFee', 'serviceFee', 'parkingFee', 'depositMonths'].some(
    (k) => listing[k] != null
  );
}
