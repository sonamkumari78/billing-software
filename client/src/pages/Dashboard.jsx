import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { TrendingUp, Wallet, Clock, AlertTriangle, Plus } from 'lucide-react';
import api from '../api/axios';
import { useShop } from '../context/ShopContext';
import { inr, formatDate, invoiceStatus } from '../utils/format';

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

  // Reload when the shop or the selected branch changes
  useEffect(() => {
    api.get(`/w/${slug}/dashboard`, { params: { branchId: branchId || undefined } })
      .then((res) => setData(res.data.data))
      .catch((err) => setError(err.response?.data?.message || 'Cannot load dashboard'));
  }, [slug, branchId]);

  const branchName = branches.find((b) => String(b.id) === String(branchId))?.name;

  return (
    <div>
      <div className="topbar">
        <div style={{ display: 'block' }}>
          <h2>Dashboard</h2>
          <p className="muted small-text">
            Welcome to <b>{workspace.name}</b> · Your role: <b>{role.name}</b>
            {data && <> · {data.monthLabel}</>}
            {branches.length > 0 && <> · <b>{branchName || 'All branches'}</b></>}
          </p>
        </div>
        {can('invoices', 'create') && (
          <div>
            <button onClick={() => navigate(`/w/${slug}/invoices/new`)}>
              <Plus size={16} /> New invoice
            </button>
          </div>
        )}
      </div>

      {error && <div className="error">{error}</div>}
      {!data && !error && <p className="muted">Loading...</p>}

      {data && (
        <>
          <div className="stat-grid">
            <div className="stat-card">
              <div className="stat-label"><TrendingUp size={16} /> Sales this month</div>
              <div className="stat-value">{inr(data.salesMonth)}</div>
              <div className="stat-sub">Issued invoices, without drafts</div>
            </div>

            <div className="stat-card">
              <div className="stat-label"><Wallet size={16} /> Received this month</div>
              <div className="stat-value">{inr(data.receivedMonth)}</div>
              <div className="stat-sub">Payments recorded this month</div>
            </div>

            <div className="stat-card">
              <div className="stat-label"><Clock size={16} /> Outstanding</div>
              <div className="stat-value">{inr(data.outstanding)}</div>
              <div className="stat-sub">{data.openCount} unpaid invoice(s)</div>
            </div>

            <div className={`stat-card ${data.overdueCount > 0 ? 'warn' : ''}`}>
              <div className="stat-label"><AlertTriangle size={16} /> Overdue</div>
              <div className="stat-value">{inr(data.overdue)}</div>
              <div className="stat-sub">
                {data.overdueCount > 0 ? `${data.overdueCount} invoice(s) past due date` : 'Nothing overdue 🎉'}
              </div>
            </div>
          </div>

          <p className="muted small-text" style={{ margin: '12px 0 24px' }}>
            {data.customerCount} customer(s) · {data.draftCount} draft invoice(s) not issued yet
          </p>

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
        </>
      )}
    </div>
  );
}