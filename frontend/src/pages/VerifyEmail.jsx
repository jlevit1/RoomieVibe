import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { resendEmailVerification } from '../services/authService';

const RESEND_SECONDS = 60;

export default function VerifyEmail() {
  const { verifyEmail } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const email = location.state?.email || '';
  const fromLogin = Boolean(location.state?.fromLogin);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  // A code was sent right before arriving here (sign-up or login), so start with the cooldown running.
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (!email) {
    return (
      <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-gray-50 px-4 py-12">
        <div className="surface w-full max-w-md p-8 text-center sm:p-10">
          <p className="text-gray-700">Không tìm thấy email cần xác nhận.</p>
          <Link to="/login" className="btn-primary mt-6 inline-flex">
            Về trang đăng nhập
          </Link>
        </div>
      </div>
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await verifyEmail(email, code.trim());
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.errors?.code || err.response?.data?.message || 'Xác nhận thất bại, thử lại sau.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setError('');
    setNotice('');
    try {
      await resendEmailVerification(email);
      setNotice('Đã gửi mã mới. Hãy kiểm tra hộp thư, kể cả mục Spam hoặc Quảng cáo.');
      setCooldown(RESEND_SECONDS);
      setCode('');
    } catch (err) {
      setError(err.response?.data?.message || 'Không gửi lại được mã, thử lại sau.');
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-gray-50 px-4 py-12 sm:px-6">
      <div className="surface w-full max-w-md p-8 shadow-[0_24px_48px_-32px_rgba(20,79,112,0.4)] sm:p-10">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50">
          <MailCheck size={26} className="text-blue-700" />
        </span>
        <h1 className="page-title mt-4">Xác nhận email</h1>
        <p className="mt-1.5 text-gray-600">
          {fromLogin ? 'Tài khoản của bạn chưa xác nhận email. ' : ''}
          Chúng tôi đã gửi mã 6 chữ số tới <span className="font-semibold text-gray-900">{email}</span>. Mã có hiệu lực
          trong 15 phút.
        </p>

        {notice && !error && (
          <div role="status" className="mt-6 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {notice}
          </div>
        )}
        {error && (
          <div role="alert" className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="verify-code" className="field-label">
              Mã xác nhận
            </label>
            <input
              id="verify-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              required
              className="field-input text-center text-2xl tracking-[0.5em]"
            />
          </div>
          <button type="submit" disabled={loading || code.length !== 6} className="btn-primary w-full py-3">
            {loading ? 'Đang xác nhận...' : 'Xác nhận và đăng nhập'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-600">
          Chưa nhận được mã?{' '}
          {cooldown > 0 ? (
            <span className="text-gray-500">Gửi lại sau {cooldown} giây</span>
          ) : (
            <button type="button" onClick={handleResend} className="link-accent">
              Gửi lại mã
            </button>
          )}
        </p>
        <p className="mt-3 text-center text-sm text-gray-600">
          Nhập sai email?{' '}
          <Link to="/register" className="link-accent">
            Đăng ký lại
          </Link>
        </p>
      </div>
    </div>
  );
}
