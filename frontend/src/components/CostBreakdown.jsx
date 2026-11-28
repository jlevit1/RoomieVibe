import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { DEFAULT_KWH_PER_PERSON, estimateMonthly, formatMoney, hasCostInfo } from '../constants/utilityCosts';
import { t } from '../i18n';

function feeText(value, unit) {
  if (value == null) return <span className="text-gray-400">{t('Chưa ghi')}</span>;
  if (Number(value) === 0) return <span className="font-medium text-emerald-700">{t('Miễn phí')}</span>;
  return (
    <>
      <span className="font-semibold text-gray-900">{formatMoney(value)}</span>
      <span className="text-gray-500">{unit}</span>
    </>
  );
}

const WATER_SUFFIX = { PER_M3: '/m³', PER_PERSON: t('/người/tháng') };

function depositText(months, amount) {
  if (months == null) return <span className="text-gray-400">{t('Chưa ghi')}</span>;
  if (months === 0) return <span className="font-medium text-emerald-700">{t('Không cần cọc')}</span>;
  return (
    <span className="font-semibold text-gray-900">
      {months}{t(' tháng ')}<span className="font-normal text-gray-500">({formatMoney(amount)})</span>
    </span>
  );
}

function Stepper({ label, value, min, max, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-gray-700">{label}</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={t('Giảm {0}', [label])}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:border-gray-500 disabled:opacity-40"
        >
          <Minus size={14} />
        </button>
        <span className="w-7 text-center text-sm font-semibold tabular-nums text-gray-900">{value}</span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={t('Tăng {0}', [label])}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:border-gray-500 disabled:opacity-40"
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}

export default function CostBreakdown({ listing }) {
  const maxPeople = Math.max(1, Math.min(listing.maxOccupants || 4, 8));
  const [people, setPeople] = useState(1);
  const [vehicles, setVehicles] = useState(1);
  const [kwh, setKwh] = useState(DEFAULT_KWH_PER_PERSON);

  if (!hasCostInfo(listing)) {
    return (
      <div>
        <h2 className="text-lg font-semibold text-gray-900">{t('Chi phí hàng tháng')}</h2>
        <p className="mt-3 rounded-xl bg-gray-50 p-4 text-sm text-gray-600">{t(
          'Chủ nhà chưa ghi giá điện, nước và phí dịch vụ. Hãy hỏi rõ trước khi đặt cọc.'
        )}</p>
      </div>
    );
  }

  const { lines, total, missing } = estimateMonthly(listing, { people, kwh: kwh * people, vehicles });
  const deposit = listing.depositMonths != null ? Number(listing.price) * listing.depositMonths : null;

  const rows = [
    { label: t('Điện'), value: feeText(listing.electricityPrice, '/kWh') },
    { label: t('Nước'), value: feeText(listing.waterPrice, WATER_SUFFIX[listing.waterPriceUnit] || '') },
    { label: 'Internet', value: feeText(listing.internetFee, t('/tháng')) },
    { label: t('Phí dịch vụ'), value: feeText(listing.serviceFee, t('/tháng')) },
    { label: t('Gửi xe'), value: feeText(listing.parkingFee, t('/xe/tháng')) },
    { label: t('Tiền cọc'), value: depositText(listing.depositMonths, deposit) },
  ];

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900">{t('Chi phí hàng tháng')}</h2>
      <p className="mt-1 text-sm text-gray-600">{t('Giá do chủ nhà công bố, ngoài tiền phòng.')}</p>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <div>
          <dl className="divide-y divide-gray-100 rounded-2xl border border-gray-200">
            {rows.map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-4 px-4 py-3 text-sm">
                <dt className="text-gray-600">{row.label}</dt>
                <dd className="text-right">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="rounded-2xl bg-gray-50 p-5">
          <p className="font-semibold text-gray-900">{t('Ước tính mỗi tháng')}</p>
          <div className="mt-4 space-y-3">
            <Stepper label={t('Số người ở')} value={people} min={1} max={maxPeople} onChange={setPeople} />
            <Stepper label={t('Số xe máy')} value={vehicles} min={0} max={4} onChange={setVehicles} />
            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="kwh" className="text-gray-700">{t('Điện mỗi người')}</label>
                <span className="font-semibold tabular-nums text-gray-900">{kwh} kWh</span>
              </div>
              <input
                id="kwh"
                type="range"
                min={20}
                max={150}
                step={10}
                value={kwh}
                onChange={(e) => setKwh(Number(e.target.value))}
                className="mt-2 w-full accent-blue-700"
              />
              <p className="text-xs text-gray-500">{t('Có điều hòa thường 80–120 kWh/người')}</p>
            </div>
          </div>

          <dl className="mt-4 space-y-1.5 border-t border-gray-200 pt-4 text-sm">
            {lines
              .filter((l) => l.amount != null && l.amount > 0)
              .map((l) => (
                <div key={l.key} className="flex justify-between gap-3">
                  <dt className="text-gray-600">{l.label}</dt>
                  <dd className="tabular-nums text-gray-900">{formatMoney(l.amount)}</dd>
                </div>
              ))}
          </dl>
          <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-gray-200 pt-3">
            <span className="font-semibold text-gray-900">{t('Tổng')}</span>
            <span className="text-xl font-bold tabular-nums text-orange-600">{formatMoney(total)}</span>
          </div>
          {people > 1 && (
            <p className="mt-0.5 text-right text-sm text-gray-600">≈ {formatMoney(total / people)}{t('/người')}</p>
          )}
          {missing.length > 0 && (
            <p className="mt-3 text-xs text-gray-500">{t('Chưa tính các khoản chủ nhà chưa ghi.')}</p>
          )}
          {deposit != null && deposit > 0 && (
            <p className="mt-3 rounded-xl bg-white px-3 py-2.5 text-sm text-gray-700">{t('Khi dọn vào cần khoảng ')}<span className="font-semibold text-gray-900">{formatMoney(deposit + total)}</span>{' '}{t('(cọc ')}{listing.depositMonths}{t(' tháng + tháng đầu).')}</p>
          )}
        </div>
      </div>
    </div>
  );
}
