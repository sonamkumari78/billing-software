import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';
import { inr, formatDate } from '../../utils/format';

export default function CreditNotes() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { branchId } = useShop();

  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api.get(`/w/${slug}/credit-notes`, { params: { branchId: branchId || undefined } })
      .then((res) => { setNotes(res.data.data); setError(''); })
      .catch((err) => setError(err.response?.data?.message || 'Cannot load credit notes'))
      .finally(() => setLoading(false));
  }, [slug, branchId]);

  return (
    <div>
      <div className="topbar">
        <div style={{ display: 'block' }}>
          <h2>Credit notes</h2>
          <p className="muted small-text">
            {notes.length} credit note(s) · To make one, open an issued invoice and click "Credit note".
          </p>
        </div>
      </div>

      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}

      <table>
        <thead>
          <tr>
            <th>Credit note #</th>
            <th>Invoice</th>
            <th>Customer</th>
            <th>Date</th>
            <th className="right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {notes.map((n) => (
            <tr key={n.id} className="clickable-row" onClick={() => navigate(`/w/${slug}/credit-notes/${n.id}`)}>
              <td><b>{n.number}</b></td>
              <td>
                <Link className="link" to={`/w/${slug}/invoices/${n.invoiceId}`} onClick={(e) => e.stopPropagation()}>
                  {n.invoiceNumber}
                </Link>
              </td>
              <td>{n.customerName}</td>
              <td>{formatDate(n.noteDate)}</td>
              <td className="right">{inr(n.grandTotal)}</td>
            </tr>
          ))}
          {!loading && notes.length === 0 && (
            <tr><td colSpan={5} className="empty">No credit notes yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}