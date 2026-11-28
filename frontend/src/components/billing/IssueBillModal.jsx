import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import CurrencyInput from '../CurrencyInput';
import { BillingModal } from './BillParts';
import { issueBill } from '../../services/billingService';
import { formatMoney } from '../../constants/utilityCosts';
import { meterValue, periodLabel, previewBill } from '../../constants/rentBills';
import { t } from '../../i18n';

// A typo like an extra digit shows up as a huge month; worth a second look before it goes to the tenant.
const UNUSUAL = { kWh: 1000, 'm³': 100 };

/**
 * One meter: "used this month" or "new reading". Without an earlier reading only the amount used makes sense,
 * so the switch is hidden.
 */
function MeterInput({ id, label, unit, from, mode, onMode, value, onChange, autoFocus }) {
  const reading = meterValue(from, mode, value);
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="field-label mb-0">
          {label}
        </label>
        {from != null && (
          <div className="flex rounded-lg bg-gray-100 p-0.5 text-xs font-medium" role="group" aria-label={t('Cách nhập {0}', [label.toLowerCase()])}>
            {[
              ['usage', t('Số {0} dùng', [unit])],
              ['reading', t('Chỉ số mới')],
            ].map(([key, text]) => (
              <button
                key={key}
                type="button"
                aria-pressed={mode === key}
                onClick={() => onMode(key)}
                className={`rounded-md px-2 py-1 ${mode === key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}
              >
                {text}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="relative mt-1.5">
        <input
          id={id}
          type="number"
          min={mode === 'reading' ? from : 0}
          required
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={mode === 'reading' ? t('Từ {0} trở lên', [from]) : unit === 'kWh' ? t('VD: 85') : t('VD: 6')}
          className="field-input pr-14"
        />
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-500">
          {mode === 'reading' ? t('số') : unit}
        </span>
      </div>
      <p className="mt-1 text-xs text-gray-500">
        {from == null && t('Nhập số {0} đã dùng trong tháng.', [unit])}
        {from != null && mode === 'usage' && t(
          'Chỉ số cũ {0}{1}',
          [from, reading ? t(' → chỉ số mới {0}', [reading.to]) : '']
        )}
        {from != null && mode === 'reading' && t('Chỉ số cũ {0}{1}', [
          from,
          reading && reading.usage >= 0 ? t(' · dùng {0} {1}', [reading.usage, unit]) : ''
        ])}
      </p>
    </div>
  );
}

/** Water charged per person: the amount follows how many people live in the room this month. */
function PeopleInput({ price, value, onChange, usual }) {
  const people = Number(value);
  const valid = Number.isInteger(people) && people >= 1 && people <= 20;
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="occupantsNow" className="field-label mb-0">{t('Nước')}</label>
        <span className="rounded-lg bg-gray-100 px-2 py-1 text-xs font-medium text-gray-600">{t('Tính theo người')}</span>
      </div>
      <div className="relative mt-1.5">
        <input
          id="occupantsNow"
          type="number"
          min="1"
          max="20"
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby="occupantsNow-hint"
          className="field-input pr-28"
        />
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-500">{t('người ở')}</span>
      </div>
      <p id="occupantsNow-hint" className={`mt-1 text-xs ${valid ? 'text-gray-500' : 'text-red-600'}`}>
        {valid
          ? t('{0} người × {1} = {2}{3}', [
          people,
          formatMoney(price),
          formatMoney(people * Number(price)),
          people !== usual ? t(' · các tháng sau tính theo số người mới') : ''
        ])
          : t('Số người ở từ 1 đến 20')}
      </p>
    </div>
  );
}

export default function IssueBillModal({ tenancy, onClose, onIssued }) {
  const periods = tenancy.billablePeriods;
  const perM3 = tenancy.waterPriceUnit === 'PER_M3';
  const [form, setForm] = useState({
    // Oldest unbilled month first, so meter readings stay in order.
    period: periods[0],
    elecMode: 'usage',
    elecValue: '',
    waterMode: 'usage',
    waterValue: '',
    occupants: String(tenancy.occupants),
    extraLabel: '',
    extraAmount: '',
    note: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const elecMode = tenancy.nextElectricityFrom == null ? 'usage' : form.elecMode;
  const waterMode = tenancy.nextWaterFrom == null ? 'usage' : form.waterMode;
  const electricity = meterValue(tenancy.nextElectricityFrom, elecMode, form.elecValue);
  const water = perM3 ? meterValue(tenancy.nextWaterFrom, waterMode, form.waterValue) : null;
  const people = Number(form.occupants);
  const peopleValid = Number.isInteger(people) && people >= 1 && people <= 20;
  const occupants = peopleValid ? people : tenancy.occupants;
  const { lines, missing, total } = previewBill(tenancy, {
    electricity,
    water,
    occupants,
    extraLabel: form.extraLabel,
    extraAmount: form.extraAmount,
  });

  const readingError =
    (electricity && electricity.usage < 0 && t('Chỉ số điện mới phải từ {0} trở lên', [tenancy.nextElectricityFrom])) ||
    (water && water.usage < 0 && t('Chỉ số nước mới phải từ {0} trở lên', [tenancy.nextWaterFrom])) ||
    '';
  const unusual = (electricity && electricity.usage > UNUSUAL.kWh) || (water && water.usage > UNUSUAL['m³']);
  const complete = missing.length === 0;
  const canSubmit = complete && peopleValid && !readingError && !saving;

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const bill = await issueBill(tenancy.id, {
        period: form.period,
        ...(elecMode === 'usage' ? { electricityUsage: Number(form.elecValue) } : { electricityTo: Number(form.elecValue) }),
        ...(perM3 && (waterMode === 'usage' ? { waterUsage: Number(form.waterValue) } : { waterTo: Number(form.waterValue) })),
        ...(!perM3 && { occupants: people }),
        extraLabel: form.extraLabel.trim() || null,
        extraAmount: form.extraAmount ? Number(form.extraAmount) : null,
        note: form.note.trim() || null,
      });
      onIssued(bill);
    } catch (err) {
      setError(err.response?.data?.message || t('Không lập được hóa đơn, thử lại sau.'));
      setSaving(false);
    }
  }

  return (
    <BillingModal
      title={t('Hóa đơn {0}', [periodLabel(form.period).toLowerCase()])}
      subtitle={`${tenancy.roomLabel} · ${tenancy.tenantName}`}
      onClose={onClose}
      wide
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          {error ? (
            <p className="text-sm text-red-600">{error}</p>
          ) : (
            <p className="text-xs text-gray-500">
              {complete ? t('Người thuê nhận thông báo và email ngay.') : t('Nhập số {0} để gửi hóa đơn.', [missing.join(t(' và '))])}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-secondary">{t('Hủy')}</button>
            <button type="submit" form="issue-bill" disabled={!canSubmit} className="btn-primary flex-1 sm:flex-none">
              {saving ? t('Đang gửi...') : complete ? t('Gửi hóa đơn {0}', [formatMoney(total)]) : t('Gửi hóa đơn')}
            </button>
          </div>
        </div>
      }
    >
      <form id="issue-bill" onSubmit={handleSubmit} className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {periods.length > 1 && (
            <div>
              <label htmlFor="period" className="field-label">{t('Hóa đơn của tháng')}</label>
              <select id="period" value={form.period} onChange={(e) => set('period')(e.target.value)} className="field-input">
                {periods.map((p) => (
                  <option key={p} value={p}>
                    {periodLabel(p)}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-gray-500">{t(
                'Lập lần lượt từ tháng cũ nhất; đã lập tháng sau thì không lập lại tháng trước được.'
              )}</p>
            </div>
          )}
          <MeterInput
            id="elec"
            label={t('Điện')}
            unit="kWh"
            from={tenancy.nextElectricityFrom}
            mode={elecMode}
            onMode={set('elecMode')}
            value={form.elecValue}
            onChange={set('elecValue')}
            autoFocus
          />
          {perM3 ? (
            <MeterInput
              id="water"
              label={t('Nước')}
              unit="m³"
              from={tenancy.nextWaterFrom}
              mode={waterMode}
              onMode={set('waterMode')}
              value={form.waterValue}
              onChange={set('waterValue')}
            />
          ) : (
            <PeopleInput price={tenancy.waterPrice} value={form.occupants} onChange={set('occupants')} usual={tenancy.occupants} />
          )}
          <div>
            <label htmlFor="extraLabel" className="field-label">{t('Khoản khác ')}<span className="font-normal text-gray-500">{t('(không bắt buộc)')}</span>
            </label>
            <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] gap-2">
              <input
                id="extraLabel"
                value={form.extraLabel}
                onChange={(e) => set('extraLabel')(e.target.value)}
                maxLength={100}
                placeholder={t('VD: Sửa vòi nước')}
                className="field-input"
              />
              <CurrencyInput
                id="extraAmount"
                name="extraAmount"
                aria-label={t('Số tiền khoản khác')}
                value={form.extraAmount}
                onChange={(e) => set('extraAmount')(e.target.value)}
                placeholder={t('Số tiền')}
                className="field-input"
              />
            </div>
          </div>
          <div>
            <label htmlFor="note" className="field-label">{t('Ghi chú cho người thuê ')}<span className="font-normal text-gray-500">{t('(không bắt buộc)')}</span>
            </label>
            <textarea
              id="note"
              rows={2}
              maxLength={500}
              value={form.note}
              onChange={(e) => set('note')(e.target.value)}
              className="field-input resize-none"
            />
          </div>
          {readingError && <p className="text-sm text-red-600">{readingError}</p>}
          {unusual && !readingError && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
              <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />{t('Lượng dùng tháng này cao bất thường, kiểm tra lại trước khi gửi.')}</p>
          )}
        </div>

        <div className="rounded-2xl bg-gray-50 p-5">
          <p className="font-semibold text-gray-900">{t('Xem trước')}</p>
          <dl className="mt-3 space-y-2.5 text-sm">
            {lines.map((l) => (
              <div key={l.label} className="flex items-start justify-between gap-3">
                <dt className="min-w-0">
                  <span className="text-gray-700">{l.label}</span>
                  {l.detail && <span className="block text-xs text-gray-500">{l.detail}</span>}
                </dt>
                {l.amount == null ? (
                  <dd className="flex-shrink-0 text-amber-700">{t('Chưa nhập')}</dd>
                ) : (
                  <dd className="flex-shrink-0 tabular-nums text-gray-900">{formatMoney(l.amount)}</dd>
                )}
              </div>
            ))}
          </dl>
          <div className="mt-4 flex items-baseline justify-between border-t border-gray-200 pt-3">
            <span className="font-semibold text-gray-900">{complete ? t('Tổng cộng') : t('Tạm tính')}</span>
            <span className={`text-xl font-bold tabular-nums ${complete ? 'text-orange-600' : 'text-gray-400'}`}>{formatMoney(total)}</span>
          </div>
          {!complete && <p className="mt-0.5 text-right text-sm text-gray-500">{t('Chưa gồm tiền ')}{missing.join(', ')}</p>}
          {complete && occupants > 1 && (
            <p className="mt-0.5 text-right text-sm text-gray-600">
              ≈ {formatMoney(total / occupants)}{t('/người (')}{occupants}{t(' người)')}</p>
          )}
          <p className="mt-3 text-xs text-gray-500">{t('Giá điện ')}{formatMoney(tenancy.electricityPrice)}{t('/kWh theo giá đã công bố, không đổi được trong hóa đơn.')}</p>
        </div>
      </form>
    </BillingModal>
  );
}
