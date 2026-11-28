import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ExternalLink, Flag, MapPin, ShieldCheck } from 'lucide-react';
import { REPORT_REASON_LABELS, dismissReports, getOpenReports, takeDownListing } from '../../services/reportService';
import ConfirmModal from '../../components/ConfirmModal';
import { formatArea } from '../../data/adminUnits';
import { t } from '../../i18n';

function formatPrice(price) {
  return new Intl.NumberFormat('vi-VN').format(price);
}

function formatDateTime(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return t('{0}/{1} lúc {2}:{3}', [
    pad(d.getDate()),
    pad(d.getMonth() + 1),
    pad(d.getHours()),
    pad(d.getMinutes())
  ]);
}

/** "Có dấu hiệu lừa đảo ×2, Ảnh không đúng thực tế" */
function reasonSummary(reports) {
  const counts = {};
  reports.forEach((r) => {
    counts[r.reason] = (counts[r.reason] || 0) + 1;
  });
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([reason, n]) => ({ reason, n }));
}

export default function AdminReports() {
  const outlet = useOutletContext();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [takingDown, setTakingDown] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getOpenReports()
      .then(setGroups)
      .catch(() => setError(t('Không tải được danh sách báo cáo.')))
      .finally(() => setLoading(false));
  }, []);

  async function run(listingId, action, failMessage) {
    setError('');
    setBusyId(listingId);
    try {
      await action();
      setGroups((prev) => prev.filter((g) => g.listingId !== listingId));
      outlet?.refreshCounts?.();
    } catch (err) {
      setError(err.response?.data?.message || failMessage);
    } finally {
      setBusyId(null);
    }
  }

  function handleTakeDown(reason) {
    const target = takingDown;
    setTakingDown(null);
    run(target.listingId, () => takeDownListing(target.listingId, reason.trim()), t('Không gỡ được tin, thử lại sau.'));
  }

  return (
    <div>
      <h1 className="page-title">{t('Báo cáo tin đăng')}</h1>
      <p className="mt-1 text-gray-600">
        {loading ? t('Đang tải...') : t('{0} tin đang bị báo cáo, tin nhiều báo cáo nhất ở đầu.', [groups.length])}
      </p>
      {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {loading && (
        <div className="mt-6 space-y-4">
          {[0, 1].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-2xl border border-gray-200 bg-white" />
          ))}
        </div>
      )}
      {!loading && groups.length === 0 && !error && (
        <div className="mt-6 rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center">
          <p className="font-semibold text-gray-900">{t('Không có báo cáo nào cần xử lý')}</p>
          <p className="mt-1 text-sm text-gray-600">{t('Báo cáo mới từ người dùng sẽ xuất hiện ở đây.')}</p>
        </div>
      )}
      {!loading && groups.length > 0 && (
        <ul className="mt-6 space-y-4">
          {groups.map((g) => {
            const busy = busyId === g.listingId;
            const summary = reasonSummary(g.reports);
            const scam = g.reports.some((r) => r.reason === 'SCAM');
            return (
              <li key={g.listingId} className="surface overflow-hidden">
                <div className="flex flex-col gap-4 p-5 sm:flex-row">
                  <div className="h-32 w-full flex-shrink-0 overflow-hidden rounded-xl bg-gray-100 sm:h-24 sm:w-32">
                    {g.thumbnailUrl && <img src={g.thumbnailUrl} alt="" className="h-full w-full object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                      <h2 className="font-semibold text-gray-900">{g.title}</h2>
                      <span
                        className={`flex flex-shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          scam ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        <Flag size={12} /> {g.reports.length}{t(' báo cáo')}</span>
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-sm text-gray-600">
                      <MapPin size={14} className="flex-shrink-0 text-gray-400" />
                      {formatArea(g)} · <span className="font-medium text-orange-600">{formatPrice(g.price)}{t('đ/tháng')}</span>
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-gray-600">{t('Chủ nhà ')}<span className="font-medium text-gray-900">{g.landlordName}</span>
                      {g.landlordVerified ? (
                        <span className="flex items-center gap-0.5 text-xs font-semibold text-emerald-700">
                          <ShieldCheck size={12} />{t(' Đã xác minh')}</span>
                      ) : (
                        <span className="text-xs text-gray-500">{t('(chưa xác minh)')}</span>
                      )}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {summary.map(({ reason, n }) => (
                        <span key={reason} className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                          {REPORT_REASON_LABELS[reason] || reason}
                          {n > 1 && <span className="font-semibold"> ×{n}</span>}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <ul className="divide-y divide-gray-100 border-t border-gray-100 bg-gray-50/60">
                  {g.reports.map((r) => (
                    <li key={r.id} className="px-5 py-3 text-sm">
                      <p className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-medium text-gray-900">{REPORT_REASON_LABELS[r.reason] || r.reason}</span>
                        <span className="text-xs text-gray-500">
                          {r.reporterName} · {formatDateTime(r.createdAt)}
                        </span>
                      </p>
                      {r.details && <p className="mt-0.5 whitespace-pre-line text-gray-700">{r.details}</p>}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-5 py-4">
                  <Link
                    to={`/listings/${g.listingId}`}
                    target="_blank"
                    className="flex items-center gap-1 text-sm font-medium text-gray-700 hover:text-gray-900"
                  >
                    Xem tin <ExternalLink size={14} />
                  </Link>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => run(g.listingId, () => dismissReports(g.listingId), t('Không bỏ qua được, thử lại sau.'))}
                      className="btn-secondary"
                    >{t('Không vi phạm')}</button>
                    <button type="button" disabled={busy} onClick={() => setTakingDown(g)} className="btn-danger">
                      {busy ? t('Đang xử lý...') : t('Gỡ tin')}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmModal
        open={Boolean(takingDown)}
        title={t('Gỡ tin đăng')}
        message={t(
          'Tin bị ẩn ngay khỏi tìm kiếm. Chủ nhà nhận lý do qua thông báo và email, có thể sửa tin để gửi duyệt lại. Người báo cáo được báo kết quả.'
        )}
        confirmLabel={t('Gỡ tin')}
        danger
        requireInput
        inputPlaceholder={t('VD: Ảnh lấy từ tin khác, chủ nhà yêu cầu chuyển cọc ngoài hệ thống...')}
        onConfirm={handleTakeDown}
        onCancel={() => setTakingDown(null)}
      />
    </div>
  );
}
