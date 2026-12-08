import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api from '../../api/axios';
import { inr, today } from '../../utils/format';
import { calculateInvoice } from '../../utils/gst';

export default function CreditNoteForm() {
  const { slug, id } = useParams(); // id = the INVOICE this credit note is for
  const navigate = useNavigate();

  const [data, setData] = useState(null); // { invoice, lines }
  const [qty, setQty] = useState({});     // { invoiceItemId: "1" }
  const [noteDate, setNoteDate] = useState(today());
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get(`/w/${slug}/invoices/${id}/creditable`)
      .then((res) => setData(res.data.data))
      .catch((err) => setError(err.response?.data?.message || 'Cannot load invoice'));
  }, [slug, id]);

  if (!data) return <p className="muted">{error || 'Loading...'}</p>;

  const { invoice, lines } = data;
  const canCredit = ['issued', 'partially_paid', 'paid'].includes(invoice.status);

  // Live totals (same GST maths as the server)
  const calc = calculateInvoice(
    lines.map((l) => ({
      quantity: Number(qty[l.invoiceItemId]) || 0,
      rate: Number(l.rate),
      taxRate: Number(l.taxRate),
      discountPercent: Number(l.discountPercent) || 0,
    })),
    invoice.isInterState
  );
  const left = Number(invoice.grandTotal) - Number(invoice.creditedTotal);

  function creditAll() {
    setQty(Object.fromEntries(lines.map((l) => [l.invoiceItemId, String(l.remaining)])));
  }

  async function save() {
    setError('');
    const picked = lines
      .filter((l) => Number(qty[l.invoiceItemId]) > 0)
      .map((l) => ({ invoiceItemId: l.invoiceItemId, quantity: Number(qty[l.invoiceItemId]) }));

    if (picked.length === 0) {
      setError('Enter the quantity to credit for at least one item');
      return;
    }
    const tooMany = lines.find((l) => Number(qty[l.invoiceItemId]) > l.remaining);
    if (tooMany) {
      setError(`"${tooMany.description}": only ${tooMany.remaining} can still be credited`);
      return;
    }

    setSaving(true);
    try {
      const res = await api.post(`/w/${slug}/credit-notes`, {
        invoiceId: invoice.id, noteDate, reason, lines: picked,
      });
      navigate(`/w/${slug}/credit-notes/${res.data.data.id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot save credit note');
      window.scrollTo(0, 0);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <Link to={`/w/${slug}/invoices/${invoice.id}`} className="link back-link"><ArrowLeft size={16} /> Back to invoice</Link>
      <h2 style={{ marginTop: 8 }}>New credit note</h2>
      <p className="muted">
        For invoice <b>{invoice.number}</b> · {invoice.customerName} · Total {inr(invoice.grandTotal)}
        {Number(invoice.creditedTotal) > 0 && ` · Already credited ${inr(invoice.creditedTotal)}`}
      </p>

      {!canCredit && <div className="error" style={{ marginTop: 12 }}>A credit note can only be made for an issued invoice.</div>}
      {error && <div className="error" style={{ marginTop: 12 }}>{error}</div>}

      <div className="card" style={{ marginTop: 16 }}>
        <div className="form-grid three" style={{ marginBottom: 0 }}>
          <div className="field">
            <label>Credit note date *</label>
            <input type="date" value={noteDate} onChange={(e) => setNoteDate(e.target.value)} />
          </div>
          <div className="field" style={{ gridColumn: 'span 2' }}>
            <label>Reason</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} placeholder="e.g. Customer returned the item" />
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16, padding: 0, overflowX: 'auto' }}>
        <table className="lines-table">
          <thead>
            <tr>
              <th style={{ minWidth: 220 }}>Item</th>
              <th className="right">Invoiced</th>
              <th className="right">Can still credit</th>
              <th style={{ width: 140 }}>Credit qty</th>
              <th className="right">Price</th>
              <th className="right">GST %</th>
              <th className="right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, index) => (
              <tr key={l.invoiceItemId}>
                <td><b>{l.description}</b></td>
                <td className="right">{l.quantity} {l.unit}</td>
                <td className="right">{l.remaining} {l.unit}</td>
                <td>
                  <input
                    type="number"
                    min="0"
                    max={l.remaining}
                    step="any"
                    disabled={l.remaining <= 0}
                    value={qty[l.invoiceItemId] ?? ''}
                    onChange={(e) => setQty({ ...qty, [l.invoiceItemId]: e.target.value })}
                  />
                </td>
                <td className="right">{inr(l.rate)}</td>
                <td className="right">{Number(l.taxRate)}%</td>
                <td className="right"><b>{inr(calc.lines[index].lineTotal)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ padding: 16 }}>
          <button type="button" className="small secondary" onClick={creditAll}>Credit everything that is left</button>
        </div>
      </div>

      <div className="invoice-bottom">
        <div className="card" style={{ flex: 1 }}>
          <p className="muted small-text">
            You can credit up to {inr(left)} more on this invoice. If the invoice is already paid,
            the credit amount is money you owe back to the customer.
          </p>
        </div>

        <div className="card totals-card">
          <Row label="Subtotal" value={calc.totals.subtotal} />
          {invoice.isInterState ? (
            <Row label="IGST" value={calc.totals.igstTotal} />
          ) : (
            <>
              <Row label="CGST" value={calc.totals.cgstTotal} />
              <Row label="SGST" value={calc.totals.sgstTotal} />
            </>
          )}
          <Row label="Round off" value={calc.totals.roundOff} />
          <div className="totals-row grand">
            <span>Credit total</span>
            <span>{inr(calc.totals.grandTotal)}</span>
          </div>
        </div>
      </div>

      <div className="form-actions">
        <button type="button" disabled={saving || !canCredit} onClick={save}>
          {saving ? 'Saving...' : 'Issue credit note'}
        </button>
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="totals-row">
      <span>{label}</span>
      <span>{inr(value)}</span>
    </div>
  );
}