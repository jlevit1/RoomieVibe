import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Clock, ShieldCheck, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { payDeposit, cancelDeposit, completeDeposit, disputeDeposit } from '../services/depositService';
import ConfirmModal from './ConfirmModal';
import { walletState } from '../utils/topUpReturn';
import { t } from '../i18n';

function formatCurrency(value) {
  return new Intl.NumberFormat('vi-VN').format(value) + t(' đ');
}

const STATUS_META = {
  CHO_THANH_TOAN: { label: t('Chờ thanh toán'), badge: 'bg-amber-100 text-amber-800', Icon: Clock },
  DA_THANH_TOAN: { label: t('Hệ thống đang giữ'), badge: 'bg-blue-100 text-blue-800', Icon: ShieldCheck },
  HOAN_THANH: { label: t('Hoàn tất'), badge: 'bg-emerald-100 text-emerald-800', Icon: CheckCircle2 },
  DA_HUY: { label: t('Đã hủy'), badge: 'bg-gray-100 text-gray-700', Icon: XCircle },
  TRANH_CHAP: { label: t('Đang tranh chấp'), badge: 'bg-red-100 text-red-800', Icon: AlertTriangle },
  DA_HOAN_TIEN: { label: t('Đã hoàn tiền'), badge: 'bg-gray-100 text-gray-700', Icon: CheckCircle2 },
  DA_CHUYEN_CHU_NHA: { label: t('Đã chuyển chủ nhà'), badge: 'bg-emerald-100 text-emerald-800', Icon: CheckCircle2 },
};

const SMALL_PRIMARY = 'btn-primary px-3 py-1.5';
const SMALL_SECONDARY = 'btn-secondary px-3 py-1.5';
const SMALL_DANGER = 'inline-flex items-center rounded-xl border border-red-200 bg-white px-3 py-1.5 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50';

export default function DepositMessageBubble({ message, isRenter, onUpdated }) {
  const deposit = message.deposit;
  const location = useLocation();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);

  const meta = STATUS_META[deposit.status] || STATUS_META.DA_HUY;
  const StatusIcon = meta.Icon;

  async function run(action) {
    setError('');
    setSubmitting(true);
    try {
      const updated = await action();
      onUpdated?.(updated);
    } catch (err) {
      setError(err.response?.data?.message || t('Có lỗi xảy ra, thử lại sau'));
    } finally {
      setSubmitting(false);
    }
  }

  function handleConfirmed(inputValue) {
    const action = pendingAction;
    setPendingAction(null);
    if (action === 'pay') run(() => payDeposit(deposit.id));
    else if (action === 'complete') run(() => completeDeposit(deposit.id));
    else if (action === 'renterCancel' || action === 'landlordCancel') run(() => cancelDeposit(deposit.id));
    else if (action === 'dispute') run(() => disputeDeposit(deposit.id, inputValue));
  }

  return (
    <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-gray-500">{t('Đặt cọc giữ lịch xem phòng')}</p>
          <p className="mt-0.5 text-lg font-bold text-gray-900">{formatCurrency(deposit.amount)}</p>
        </div>
        <span className={`flex flex-shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${meta.badge}`}>
          <StatusIcon size={12} /> {meta.label}
        </span>
      </div>
      <div className="px-4 py-3">
        {deposit.status === 'CHO_THANH_TOAN' && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              {isRenter ? t('Chủ nhà yêu cầu đặt cọc để giữ lịch xem phòng.') : t('Đang chờ người thuê thanh toán.')}
            </p>
            {isRenter ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingAction('pay')}
                  className={SMALL_PRIMARY}
                >{t('Thanh toán')}</button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => run(() => cancelDeposit(deposit.id))}
                  className={SMALL_SECONDARY}
                >{t('Từ chối')}</button>
              </div>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => run(() => cancelDeposit(deposit.id))}
                className={SMALL_SECONDARY}
              >{t('Hủy yêu cầu')}</button>
            )}
          </div>
        )}

        {deposit.status === 'DA_THANH_TOAN' && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              {isRenter
                ? t(
                'Bạn đã thanh toán, tiền đang được hệ thống giữ. Sau khi xem phòng, xác nhận bên dưới.'
              )
                : t('Người thuê đã thanh toán, tiền đang được hệ thống giữ chờ xác nhận.')}
            </p>
            {isRenter ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingAction('complete')}
                  className={SMALL_PRIMARY}
                >{t('Đã xem, chốt thuê')}</button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingAction('renterCancel')}
                  className={SMALL_SECONDARY}
                >{t('Hủy (mất cọc)')}</button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingAction('dispute')}
                  className={SMALL_DANGER}
                >{t('Báo cáo vấn đề')}</button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingAction('landlordCancel')}
                  className={SMALL_SECONDARY}
                >{t('Hủy & hoàn cọc cho người thuê')}</button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingAction('dispute')}
                  className={SMALL_DANGER}
                >{t('Báo cáo vấn đề')}</button>
              </div>
            )}
          </div>
        )}

        {deposit.status === 'HOAN_THANH' && (
          <p className="text-sm text-gray-700">{t('Người thuê đã xác nhận xem phòng, tiền cọc đã chuyển cho chủ nhà.')}</p>
        )}

        {deposit.status === 'DA_HUY' && <p className="text-sm text-gray-500">{t('Yêu cầu đặt cọc đã bị hủy.')}</p>}

        {deposit.status === 'TRANH_CHAP' && (
          <p className="text-sm text-gray-700">{t('Lý do: ')}{deposit.disputeReason}{t('. Quản trị viên sẽ xem xét và xử lý.')}</p>
        )}

        {deposit.status === 'DA_HOAN_TIEN' && (
          <p className="text-sm text-gray-600">{t('Quản trị viên đã xử lý: hoàn tiền cho người thuê.')}{deposit.resolutionNote && ` (${deposit.resolutionNote})`}
          </p>
        )}

        {deposit.status === 'DA_CHUYEN_CHU_NHA' && (
          <p className="text-sm text-gray-700">{t('Quản trị viên đã xử lý: chuyển tiền cho chủ nhà.')}{deposit.resolutionNote && ` (${deposit.resolutionNote})`}
          </p>
        )}

        {error && (
          <p className="mt-3 text-sm text-red-600">
            {error}{' '}
            {error.includes(t('nạp')) && (
              <Link
                to="/wallet"
                state={walletState(location.pathname + location.search, t('Quay lại đặt cọc'), deposit.amount)}
                className="font-medium underline"
              >{t('Nạp tiền ngay')}</Link>
            )}
          </p>
        )}
      </div>
      <ConfirmModal
        open={pendingAction === 'pay'}
        title={t('Xác nhận thanh toán tiền cọc')}
        message={t(
          'Bạn sẽ thanh toán {0} từ ví. Số tiền này sẽ được hệ thống giữ cho tới khi bạn xác nhận đã xem phòng.',
          [formatCurrency(deposit.amount)]
        )}
        confirmLabel={t('Thanh toán')}
        onConfirm={handleConfirmed}
        onCancel={() => setPendingAction(null)}
      />
      <ConfirmModal
        open={pendingAction === 'complete'}
        title={t('Xác nhận đã xem phòng & chốt thuê')}
        message={t(
          'Tiền cọc {0} sẽ được chuyển cho chủ nhà. Hành động này không thể hoàn tác.',
          [formatCurrency(deposit.amount)]
        )}
        confirmLabel={t('Xác nhận')}
        onConfirm={handleConfirmed}
        onCancel={() => setPendingAction(null)}
      />
      <ConfirmModal
        open={pendingAction === 'renterCancel'}
        title={t('Hủy đặt cọc')}
        message={t(
          'Bạn sẽ mất {0} đã cọc, số tiền này sẽ chuyển cho chủ nhà. Bạn chắc chắn muốn hủy?',
          [formatCurrency(deposit.amount)]
        )}
        confirmLabel={t('Hủy & mất cọc')}
        danger
        onConfirm={handleConfirmed}
        onCancel={() => setPendingAction(null)}
      />
      <ConfirmModal
        open={pendingAction === 'landlordCancel'}
        title={t('Hủy yêu cầu đặt cọc')}
        message={t(
          'Hoàn lại {0} cho người thuê và hủy yêu cầu này?',
          [formatCurrency(deposit.amount)]
        )}
        confirmLabel={t('Xác nhận hủy')}
        onConfirm={handleConfirmed}
        onCancel={() => setPendingAction(null)}
      />
      <ConfirmModal
        open={pendingAction === 'dispute'}
        title={t('Báo cáo vấn đề')}
        message={t('Mô tả ngắn gọn vấn đề bạn gặp phải để quản trị viên xem xét:')}
        confirmLabel={t('Gửi báo cáo')}
        danger
        requireInput
        inputPlaceholder={t('VD: đối phương không phản hồi, không xuất hiện đúng hẹn...')}
        onConfirm={handleConfirmed}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
