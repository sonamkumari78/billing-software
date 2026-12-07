import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';
import { inr, formatDate } from '../../utils/format';

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'sent', label: 'Sent' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'converted', label: 'Converted' },
];

export default function Quotations() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { can, branchId } = useShop();

  const [quotations, setQuotations] = useState([]);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.get(`/w/${slug}/quotations`, {
          params: { status, q: search, branchId: branchId || undefined },
        });
        setQuotations(res.data.data);
        setError('');
      } catch (err) {
        setError(err.response?.data?.message || 'Cannot load quotations');
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [slug, status, search, branchId]);

  return (
    <div>
      <div className="topbar">
        <div style={{ display: 'block' }}>
          <h2>Quotations</h2>
          <p className="muted small-text">{quotations.length} quotation(s)</p>
        </div>
        <div>
          <div className="search-box">
            <Search size={16} />
            <input placeholder="Search number or customer" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {can('invoices', 'create') && (
            <button onClick={() => navigate(`/w/${slug}/quotations/new`)}><Plus size={16} /> New quotation</button>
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

      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}

      <table>
        <thead>
          <tr>
            <th>Quotation #</th>
            <th>Customer</th>
            <th>Date</th>
            <th>Valid until</th>
            <th className="right">Amount</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {quotations.map((q) => (
            <tr key={q.id} className="clickable-row" onClick={() => navigate(`/w/${slug}/quotations/${q.id}`)}>
              <td><b>{q.number}</b></td>
              <td>{q.customerName}</td>
              <td>{formatDate(q.quotationDate)}</td>
              <td>{formatDate(q.validUntil)}</td>
              <td className="right">{inr(q.grandTotal)}</td>
              <td><span className={`badge ${q.status}`}>{q.status}</span></td>
            </tr>
          ))}
          {!loading && quotations.length === 0 && (
            <tr><td colSpan={6} className="empty">No quotations here yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}