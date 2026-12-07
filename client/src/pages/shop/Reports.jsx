import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Building2, Receipt, Users, Clock } from 'lucide-react';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';
import { inr } from '../../utils/format';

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

          {/* ===== Outstanding ===== */}
          {tab === 'owed' && (
            <div className="card">
              <p className="muted small-text" style={{ marginBottom: 12 }}>
                All unpaid invoices (any date). Total <b>{inr(data.outstandingTotal)}</b>, of which
                overdue <b>{inr(data.outstandingOverdue)}</b>.
              </p>
              {data.outstanding.length === 0 ? (
                <p className="empty">Nobody owes you money 🎉</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th className="right">Unpaid invoices</th>
                      <th className="right">Balance</th>
                      <th className="right">Overdue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.outstanding.map((o) => (
                      <tr key={o.customerId}>
                        <td><b>{o.name}</b></td>
                        <td className="right">{o.invoices}</td>
                        <td className="right"><b>{inr(o.balance)}</b></td>
                        <td className="right">{o.overdue > 0 ? <span className="badge overdue">{inr(o.overdue)}</span> : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}