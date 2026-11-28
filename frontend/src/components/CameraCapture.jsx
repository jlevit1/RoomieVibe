import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, RefreshCw, X } from 'lucide-react';
import { t } from '../i18n';

// Full-screen live camera with a framing guide: a card outline for the CCCD, an oval for the selfie.
// Returns a JPEG blob through onCapture. Needs a secure context (https or localhost) for getUserMedia.
export default function CameraCapture({ mode, title, onCapture, onClose }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [facing, setFacing] = useState(mode === 'face' ? 'user' : 'environment');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [shot, setShot] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function start() {
      setReady(false);
      setError('');
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(t('Trình duyệt không hỗ trợ mở camera. Hãy dùng nút "Chọn ảnh có sẵn".'));
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        const denied = err?.name === 'NotAllowedError' || err?.name === 'SecurityError';
        setError(
          denied
            ? t(
            'Bạn chưa cho phép dùng camera. Bấm biểu tượng ổ khóa trên thanh địa chỉ để cho phép, rồi thử lại.'
          )
            : t('Không mở được camera trên thiết bị này. Hãy dùng nút "Chọn ảnh có sẵn".')
        );
      }
    }
    start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [facing]);

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  useEffect(() => () => shot && URL.revokeObjectURL(shot.url), [shot]);

  function capture() {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    // The front camera preview is mirrored for the user; save the real (unmirrored) picture.
    ctx.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (blob) setShot({ blob, url: URL.createObjectURL(blob) });
      },
      'image/jpeg',
      0.92
    );
  }

  const mirrored = facing === 'user';

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[60] flex flex-col bg-gray-950 text-white">
      <div className="flex items-center justify-between px-4 py-3">
        <p className="font-semibold">{title}</p>
        <button type="button" onClick={onClose} aria-label={t('Đóng camera')} className="rounded-full p-2 hover:bg-white/10">
          <X size={22} />
        </button>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {shot ? (
          <img src={shot.url} alt={t('Ảnh vừa chụp')} className="h-full w-full object-contain" />
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              onLoadedMetadata={() => setReady(true)}
              className={`h-full w-full object-cover ${mirrored ? '-scale-x-100' : ''}`}
            />
            {/* Framing guide: everything outside the shape is dimmed. */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              {mode === 'face' ? (
                <div className="aspect-[3/4] h-[70%] max-h-[480px] rounded-[50%] border-4 border-white/90 shadow-[0_0_0_9999px_rgba(3,7,18,0.55)]" />
              ) : (
                <div className="aspect-[1.586] w-[88%] max-w-[640px] rounded-2xl border-4 border-white/90 shadow-[0_0_0_9999px_rgba(3,7,18,0.55)]" />
              )}
            </div>
            <p className="pointer-events-none absolute inset-x-0 bottom-4 px-6 text-center text-sm text-white/90">
              {mode === 'face'
                ? t('Đưa khuôn mặt vào khung oval, nhìn thẳng camera')
                : t('Đặt mặt trước CCCD vừa khít khung, không bị lóa')}
            </p>
            {error && (
              <div className="absolute inset-0 flex items-center justify-center bg-gray-950 p-8 text-center">
                <p className="max-w-sm text-white/90">{error}</p>
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex items-center justify-center gap-4 px-4 py-5">
        {shot ? (
          <>
            <button
              type="button"
              onClick={() => setShot(null)}
              className="rounded-xl border border-white/40 px-5 py-3 text-sm font-semibold hover:bg-white/10"
            >{t('Chụp lại')}</button>
            <button
              type="button"
              onClick={() => onCapture(shot.blob)}
              className="rounded-xl bg-white px-6 py-3 text-sm font-semibold text-gray-950 hover:bg-gray-100"
            >{t('Dùng ảnh này')}</button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
              aria-label={t('Đổi camera trước/sau')}
              className="rounded-full border border-white/40 p-3 hover:bg-white/10"
            >
              <RefreshCw size={20} />
            </button>
            <button
              type="button"
              onClick={capture}
              disabled={!ready || Boolean(error)}
              aria-label={t('Chụp ảnh')}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-gray-950 ring-4 ring-white/30 disabled:opacity-40"
            >
              <Camera size={26} />
            </button>
            <span className="w-12" aria-hidden="true" />
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
