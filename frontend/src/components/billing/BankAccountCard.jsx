import { useEffect, useState } from 'react';
import { Landmark, Pencil } from 'lucide-react';
import SearchableSelect from '../SearchableSelect';
import { BANKS, findBank } from '../../constants/banks';
import { getBankAccount, updateBankAccount } from '../../services/billingService';

const BANK_OPTIONS = BANKS.map((b) => ({ value: b.bin, label: b.shortName, hint: b.name, keywords: b.name }));

/** The landlord's account that tenants' VietQR codes pay into. */
export default function BankAccountCard({ onChange }) {
  const [account, setAccount] = useState(undefined);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ bankBin: '', bankAccountNumber: '', bankAccountName: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getBankAccount()
      .then((a) => {
        setAccount(a);
        onChange?.(a);
      })
      .catch(() => setAccount(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasAccount = Boolean(account?.bankAccountNumber);
  const bank = hasAccount ? findBank(account.bankBin) : null;

  function startEdit() {
    setForm({
      bankBin: account?.bankBin || '',
      bankAccountNumber: account?.bankAccountNumber || '',
      bankAccountName: account?.bankAccountName || '',
    });
    setError('');
    setEditing(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const saved = await updateBankAccount(form);
      setAccount(saved);
      onChange?.(saved);
      setEditing(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Không lưu được tài khoản, thử lại sau.');
    } finally {
      setSaving(false);
    }
  }

  if (account === undefined) return <div className="surface h-40 animate-pulse" />;

  return (
    <div className="surface p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50">
            <Landmark size={18} className="text-blue-700" />
          </span>
          <p className="font-semibold text-gray-900">Tài khoản nhận tiền</p>
        </div>
        {hasAccount && !editing && (
          <button type="button" onClick={startEdit} className="flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-gray-900">
            <Pencil size={14} /> Sửa
          </button>
        )}
      </div>

      {!editing && hasAccount && (
        <dl className="mt-4 space-y-2 text-sm">
          <div>
            <dt className="text-xs text-gray-500">Ngân hàng</dt>
            <dd className="font-medium text-gray-900">{bank?.shortName || account.bankBin}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Số tài khoản</dt>
            <dd className="font-medium tabular-nums text-gray-900">{account.bankAccountNumber}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Chủ tài khoản</dt>
            <dd className="font-medium text-gray-900">{account.bankAccountName}</dd>
          </div>
          <p className="pt-1 text-xs text-gray-500">Người thuê quét mã VietQR trên hóa đơn, tiền về thẳng tài khoản này.</p>
        </dl>
      )}

      {!editing && !hasAccount && (
        <div className="mt-3">
          <p className="text-sm text-gray-600">
            Thêm tài khoản ngân hàng để hóa đơn có mã VietQR, người thuê quét là chuyển đúng số tiền và nội dung. Chưa có thì
            người thuê vẫn trả được bằng ví RoomieVibe.
          </p>
          <button type="button" onClick={startEdit} className="btn-primary mt-4 w-full">
            Thêm tài khoản
          </button>
        </div>
      )}

      {editing && (
        <form onSubmit={handleSave} className="mt-4 space-y-3">
          <div>
            <label htmlFor="bank-bin" className="field-label">
              Ngân hàng
            </label>
            <SearchableSelect
              id="bank-bin"
              name="bankBin"
              value={form.bankBin}
              onChange={(e) => setForm({ ...form, bankBin: e.target.value })}
              options={BANK_OPTIONS}
              placeholder="Gõ tên ngân hàng"
              required
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="bank-number" className="field-label">
              Số tài khoản
            </label>
            <input
              id="bank-number"
              value={form.bankAccountNumber}
              onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value.replace(/\s/g, '') })}
              inputMode="numeric"
              required
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="bank-name" className="field-label">
              Tên chủ tài khoản
            </label>
            <input
              id="bank-name"
              value={form.bankAccountName}
              onChange={(e) => setForm({ ...form, bankAccountName: e.target.value })}
              placeholder="NGUYEN VAN A"
              required
              className="field-input uppercase"
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setEditing(false)} className="btn-secondary">
              Hủy
            </button>
            <button type="submit" disabled={saving || !form.bankBin} className="btn-primary flex-1">
              {saving ? 'Đang lưu...' : 'Lưu tài khoản'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
