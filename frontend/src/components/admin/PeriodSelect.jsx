import { t } from '../../i18n';
const OPTIONS = [
  { value: 7, label: t('7 ngày') },
  { value: 30, label: t('30 ngày') },
  { value: 90, label: t('90 ngày') },
];

export default function PeriodSelect({ value, onChange }) {
  return (
    <div role="group" aria-label={t('Khoảng thời gian')} className="flex rounded-xl bg-gray-200/70 p-1">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
            o.value === value ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
