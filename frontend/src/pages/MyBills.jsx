import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ReceiptText } from 'lucide-react';
import { BillStatusBadge } from '../components/billing/BillParts';
import TestClockBar from '../components/billing/TestClockBar';
import { getMyTenancies, getTestClock } from '../services/billingService';
import { formatMoney, WATER_UNIT_LABELS } from '../constants/utilityCosts';
import { formatDay, periodLabel } from '../constants/rentBills';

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
            {bill.status === 'PAID' ? `Đã trả ${formatDay(bill.paidAt)}` : `Hạn ${formatDay(bill.dueDate)}`}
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
        <h1 className="page-title">Hóa đơn tiền phòng</h1>
        <p className="mt-1 text-gray-600">Hóa đơn hằng tháng chủ nhà gửi qua RoomieVibe, trả bằng VietQR hoặc ví.</p>
        <TestClockBar clock={clock} readOnly />

        {tenancies === null && <div className="surface mt-6 h-48 animate-pulse" />}

        {tenancies?.length === 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center">
            <ReceiptText size={28} className="mx-auto text-gray-400" />
            <p className="mt-3 font-semibold text-gray-900">Chưa có hóa đơn nào</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-gray-600">
              Khi chủ nhà thêm bạn làm người thuê trên RoomieVibe, hóa đơn điện nước hằng tháng sẽ hiện ở đây và gửi về email.
            </p>
          </div>
        )}

        {toPay.length > 0 && (
          <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="font-semibold text-amber-900">Cần thanh toán</h2>
            <ul className="mt-2 divide-y divide-amber-200/70">
              {toPay.map((b) => (
                <li key={b.id}>
                  <Link to={`/bills/${b.id}`} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-gray-900">
                        {periodLabel(b.period)} · {b.roomLabel}
                      </span>
                      <span className={`text-sm ${b.overdue ? 'font-medium text-red-700' : 'text-amber-800'}`}>
                        {b.overdue ? 'Quá hạn từ ' : 'Hạn '}
                        {formatDay(b.dueDate)}
                      </span>
                    </span>
                    <span className="btn-primary flex-shrink-0 px-3 py-1.5 text-sm">Trả {formatMoney(b.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(tenancies || []).map((t) => (
          <section key={t.id} className="surface mt-6 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-semibold text-gray-900">{t.roomLabel}</h2>
                <p className="text-sm text-gray-600">
                  Chủ nhà {t.landlordName}
                  {t.address && ` · ${t.address}`}
                </p>
              </div>
              {t.status === 'ENDED' && (
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">Đã kết thúc</span>
              )}
            </div>
            <p className="mt-2 text-xs text-gray-500">
              Phòng {formatMoney(t.monthlyRent)} · Điện {formatMoney(t.electricityPrice)}/kWh · Nước {formatMoney(t.waterPrice)}
              {WATER_UNIT_LABELS[t.waterPriceUnit].replace('đ', '')} · chốt ngày {t.billingDay}
            </p>
            {t.bills.length === 0 ? (
              <p className="mt-3 text-sm text-gray-500">Chưa có hóa đơn.</p>
            ) : (
              <ul className="mt-2 divide-y divide-gray-100">
                {t.bills.map((b) => (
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
