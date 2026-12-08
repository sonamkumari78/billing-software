import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import api from '../api/axios';
import { inr, today, PAYMENT_MODES } from '../utils/format';

// Popup to record money received against one invoice
// credit = total of credit notes made on this invoice (they reduce what the customer owes)
export default function PaymentModal({ slug, invoice, credit = 0, onClose, onSaved }) {
  const balance = Math.max(0, Math.round((Number(invoice.grandTotal) - Number(credit) - Number(invoice.amountPaid)) * 100) / 100);

  const [form, setForm] = useState({
    amount: balance.toFixed(2), // default = full balance
    paymentDate: today(),
    mode: 'cash',
    reference: '',
    notes: '',
  });
  const [modes, setModes] = useState(PAYMENT_MODES); // replaced by the company's own list
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Payment modes from Settings → Payment modes & units
  useEffect(() => {
    api.get(`/w/${slug}/options`).then((res) => {
      const list = res.data.data.paymentModes;
      if (list.length > 0) {
        setModes(list);
        // if "cash" is turned off, pick the first one that is on
        setForm((f) => (list.some((m) => m.value === f.mode) ? f : { ...f, mode: list[0].value }));
      }
    }).catch(() => {}); // if it fails we keep the default list
  }, [slug]);

  function set(field) {
    return (e) => setForm({ ...form, [field]: e.target.value });
  }

  async function save(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await api.post(`/w/${slug}/payments`, { ...form, invoiceId: invoice.id });
      onSaved(res.data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot record payment');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="modal" onSubmit={save} style={{ maxWidth: 520 }}>
        <div className="modal-head">
          <h3>Record payment</h3>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <p className="muted" style={{ marginTop: 0 }}>
          Invoice <b>{invoice.number}</b> · {invoice.customerName} · Balance due <b>{inr(balance)}</b>
          {Number(credit) > 0 && <span> (after credit notes of {inr(credit)})</span>}
        </p>

        {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}

        <div className="form-grid">
          <div className="field">
            <label>Amount received *</label>
            <input type="number" min="0.01" step="0.01" max={balance} value={form.amount} onChange={set('amount')} required autoFocus />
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
          <div className="field full">
            <label>Notes</label>
            <input value={form.notes} onChange={set('notes')} maxLength={255} />
          </div>
        </div>

        <div className="modal-foot">
          <button type="button" className="secondary" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save payment'}</button>
        </div>
      </form>
    </div>
  );
}