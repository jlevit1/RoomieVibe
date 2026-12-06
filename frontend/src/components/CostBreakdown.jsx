import { formatMoney, hasCostInfo } from '../constants/utilityCosts';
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

export default function CostBreakdown({ listing }) {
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
      <dl className="mt-5 max-w-xl divide-y divide-gray-100 rounded-2xl border border-gray-200">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-4 px-4 py-3 text-sm">
            <dt className="text-gray-600">{row.label}</dt>
            <dd className="text-right">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
