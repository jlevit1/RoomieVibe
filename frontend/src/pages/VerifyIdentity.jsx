import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Check, Clock, ImageUp, Lock, ShieldCheck, Trash2, UserRound, XCircle } from 'lucide-react';
import { getMyIdentityVerification, submitIdentityVerification } from '../services/identityService';
import { resizeImage } from '../utils/resizeImage';
import CameraCapture from '../components/CameraCapture';

const PHOTO_SLOTS = [
  {
    key: 'idFront',
    step: 1,
    title: 'Mặt trước CCCD',
    tips: ['Chụp thẳng, đủ 4 góc thẻ', 'Không lóa đèn, chữ rõ nét'],
  },
  {
    key: 'selfie',
    step: 2,
    title: 'Ảnh chân dung',
    tips: ['Nhìn thẳng, đủ sáng', 'Không đeo kính râm, khẩu trang'],
  },
];

function formatDate(iso) {
  return new Date(iso).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/* Drawn with plain boxes so the empty slot already shows what kind of photo belongs there. */
function CardIllustration() {
  return (
    <div className="flex aspect-[1.586] w-40 flex-col justify-between rounded-lg border-2 border-gray-300 bg-white p-2.5 shadow-sm">
      <div className="h-1.5 w-16 self-center rounded bg-gray-200" />
      <div className="flex flex-1 items-center gap-2.5 pt-1.5">
        <div className="flex h-full w-10 items-end justify-center rounded bg-gray-200">
          <UserRound size={22} className="text-gray-400" />
        </div>
        <div className="flex-1 space-y-1.5">
          <div className="h-1.5 w-full rounded bg-gray-200" />
          <div className="h-1.5 w-4/5 rounded bg-gray-200" />
          <div className="h-1.5 w-3/5 rounded bg-gray-200" />
        </div>
      </div>
    </div>
  );
}

function FaceIllustration() {
  return (
    <div className="flex h-28 w-20 items-end justify-center overflow-hidden rounded-[50%] border-2 border-dashed border-gray-300 bg-white">
      <UserRound size={60} className="-mb-2 text-gray-300" />
    </div>
  );
}

function PhotoSlot({ slot, preview, onPick, disabled }) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const done = Boolean(preview);

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2.5">
        <span
          className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold ${
            done ? 'bg-emerald-600 text-white' : 'bg-gray-900 text-white'
          }`}
        >
          {done ? <Check size={14} strokeWidth={3} /> : slot.step}
        </span>
        <p className="font-semibold text-gray-900">{slot.title}</p>
      </div>
      <ul className="mt-1.5 space-y-0.5 pl-[34px] text-sm text-gray-600">
        {slot.tips.map((tip) => (
          <li key={tip} className="flex items-center gap-2">
            <span className="h-1 w-1 flex-shrink-0 rounded-full bg-gray-400" />
            {tip}
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={() => setCameraOpen(true)}
        disabled={disabled}
        aria-label={done ? `Chụp lại ${slot.title}` : `Chụp ${slot.title}`}
        className={`group relative mt-3 flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl transition-colors disabled:opacity-60 ${
          done ? 'bg-gray-900' : 'border-2 border-dashed border-gray-300 bg-gray-50 hover:border-blue-400 hover:bg-blue-50/40'
        }`}
      >
        {done ? (
          <>
            <img src={preview} alt={slot.title} className="h-full w-full object-cover" />
            <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white">
              <Check size={12} strokeWidth={3} /> Đã chụp
            </span>
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-gray-900/70 to-transparent px-3 pb-2.5 pt-8 text-left text-xs font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
              Bấm để chụp lại
            </span>
          </>
        ) : (
          <span className="flex flex-col items-center gap-4">
            {slot.key === 'selfie' ? <FaceIllustration /> : <CardIllustration />}
            <span className="flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-sm group-hover:bg-blue-800">
              <Camera size={16} /> Mở camera
            </span>
          </span>
        )}
      </button>

      <div className={`mt-2.5 flex items-center gap-2 text-sm ${done ? 'justify-between' : 'justify-center'}`}>
        {done ? (
          <button type="button" onClick={() => setCameraOpen(true)} disabled={disabled} className="link-accent">
            Chụp lại
          </button>
        ) : (
          <span className="text-gray-500">hoặc</span>
        )}
        <label
          className={`flex cursor-pointer items-center gap-1.5 font-medium text-gray-700 hover:text-gray-900 ${
            disabled ? 'pointer-events-none opacity-60' : ''
          }`}
        >
          <ImageUp size={15} /> {done ? 'Chọn ảnh khác' : 'Chọn ảnh có sẵn'}
          <input
            type="file"
            accept="image/jpeg,image/png"
            className="sr-only"
            disabled={disabled}
            onChange={(e) => {
              if (e.target.files?.[0]) onPick(e.target.files[0]);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {cameraOpen && (
        <CameraCapture
          mode={slot.key === 'selfie' ? 'face' : 'card'}
          title={slot.title}
          onClose={() => setCameraOpen(false)}
          onCapture={(blob) => {
            setCameraOpen(false);
            onPick(blob);
          }}
        />
      )}
    </div>
  );
}

function Timeline({ steps }) {
  return (
    <ol className="mt-5 space-y-3">
      {steps.map((s) => (
        <li key={s.label} className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full ${
              s.state === 'done'
                ? 'bg-emerald-600 text-white'
                : s.state === 'current'
                  ? 'border-2 border-amber-500 bg-white'
                  : 'border-2 border-gray-300 bg-white'
            }`}
          >
            {s.state === 'done' && <Check size={12} strokeWidth={3} />}
            {s.state === 'current' && <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />}
          </span>
          <div>
            <p className={`text-sm font-medium ${s.state === 'todo' ? 'text-gray-500' : 'text-gray-900'}`}>{s.label}</p>
            {s.detail && <p className="text-sm text-gray-500">{s.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function SideInfo() {
  return (
    <aside className="space-y-4">
      <div className="surface overflow-hidden">
        <div className="relative aspect-[16/10] bg-gray-100">
          <img src="/images/home/hero-room.webp" alt="" className="h-full w-full object-cover" />
          <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-semibold text-white shadow">
            <ShieldCheck size={11} /> Đã xác minh
          </span>
        </div>
        <div className="p-4">
          <p className="font-semibold text-gray-900">Huy hiệu hiện trên mọi tin của bạn</p>
          <p className="mt-1 text-sm text-gray-600">
            Người thuê thấy ngay bạn là chủ nhà thật, nên yên tâm nhắn tin và đặt cọc hơn.
          </p>
        </div>
      </div>

      <div className="surface p-5">
        <p className="font-semibold text-gray-900">Thông tin của bạn được bảo vệ</p>
        <ul className="mt-3 space-y-3 text-sm text-gray-700">
          <li className="flex gap-3">
            <ShieldCheck size={17} className="mt-0.5 flex-shrink-0 text-blue-700" />
            Ảnh được kiểm tra bằng dịch vụ định danh VNPT eKYC, trường hợp chưa rõ do quản trị viên xem.
          </li>
          <li className="flex gap-3">
            <Trash2 size={17} className="mt-0.5 flex-shrink-0 text-blue-700" />
            Ảnh CCCD và ảnh chân dung bị xóa ngay khi có kết quả.
          </li>
          <li className="flex gap-3">
            <Lock size={17} className="mt-0.5 flex-shrink-0 text-blue-700" />
            Số CCCD chỉ lưu ở dạng mã hóa một chiều, không ai đọc ngược được.
          </li>
        </ul>
      </div>
    </aside>
  );
}

export default function VerifyIdentity() {
  const [current, setCurrent] = useState(undefined);
  const [photos, setPhotos] = useState({ idFront: null, selfie: null });
  const [previews, setPreviews] = useState({ idFront: '', selfie: '' });
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getMyIdentityVerification()
      .then(setCurrent)
      .catch(() => setCurrent(null));
  }, []);

  async function pick(key, file) {
    setError('');
    try {
      const blob = await resizeImage(file);
      setPhotos((p) => ({ ...p, [key]: blob }));
      setPreviews((p) => {
        if (p[key]) URL.revokeObjectURL(p[key]);
        return { ...p, [key]: URL.createObjectURL(blob) };
      });
    } catch {
      setError('Không đọc được ảnh này, hãy chọn ảnh JPG hoặc PNG khác.');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!photos.idFront || !photos.selfie) {
      setError('Vui lòng thêm đủ 2 ảnh.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const result = await submitIdentityVerification(photos.idFront, photos.selfie);
      setCurrent(result);
      setPhotos({ idFront: null, selfie: null });
      setPreviews({ idFront: '', selfie: '' });
      setConsent(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.response?.data?.message || 'Không gửi được, thử lại sau ít phút.');
    } finally {
      setSubmitting(false);
    }
  }

  const status = current?.status;
  const showForm = current !== undefined && (status == null || status === 'REJECTED');
  const photoCount = [photos.idFront, photos.selfie].filter(Boolean).length;
  const canSubmit = photoCount === 2 && consent && !submitting;

  return (
    <div className="bg-gray-50">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-gray-500">
          <Link to="/listings/mine" className="hover:text-gray-900">
            Tin đăng của tôi
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-gray-900">Xác minh danh tính</span>
        </nav>
        <h1 className="page-title mt-3">Xác minh danh tính chủ nhà</h1>
        <p className="mt-1 max-w-[62ch] text-gray-600">
          Chụp mặt trước CCCD và một ảnh chân dung. Mất khoảng 1 phút, chỉ cần làm một lần.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
          <div className="min-w-0">
            {current === undefined && <div className="surface h-72 animate-pulse" />}

            {status === 'APPROVED' && (
              <div className="surface p-6 sm:p-8">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50">
                  <ShieldCheck size={30} className="text-emerald-600" />
                </span>
                <h2 className="mt-4 text-xl font-bold tracking-tight text-gray-900">Bạn đã được xác minh danh tính</h2>
                <p className="mt-1.5 text-gray-600">
                  Xác minh lúc {formatDate(current.decidedAt)}. Huy hiệu <span className="font-semibold text-emerald-700">Đã xác minh</span>{' '}
                  đang hiện trên tất cả tin đăng của bạn.
                </p>
                <Timeline
                  steps={[
                    { label: 'Đã gửi ảnh', state: 'done', detail: formatDate(current.createdAt) },
                    { label: current.decidedBy === 'ADMIN' ? 'Quản trị viên đã duyệt' : 'Hệ thống đã kiểm tra tự động', state: 'done' },
                    { label: 'Ảnh đã được xóa khỏi hệ thống', state: 'done' },
                  ]}
                />
                <Link to="/listings/mine" className="btn-primary mt-6">
                  Về tin đăng của tôi
                </Link>
              </div>
            )}

            {status === 'PENDING_REVIEW' && (
              <div className="surface p-6 sm:p-8">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-50">
                  <Clock size={28} className="text-amber-600" />
                </span>
                <h2 className="mt-4 text-xl font-bold tracking-tight text-gray-900">Đang chờ quản trị viên duyệt</h2>
                <p className="mt-1.5 text-gray-600">
                  Ảnh của bạn cần được xem trực tiếp. Bạn sẽ nhận kết quả qua thông báo và email.
                </p>
                <Timeline
                  steps={[
                    { label: 'Đã gửi ảnh', state: 'done', detail: formatDate(current.createdAt) },
                    { label: 'Quản trị viên đang xem', state: 'current', detail: 'Thường xong trong 24 giờ' },
                    { label: 'Nhận kết quả và huy hiệu', state: 'todo' },
                  ]}
                />
              </div>
            )}

            {status === 'REJECTED' && (
              <div className="mb-5 flex gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:p-5">
                <XCircle size={22} className="mt-0.5 flex-shrink-0 text-red-600" />
                <div>
                  <p className="font-semibold text-red-900">Lần xác minh trước chưa thành công</p>
                  <p className="mt-0.5 text-sm text-red-800">{current.rejectReason}</p>
                  <p className="mt-1 text-sm text-red-700">Chụp lại theo hướng dẫn bên dưới rồi gửi lần nữa.</p>
                </div>
              </div>
            )}

            {showForm && (
              <form onSubmit={handleSubmit} className="surface relative overflow-hidden">
                <div className="grid gap-6 p-5 sm:grid-cols-2 sm:p-7">
                  {PHOTO_SLOTS.map((slot) => (
                    <PhotoSlot
                      key={slot.key}
                      slot={slot}
                      preview={previews[slot.key]}
                      onPick={(file) => pick(slot.key, file)}
                      disabled={submitting}
                    />
                  ))}
                </div>

                <div className="border-t border-gray-100 bg-gray-50/60 p-5 sm:p-7">
                  <label className="flex cursor-pointer items-start gap-3 text-sm text-gray-800">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 flex-shrink-0 accent-gray-900"
                    />
                    Tôi đồng ý cho RoomieVibe dùng ảnh CCCD và ảnh chân dung để xác minh danh tính, ảnh sẽ được xóa khi có
                    kết quả.
                  </label>

                  {error && (
                    <div role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                      {error}
                    </div>
                  )}

                  <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-gray-500">
                      {photoCount < 2 ? `Đã có ${photoCount}/2 ảnh` : consent ? 'Sẵn sàng gửi' : 'Tick đồng ý để gửi'}
                    </p>
                    <button type="submit" disabled={!canSubmit} className="btn-primary w-full py-3 sm:w-auto sm:min-w-48">
                      <ShieldCheck size={17} /> Gửi xác minh
                    </button>
                  </div>
                </div>

                {submitting && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-white/90 px-6 text-center backdrop-blur-[2px]">
                    <span className="h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-700" />
                    <div>
                      <p className="font-semibold text-gray-900">Đang kiểm tra CCCD và khuôn mặt</p>
                      <p className="mt-1 text-sm text-gray-600">Thường mất 5–15 giây, đừng đóng trang này.</p>
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>

          <SideInfo />
        </div>
      </div>
    </div>
  );
}
