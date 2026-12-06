import { formatMoney } from './utilityCosts';
import { t } from '../i18n';

export const BILL_STATUS = {
  UNPAID: { label: t('Chưa thanh toán'), className: 'bg-amber-50 text-amber-800' },
  TRANSFER_REPORTED: { label: t('Chờ chủ nhà xác nhận'), className: 'bg-blue-50 text-blue-800' },
  PAID: { label: t('Đã thanh toán'), className: 'bg-emerald-50 text-emerald-700' },
  CANCELLED: { label: t('Đã hủy'), className: 'bg-gray-100 text-gray-600' },
};

export const OVERDUE_STATUS = { label: t('Quá hạn'), className: 'bg-red-50 text-red-700' };

export const PAYMENT_METHOD_LABELS = {
  WALLET: t('Ví RoomieVibe'),
  BANK_TRANSFER: t('Chuyển khoản ngân hàng'),
  CASH: t('Tiền mặt'),
};

export function billStatus(bill) {
  return bill.overdue ? OVERDUE_STATUS : BILL_STATUS[bill.status];
}

/** "2026-11" -> "Tháng 11/2026". */
export function periodLabel(period) {
  const [year, month] = period.split('-');
  return t('Tháng {0}/{1}', [Number(month), year]);
}

export function currentPeriod() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function formatDay(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** " (1000 → 1080)" when both readings are known; bills entered as "kWh used" have none. */
function readings(from, to) {
  return from != null && to != null ? ` (${from} → ${to})` : '';
}

/** Bill lines as shown on screen, in the same order and with the same formula as the backend. */
export function billLines(bill) {
  const lines = [{ label: t('Tiền phòng'), amount: Number(bill.rent) }];
  lines.push({
    label: t('Điện'),
    detail: `${bill.electricityUsage} kWh${readings(bill.electricityFrom, bill.electricityTo)} × ${formatMoney(bill.electricityPrice)}`,
    amount: Number(bill.electricityAmount),
  });
  if (bill.waterPriceUnit === 'PER_M3') {
    lines.push({
      label: t('Nước'),
      detail: `${bill.waterUsage} m³${readings(bill.waterFrom, bill.waterTo)} × ${formatMoney(bill.waterPrice)}`,
      amount: Number(bill.waterAmount),
    });
  } else {
    lines.push({
      label: t('Nước'),
      detail: t('{0} người × {1}', [bill.occupants, formatMoney(bill.waterPrice)]),
      amount: Number(bill.waterAmount),
    });
  }
  if (Number(bill.internetFee) > 0) lines.push({ label: 'Internet', amount: Number(bill.internetFee) });
  if (Number(bill.serviceFee) > 0) lines.push({ label: t('Phí dịch vụ'), amount: Number(bill.serviceFee) });
  if (Number(bill.parkingAmount) > 0) lines.push({ label: t('Gửi xe'), amount: Number(bill.parkingAmount) });
  if (bill.extraAmount != null) lines.push({ label: bill.extraLabel, amount: Number(bill.extraAmount) });
  return lines;
}

/**
 * One meter on the bill form: the landlord types either the new reading ("reading" mode) or what was used this
 * month ("usage" mode, the only one when there is no earlier reading). Returns null while nothing usable is typed.
 */
export function meterValue(from, mode, input) {
  if (input === '' || input == null) return null;
  const value = Number(input);
  // Meters count whole kWh / m³ (the backend takes integers); a decimal is not a valid entry yet.
  if (!Number.isInteger(value)) return null;
  if (mode === 'usage') return { from, to: from == null ? null : from + value, usage: value };
  return { from, to: value, usage: value - from };
}

/** Live preview while the landlord fills the bill form; mirrors RentBillingServiceImpl.issueBill. */
export function previewBill(tenancy, { electricity, water, occupants, extraLabel, extraAmount }) {
  const perM3 = tenancy.waterPriceUnit === 'PER_M3';
  const elec = electricity ?? { from: null, to: null, usage: 0 };
  const wat = water ?? { from: null, to: null, usage: 0 };
  const bill = {
    rent: tenancy.monthlyRent,
    electricityPrice: tenancy.electricityPrice,
    electricityFrom: elec.from,
    electricityTo: elec.to,
    electricityUsage: Math.max(0, elec.usage),
    waterPrice: tenancy.waterPrice,
    waterPriceUnit: tenancy.waterPriceUnit,
    waterFrom: wat.from,
    waterTo: wat.to,
    waterUsage: Math.max(0, wat.usage),
    internetFee: tenancy.internetFee,
    serviceFee: tenancy.serviceFee,
    parkingAmount: Number(tenancy.parkingFee) * tenancy.vehicles,
    occupants: occupants ?? tenancy.occupants,
    extraLabel: extraLabel || t('Khoản khác'),
    extraAmount: extraAmount ? Number(extraAmount) : null,
  };
  bill.electricityAmount = bill.electricityUsage * Number(bill.electricityPrice);
  bill.waterAmount = perM3 ? bill.waterUsage * Number(bill.waterPrice) : Number(bill.waterPrice) * bill.occupants;
  // A meter not typed yet is "not entered" (amount null), not 0 kWh = 0đ, which reads like a pricing bug.
  const lines = billLines(bill).map((l, i) => {
    if (i === 1 && !electricity) return { label: t('Điện'), detail: `${formatMoney(bill.electricityPrice)}/kWh`, amount: null };
    if (i === 2 && perM3 && !water) return { label: t('Nước'), detail: `${formatMoney(bill.waterPrice)}/m³`, amount: null };
    return l;
  });
  const missing = [!electricity && t('điện'), perM3 && !water && t('nước')].filter(Boolean);
  return { lines, missing, total: lines.reduce((sum, l) => sum + (l.amount ?? 0), 0) };
}

/**
 * VietQR image (NAPAS 247 standard) rendered by VietQR's free quick-link service: any Vietnamese banking app can
 * scan it, with the amount and transfer content filled in.
 */
export function vietQrImageUrl(bank, amount, content) {
  const params = new URLSearchParams({
    amount: String(Math.round(Number(amount))),
    addInfo: content,
    accountName: bank.bankAccountName,
  });
  return `https://img.vietqr.io/image/${bank.bankBin}-${encodeURIComponent(bank.bankAccountNumber)}-compact2.png?${params}`;
}
