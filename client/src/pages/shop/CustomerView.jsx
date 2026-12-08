import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Wallet } from 'lucide-react';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';
import ReceivePaymentModal from '../../components/ReceivePaymentModal';
import { inr, formatDate, invoiceStatus, modeLabel } from '../../utils/format';

// One customer: details + totals + their invoices, payments and credit notes
export default function CustomerView() {
  const { slug, id } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState(null); // { customer, stats, invoices, payments, creditNotes }
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showReceive, setShowReceive] = useState(false);
  const [reloadKey, setReloadKey] = useState(0); // change it to load the page again
  const { can } = useShop();

  useEffect(() => {
    api.get(`/w/${slug}/customers/${id}`)
      .then((res) => setData(res.data.data))
      .catch((err) => setError(err.response?.data?.message || 'Cannot load customer'));
  }, [slug, id, reloadKey]);

  if (!data) return <p className={error ? 'error' : 'muted'}>{error || 'Loading...'}</p>;

  const { customer: c, stats, invoices, payments, creditNotes } = data;
  const address = [c.address, c.city, c.stateName, c.pincode].filter(Boolean).join(', ');

  return (
    <div>
      <div className="topbar">
        <Link to={`/w/${slug}/customers`} className="link back-link"><ArrowLeft size={16} /> Back to customers</Link>
        <div>
          {can('payments', 'create') && stats.outstanding > 0 && (
            <button onClick={() => setShowReceive(true)}><Wallet size={16} /> Receive payment</button>
          )}
        </div>
      </div>

      {message && <div className="success" style={{ marginBottom: 16 }}>{message}</div>}

      {/* ===== Details ===== */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ marginTop: 0 }}>{c.name}</h2>
        <div className="muted">{address || 'No address added'}</div>
        <div style={{ marginTop: 8 }}>
          {c.phone && <span style={{ marginRight: 20 }}><b>Phone:</b> {c.phone}</span>}
          {c.email && <span style={{ marginRight: 20 }}><b>Email:</b> {c.email}</span>}
          <span><b>GSTIN:</b> {c.gstin || <span className="muted">Unregistered</span>}</span>
        </div>
      </div>

      {/* ===== Totals ===== */}
      <div className="stat-grid" style={{ marginBottom: 20 }}>
        <div className="stat-card">
          <div className="stat-label">Total billed</div>
          <div className="stat-value">{inr(stats.net)}</div>
          <div className="stat-sub">
            {stats.invoiceCount} invoice(s){stats.credit > 0 && ` · after credit notes of ${inr(stats.credit)}`}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Received</div>
          <div className="stat-value">{inr(stats.received)}</div>
          <div className="stat-sub">{payments.length} payment(s)</div>
        </div>
        <div className={stats.outstanding > 0 ? 'stat-card warn' : 'stat-card'}>
          <div className="stat-label">Outstanding</div>
          <div className="stat-value">{inr(stats.outstanding)}</div>
          <div className="stat-sub">{stats.outstanding > 0 ? 'Still to be paid' : 'Nothing due'}</div>
        </div>
        {stats.refundDue > 0 && (
          <div className="stat-card warn">
            <div className="stat-label">Refund due</div>
            <div className="stat-value">{inr(stats.refundDue)}</div>
            <div className="stat-sub">Paid more than owed (after credit notes)</div>
          </div>
        )}
      </div>

      {/* ===== Invoices ===== */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h3 style={{ marginTop: 0 }}>Invoices</h3>
        <table>
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Date</th>
              <th>Due date</th>
              <th className="right">Amount</th>
              <th className="right">Balance</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => {
              const s = invoiceStatus(inv);
              return (
                <tr key={inv.id} className="clickable-row" onClick={() => navigate(`/w/${slug}/invoices/${inv.id}`)}>
                  <td><b>{inv.number || <span className="muted">Draft</span>}</b></td>
                  <td>{formatDate(inv.invoiceDate)}</td>
                  <td>{formatDate(inv.dueDate)}</td>
                  <td className="right">{inr(inv.grandTotal)}</td>
                  <td className="right">
                    {inv.refund > 0 ? <b>Refund {inr(inv.refund)}</b> : inr(inv.balance)}
                  </td>
                  <td><span className={`badge ${s.key}`}>{s.label}</span></td>
                </tr>
              );
            })}
            {invoices.length === 0 && (
              <tr><td colSpan={6} className="empty">No invoices for this customer yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ===== Payments ===== */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h3 style={{ marginTop: 0 }}>Payments</h3>
        <table>
          <thead>
            <tr>
              <th>Receipt #</th>
              <th>Date</th>
              <th>Invoice #</th>
              <th>Mode</th>
              <th className="right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} className="clickable-row" onClick={() => navigate(`/w/${slug}/invoices/${p.invoiceId}`)}>
                <td><b>{p.number}</b></td>
                <td>{formatDate(p.paymentDate)}</td>
                <td>{p.invoiceNumber}</td>
                <td>{modeLabel(p.mode)}</td>
                <td className="right">{inr(p.amount)}</td>
              </tr>
            ))}
            {payments.length === 0 && (
              <tr><td colSpan={5} className="empty">No payments yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ===== Credit notes ===== */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Credit notes</h3>
        <table>
          <thead>
            <tr>
              <th>Credit note #</th>
              <th>Date</th>
              <th>Invoice #</th>
              <th className="right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {creditNotes.map((n) => (
              <tr key={n.id} className="clickable-row" onClick={() => navigate(`/w/${slug}/credit-notes/${n.id}`)}>
                <td><b>{n.number}</b></td>
                <td>{formatDate(n.noteDate)}</td>
                <td>{n.invoiceNumber}</td>
                <td className="right">{inr(n.grandTotal)}</td>
              </tr>
            ))}
            {creditNotes.length === 0 && (
              <tr><td colSpan={4} className="empty">No credit notes.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showReceive && (
        <ReceivePaymentModal
          slug={slug}
          customer={c}
          invoices={invoices}
          onClose={() => setShowReceive(false)}
          onSaved={(msg) => { setShowReceive(false); setMessage(msg); setReloadKey((k) => k + 1); }}
        />
      )}
    </div>
  );
}
