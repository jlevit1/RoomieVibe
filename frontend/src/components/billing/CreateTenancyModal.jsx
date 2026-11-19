import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import CurrencyInput from '../CurrencyInput';
import { BillingModal } from './BillParts';
import { getMyListings } from '../../services/listingService';
import { createTenancy, getTenantCandidates } from '../../services/billingService';
import { formatMoney, waterPriceWarning } from '../../constants/utilityCosts';

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const str = (v) => (v == null ? '' : String(Math.round(Number(v))));

function termsFrom(listing) {
  return {
    monthlyRent: str(listing.price),
    electricityPrice: str(listing.electricityPrice),
    waterPrice: str(listing.waterPrice),
    waterPriceUnit: listing.waterPriceUnit || 'PER_M3',
    internetFee: str(listing.internetFee),
    serviceFee: str(listing.serviceFee),
    parkingFee: str(listing.parkingFee),
  };
}

const WATER_METHODS = [
  { value: 'PER_M3', title: 'Theo số khối (m³)', desc: 'Mỗi tháng nhập số khối đã dùng' },
  { value: 'PER_PERSON', title: 'Theo đầu người', desc: 'Giá mỗi người × số người ở' },
];

// `optional` fees can be left empty: the backend counts them as 0 (many rooms don't charge parking or internet).
function MoneyField({ id, label, value, onChange, suffix, max, hint, warning, optional }) {
  const over = max != null && value !== '' && Number(value) > Number(max);
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
        {optional && <span className="font-normal text-gray-500"> (không bắt buộc)</span>}
      </label>
      <div className="relative">
        <CurrencyInput
          id={id}
          name={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={!optional}
          placeholder={optional ? 'Không thu' : '0'}
          className={`field-input ${suffix.length > 6 ? 'pr-32' : 'pr-16'} ${over ? 'border-red-400' : ''}`}
        />
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-500">{suffix}</span>
      </div>
      {over ? (
        <p className="mt-1 text-xs text-red-600">Cao hơn giá trong tin ({formatMoney(max)})</p>
      ) : warning ? (
        <p className="mt-1 flex items-start gap-1 text-xs text-amber-700">
          <AlertTriangle size={13} className="mt-px flex-shrink-0" /> {warning}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>
      )}
    </div>
  );
}

export default function CreateTenancyModal({ busyListingIds, onClose, onCreated }) {
  const [listings, setListings] = useState(null);
  const [listingId, setListingId] = useState('');
  const [candidates, setCandidates] = useState(null);
  const [form, setForm] = useState({
    tenantId: '',
    monthlyRent: '',
    electricityPrice: '',
    waterPrice: '',
    waterPriceUnit: 'PER_M3',
    internetFee: '',
    serviceFee: '',
    parkingFee: '',
    occupants: '1',
    vehicles: '1',
    startDate: today(),
    billingDay: String(Math.min(new Date().getDate(), 28)),
    paymentDueDays: '5',
    electricityStartReading: '',
    waterStartReading: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyListings()
      .then((all) => setListings(all.filter((l) => ['HIEN_THI', 'DA_CHO_THUE'].includes(l.status) && !busyListingIds.has(l.id))))
      .catch(() => setListings([]));
  }, [busyListingIds]);

  const listing = listings?.find((l) => String(l.id) === listingId);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  function pickListing(id) {
    setListingId(id);
    setCandidates(null);
    const picked = listings.find((l) => String(l.id) === id);
    if (!picked) return;
    setForm((f) => ({ ...f, ...termsFrom(picked), tenantId: '' }));
    getTenantCandidates(picked.id)
      .then(setCandidates)
      .catch(() => setCandidates([]));
  }

  const perM3 = form.waterPriceUnit === 'PER_M3';
  const waterLocked = listing?.waterPrice != null;
  const chargesParking = form.parkingFee !== '' && Number(form.parkingFee) > 0;
  const waterWarning = form.waterPrice === '' ? null : waterPriceWarning(Number(form.waterPrice), form.waterPriceUnit);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    const num = (v) => (v === '' ? null : Number(v));
    try {
      const created = await createTenancy({
        listingId: Number(listingId),
        tenantId: Number(form.tenantId),
        monthlyRent: num(form.monthlyRent),
        electricityPrice: num(form.electricityPrice),
        waterPrice: num(form.waterPrice),
        waterPriceUnit: form.waterPriceUnit,
        internetFee: num(form.internetFee),
        serviceFee: num(form.serviceFee),
        parkingFee: num(form.parkingFee),
        occupants: num(form.occupants),
        vehicles: chargesParking ? num(form.vehicles) : 0,
        startDate: form.startDate,
        billingDay: num(form.billingDay),
        paymentDueDays: num(form.paymentDueDays),
        electricityStartReading: num(form.electricityStartReading),
        waterStartReading: perM3 ? num(form.waterStartReading) : null,
      });
      onCreated(created);
    } catch (err) {
      setError(err.response?.data?.message || 'Không tạo được, thử lại sau.');
      setSaving(false);
    }
  }

  const canSubmit = listing && form.tenantId;

  return (
    <BillingModal
      title="Thêm phòng thu tiền"
      subtitle="Hóa đơn hằng tháng tính theo đúng giá bạn công bố trong tin"
      onClose={onClose}
      wide
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          {error ? <p className="text-sm text-red-600">{error}</p> : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              Hủy
            </button>
            <button type="submit" form="create-tenancy" disabled={!canSubmit || saving} className="btn-primary flex-1 sm:flex-none">
              {saving ? 'Đang lưu...' : 'Bắt đầu thu tiền'}
            </button>
          </div>
        </div>
      }
    >
      <form id="create-tenancy" onSubmit={handleSubmit} className="space-y-6">
        <section className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="t-listing" className="field-label">
              Phòng
            </label>
            <select
              id="t-listing"
              value={listingId}
              onChange={(e) => pickListing(e.target.value)}
              required
              className="field-input"
            >
              <option value="">{listings === null ? 'Đang tải...' : 'Chọn tin đăng'}</option>
              {(listings || []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
            {listings?.length === 0 && (
              <p className="mt-1 text-xs text-gray-500">Chưa có tin đang hiển thị hoặc đã cho thuê nào để thu tiền.</p>
            )}
          </div>
          <div>
            <label htmlFor="t-tenant" className="field-label">
              Người thuê
            </label>
            <select
              id="t-tenant"
              value={form.tenantId}
              onChange={(e) => set('tenantId')(e.target.value)}
              required
              disabled={!listing || !candidates}
              className="field-input"
            >
              <option value="">{listing && !candidates ? 'Đang tải...' : 'Chọn người thuê'}</option>
              {(candidates || []).map((c) => (
                <option key={c.userId} value={c.userId}>
                  {c.fullName}
                </option>
              ))}
            </select>
            {candidates?.length === 0 && (
              <p className="mt-1 text-xs text-amber-700">
                Chưa ai nhắn tin về tin này. Người thuê cần nhắn tin cho bạn trên RoomieVibe trước.
              </p>
            )}
          </div>
        </section>

        {listing && (
          <>
            <section>
              <h3 className="text-sm font-semibold text-gray-900">Giá thuê và chi phí</h3>
              <p className="mt-0.5 text-xs text-gray-500">
                Điền sẵn từ tin đăng. Có thể để thấp hơn, không được cao hơn giá đã công bố. Nhập 0 nếu miễn phí.
              </p>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <MoneyField id="monthlyRent" label="Tiền phòng" suffix="đ/tháng" value={form.monthlyRent} onChange={set('monthlyRent')} max={listing.price} />
                <MoneyField
                  id="electricityPrice"
                  label="Giá điện"
                  suffix="đ/kWh"
                  value={form.electricityPrice}
                  onChange={set('electricityPrice')}
                  max={listing.electricityPrice}
                />
                <div className="sm:col-span-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span id="water-method-label" className="field-label">
                      Tiền nước tính theo
                    </span>
                    {waterLocked && <span className="text-xs text-gray-500">Theo cách tính trong tin đăng</span>}
                  </div>
                  <div role="radiogroup" aria-labelledby="water-method-label" className="grid grid-cols-2 gap-2">
                    {WATER_METHODS.map((m) => {
                      const active = form.waterPriceUnit === m.value;
                      return (
                        <button
                          key={m.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          // The listing's method is part of what was advertised.
                          disabled={waterLocked && !active}
                          onClick={() => set('waterPriceUnit')(m.value)}
                          className={`rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
                            active ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600' : 'border-gray-200 bg-white hover:border-gray-300'
                          }`}
                        >
                          <span className="block text-sm font-semibold text-gray-900">{m.title}</span>
                          <span className="block text-xs text-gray-600">{m.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <MoneyField
                      id="waterPrice"
                      label={perM3 ? 'Giá nước mỗi khối' : 'Giá nước mỗi người'}
                      suffix={perM3 ? 'đ/m³' : 'đ/người/tháng'}
                      value={form.waterPrice}
                      onChange={set('waterPrice')}
                      max={listing.waterPrice}
                      warning={waterWarning}
                    />
                  </div>
                </div>
                <MoneyField id="internetFee" label="Internet" suffix="đ/tháng" value={form.internetFee} onChange={set('internetFee')} max={listing.internetFee} optional />
                <MoneyField id="serviceFee" label="Phí dịch vụ" suffix="đ/tháng" value={form.serviceFee} onChange={set('serviceFee')} max={listing.serviceFee} optional />
                <MoneyField id="parkingFee" label="Gửi xe" suffix="đ/xe" value={form.parkingFee} onChange={set('parkingFee')} max={listing.parkingFee} optional />
              </div>
            </section>

            <section className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="occupants" className="field-label">
                  Số người ở
                </label>
                <input id="occupants" type="number" min="1" max="20" required value={form.occupants} onChange={(e) => set('occupants')(e.target.value)} className="field-input" />
                <p className="mt-1 text-xs text-gray-500">
                  {perM3 ? 'Dùng để chia tiền mỗi người trên hóa đơn.' : 'Tiền nước = giá mỗi người × số người. Đổi được khi lập hóa đơn.'}
                </p>
              </div>
              {chargesParking && (
                <div>
                  <label htmlFor="vehicles" className="field-label">
                    Số xe gửi
                  </label>
                  <input id="vehicles" type="number" min="0" max="10" required value={form.vehicles} onChange={(e) => set('vehicles')(e.target.value)} className="field-input" />
                </div>
              )}
            </section>

            <section>
              <h3 className="text-sm font-semibold text-gray-900">Lịch thu tiền</h3>
              <div className="mt-3 grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="startDate" className="field-label">
                    Ngày bắt đầu thuê
                  </label>
                  <input id="startDate" type="date" required value={form.startDate} onChange={(e) => set('startDate')(e.target.value)} className="field-input" />
                </div>
                <div>
                  <label htmlFor="billingDay" className="field-label">
                    Chốt tiền ngày
                  </label>
                  <input id="billingDay" type="number" min="1" max="28" required value={form.billingDay} onChange={(e) => set('billingDay')(e.target.value)} className="field-input" />
                </div>
                <div>
                  <label htmlFor="paymentDueDays" className="field-label">
                    Hạn trả sau
                  </label>
                  <div className="relative">
                    <input id="paymentDueDays" type="number" min="1" max="15" required value={form.paymentDueDays} onChange={(e) => set('paymentDueDays')(e.target.value)} className="field-input pr-14" />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-500">ngày</span>
                  </div>
                </div>
              </div>
            </section>

            <section>
              <h3 className="text-sm font-semibold text-gray-900">
                Chỉ số công tơ lúc nhận phòng <span className="font-normal text-gray-500">(không bắt buộc)</span>
              </h3>
              <p className="mt-0.5 text-xs text-gray-500">
                Có chỉ số thì mỗi tháng nhập chỉ số mới hoặc số đã dùng đều được. Để trống thì mỗi tháng nhập số kWh{perM3 && ', m³'} đã
                dùng.
              </p>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="elecStart" className="field-label">
                    Điện
                  </label>
                  <input id="elecStart" type="number" min="0" value={form.electricityStartReading} onChange={(e) => set('electricityStartReading')(e.target.value)} placeholder="VD: 1250" className="field-input" />
                </div>
                {perM3 && (
                  <div>
                    <label htmlFor="waterStart" className="field-label">
                      Nước
                    </label>
                    <input id="waterStart" type="number" min="0" value={form.waterStartReading} onChange={(e) => set('waterStartReading')(e.target.value)} placeholder="VD: 320" className="field-input" />
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </form>
    </BillingModal>
  );
}
