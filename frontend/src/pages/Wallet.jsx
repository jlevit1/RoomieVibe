import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { getWallet, topUp } from '../services/walletService';
import CurrencyInput from '../components/CurrencyInput';
import { readReturn, rememberReturn } from '../utils/topUpReturn';
import { t } from '../i18n';

const QUICK_AMOUNTS = [50000, 100000, 200000, 500000];

const TYPE_META = {
  NAP_TIEN: { label: t('Nạp tiền qua VNPay'), credit: true },
  GIU_COC: { label: t('Giữ tiền đặt cọc'), credit: false },
  HOAN_COC: { label: t('Hoàn tiền đặt cọc'), credit: true },
  NHAN_COC: { label: t('Nhận tiền đặt cọc'), credit: true },
  DAY_TIN: { label: t('Phí đẩy tin'), credit: false },
  THANH_TOAN_TIEN_PHONG: { label: t('Trả tiền phòng'), credit: false },
  NHAN_TIEN_PHONG: { label: t('Nhận tiền phòng'), credit: true },
};

function formatCurrency(value) {
  return new Intl.NumberFormat('vi-VN').format(value) + t('đ');
}

// The amount still missing, rounded up to the next 10.000đ and never below the 10.000đ minimum.
function suggestedAmount(missing) {
  const n = Number(missing);
  return n > 0 ? Math.max(10000, Math.ceil(n / 10000) * 10000) : 100000;
}

export default function Wallet() {
  const location = useLocation();
  const back = readReturn(location.state);
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState(() => suggestedAmount(location.state?.missingAmount));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    load();
  }, []);

  function load() {
    setLoading(true);
    getWallet()
      .then(setWallet)
      .finally(() => setLoading(false));
  }

  async function handleTopUp(e) {
    e.preventDefault();
    setError('');
    if (!amount || amount < 10000) {
      setError(t('Số tiền nạp tối thiểu là 10.000đ'));
      return;
    }
    setSubmitting(true);
    try {
      const { paymentUrl } = await topUp(amount);
      rememberReturn(back);
      window.location.href = paymentUrl;
    } catch (err) {
      setError(err.response?.data?.message || t('Không tạo được giao dịch, thử lại sau'));
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {back && (
        <Link to={back.to} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline">
          <ArrowLeft size={16} />
          {back.label}
        </Link>
      )}
      <h1 className="page-title">{t('Ví của tôi')}</h1>
      <p className="mt-1 text-gray-600">{t('Dùng để đặt cọc xem phòng hoặc đẩy tin đăng lên đầu.')}</p>
      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="surface p-6">
            <p className="text-sm text-gray-500">{t('Số dư hiện tại')}</p>
            <p className="mt-1 text-3xl font-bold tracking-tight text-gray-900">
              {loading || !wallet ? '...' : formatCurrency(wallet.balance)}
            </p>
          </div>

          <form onSubmit={handleTopUp} className="surface space-y-4 p-6">
            <h2 className="font-semibold text-gray-900">{t('Nạp tiền')}</h2>
            <div className="grid grid-cols-2 gap-2">
              {QUICK_AMOUNTS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setAmount(v)}
                  aria-pressed={amount === v}
                  className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
                    amount === v
                      ? 'border-gray-900 bg-gray-900 text-white'
                      : 'border-gray-300 text-gray-800 hover:border-gray-400'
                  }`}
                >
                  {formatCurrency(v)}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="topup-amount" className="field-label">{t('Hoặc nhập số khác')}</label>
              <CurrencyInput
                id="topup-amount"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="field-input"
                placeholder={t('Tối thiểu 10.000đ')}
              />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              {submitting ? t('Đang chuyển đến VNPay...') : t('Nạp tiền qua VNPay')}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7">
          <h2 className="font-semibold text-gray-900">{t('Lịch sử giao dịch')}</h2>
          {loading && (
            <div className="mt-4 space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-xl bg-gray-100" />
              ))}
            </div>
          )}
          {!loading && wallet?.transactions.length === 0 && (
            <p className="mt-4 rounded-2xl border border-dashed border-gray-300 px-6 py-10 text-center text-sm text-gray-600">{t('Chưa có giao dịch nào.')}</p>
          )}
          {!loading && wallet?.transactions.length > 0 && (
            <ul className="surface mt-4 divide-y divide-gray-100">
              {wallet.transactions.map((item) => {
                const meta = TYPE_META[item.type] || { label: item.type, credit: true };
                return (
                  <li key={item.id} className="flex items-center justify-between gap-4 px-5 py-4">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900">{meta.label}</p>
                      <p className="text-sm text-gray-500">{new Date(item.createdAt).toLocaleString('vi-VN')}</p>
                    </div>
                    <div className="text-right">
                      <p className={`font-semibold tabular-nums ${meta.credit ? 'text-emerald-700' : 'text-gray-900'}`}>
                        {meta.credit ? '+' : '-'}
                        {formatCurrency(item.amount)}
                      </p>
                      <p className="text-sm tabular-nums text-gray-500">{t('Số dư ')}{formatCurrency(item.balanceAfter)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
