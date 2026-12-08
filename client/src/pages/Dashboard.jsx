import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { TrendingUp, Wallet, Clock, AlertTriangle, Plus } from 'lucide-react';
import api from '../api/axios';
import { useShop } from '../context/ShopContext';
import { inr, formatDate, invoiceStatus } from '../utils/format';

// 1,25,000 → "1.3L", 4,500 → "4.5k"
function compact(n) {
  if (n >= 10000000) return `${+(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000) return `${+(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `${+(n / 1000).toFixed(1)}k`;
  return String(n);
}

// Round the top of the chart up to a clean number (1, 2, 5, 10 ...)
function niceMax(v) {
  if (v <= 0) return 100;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

// One small table used for "Recent" and "Overdue"
function InvoiceTable({ invoices, emptyText, slug, showDue }) {
  const navigate = useNavigate();
  if (invoices.length === 0) return <p className="empty">{emptyText}</p>;

  return (
    <table>
      <thead>
        <tr>
          <th>Invoice #</th>
          <th>Customer</th>
          <th>{showDue ? 'Due date' : 'Date'}</th>
          <th>Status</th>
          <th className="right">{showDue ? 'Balance' : 'Amount'}</th>
        </tr>
      </thead>
      <tbody>
        {invoices.map((inv) => {
          const s = invoiceStatus(inv);
          const balance = Number(inv.grandTotal) - Number(inv.amountPaid);
          return (
            <tr key={inv.id} className="clickable-row" onClick={() => navigate(`/w/${slug}/invoices/${inv.id}`)}>
              <td><b>{inv.number || <span className="muted">Draft</span>}</b></td>
              <td>{inv.customerName}</td>
              <td>{formatDate(showDue ? inv.dueDate : inv.invoiceDate)}</td>
              <td><span className={`badge ${s.key}`}>{s.label}</span></td>
              <td className="right">{inr(showDue ? balance : inv.grandTotal)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default function Dashboard() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { workspace, role, can, branches, branchId } = useShop();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [showTable, setShowTable] = useState(false);

  // Reload when the shop or the selected branch changes
  useEffect(() => {
    api.get(`/w/${slug}/dashboard`, { params: { branchId: branchId || undefined } })
      .then((res) => setData(res.data.data))
      .catch((err) => setError(err.response?.data?.message || 'Cannot load dashboard'));
  }, [slug, branchId]);

  const branchName = branches.find((b) => String(b.id) === String(branchId))?.name;

  if (error) return <div className="error">{error}</div>;
  if (!data) return <p className="muted">Loading...</p>;

  const monthly = data.monthly || [];
  const max = niceMax(Math.max(0, ...monthly.map((m) => Math.max(m.total, m.received || 0))));
  const hasSales = monthly.some((m) => m.total > 0);
  const topCustomers = data.topCustomers || [];
  const topItems = data.topItems || [];

  return (
    <div>
      {/* ===== Welcome banner (in the company's own brand color) ===== */}
      <div className="hero">
        <div>
          <h2>Welcome to {workspace.name} 👋</h2>
          <p>
            Your role: {role.name} · {data.monthLabel}
            {branches.length > 0 && <> · {branchName || 'All branches'}</>}
          </p>
        </div>
        {can('invoices', 'create') && (
          <button onClick={() => navigate(`/w/${slug}/invoices/new`)}>
            <Plus size={16} /> New invoice
          </button>
        )}
      </div>

      {/* ===== Numbers ===== */}
      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-top">
            <div className="stat-label">Sales this month</div>
            <span className="stat-chip"><TrendingUp size={18} /></span>
          </div>
          <div className="stat-value">{inr(data.salesMonth)}</div>
          <div className="stat-sub">Issued invoices, without drafts</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <div className="stat-label">Received this month</div>
            <span className="stat-chip"><Wallet size={18} /></span>
          </div>
          <div className="stat-value">{inr(data.receivedMonth)}</div>
          <div className="stat-sub">Payments recorded this month</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <div className="stat-label">Outstanding</div>
            <span className="stat-chip"><Clock size={18} /></span>
          </div>
          <div className="stat-value">{inr(data.outstanding)}</div>
          <div className="stat-sub">{data.openCount} unpaid invoice(s)</div>
        </div>

        <div className={`stat-card ${data.overdueCount > 0 ? 'warn' : ''}`}>
          <div className="stat-top">
            <div className="stat-label">Overdue</div>
            <span className="stat-chip"><AlertTriangle size={18} /></span>
          </div>
          <div className="stat-value">{inr(data.overdue)}</div>
          <div className="stat-sub">
            {data.overdueCount > 0 ? `${data.overdueCount} invoice(s) past due date` : 'Nothing overdue 🎉'}
          </div>
        </div>
      </div>

      <p className="muted small-text" style={{ margin: '12px 0 24px' }}>
        {data.customerCount} customer(s) · {data.draftCount} draft invoice(s) not issued yet
      </p>

      {/* ===== Chart ===== */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-head">
          <div>
            <h3 className="card-title">Sales vs collections, last 12 months</h3>
            <p className="muted small-text">
              Issued invoices{branches.length > 0 && <> · {branchName || 'All branches'}</>}
            </p>
          </div>
          <button className="small secondary" onClick={() => setShowTable(!showTable)}>
            {showTable ? 'Show chart' : 'Show table'}
          </button>
        </div>

        {!hasSales ? (
          <p className="empty">No sales in the last 12 months</p>
        ) : showTable ? (
          <table>
            <thead>
              <tr><th>Month</th><th className="right">Sales</th><th className="right">Collected</th></tr>
            </thead>
            <tbody>
              {monthly.map((m) => (
                <tr key={m.title}><td>{m.title}</td><td className="right">{inr(m.total)}</td><td className="right">{inr(m.received)}</td></tr>
              ))}
            </tbody>
          </table>
        ) : (
          <>
            <div className="chart-area">
              <div className="chart-grid">
                <span><b>{compact(max)}</b></span>
                <span><b>{compact(max / 2)}</b></span>
                <span><b>0</b></span>
              </div>
              <div className="chart-bars">
                {monthly.map((m) => {
                  const pct = (m.total / max) * 100;
                  const pctReceived = ((m.received || 0) / max) * 100;
                  return (
                    <div key={m.title} className="chart-col">
                      <div className="chart-tip" style={{ bottom: `calc(${pct}% + 8px)` }}>
                        {m.title}: <b>{inr(m.total)}</b> sales · {inr(m.received)} collected
                      </div>
                      <div className="chart-bar" style={{ height: `${pct}%` }} />
                      <div className="chart-bar" style={{ height: `${pctReceived}%`, background: '#94a3b8' }} />
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="chart-x">
              {monthly.map((m) => <span key={m.label}>{m.label}</span>)}
            </div>
            <p className="muted small-text" style={{ marginTop: 10 }}>
              <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: 'var(--primary)', marginRight: 6 }} />Sales
              <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: '#94a3b8', margin: '0 6px 0 16px' }} />Collected
            </p>
          </>
        )}
      </div>

      {/* ===== Top 5 customers and items (last 12 months) ===== */}
      <div className="dash-lists" style={{ marginBottom: 24 }}>
        <div className="card">
          <h3 className="card-title">Top 5 customers</h3>
          <p className="muted small-text" style={{ marginBottom: 8 }}>Last 12 months, after credit notes</p>
          {topCustomers.length === 0 ? (
            <p className="empty">No sales yet</p>
          ) : (
            <table>
              <thead>
                <tr><th>#</th><th>Customer</th><th className="right">Invoices</th><th className="right">Sales</th></tr>
              </thead>
              <tbody>
                {topCustomers.map((c, i) => (
                  <tr key={c.customerId}>
                    <td>{i + 1}</td>
                    <td><Link className="link" to={`/w/${slug}/customers/${c.customerId}`}><b>{c.name}</b></Link></td>
                    <td className="right">{c.invoices}</td>
                    <td className="right"><b>{inr(c.total)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <h3 className="card-title">Top 5 items</h3>
          <p className="muted small-text" style={{ marginBottom: 8 }}>Last 12 months, amount before GST</p>
          {topItems.length === 0 ? (
            <p className="empty">No sales yet</p>
          ) : (
            <table>
              <thead>
                <tr><th>#</th><th>Item</th><th className="right">Qty sold</th><th className="right">Sales</th></tr>
              </thead>
              <tbody>
                {topItems.map((it, i) => (
                  <tr key={`${it.name}-${i}`}>
                    <td>{i + 1}</td>
                    <td><b>{it.name}</b></td>
                    <td className="right">{it.quantity} {it.unit || ''}</td>
                    <td className="right"><b>{inr(it.total)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ===== Lists ===== */}
      <div className="dash-lists">
        <div className="card">
          <h3 className="card-title">Recent invoices</h3>
          <InvoiceTable invoices={data.recentInvoices} emptyText="No invoices yet" slug={slug} />
        </div>
        <div className="card">
          <h3 className="card-title">Overdue — follow up</h3>
          <InvoiceTable invoices={data.overdueInvoices} emptyText="No overdue invoices" slug={slug} showDue />
        </div>
      </div>
    </div>
  );
}