import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ChevronDown, ChevronUp, MessageSquare } from 'lucide-react';
import { getDisputedDeposits, getDisputeMessages, getResolvedDisputes, resolveDispute } from '../../services/depositService';
import ConfirmModal from '../../components/ConfirmModal';
import { t } from '../../i18n';

function formatCurrency(value) {
  return new Intl.NumberFormat('vi-VN').format(value) + t('đ');
}

function formatDateTime(iso) {
  return new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
}

const OUTCOME = {
  DA_HOAN_TIEN: { label: t('Đã hoàn cho người thuê'), className: 'bg-blue-50 text-blue-800' },
  DA_CHUYEN_CHU_NHA: { label: t('Đã chuyển cho chủ nhà'), className: 'bg-emerald-50 text-emerald-800' },
};

// The chat behind a deposit, loaded on demand: the timestamped messages are the admin's main evidence.
function ChatEvidence({ deposit }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(null);
  const [error, setError] = useState('');

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && messages == null) {
      getDisputeMessages(deposit.id)
        .then(setMessages)
        .catch((err) => setError(err.response?.data?.message || t('Không tải được tin nhắn, thử lại sau.')));
    }
  }

  return (
    <div className="mt-4">
      <button type="button" onClick={toggle} aria-expanded={open} className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline">
        <MessageSquare size={15} />
        {open ? t('Ẩn lịch sử chat') : t('Xem lịch sử chat giữa hai bên')}
        {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </button>
      {open && (
        <div className="mt-3 max-h-80 overflow-y-auto rounded-xl border border-gray-200 bg-gray-50 p-3">
          {error && <p className="text-sm text-red-600">{error}</p>}
          {!error && messages == null && <p className="text-sm text-gray-500">{t('Đang tải...')}</p>}
          {messages?.length === 0 && <p className="text-sm text-gray-500">{t('Chưa có tin nhắn nào.')}</p>}
          <ol className="space-y-2">
            {messages?.map((m) => (
              <li key={m.id} className="rounded-lg bg-white px-3 py-2 text-sm shadow-sm">
                <p className="text-xs text-gray-500">
                  <span className="font-semibold text-gray-800">{m.senderName}</span>
                  {' · '}{formatDateTime(m.createdAt)}
                </p>
                <p className="mt-0.5 whitespace-pre-line text-gray-800">
                  {m.type === 'DEPOSIT_REQUEST'
                    ? t('[Yêu cầu đặt cọc {0}]', [formatCurrency(m.deposit?.amount ?? 0)])
                    : m.content}
                </p>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function Parties({ d }) {
  return (
    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
      <div className="rounded-xl bg-gray-50 px-4 py-3">
        <dt className="text-gray-500">{t('Người thuê')}</dt>
        <dd className="mt-0.5 font-medium text-gray-900">{d.renterName}</dd>
      </div>
      <div className="rounded-xl bg-gray-50 px-4 py-3">
        <dt className="text-gray-500">{t('Chủ nhà')}</dt>
        <dd className="mt-0.5 font-medium text-gray-900">{d.landlordName}</dd>
      </div>
    </dl>
  );
}

function Reason({ d }) {
  if (!d.disputeReason) return null;
  return (
    <blockquote className="mt-4 border-l-2 border-red-300 pl-4 text-sm text-gray-800">
      <p className="text-xs font-semibold text-gray-500">{t('Lý do báo cáo')}</p>
      <p className="mt-0.5">{d.disputeReason}</p>
    </blockquote>
  );
}

export default function AdminDisputes() {
  const outlet = useOutletContext();
  const [tab, setTab] = useState('open');
  const [deposits, setDeposits] = useState([]);
  const [resolved, setResolved] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getDisputedDeposits()
      .then(setDeposits)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (tab === 'resolved' && resolved == null) {
      getResolvedDisputes().then(setResolved).catch(() => setResolved([]));
    }
  }, [tab, resolved]);

  async function handleResolve(note) {
    const { deposit, releaseToLandlord } = pending;
    setPending(null);
    setError('');
    try {
      await resolveDispute(deposit.id, releaseToLandlord, (note || '').trim());
      setDeposits((prev) => prev.filter((d) => d.id !== deposit.id));
      setResolved(null); // reload the history next time it is opened
      outlet?.refreshCounts?.();
    } catch (err) {
      setError(err.response?.data?.message || t('Không xử lý được tranh chấp, thử lại sau.'));
    }
  }

  const target = pending?.deposit;
  let resolveMessage = '';
  if (target) {
    const receiver = pending.releaseToLandlord ? target.landlordName : target.renterName;
    resolveMessage = t(
      '{0} sẽ được chuyển vào ví của {1}. Không thể hoàn tác.',
      [formatCurrency(target.amount), receiver]
    );
  }

  const TABS = [
    { key: 'open', label: t('Đang tranh chấp'), count: loading ? null : deposits.length },
    { key: 'resolved', label: t('Đã xử lý'), count: resolved?.length ?? null },
  ];

  return (
    <div>
      <h1 className="page-title">{t('Tranh chấp đặt cọc')}</h1>
      <p className="mt-1 text-gray-600">{t('Tiền cọc được hệ thống giữ cho tới khi bạn chọn cách xử lý.')}</p>

      <div role="tablist" className="mt-6 flex gap-6 border-b border-gray-200">
        {TABS.map(({ key, label, count }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 pb-3 text-sm font-medium transition-colors ${
              tab === key ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {label}{count != null && <span className="ml-1.5 text-gray-400">{count}</span>}
          </button>
        ))}
      </div>

      {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {tab === 'open' && (
        <>
          {loading && (
            <div className="mt-6 space-y-4">
              {[0, 1].map((i) => (
                <div key={i} className="h-40 animate-pulse rounded-2xl border border-gray-200 bg-white" />
              ))}
            </div>
          )}
          {!loading && deposits.length === 0 && (
            <div className="mt-6 rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center">
              <p className="font-semibold text-gray-900">{t('Không có tranh chấp nào')}</p>
              <p className="mt-1 text-sm text-gray-600">{t('Khi người thuê hoặc chủ nhà báo cáo vấn đề, giao dịch sẽ hiện ở đây.')}</p>
            </div>
          )}
          {!loading && deposits.length > 0 && (
            <ul className="mt-6 space-y-4">
              {deposits.map((d) => (
                <li key={d.id} className="surface p-5">
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                    <div className="min-w-0">
                      <h2 className="font-semibold text-gray-900">{d.listingTitle}</h2>
                      <p className="mt-0.5 text-sm text-gray-500">{t('Mã giao dịch #')}{d.id}{t(' · báo cáo lúc ')}{formatDateTime(d.updatedAt || d.createdAt)}
                      </p>
                    </div>
                    <p className="text-xl font-bold tabular-nums text-gray-900">{formatCurrency(d.amount)}</p>
                  </div>
                  <Parties d={d} />
                  <Reason d={d} />
                  <ChatEvidence deposit={d} />
                  <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4">
                    <button type="button" onClick={() => setPending({ deposit: d, releaseToLandlord: false })} className="btn-secondary">{t('Hoàn tiền cho người thuê')}</button>
                    <button type="button" onClick={() => setPending({ deposit: d, releaseToLandlord: true })} className="btn-secondary">{t('Chuyển cho chủ nhà')}</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {tab === 'resolved' && (
        <>
          {resolved == null && <div className="mt-6 h-40 animate-pulse rounded-2xl border border-gray-200 bg-white" />}
          {resolved?.length === 0 && (
            <div className="mt-6 rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center">
              <p className="font-semibold text-gray-900">{t('Chưa xử lý tranh chấp nào')}</p>
            </div>
          )}
          {resolved?.length > 0 && (
            <ul className="mt-6 space-y-4">
              {resolved.map((d) => {
                const outcome = OUTCOME[d.status];
                return (
                  <li key={d.id} className="surface p-5">
                    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                      <div className="min-w-0">
                        <h2 className="font-semibold text-gray-900">{d.listingTitle}</h2>
                        <p className="mt-0.5 text-sm text-gray-500">{t('Mã giao dịch #')}{d.id}{t(' · xử lý lúc ')}{formatDateTime(d.updatedAt)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-bold tabular-nums text-gray-900">{formatCurrency(d.amount)}</p>
                        {outcome && <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${outcome.className}`}>{outcome.label}</span>}
                      </div>
                    </div>
                    <Parties d={d} />
                    <Reason d={d} />
                    <div className="mt-4 rounded-xl bg-gray-50 px-4 py-3 text-sm">
                      <p className="text-xs font-semibold text-gray-500">{t('Lý do xử lý của quản trị viên')}</p>
                      <p className="mt-0.5 text-gray-800">{d.resolutionNote || <span className="text-gray-400">{t('Không ghi lý do')}</span>}</p>
                    </div>
                    <ChatEvidence deposit={d} />
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <ConfirmModal
        open={Boolean(pending)}
        title={pending?.releaseToLandlord ? t('Chuyển tiền cọc cho chủ nhà') : t('Hoàn tiền cọc cho người thuê')}
        message={resolveMessage}
        confirmLabel={t('Xác nhận xử lý')}
        requireInput
        inputPlaceholder={t('Lý do xử lý, gửi kèm cho hai bên (bắt buộc)')}
        onConfirm={handleResolve}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
