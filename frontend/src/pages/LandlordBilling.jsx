import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Plus, ReceiptText, Users, Zap } from 'lucide-react';
import BankAccountCard from '../components/billing/BankAccountCard';
import CreateTenancyModal from '../components/billing/CreateTenancyModal';
import IssueBillModal from '../components/billing/IssueBillModal';
import { BillStatusBadge } from '../components/billing/BillParts';
import TestClockBar from '../components/billing/TestClockBar';
import ConfirmModal from '../components/ConfirmModal';
import {
  cancelBill,
  confirmBillPaid,
  endTenancy,
  getLandlordTenancies,
  getTestClock,
  markTransferNotReceived,
} from '../services/billingService';
import { formatMoney, WATER_UNIT_LABELS } from '../constants/utilityCosts';
import { currentPeriod, formatDay, periodLabel } from '../constants/rentBills';
import { t } from '../i18n';

const SHOWN_BILLS = 3;

function BillRow({ bill, onAction, busy }) {
  const open = bill.status === 'UNPAID' || bill.status === 'TRANSFER_REPORTED';
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/bills/${bill.id}`} className="font-medium text-gray-900 hover:underline">
            {periodLabel(bill.period)}
          </Link>
          <BillStatusBadge bill={bill} />
        </div>
        <p className="mt-0.5 text-sm text-gray-600">
          <span className="font-semibold tabular-nums text-gray-900">{formatMoney(bill.total)}</span>
          {bill.status === 'PAID' ? t(' · đã thu {0}', [formatDay(bill.paidAt)]) : t(' · hạn {0}', [formatDay(bill.dueDate)])}
          {bill.status === 'TRANSFER_REPORTED' && (
            <span className="text-blue-800">{t(' · người thuê báo đã chuyển, nội dung RVHD')}{bill.id}</span>
          )}
        </p>
      </div>
      {open && (
        <div className="flex flex-shrink-0 flex-wrap gap-2">
          {bill.status === 'TRANSFER_REPORTED' ? (
            <>
              <button type="button" disabled={busy} onClick={() => onAction('notReceived', bill)} className="btn-secondary px-3 py-1.5 text-xs">{t('Chưa nhận được')}</button>
              <button type="button" disabled={busy} onClick={() => onAction('confirm', bill)} className="btn-primary px-3 py-1.5 text-xs">{t('Đã nhận tiền')}</button>
            </>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => onAction('cancel', bill)} className="btn-secondary px-3 py-1.5 text-xs">{t('Hủy')}</button>
              <button type="button" disabled={busy} onClick={() => onAction('cash', bill)} className="btn-secondary px-3 py-1.5 text-xs">{t('Đã thu tiền mặt')}</button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function TenancyCard({ tenancy, onIssue, onAction, onEnd, busyBillId }) {
  const [showAll, setShowAll] = useState(false);
  const ended = tenancy.status === 'ENDED';
  const bills = showAll ? tenancy.bills : tenancy.bills.slice(0, SHOWN_BILLS);
  const terms = [
    t('Phòng {0}', [formatMoney(tenancy.monthlyRent)]),
    t('Điện {0}/kWh', [formatMoney(tenancy.electricityPrice)]),
    t('Nước {0}{1}', [
      formatMoney(tenancy.waterPrice),
      WATER_UNIT_LABELS[tenancy.waterPriceUnit].replace(t('đ'), '')
    ]),
    Number(tenancy.internetFee) > 0 && `Internet ${formatMoney(tenancy.internetFee)}`,
    Number(tenancy.serviceFee) > 0 && t('Dịch vụ {0}', [formatMoney(tenancy.serviceFee)]),
    Number(tenancy.parkingFee) > 0 && tenancy.vehicles > 0 && t('Gửi xe {0} × {1}', [formatMoney(tenancy.parkingFee), tenancy.vehicles]),
  ].filter(Boolean);

  return (
    <li className={`surface overflow-hidden ${ended ? 'opacity-75' : ''}`}>
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {tenancy.listingId ? (
              <Link to={`/listings/${tenancy.listingId}`} className="font-semibold text-gray-900 hover:underline">
                {tenancy.roomLabel}
              </Link>
            ) : (
              <p className="font-semibold text-gray-900">{tenancy.roomLabel}</p>
            )}
            {ended && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">{t('Đã kết thúc')}</span>}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600">
            <span className="flex items-center gap-1.5">
              <Users size={14} className="text-gray-400" /> {tenancy.tenantName} · {tenancy.occupants}{t(' người')}</span>
            <span className="flex items-center gap-1.5">
              <CalendarClock size={14} className="text-gray-400" />{t(' Chốt ngày ')}{tenancy.billingDay}{t(', hạn ')}{tenancy.paymentDueDays}{t(' ngày')}</span>
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {terms.map((t) => (
              <span key={t} className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                {t}
              </span>
            ))}
          </div>
        </div>
        {tenancy.billablePeriods.length > 0 && (
          <button type="button" onClick={() => onIssue(tenancy)} className="btn-primary flex-shrink-0">
            <Zap size={16} />
            {tenancy.billablePeriods.length === 1
              ? t('Lập hóa đơn {0}', [periodLabel(tenancy.billablePeriods[0]).toLowerCase()])
              : t('Lập hóa đơn ({0} tháng chưa lập)', [tenancy.billablePeriods.length])}
          </button>
        )}
      </div>
      <div className="border-t border-gray-100 bg-gray-50/60 px-5">
        {tenancy.bills.length === 0 ? (
          <p className="py-4 text-sm text-gray-500">{t('Chưa có hóa đơn.')}{tenancy.nextElectricityFrom != null
              ? t(' Điện bắt đầu từ chỉ số {0}{1}.', [
              tenancy.nextElectricityFrom,
              tenancy.nextWaterFrom != null ? t(', nước từ {0}', [tenancy.nextWaterFrom]) : ''
            ])
              : t(' Mỗi tháng bạn nhập số kWh đã dùng.')}
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {bills.map((b) => (
              <BillRow key={b.id} bill={b} onAction={onAction} busy={busyBillId === b.id} />
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between gap-3 border-t border-gray-100 py-2.5 text-sm">
          {tenancy.bills.length > SHOWN_BILLS ? (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="link-accent">
              {showAll ? t('Thu gọn') : t('Xem tất cả {0} hóa đơn', [tenancy.bills.length])}
            </button>
          ) : (
            <span />
          )}
          {!ended && (
            <button type="button" onClick={() => onEnd(tenancy)} className="text-gray-500 hover:text-red-600">{t('Kết thúc thuê')}</button>
          )}
        </div>
      </div>
    </li>
  );
}

export default function LandlordBilling() {
  const [tenancies, setTenancies] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [issuing, setIssuing] = useState(null);
  const [ending, setEnding] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [busyBillId, setBusyBillId] = useState(null);
  const [clock, setClock] = useState(null);

  function reload() {
    return getLandlordTenancies()
      .then(setTenancies)
      .catch(() => setError(t('Không tải được danh sách phòng đang thu tiền.')));
  }

  useEffect(() => {
    reload();
    getTestClock()
      .then(setClock)
      .catch(() => setClock(null));
  }, []);

  const busyListingIds = useMemo(
    () => new Set((tenancies || []).filter((t) => t.status === 'ACTIVE' && t.listingId).map((t) => t.listingId)),
    [tenancies]
  );

  // The backend's billing month: the real one, or the test clock's when that is on.
  const thisPeriod = clock?.enabled ? clock.today.slice(0, 7) : currentPeriod();

  const stats = useMemo(() => {
    const all = (tenancies || []).flatMap((t) => t.bills);
    const open = all.filter((b) => b.status === 'UNPAID' || b.status === 'TRANSFER_REPORTED');
    const period = thisPeriod;
    return {
      active: (tenancies || []).filter((t) => t.status === 'ACTIVE').length,
      waiting: open.reduce((s, b) => s + Number(b.total), 0),
      waitingCount: open.length,
      overdue: open.filter((b) => b.overdue).length,
      collected: all.filter((b) => b.status === 'PAID' && b.period === period).reduce((s, b) => s + Number(b.total), 0),
    };
  }, [tenancies, thisPeriod]);

  async function runBillAction(action, bill) {
    if (action === 'cancel' || action === 'cash') {
      setConfirming({ action, bill });
      return;
    }
    await doBillAction(action, bill);
  }

  async function doBillAction(action, bill) {
    setConfirming(null);
    setBusyBillId(bill.id);
    setError('');
    try {
      if (action === 'confirm') await confirmBillPaid(bill.id, 'BANK_TRANSFER');
      if (action === 'cash') await confirmBillPaid(bill.id, 'CASH');
      if (action === 'notReceived') await markTransferNotReceived(bill.id);
      if (action === 'cancel') await cancelBill(bill.id);
      await reload();
    } catch (err) {
      setError(err.response?.data?.message || t('Không cập nhật được hóa đơn, thử lại sau.'));
    } finally {
      setBusyBillId(null);
    }
  }

  async function handleEnd() {
    const target = ending;
    setEnding(null);
    try {
      await endTenancy(target.id);
      await reload();
    } catch (err) {
      setError(err.response?.data?.message || t('Không kết thúc được, thử lại sau.'));
    }
  }

  const active = (tenancies || []).filter((t) => t.status === 'ACTIVE');
  const ended = (tenancies || []).filter((t) => t.status === 'ENDED');

  return (
    <div className="bg-gray-50">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="page-title">{t('Thu tiền phòng')}</h1>
            <p className="mt-1 max-w-[62ch] text-gray-600">{t(
              'Nhập chỉ số điện nước, hệ thống tự tính hóa đơn theo giá bạn đã công bố và gửi cho người thuê kèm mã VietQR.'
            )}</p>
          </div>
          <button type="button" onClick={() => setCreating(true)} className="btn-primary">
            <Plus size={17} />{t(' Thêm phòng thu tiền')}</button>
        </div>

        <TestClockBar
          clock={clock}
          onChange={(next) => {
            setClock(next);
            reload();
          }}
        />

        <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: t('Phòng đang thu tiền'), value: stats.active },
            { label: t('Chờ thu'), value: formatMoney(stats.waiting), sub: t('{0} hóa đơn', [stats.waitingCount]) },
            { label: t('Quá hạn'), value: stats.overdue, tone: stats.overdue > 0 ? 'text-red-600' : '' },
            { label: t('Đã thu {0}', [periodLabel(thisPeriod).toLowerCase()]), value: formatMoney(stats.collected) },
          ].map((s) => (
            <div key={s.label} className="surface px-4 py-3">
              <dt className="text-xs text-gray-500">{s.label}</dt>
              <dd className={`mt-0.5 text-lg font-bold tabular-nums text-gray-900 ${s.tone || ''}`}>{tenancies ? s.value : '…'}</dd>
              {s.sub && tenancies && <dd className="text-xs text-gray-500">{s.sub}</dd>}
            </div>
          ))}
        </dl>

        {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
          <div className="min-w-0">
            {tenancies === null && <div className="surface h-48 animate-pulse" />}
            {tenancies?.length === 0 && (
              <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center">
                <ReceiptText size={28} className="mx-auto text-gray-400" />
                <p className="mt-3 font-semibold text-gray-900">{t('Chưa có phòng nào thu tiền qua RoomieVibe')}</p>
                <p className="mx-auto mt-1 max-w-md text-sm text-gray-600">{t(
                  'Chọn một tin đăng và người thuê đã nhắn tin với bạn. Mỗi tháng bạn chỉ cần nhập chỉ số công tơ.'
                )}</p>
                <button type="button" onClick={() => setCreating(true)} className="btn-primary mt-5">
                  <Plus size={17} />{t(' Thêm phòng thu tiền')}</button>
              </div>
            )}
            {active.length > 0 && (
              <ul className="space-y-4">
                {active.map((t) => (
                  <TenancyCard key={t.id} tenancy={t} onIssue={setIssuing} onAction={runBillAction} onEnd={setEnding} busyBillId={busyBillId} />
                ))}
              </ul>
            )}
            {ended.length > 0 && (
              <>
                <h2 className="mb-3 mt-8 text-sm font-semibold text-gray-500">{t('Đã kết thúc')}</h2>
                <ul className="space-y-4">
                  {ended.map((t) => (
                    <TenancyCard key={t.id} tenancy={t} onIssue={setIssuing} onAction={runBillAction} onEnd={setEnding} busyBillId={busyBillId} />
                  ))}
                </ul>
              </>
            )}
          </div>

          <aside className="space-y-4">
            <BankAccountCard />
            <div className="surface p-5 text-sm text-gray-600">
              <p className="font-semibold text-gray-900">{t('Cách thu tiền')}</p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                <li>{t('Đến ngày chốt, bấm "Lập hóa đơn" và nhập chỉ số công tơ.')}</li>
                <li>{t('Người thuê nhận hóa đơn, quét VietQR hoặc trả bằng ví.')}</li>
                <li>{t('Trả bằng ví thì tự xác nhận; chuyển khoản thì bạn bấm "Đã nhận tiền".')}</li>
              </ol>
              <p className="mt-3 text-xs text-gray-500">{t('Người thuê được nhắc trước hạn 1 ngày và khi quá hạn.')}</p>
            </div>
          </aside>
        </div>
      </div>
      {creating && (
        <CreateTenancyModal
          busyListingIds={busyListingIds}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            reload();
          }}
        />
      )}
      {issuing && (
        <IssueBillModal
          tenancy={issuing}
          onClose={() => setIssuing(null)}
          onIssued={() => {
            setIssuing(null);
            reload();
          }}
        />
      )}
      <ConfirmModal
        open={Boolean(ending)}
        title={t('Kết thúc thu tiền phòng này?')}
        message={t(
          'Không lập được hóa đơn mới cho người thuê này nữa. Hóa đơn chưa trả vẫn thanh toán được.'
        )}
        confirmLabel={t('Kết thúc')}
        danger
        onConfirm={handleEnd}
        onCancel={() => setEnding(null)}
      />
      <ConfirmModal
        open={Boolean(confirming)}
        title={confirming?.action === 'cancel' ? t('Hủy hóa đơn này?') : t('Xác nhận đã thu tiền mặt?')}
        message={
          confirming?.action === 'cancel'
            ? t(
            'Người thuê sẽ được báo là không cần trả hóa đơn này. Bạn có thể lập lại hóa đơn cho tháng đó.'
          )
            : t(
            'Hóa đơn {0} sẽ được đánh dấu đã thanh toán và gửi biên nhận cho người thuê.',
            [confirming ? formatMoney(confirming.bill.total) : '']
          )
        }
        confirmLabel={confirming?.action === 'cancel' ? t('Hủy hóa đơn') : t('Đã thu tiền')}
        danger={confirming?.action === 'cancel'}
        onConfirm={() => doBillAction(confirming.action, confirming.bill)}
        onCancel={() => setConfirming(null)}
      />
    </div>
  );
}
