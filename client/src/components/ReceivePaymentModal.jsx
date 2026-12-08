import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import api from '../api/axios';
import { inr, formatDate, today, PAYMENT_MODES } from '../utils/format';

// Popup: ONE payment from a customer, shared over their unpaid invoices (oldest first)
export default function ReceivePaymentModal({ slug, customer, invoices, onClose, onSaved }) {
  // Unpaid invoices, oldest first (the same order the server uses)
  const open = invoices
    .filter((i) => ['issued', 'partially_paid'].includes(i.status) && Number(i.balance) > 0.005)
    .sort((a, b) => String(a.invoiceDate).localeCompare(String(b.invoiceDate)) || a.id - b.id);
  const totalDue = Math.round(open.reduce((s, i) => s + Number(i.balance), 0) * 100) / 100;

  const [form, setForm] = useState({
    amount: totalDue.toFixed(2),
    paymentDate: today(),
    mode: 'cash',
    reference: '',
    notes: '',
  });
  const [modes, setModes] = useState(PAYMENT_MODES);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get(`/w/${slug}/options`).then((res) => {
      const list = res.data.data.paymentModes;
      if (list.length > 0) {
        setModes(list);
        setForm((f) => (list.some((m) => m.value === f.mode) ? f : { ...f, mode: list[0].value }));
      }
    }).catch(() => {});
  }, [slug]);

  function set(field) {
    return (e) => setForm({ ...form, [field]: e.target.value });
  }

  // Preview: how the amount will be shared
  let left = Math.round((Number(form.amount) || 0) * 100) / 100;
  const preview = open.map((i) => {
    const part = Math.max(0, Math.min(left, Number(i.balance)));
    left = Math.round((left - part) * 100) / 100;
    return { ...i, part: Math.round(part * 100) / 100 };
  });

  async function save(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await api.post(`/w/${slug}/payments/customer`, { ...form, customerId: customer.id });
      onSaved(res.data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot record payment');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="modal" onSubmit={save} style={{ maxWidth: 620 }}>
        <div className="modal-head">
          <h3>Receive payment from {customer.name}</h3>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <p className="muted" style={{ marginTop: 0 }}>
          The amount is shared over the unpaid invoices, oldest first. Total owed <b>{inr(totalDue)}</b>.
        </p>

        {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}

        <div className="form-grid">
          <div className="field">
            <label>Amount received *</label>
            <input type="number" min="0.01" step="0.01" max={totalDue} value={form.amount} onChange={set('amount')} required autoFocus />
          </div>
          <div className="field">
            <label>Payment date *</label>
            <input type="date" value={form.paymentDate} onChange={set('paymentDate')} required />
          </div>
          <div className="field">
            <label>Mode</label>
            <select value={form.mode} onChange={set('mode')}>
              {modes.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Reference</label>
            <input value={form.reference} onChange={set('reference')} placeholder="UPI ref / cheque no." maxLength={100} />
          </div>
        </div>

        <h4 style={{ marginBottom: 6 }}>How it will be shared</h4>
        <table>
          <thead>
            <tr><th>Invoice</th><th>Date</th><th className="right">Balance</th><th className="right">This payment pays</th></tr>
          </thead>
          <tbody>
            {preview.map((i) => (
              <tr key={i.id}>
                <td><b>{i.number}</b></td>
                <td>{formatDate(i.invoiceDate)}</td>
                <td className="right">{inr(i.balance)}</td>
                <td className="right">{i.part > 0 ? <b>{inr(i.part)}</b> : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="modal-foot">
          <button type="button" className="secondary" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={saving || open.length === 0}>{saving ? 'Saving...' : 'Save payment'}</button>
        </div>
      </form>
    </div>
  );
}
