import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';
import { inr, formatDate, invoiceStatus } from '../../utils/format';
import Pagination, { usePaged } from '../../components/Pagination';

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'issued', label: 'Unpaid' },
  { value: 'partially_paid', label: 'Partially paid' },
  { value: 'paid', label: 'Paid' },
  { value: 'cancelled', label: 'Cancelled' },
];

export default function Invoices() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { can, branches, branchId } = useShop();

  const [invoices, setInvoices] = useState([]);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const showBranch = branches.length > 0;
  const branchName = branches.find((b) => String(b.id) === String(branchId))?.name;

  // Reload when filter, search or branch changes (search waits 300 ms)
  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.get(`/w/${slug}/invoices`, {
          params: { status, q: search, branchId: branchId || undefined },
        });
        setInvoices(res.data.data);
        setError('');
      } catch (err) {
        setError(err.response?.data?.message || 'Cannot load invoices');
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [slug, status, search, branchId]);

  // Date range (From / To are both included)
  const inRange = invoices.filter((inv) => {
    const d = String(inv.invoiceDate || '').slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });

  // 10 invoices per page; any filter change goes back to page 1
  const paged = usePaged(inRange, `${status}|${search}|${branchId}|${from}|${to}`);

  return (
    <div>
      <div className="topbar">
        <div style={{ display: 'block' }}>
          <h2>Invoices</h2>
          <p className="muted small-text">
            {inRange.length} invoice(s){showBranch && ` · ${branchName ? `Branch: ${branchName}` : 'All branches'}`}
          </p>
        </div>
        <div>
          <div className="search-box">
            <Search size={16} />
            <input placeholder="Search number or customer" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {can('invoices', 'create') && (
            <button onClick={() => navigate(`/w/${slug}/invoices/new`)}><Plus size={16} /> New invoice</button>
          )}
        </div>
      </div>

      <div className="tabs" style={{ marginTop: 0 }}>
        {FILTERS.map((f) => (
          <button key={f.value} className={status === f.value ? 'tab active' : 'tab'} onClick={() => setStatus(f.value)}>
            {f.label}
          </button>
        ))}
      </div>

      {/* Date filter */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
        <span className="muted small-text">Invoice date</span>
        <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} style={{ width: 'auto' }} />
        <span className="muted small-text">to</span>
        <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} style={{ width: 'auto' }} />
        {(from || to) && (
          <button className="small secondary" onClick={() => { setFrom(''); setTo(''); }}>Clear dates</button>
        )}
      </div>

      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}

      <table>
        <thead>
          <tr>
            <th>Invoice #</th>
            {showBranch && <th>Branch</th>}
            <th>Customer</th>
            <th>Date</th>
            <th>Due date</th>
            <th className="right">Amount</th>
            <th className="right">Balance</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {paged.rows.map((inv) => {
            const s = invoiceStatus(inv);
            // Balance = invoice total - credit notes - payments (never below 0)
            const balance = inv.status === 'cancelled'
              ? 0
              : Math.max(0, Number(inv.grandTotal) - Number(inv.creditTotal || 0) - Number(inv.amountPaid));
            return (
              <tr key={inv.id} className="clickable-row" onClick={() => navigate(`/w/${slug}/invoices/${inv.id}`)}>
                <td><b>{inv.number || <span className="muted">Draft</span>}</b></td>
                {showBranch && <td>{inv.branchCode ? <span className="badge goods">{inv.branchCode}</span> : '-'}</td>}
                <td>{inv.customerName}</td>
                <td>{formatDate(inv.invoiceDate)}</td>
                <td>{formatDate(inv.dueDate)}</td>
                <td className="right">{inr(inv.grandTotal)}</td>
                <td className="right">{inr(balance)}</td>
                <td><span className={`badge ${s.key}`}>{s.label}</span></td>
              </tr>
            );
          })}
          {!loading && inRange.length === 0 && (
            <tr><td colSpan={showBranch ? 8 : 7} className="empty">No invoices here yet.</td></tr>
          )}
        </tbody>
      </table>

      <Pagination {...paged} />
    </div>
  );
}