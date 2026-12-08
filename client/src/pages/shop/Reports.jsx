import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Building2, Receipt, Users, Clock, Wallet, FileText } from 'lucide-react';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';
import { inr, formatDate } from '../../utils/format';
import StatementTab from './StatementTab';

function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Ready-made date ranges
function presetRange(key) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  if (key === 'last') return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))];
  if (key === 'fy') return [`${m >= 3 ? y : y - 1}-04-01`, ymd(now)]; // Indian financial year starts 1 April
  return [ymd(new Date(y, m, 1)), ymd(now)]; // this month
}

export default function Reports() {
  const { slug } = useParams();
  const { branches, branchId } = useShop();

  const [range, setRange] = useState(presetRange('month')); // [from, to]
  const [tab, setTab] = useState('branch');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const [from, to] = range;

  useEffect(() => {
    setError('');
    api.get(`/w/${slug}/reports`, { params: { from, to, branchId: branchId || undefined } })
      .then((res) => setData(res.data.data))
      .catch((err) => {
        setData(null);
        setError(err.response?.data?.message || 'Cannot load reports');
      });
  }, [slug, from, to, branchId]);

  const branchName = branches.find((b) => String(b.id) === String(branchId))?.name;

  return (
    <div>
      <h2>Reports</h2>
      <p className="muted small-text">
        Issued invoices from <b>{from}</b> to <b>{to}</b>
        {branches.length > 0 && <> · <b>{branchName || 'All branches'}</b></>}
      </p>

      {/* Date range */}
      <div className="inline-form" style={{ marginTop: 12 }}>
        <input type="date" value={from} max={to} style={{ maxWidth: 170, flex: 'none' }}
          onChange={(e) => e.target.value && setRange([e.target.value, to])} />
        <input type="date" value={to} min={from} style={{ maxWidth: 170, flex: 'none' }}
          onChange={(e) => e.target.value && setRange([from, e.target.value])} />
        <button className="small secondary" onClick={() => setRange(presetRange('month'))}>This month</button>
        <button className="small secondary" onClick={() => setRange(presetRange('last'))}>Last month</button>
        <button className="small secondary" onClick={() => setRange(presetRange('fy'))}>This financial year</button>
      </div>

      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}
      {!data && !error && <p className="muted">Loading...</p>}

      {data && (
        <>
          {/* Company total */}
          <div className="stat-grid">
            <div className="stat-card">
              <div className="stat-label">Total sales</div>
              <div className="stat-value">{inr(data.totals.total)}</div>
              <div className="stat-sub">{data.totals.invoices} invoice(s)</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Taxable amount</div>
              <div className="stat-value">{inr(data.totals.taxable)}</div>
              <div className="stat-sub">Before GST</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">GST collected</div>
              <div className="stat-value">{inr(data.totals.tax)}</div>
              <div className="stat-sub">CGST + SGST + IGST</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Received / Balance</div>
              <div className="stat-value">{inr(data.totals.paid)}</div>
              <div className="stat-sub">Balance {inr(data.totals.balance)}</div>
            </div>
          </div>

          <div className="tabs">
            <button className={tab === 'branch' ? 'tab active' : 'tab'} onClick={() => setTab('branch')}>
              <Building2 size={16} /> Branch-wise
            </button>
            <button className={tab === 'gst' ? 'tab active' : 'tab'} onClick={() => setTab('gst')}>
              <Receipt size={16} /> GST summary
            </button>
            <button className={tab === 'customer' ? 'tab active' : 'tab'} onClick={() => setTab('customer')}>
              <Users size={16} /> Customers
            </button>
            <button className={tab === 'owed' ? 'tab active' : 'tab'} onClick={() => setTab('owed')}>
              <Clock size={16} /> Outstanding
            </button>
            <button className={tab === 'payments' ? 'tab active' : 'tab'} onClick={() => setTab('payments')}>
              <Wallet size={16} /> Payments
            </button>
            <button className={tab === 'statement' ? 'tab active' : 'tab'} onClick={() => setTab('statement')}>
              <FileText size={16} /> Statement
            </button>
          </div>

          {/* ===== Branch-wise ===== */}
          {tab === 'branch' && (
            <div className="card">
              <table>
                <thead>
                  <tr>
                    <th>Branch</th>
                    <th className="right">Invoices</th>
                    <th className="right">Taxable</th>
                    <th className="right">GST</th>
                    <th className="right">Total sales</th>
                    <th className="right">Received</th>
                    <th className="right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byBranch.map((b) => (
                    <tr key={b.branchId ?? 'none'}>
                      <td><b>{b.name}</b> <span className="badge active">{b.code}</span></td>
                      <td className="right">{b.invoices}</td>
                      <td className="right">{inr(b.taxable)}</td>
                      <td className="right">{inr(b.tax)}</td>
                      <td className="right"><b>{inr(b.total)}</b></td>
                      <td className="right">{inr(b.paid)}</td>
                      <td className="right">{inr(b.balance)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td><b>Company total</b></td>
                    <td className="right"><b>{data.totals.invoices}</b></td>
                    <td className="right"><b>{inr(data.totals.taxable)}</b></td>
                    <td className="right"><b>{inr(data.totals.tax)}</b></td>
                    <td className="right"><b>{inr(data.totals.total)}</b></td>
                    <td className="right"><b>{inr(data.totals.paid)}</b></td>
                    <td className="right"><b>{inr(data.totals.balance)}</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* ===== GST summary ===== */}
          {tab === 'gst' && (
            <div className="card">
              {data.byRate.length === 0 ? (
                <p className="empty">No invoices in this period</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>GST rate</th>
                      <th className="right">Taxable amount</th>
                      <th className="right">CGST</th>
                      <th className="right">SGST</th>
                      <th className="right">IGST</th>
                      <th className="right">Total GST</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byRate.map((r) => (
                      <tr key={r.rate}>
                        <td><b>{r.rate}%</b></td>
                        <td className="right">{inr(r.taxable)}</td>
                        <td className="right">{inr(r.cgst)}</td>
                        <td className="right">{inr(r.sgst)}</td>
                        <td className="right">{inr(r.igst)}</td>
                        <td className="right"><b>{inr(r.tax)}</b></td>
                      </tr>
                    ))}
                    <tr>
                      <td><b>Total</b></td>
                      <td className="right"><b>{inr(data.totals.taxable)}</b></td>
                      <td className="right"><b>{inr(data.totals.cgst)}</b></td>
                      <td className="right"><b>{inr(data.totals.sgst)}</b></td>
                      <td className="right"><b>{inr(data.totals.igst)}</b></td>
                      <td className="right"><b>{inr(data.totals.tax)}</b></td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* ===== Sales by customer ===== */}
          {tab === 'customer' && (
            <div className="card">
              {data.byCustomer.length === 0 ? (
                <p className="empty">No invoices in this period</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th className="right">Invoices</th>
                      <th className="right">Total sales</th>
                      <th className="right">Received</th>
                      <th className="right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byCustomer.map((c) => (
                      <tr key={c.customerId}>
                        <td><b>{c.name}</b></td>
                        <td className="right">{c.invoices}</td>
                        <td className="right"><b>{inr(c.total)}</b></td>
                        <td className="right">{inr(c.paid)}</td>
                        <td className="right">{inr(c.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* ===== Outstanding + ageing ===== */}
          {tab === 'owed' && (
            <div className="card">
              <p className="muted small-text" style={{ marginBottom: 12 }}>
                All unpaid invoices (any date), after credit notes. Total <b>{inr(data.outstandingTotal)}</b>, of which
                overdue <b>{inr(data.outstandingOverdue)}</b>. Ageing = days past the due date.
              </p>
              {data.outstanding.length === 0 ? (
                <p className="empty">Nobody owes you money 🎉</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th className="right">Unpaid invoices</th>
                      <th className="right">Not due</th>
                      <th className="right">1-30 days</th>
                      <th className="right">31-60 days</th>
                      <th className="right">61-90 days</th>
                      <th className="right">90+ days</th>
                      <th className="right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.outstanding.map((o) => (
                      <tr key={o.customerId}>
                        <td><b>{o.name}</b></td>
                        <td className="right">{o.invoices}</td>
                        <td className="right">{o.current > 0 ? inr(o.current) : '-'}</td>
                        <td className="right">{o.d30 > 0 ? inr(o.d30) : '-'}</td>
                        <td className="right">{o.d60 > 0 ? inr(o.d60) : '-'}</td>
                        <td className="right">{o.d90 > 0 ? inr(o.d90) : '-'}</td>
                        <td className="right">{o.d90plus > 0 ? <span className="badge overdue">{inr(o.d90plus)}</span> : '-'}</td>
                        <td className="right"><b>{inr(o.balance)}</b></td>
                      </tr>
                    ))}
                    <tr>
                      <td><b>Total</b></td>
                      <td className="right"><b>{data.outstanding.reduce((s, o) => s + o.invoices, 0)}</b></td>
                      <td className="right"><b>{inr(data.ageing.current)}</b></td>
                      <td className="right"><b>{inr(data.ageing.d30)}</b></td>
                      <td className="right"><b>{inr(data.ageing.d60)}</b></td>
                      <td className="right"><b>{inr(data.ageing.d90)}</b></td>
                      <td className="right"><b>{inr(data.ageing.d90plus)}</b></td>
                      <td className="right"><b>{inr(data.outstandingTotal)}</b></td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* ===== Payments received ===== */}
          {tab === 'payments' && (
            <div className="card">
              <p className="muted small-text" style={{ marginBottom: 12 }}>
                Payments received from <b>{from}</b> to <b>{to}</b>: <b>{inr(data.payments.total)}</b> in {data.payments.count} payment(s).
              </p>

              {data.payments.count === 0 ? (
                <p className="empty">No payments in this period</p>
              ) : (
                <>
                  <h3 style={{ marginTop: 0 }}>By payment mode</h3>
                  <table style={{ marginBottom: 24 }}>
                    <thead>
                      <tr>
                        <th>Mode</th>
                        <th className="right">Payments</th>
                        <th className="right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.payments.byMode.map((m) => (
                        <tr key={m.mode}>
                          <td><b>{m.label}</b></td>
                          <td className="right">{m.count}</td>
                          <td className="right"><b>{inr(m.amount)}</b></td>
                        </tr>
                      ))}
                      <tr>
                        <td><b>Total</b></td>
                        <td className="right"><b>{data.payments.count}</b></td>
                        <td className="right"><b>{inr(data.payments.total)}</b></td>
                      </tr>
                    </tbody>
                  </table>

                  <h3>All payments</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Receipt #</th>
                        <th>Invoice #</th>
                        <th>Customer</th>
                        <th>Mode</th>
                        <th className="right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.payments.list.map((p) => (
                        <tr key={p.id}>
                          <td>{formatDate(p.paymentDate)}</td>
                          <td><b>{p.number}</b></td>
                          <td>{p.invoiceNumber}</td>
                          <td>{p.customerName}</td>
                          <td>{p.modeLabel}</td>
                          <td className="right">{inr(p.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {data.payments.count > data.payments.list.length && (
                    <p className="muted small-text" style={{ marginTop: 8 }}>
                      Showing the latest {data.payments.list.length} payments. The totals above include all of them.
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {/* ===== Customer statement ===== */}
          {tab === 'statement' && <StatementTab slug={slug} from={from} to={to} />}
        </>
      )}
    </div>
  );
}