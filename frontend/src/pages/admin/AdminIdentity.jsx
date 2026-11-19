import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import {
  approveIdentity,
  getIdentityImage,
  getPendingIdentityVerifications,
  rejectIdentity,
} from '../../services/identityService';
import ConfirmModal from '../../components/ConfirmModal';

function formatDateTime(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} lúc ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function Photo({ id, kind, label }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl = '';
    getIdentityImage(id, kind)
      .then((u) => {
        objectUrl = u;
        setUrl(u);
      })
      .catch(() => setFailed(true));
    return () => objectUrl && URL.revokeObjectURL(objectUrl);
  }, [id, kind]);

  return (
    <figure>
      <figcaption className="mb-1.5 text-sm font-medium text-gray-700">{label}</figcaption>
      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-gray-100">
        {url && (
          <a href={url} target="_blank" rel="noreferrer" title="Mở ảnh gốc">
            <img src={url} alt={label} className="h-full w-full object-contain" />
          </a>
        )}
        {!url && <span className="text-sm text-gray-500">{failed ? 'Không tải được ảnh' : 'Đang tải ảnh...'}</span>}
      </div>
    </figure>
  );
}

export default function AdminIdentity() {
  const outlet = useOutletContext();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getPendingIdentityVerifications()
      .then(setItems)
      .finally(() => setLoading(false));
  }, []);

  function done(id) {
    setItems((prev) => prev.filter((v) => v.id !== id));
    outlet?.refreshCounts?.();
  }

  async function run(id, action) {
    setError('');
    setBusyId(id);
    try {
      await action();
      done(id);
    } catch (err) {
      setError(err.response?.data?.message || 'Không xử lý được yêu cầu, thử lại sau.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <h1 className="page-title">Xác minh chủ nhà</h1>
      <p className="mt-1 max-w-[70ch] text-gray-600">
        Các yêu cầu hệ thống chưa tự duyệt được. So ảnh chân dung với ảnh trên CCCD và kiểm tra họ tên trùng với tài
        khoản. Ảnh sẽ bị xóa ngay khi bạn duyệt hoặc từ chối.
      </p>

      {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {loading && <div className="mt-6 h-72 animate-pulse rounded-2xl border border-gray-200 bg-white" />}

      {!loading && items.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center">
          <p className="font-semibold text-gray-900">Không có yêu cầu nào chờ duyệt</p>
          <p className="mt-1 text-sm text-gray-600">Yêu cầu hệ thống tự duyệt được sẽ không xuất hiện ở đây.</p>
        </div>
      )}

      <ul className="mt-6 space-y-4">
        {items.map((v) => {
          const busy = busyId === v.id;
          return (
            <li key={v.id} className="surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
                <div>
                  <h2 className="font-semibold text-gray-900">{v.userName}</h2>
                  <p className="text-sm text-gray-500">
                    {v.userEmail} · gửi {formatDateTime(v.createdAt)}
                  </p>
                </div>
              </div>

              {v.reviewNotes.length > 0 && (
                <ul className="mt-4 space-y-1.5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  {v.reviewNotes.map((note) => (
                    <li key={note} className="flex items-start gap-2">
                      <AlertTriangle size={15} className="mt-0.5 flex-shrink-0" />
                      {note}
                    </li>
                  ))}
                </ul>
              )}

              {(v.fullNameOnCard || v.idNumberMasked || v.faceSimilarity != null) && (
                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
                  {[
                    ['Họ tên trên CCCD', v.fullNameOnCard],
                    ['Ngày sinh', v.dobOnCard],
                    ['Số CCCD', v.idNumberMasked],
                    ['Độ giống khuôn mặt', v.faceSimilarity != null ? `${v.faceSimilarity}%` : null],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-gray-50 px-3 py-2">
                      <dt className="text-gray-500">{label}</dt>
                      <dd className="mt-0.5 font-medium text-gray-900">{value || 'Không đọc được'}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {v.hasImages && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Photo id={v.id} kind="id" label="Mặt trước CCCD" />
                  <Photo id={v.id} kind="selfie" label="Ảnh chân dung" />
                </div>
              )}

              <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4">
                <button type="button" disabled={busy} onClick={() => setRejecting(v)} className="btn-secondary">
                  Từ chối
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(v.id, () => approveIdentity(v.id))}
                  className="btn-primary"
                >
                  {busy ? 'Đang xử lý...' : 'Xác nhận đúng người'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <ConfirmModal
        open={Boolean(rejecting)}
        title="Từ chối xác minh"
        message="Chủ nhà sẽ thấy lý do này và có thể gửi lại ảnh mới."
        confirmLabel="Từ chối"
        danger
        requireInput
        inputPlaceholder="VD: Ảnh chân dung không khớp người trên CCCD, ảnh CCCD bị che một phần..."
        onConfirm={(reason) => {
          const target = rejecting;
          setRejecting(null);
          run(target.id, () => rejectIdentity(target.id, reason.trim()));
        }}
        onCancel={() => setRejecting(null)}
      />
    </div>
  );
}
