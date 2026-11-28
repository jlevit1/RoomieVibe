import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { advanceTestClock, resetTestClock } from '../../services/billingService';
import { formatDay } from '../../constants/rentBills';
import { t } from '../../i18n';

const STEPS = [
  { label: t('+1 ngày'), days: 1 },
  { label: t('+7 ngày'), days: 7 },
  { label: t('+1 tháng'), months: 1 },
];

const buttonClass =
  'rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm font-medium text-amber-900 transition hover:bg-amber-100 active:scale-[0.98] disabled:opacity-50';

/**
 * Local testing only (backend app.billing.test-clock=true): shows the date billing runs on and moves it forward,
 * so next month's bill and the due-tomorrow / overdue reminders can be tried without waiting. Renders nothing
 * when the test clock is off.
 */
export default function TestClockBar({ clock, onChange, readOnly = false }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  if (!clock?.enabled) return null;

  async function run(action) {
    setBusy(true);
    setMessage('');
    try {
      const next = await action();
      onChange(next);
      if (next.remindersSent != null) {
        setMessage(
          next.remindersSent > 0
            ? t(
            'Đã gửi {0} nhắc nhở đến hạn vào ngày này (xem chuông thông báo).',
            [next.remindersSent]
          )
            : t('Không có nhắc nhở nào đến hạn vào ngày này.')
        );
      }
    } catch (err) {
      setMessage(err.response?.data?.message || t('Không đổi được ngày, thử lại.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label={t('Đồng hồ test')} className="mt-6 rounded-2xl border border-dashed border-amber-300 bg-amber-50 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2 text-sm text-amber-900">
          <FlaskConical size={16} className="mt-0.5 flex-shrink-0" />
          <div>
            <p>
              <span className="font-semibold">{t('Chế độ test:')}</span>{t(' hệ thống đang coi hôm nay là')}{' '}
              <span className="font-semibold tabular-nums">{formatDay(clock.today)}</span>
              {clock.offsetDays > 0 && <span className="text-amber-700"> (+{clock.offsetDays}{t(' ngày)')}</span>}
            </p>
            {!readOnly && (
              <p className="mt-0.5 text-xs text-amber-700">{t(
                'Chỉ bật trên máy dev. Restart backend thì về ngày thật; hóa đơn đã lập vẫn giữ.'
              )}</p>
            )}
          </div>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            {STEPS.map((step) => (
              <button
                key={step.label}
                type="button"
                disabled={busy}
                onClick={() => run(() => advanceTestClock(step))}
                className={buttonClass}
              >
                {step.label}
              </button>
            ))}
            {clock.offsetDays > 0 && (
              <button type="button" disabled={busy} onClick={() => run(resetTestClock)} className={buttonClass}>{t('Về hôm nay')}</button>
            )}
          </div>
        )}
      </div>
      {message && <p className="mt-2 text-xs text-amber-800">{message}</p>}
    </section>
  );
}
