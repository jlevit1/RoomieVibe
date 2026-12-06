import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, QrCode, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BillStatusBadge, CopyField } from '../components/billing/BillParts';
import ConfirmModal from '../components/ConfirmModal';
import {
  cancelBill,
  confirmBillPaid,
  getBill,
  markTransferNotReceived,
  payBillWithWallet,
  reportBillTransfer,
} from '../services/billingService';
import { getWallet } from '../services/walletService';
import { walletState } from '../utils/topUpReturn';
import { findBank } from '../constants/banks';
import { formatMoney } from '../constants/utilityCosts';
import { PAYMENT_METHOD_LABELS, billLines, formatDay, periodLabel, vietQrImageUrl } from '../constants/rentBills';
import { t } from '../i18n';

function formatDateTime(iso) {
  return new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
}

function TenantPayment({ bill, onChanged }) {
  const [balance, setBalance] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmWallet, setConfirmWallet] = useState(false);
  const bank = bill.landlordBank;
  const bankInfo = bank ? findBank(bank.bankBin) : null;
  const enough = balance != null && balance >= Number(bill.total);

  useEffect(() => {
    getWallet()
      .then((w) => setBalance(Number(w.balance)))
      .catch(() => {});
  }, []);

  async function run(action) {
    setConfirmWallet(false);
    setBusy(true);
    setError('');
    try {
      onChanged(await action());
    } catch (err) {
      setError(err.response?.data?.message || t('Không thực hiện được, thử lại sau.'));
    } finally {
      setBusy(false);
    }
  }

  if (bill.status === 'TRANSFER_REPORTED') {
    return (
      <div className="surface p-5">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50">
          <Clock size={22} className="text-blue-700" />
        </span>
        <p className="mt-3 font-semibold text-gray-900">{t('Đang chờ chủ nhà xác nhận')}</p>
        <p className="mt-1 text-sm text-gray-600">{t('Bạn báo đã chuyển khoản lúc ')}{formatDateTime(bill.transferReportedAt)}{t('. Chủ nhà kiểm tra tài khoản xong sẽ gửi biên nhận cho bạn.')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {bank ? (
        <div className="surface overflow-hidden">
          <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3">
            <QrCode size={18} className="text-blue-700" />
            <p className="font-semibold text-gray-900">{t('Chuyển khoản bằng VietQR')}</p>
          </div>
          <div className="p-5">
            <div className="mx-auto w-full max-w-[15rem] rounded-xl border border-gray-200 bg-white p-2">
              <img
                src={vietQrImageUrl(bank, bill.total, bill.transferContent)}
                alt={t(
                  'Mã VietQR chuyển {0} cho {1}',
                  [formatMoney(bill.total), bank.bankAccountName]
                )}
                className="aspect-square w-full object-contain"
              />
            </div>
            <p className="mt-2 text-center text-xs text-gray-500">{t('Mở app ngân hàng, chọn quét mã QR. Số tiền và nội dung đã điền sẵn.')}</p>
            <div className="mt-3 divide-y divide-gray-100">
              <CopyField label={t('Ngân hàng')} value={bankInfo?.shortName || bank.bankBin} />
              <CopyField label={t('Số tài khoản')} value={bank.bankAccountNumber} />
              <CopyField label={t('Chủ tài khoản')} value={bank.bankAccountName} />
              <CopyField label={t('Số tiền')} value={Math.round(Number(bill.total))} display={formatMoney(bill.total)} />
              <CopyField label={t('Nội dung (ghi đúng để chủ nhà đối soát)')} value={bill.transferContent} />
            </div>
            <button type="button" disabled={busy} onClick={() => run(() => reportBillTransfer(bill.id))} className="btn-primary mt-4 w-full py-3">
              <CheckCircle2 size={17} />{t(' Tôi đã chuyển khoản')}</button>
          </div>
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-600">{t(
          'Chủ nhà chưa thêm tài khoản ngân hàng nên chưa có mã VietQR. Bạn có thể trả bằng ví RoomieVibe.'
        )}</p>
      )}
      <div className="surface p-5">
        <div className="flex items-center gap-2">
          <Wallet size={18} className="text-blue-700" />
          <p className="font-semibold text-gray-900">{t('Trả bằng ví RoomieVibe')}</p>
        </div>
        <p className="mt-1 text-sm text-gray-600">{t('Trừ ví ngay, chủ nhà nhận tiền và hóa đơn tự xác nhận.')}{balance != null && (
            <>
              {' '}{t('Số dư: ')}<span className="font-semibold text-gray-900">{formatMoney(balance)}</span>
            </>
          )}
        </p>
        {balance != null && !enough ? (
          <Link
            to="/wallet"
            state={walletState(`/bills/${bill.id}`, t('Quay lại hóa đơn'), Number(bill.total) - balance)}
            className="btn-secondary mt-3 w-full"
          >{t('Nạp thêm ')}{formatMoney(Number(bill.total) - balance)}
          </Link>
        ) : (
          <button type="button" disabled={busy || balance == null} onClick={() => setConfirmWallet(true)} className="btn-secondary mt-3 w-full">{t('Trả ')}{formatMoney(bill.total)}{t(' từ ví')}</button>
        )}
      </div>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <ConfirmModal
        open={confirmWallet}
        title={t('Trả {0} từ ví?', [formatMoney(bill.total)])}
        message={t(
          'Tiền chuyển ngay cho chủ nhà {0}, hóa đơn {1} được đánh dấu đã thanh toán.',
          [bill.landlordName, periodLabel(bill.period).toLowerCase()]
        )}
        confirmLabel={t('Thanh toán')}
        onConfirm={() => run(() => payBillWithWallet(bill.id))}
        onCancel={() => setConfirmWallet(false)}
      />
    </div>
  );
}

function LandlordActions({ bill, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null);

  async function run(action) {
    setConfirm(null);
    setBusy(true);
    setError('');
    try {
      onChanged(await action());
    } catch (err) {
      setError(err.response?.data?.message || t('Không cập nhật được, thử lại sau.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="surface p-5">
      <p className="font-semibold text-gray-900">{bill.status === 'TRANSFER_REPORTED' ? t('Người thuê báo đã chuyển khoản') : t('Chờ người thuê thanh toán')}</p>
      <p className="mt-1 text-sm text-gray-600">
        {bill.status === 'TRANSFER_REPORTED'
          ? t(
          'Kiểm tra tài khoản có khoản {0} với nội dung RVHD{1}.',
          [formatMoney(bill.total), bill.id]
        )
          : t('Người thuê được nhắc trước hạn {0} một ngày.', [formatDay(bill.dueDate)])}
      </p>
      <div className="mt-4 flex flex-col gap-2">
        {bill.status === 'TRANSFER_REPORTED' ? (
          <>
            <button type="button" disabled={busy} onClick={() => run(() => confirmBillPaid(bill.id, 'BANK_TRANSFER'))} className="btn-primary">{t('Đã nhận tiền')}</button>
            <button type="button" disabled={busy} onClick={() => run(() => markTransferNotReceived(bill.id))} className="btn-secondary">{t('Chưa nhận được')}</button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => setConfirm('cash')} className="btn-secondary">{t('Đã thu tiền mặt')}</button>
            <button type="button" disabled={busy} onClick={() => setConfirm('cancel')} className="text-sm font-medium text-gray-500 hover:text-red-600">{t('Hủy hóa đơn')}</button>
          </>
        )}
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm === 'cancel' ? t('Hủy hóa đơn này?') : t('Xác nhận đã thu tiền mặt?')}
        message={confirm === 'cancel' ? t('Người thuê được báo là không cần trả hóa đơn này.') : t('Người thuê sẽ nhận biên nhận qua email.')}
        confirmLabel={confirm === 'cancel' ? t('Hủy hóa đơn') : t('Đã thu tiền')}
        danger={confirm === 'cancel'}
        onConfirm={() => run(() => (confirm === 'cancel' ? cancelBill(bill.id) : confirmBillPaid(bill.id, 'CASH')))}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

export default function RentBillDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [bill, setBill] = useState(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    getBill(id)
      .then(setBill)
      .catch((err) => {
        setBill(null);
        setError(err.response?.data?.message || t('Không tìm thấy hóa đơn'));
      });
  }, [id]);

  if (bill === undefined) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="surface h-96 animate-pulse" />
      </div>
    );
  }
  if (!bill) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center sm:px-6">
        <h1 className="page-title">{t('Không mở được hóa đơn')}</h1>
        <p className="mt-2 text-gray-600">{error}</p>
      </div>
    );
  }

  const isLandlord = user?.userId === bill.landlordId;
  const open = bill.status === 'UNPAID' || bill.status === 'TRANSFER_REPORTED';
  const lines = billLines(bill);

  return (
    <div className="bg-gray-50">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-gray-500">
          <Link to={isLandlord ? '/billing' : '/bills'} className="hover:text-gray-900">
            {isLandlord ? t('Thu tiền phòng') : t('Hóa đơn tiền phòng')}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-gray-900">{periodLabel(bill.period)}</span>
        </nav>

        <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
          <article className="surface overflow-hidden">
            <header className="border-b border-gray-100 p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-500">{t('Hóa đơn tiền phòng · RVHD')}{bill.id}</p>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight text-gray-900">{periodLabel(bill.period)}</h1>
                </div>
                <BillStatusBadge bill={bill} />
              </div>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-gray-500">{t('Phòng')}</dt>
                  <dd className="font-medium text-gray-900">
                    {bill.listingId ? (
                      <Link to={`/listings/${bill.listingId}`} className="hover:underline">
                        {bill.roomLabel}
                      </Link>
                    ) : (
                      bill.roomLabel
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">{isLandlord ? t('Người thuê') : t('Chủ nhà')}</dt>
                  <dd className="font-medium text-gray-900">{isLandlord ? bill.tenantName : bill.landlordName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">{t('Hạn thanh toán')}</dt>
                  <dd className={`font-medium ${bill.overdue ? 'text-red-600' : 'text-gray-900'}`}>{formatDay(bill.dueDate)}</dd>
                </div>
              </dl>
            </header>

            <div className="p-5 sm:p-7">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-500">
                    <th className="pb-2 font-medium">{t('Khoản')}</th>
                    <th className="pb-2 text-right font-medium">{t('Thành tiền')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {lines.map((l) => (
                    <tr key={l.label}>
                      <td className="py-3 pr-3">
                        <span className="font-medium text-gray-900">{l.label}</span>
                        {l.detail && <span className="block text-xs text-gray-500">{l.detail}</span>}
                      </td>
                      <td className="py-3 text-right tabular-nums text-gray-900">{formatMoney(l.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-gray-900">
                    <td className="pt-3 font-semibold text-gray-900">{t('Tổng cộng')}</td>
                    <td className="pt-3 text-right text-xl font-bold tabular-nums text-orange-600">{formatMoney(bill.total)}</td>
                  </tr>
                  {bill.occupants > 1 && (
                    <tr>
                      <td colSpan={2} className="pt-1 text-right text-sm text-gray-600">
                        ≈ {formatMoney(Number(bill.total) / bill.occupants)}{t('/người (')}{bill.occupants}{t(' người)')}</td>
                    </tr>
                  )}
                </tfoot>
              </table>
              {bill.note && (
                <p className="mt-5 rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-700">
                  <span className="font-medium text-gray-900">{t('Ghi chú của chủ nhà:')}</span> {bill.note}
                </p>
              )}
              <p className="mt-5 text-xs text-gray-500">{t('Lập lúc ')}{formatDateTime(bill.issuedAt)}{t('. Giá điện nước theo giá chủ nhà công bố trong tin đăng.')}</p>
            </div>
          </article>

          <aside>
            {bill.status === 'PAID' && (
              <div className="surface p-5">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50">
                  <CheckCircle2 size={22} className="text-emerald-600" />
                </span>
                <p className="mt-3 font-semibold text-gray-900">{t('Đã thanh toán')}</p>
                <p className="mt-1 text-sm text-gray-600">
                  {PAYMENT_METHOD_LABELS[bill.paymentMethod]}{t(' lúc ')}{formatDateTime(bill.paidAt)}.
                </p>
              </div>
            )}
            {bill.status === 'CANCELLED' && (
              <div className="surface p-5 text-sm text-gray-600">{t('Hóa đơn này đã bị chủ nhà hủy, không cần thanh toán.')}</div>
            )}
            {open && !isLandlord && <TenantPayment bill={bill} onChanged={setBill} />}
            {open && isLandlord && <LandlordActions bill={bill} onChanged={setBill} />}
          </aside>
        </div>
      </div>
    </div>
  );
}
