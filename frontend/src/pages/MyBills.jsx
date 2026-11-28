import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ReceiptText } from 'lucide-react';
import { BillStatusBadge } from '../components/billing/BillParts';
import TestClockBar from '../components/billing/TestClockBar';
import { getMyTenancies, getTestClock } from '../services/billingService';
import { formatMoney, WATER_UNIT_LABELS } from '../constants/utilityCosts';
import { formatDay, periodLabel } from '../constants/rentBills';
import { t } from '../i18n';

function BillLink({ bill }) {
  return (
    <li>
      <Link to={`/bills/${bill.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-gray-50 sm:-mx-2 sm:rounded-lg sm:px-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-gray-900">{periodLabel(bill.period)}</span>
            <BillStatusBadge bill={bill} />
          </div>
          <p className="mt-0.5 text-sm text-gray-600">
            {bill.status === 'PAID' ? t('Đã trả {0}', [formatDay(bill.paidAt)]) : t('Hạn {0}', [formatDay(bill.dueDate)])}
          </p>
        </div>
        <span className="flex flex-shrink-0 items-center gap-1 font-semibold tabular-nums text-gray-900">
          {formatMoney(bill.total)} <ChevronRight size={16} className="text-gray-400" />
        </span>
      </Link>
    </li>
  );
}

export default function MyBills() {
  const [tenancies, setTenancies] = useState(null);
  const [clock, setClock] = useState(null);

  useEffect(() => {
    getMyTenancies()
      .then(setTenancies)
      .catch(() => setTenancies([]));
    getTestClock()
      .then(setClock)
      .catch(() => setClock(null));
  }, []);

  const toPay = (tenancies || [])
    .flatMap((t) => t.bills)
    .filter((b) => b.status === 'UNPAID')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <div className="bg-gray-50">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="page-title">{t('Hóa đơn tiền phòng')}</h1>
        <p className="mt-1 text-gray-600">{t('Hóa đơn hằng tháng chủ nhà gửi qua RoomieVibe, trả bằng VietQR hoặc ví.')}</p>
        <TestClockBar clock={clock} readOnly />

        {tenancies === null && <div className="surface mt-6 h-48 animate-pulse" />}

        {tenancies?.length === 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center">
            <ReceiptText size={28} className="mx-auto text-gray-400" />
            <p className="mt-3 font-semibold text-gray-900">{t('Chưa có hóa đơn nào')}</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-gray-600">{t(
              'Khi chủ nhà thêm bạn làm người thuê trên RoomieVibe, hóa đơn điện nước hằng tháng sẽ hiện ở đây và gửi về email.'
            )}</p>
          </div>
        )}

        {toPay.length > 0 && (
          <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="font-semibold text-amber-900">{t('Cần thanh toán')}</h2>
            <ul className="mt-2 divide-y divide-amber-200/70">
              {toPay.map((b) => (
                <li key={b.id}>
                  <Link to={`/bills/${b.id}`} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-gray-900">
                        {periodLabel(b.period)} · {b.roomLabel}
                      </span>
                      <span className={`text-sm ${b.overdue ? 'font-medium text-red-700' : 'text-amber-800'}`}>
                        {b.overdue ? t('Quá hạn từ ') : t('Hạn ')}
                        {formatDay(b.dueDate)}
                      </span>
                    </span>
                    <span className="btn-primary flex-shrink-0 px-3 py-1.5 text-sm">{t('Trả ')}{formatMoney(b.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(tenancies || []).map((item) => (
          <section key={item.id} className="surface mt-6 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-semibold text-gray-900">{item.roomLabel}</h2>
                <p className="text-sm text-gray-600">{t('Chủ nhà ')}{item.landlordName}
                  {item.address && ` · ${item.address}`}
                </p>
              </div>
              {item.status === 'ENDED' && (
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">{t('Đã kết thúc')}</span>
              )}
            </div>
            <p className="mt-2 text-xs text-gray-500">{t('Phòng ')}{formatMoney(item.monthlyRent)}{t(' · Điện ')}{formatMoney(item.electricityPrice)}{t('/kWh · Nước ')}{formatMoney(item.waterPrice)}
              {WATER_UNIT_LABELS[item.waterPriceUnit].replace(t('đ'), '')}{t(' · chốt ngày ')}{item.billingDay}
            </p>
            {item.bills.length === 0 ? (
              <p className="mt-3 text-sm text-gray-500">{t('Chưa có hóa đơn.')}</p>
            ) : (
              <ul className="mt-2 divide-y divide-gray-100">
                {item.bills.map((b) => (
                  <BillLink key={b.id} bill={b} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
