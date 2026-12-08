import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { Download, Printer } from 'lucide-react';
import { inr, formatDate } from '../../utils/format';
import { downloadCsv } from '../../utils/csv';

const TYPE_LABEL = { invoice: 'Invoice', credit_note: 'Credit note', payment: 'Payment' };

// Statement of account for one customer (the dates come from the Reports page)
export default function StatementTab({ slug, from, to }) {
  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  // Customers for the dropdown
  useEffect(() => {
    api.get(`/w/${slug}/customers`)
      .then((res) => setCustomers(res.data.data))
      .catch(() => setError('Cannot load customers'));
  }, [slug]);

  // Load the statement when the customer or the dates change
  useEffect(() => {
    if (!customerId) {
      setData(null);
      return;
    }
    setError('');
    api.get(`/w/${slug}/reports/statement`, { params: { customerId, from, to } })
      .then((res) => setData(res.data.data))
      .catch((err) => {
        setData(null);
        setError(err.response?.data?.message || 'Cannot load statement');
      });
  }, [slug, customerId, from, to]);

  return (
    <div className="card">
      <div className="field" style={{ maxWidth: 360, marginBottom: 16 }}>
        <label>Customer</label>
        <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
          <option value="">Choose a customer</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}
      {!customerId && <p className="empty">Choose a customer to see the statement.</p>}

      {data && (
        <>
          <p className="muted small-text" style={{ marginBottom: 12 }}>
            Statement of <b>{data.customer.name}</b>
            {data.customer.gstin && <> · GSTIN {data.customer.gstin}</>}
            {' '}from <b>{data.from}</b> to <b>{data.to}</b>
          </p>

          <div className="stat-grid" style={{ marginBottom: 16 }}>
            <div className="stat-card">
              <div className="stat-label">Opening balance</div>
              <div className="stat-value">{inr(data.opening)}</div>
              <div className="stat-sub">Owed before {formatDate(data.from)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Billed</div>
              <div className="stat-value">{inr(data.totalDebit)}</div>
              <div className="stat-sub">Invoices in this period</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Paid / credited</div>
              <div className="stat-value">{inr(data.totalCredit)}</div>
              <div className="stat-sub">Payments + credit notes</div>
            </div>
            <div className={`stat-card ${data.closing > 0.005 ? 'warn' : ''}`}>
              <div className="stat-label">Closing balance</div>
              <div className="stat-value">{inr(data.closing)}</div>
              <div className="stat-sub">{data.closing > 0.005 ? 'Customer owes this' : data.closing < -0.005 ? 'Refund due to customer' : 'All settled'}</div>
            </div>
          </div>

          <div className="no-print" style={{ marginBottom: 12 }}>
            <button className="small secondary" onClick={() => window.print()}><Printer size={14} /> Print / Save as PDF</button>{' '}
            <button className="small secondary" onClick={() => downloadCsv(
              `statement-${data.customer.name}-${data.from}-to-${data.to}.csv`,
              ['Date', 'Type', 'Number', 'Details', 'Billed', 'Paid / credit', 'Balance'],
              [
                ['', '', '', 'Opening balance', '', '', data.opening],
                ...data.rows.map((r) => [r.date, TYPE_LABEL[r.type], r.ref, r.description, r.debit, r.credit, r.balance]),
                ['', '', '', 'Closing balance', data.totalDebit, data.totalCredit, data.closing],
              ]
            )}><Download size={14} /> Export to Excel (CSV)</button>
          </div>

          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Number</th>
                <th>Details</th>
                <th className="right">Billed</th>
                <th className="right">Paid / credit</th>
                <th className="right">Balance</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={6}><b>Opening balance</b></td>
                <td className="right"><b>{inr(data.opening)}</b></td>
              </tr>
              {data.rows.map((r, i) => (
                <tr key={i}>
                  <td>{formatDate(r.date)}</td>
                  <td>{TYPE_LABEL[r.type]}</td>
                  <td><b>{r.ref}</b></td>
                  <td className="muted small-text">{r.description}</td>
                  <td className="right">{r.debit > 0 ? inr(r.debit) : '-'}</td>
                  <td className="right">{r.credit > 0 ? inr(r.credit) : '-'}</td>
                  <td className="right">{inr(r.balance)}</td>
                </tr>
              ))}
              {data.rows.length === 0 && (
                <tr><td colSpan={7} className="empty">No entries in this period.</td></tr>
              )}
              <tr>
                <td colSpan={4}><b>Total / closing balance</b></td>
                <td className="right"><b>{inr(data.totalDebit)}</b></td>
                <td className="right"><b>{inr(data.totalCredit)}</b></td>
                <td className="right"><b>{inr(data.closing)}</b></td>
              </tr>
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}