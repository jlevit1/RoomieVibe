import { useEffect, useState } from 'react';
import { CheckCircle2, Flag, X } from 'lucide-react';
import { REPORT_REASONS, reportListing } from '../services/reportService';
import { t } from '../i18n';

export default function ReportListingModal({ listingId, onClose }) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const needsDetails = reason === 'OTHER';
  const canSend = reason && (!needsDetails || details.trim()) && !sending;

  async function handleSubmit(e) {
    e.preventDefault();
    setSending(true);
    setError('');
    try {
      await reportListing(listingId, reason, details.trim() || null);
      setSent(true);
    } catch (err) {
      setError(err.response?.data?.message || t('Không gửi được báo cáo, thử lại sau.'));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-gray-900/40 sm:items-center sm:px-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-title"
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-[0_24px_48px_-12px_rgba(20,79,112,0.35)] sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {sent ? (
          <div className="p-6 text-center sm:p-8">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
              <CheckCircle2 size={26} className="text-emerald-600" />
            </span>
            <h2 id="report-title" className="mt-4 text-lg font-semibold text-gray-900">{t('Đã gửi báo cáo')}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{t(
              'Cảm ơn bạn. Quản trị viên sẽ kiểm tra tin này và báo kết quả qua thông báo. Chủ nhà không biết ai đã báo cáo.'
            )}</p>
            <button type="button" onClick={onClose} className="btn-primary mt-6 w-full sm:w-auto">{t('Đóng')}</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-4">
              <div>
                <h2 id="report-title" className="flex items-center gap-2 text-lg font-semibold text-gray-900">
                  <Flag size={18} className="text-red-600" />{t(' Báo cáo tin đăng')}</h2>
                <p className="mt-0.5 text-sm text-gray-600">{t('Tin này có vấn đề gì?')}</p>
              </div>
              <button type="button" onClick={onClose} aria-label={t('Đóng')} className="-mr-2 rounded-full p-2 text-gray-500 hover:bg-gray-100">
                <X size={20} />
              </button>
            </div>

            <fieldset className="space-y-2 px-6 py-4">
              <legend className="sr-only">{t('Lý do báo cáo')}</legend>
              {REPORT_REASONS.map((r) => (
                <label
                  key={r.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
                    reason === r.value ? 'border-gray-900 bg-gray-50' : 'border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <input
                    type="radio"
                    name="reason"
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                    className="mt-1 accent-gray-900"
                  />
                  <span>
                    <span className="block text-sm font-medium text-gray-900">{r.label}</span>
                    <span className="block text-xs text-gray-500">{r.hint}</span>
                  </span>
                </label>
              ))}

              <div className="pt-2">
                <label htmlFor="report-details" className="field-label">{t('Mô tả thêm')}{!needsDetails && <span className="font-normal text-gray-500">{t(' (không bắt buộc)')}</span>}
                </label>
                <textarea
                  id="report-details"
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  maxLength={1000}
                  rows={3}
                  placeholder={t(
                    'VD: Chủ nhà yêu cầu chuyển khoản 2 triệu tiền cọc trước khi cho xem phòng.'
                  )}
                  className="field-input resize-none"
                />
              </div>

              {error && (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </p>
              )}
            </fieldset>

            <div className="flex flex-col-reverse gap-2 border-t border-gray-100 px-6 py-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={onClose} className="btn-secondary">{t('Hủy')}</button>
              <button type="submit" disabled={!canSend} className="btn-danger">
                {sending ? t('Đang gửi...') : t('Gửi báo cáo')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
