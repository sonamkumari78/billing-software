import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import api from '../../api/axios';
import { inr, formatDate, modeLabel } from '../../utils/format';
import Pagination, { usePaged } from '../../components/Pagination';

export default function Payments() {
  const { slug } = useParams();
  const [payments, setPayments] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // 10 payments per page
  const paged = usePaged(payments, search);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.get(`/w/${slug}/payments`, { params: { q: search } });
        setPayments(res.data.data);
        setError('');
      } catch (err) {
        setError(err.response?.data?.message || 'Cannot load payments');
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [slug, search]);

  const total = payments.reduce((sum, p) => sum + Number(p.amount), 0);

  return (
    <div>
      <div className="topbar">
        <div style={{ display: 'block' }}>
          <h2>Payments</h2>
          <p className="muted small-text">{payments.length} payment(s) · Total received <b>{inr(total)}</b></p>
        </div>
        <div>
          <div className="search-box">
            <Search size={16} />
            <input placeholder="Search receipt, invoice, customer" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
      </div>

      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Receipt #</th>
            <th>Invoice #</th>
            <th>Customer</th>
            <th>Mode</th>
            <th>Reference</th>
            <th className="right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {paged.rows.map((p) => (
            <tr key={p.id}>
              <td>{formatDate(p.paymentDate)}</td>
              <td><b>{p.number}</b></td>
              <td>
                {p.Invoice ? (
                  <Link to={`/w/${slug}/invoices/${p.Invoice.id}`} className="link">{p.Invoice.number}</Link>
                ) : '-'}
              </td>
              <td>{p.Invoice?.customerName || '-'}</td>
              <td>{modeLabel(p.mode)}</td>
              <td>{p.reference || '-'}</td>
              <td className="right"><b>{inr(p.amount)}</b></td>
            </tr>
          ))}
          {!loading && payments.length === 0 && (
            <tr>
              <td colSpan={7} className="empty">No payments yet. Open an invoice and click "Record payment".</td>
            </tr>
          )}
        </tbody>
      </table>

      <Pagination {...paged} />
    </div>
  );
}