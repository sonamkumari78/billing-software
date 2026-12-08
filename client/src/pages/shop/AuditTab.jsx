import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import api from '../../api/axios';
import Pagination, { usePaged } from '../../components/Pagination';

// Words for the action codes the server saves
const ACTION_LABEL = {
  'invoice.created': 'Draft invoice saved',
  'invoice.issued': 'Invoice issued',
  'invoice.cancelled': 'Invoice cancelled',
  'invoice.deleted': 'Draft deleted',
  'payment.created': 'Payment recorded',
  'payment.deleted': 'Payment deleted',
  'credit_note.created': 'Credit note issued',
};

const ENTITIES = [
  { value: '', label: 'Everything' },
  { value: 'invoice', label: 'Invoices' },
  { value: 'payment', label: 'Payments' },
  { value: 'credit_note', label: 'Credit notes' },
];

// Settings tab: who did what, and when (newest first)
export default function AuditTab({ slug, onError }) {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [entity, setEntity] = useState('');

  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`/w/${slug}/audit-logs`, { params: { q, entity } });
        setRows(res.data.data);
      } catch (err) {
        onError(err);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [slug, q, entity]);

  const list = rows || [];
  const paged = usePaged(list, `${q}|${entity}`);

  return (
    <div className="card">
      <p className="muted small-text" style={{ marginBottom: 12 }}>
        A record of important actions: invoices, payments and credit notes. It cannot be edited.
      </p>

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
        <div className="search-box">
          <Search size={16} />
          <input placeholder="Search number, person or reason" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select value={entity} onChange={(e) => setEntity(e.target.value)} style={{ width: 'auto' }}>
          {ENTITIES.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
        </select>
      </div>

      {!rows ? (
        <p className="muted">Loading...</p>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Action</th>
                <th>Number</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                  <td>{r.userName || '-'}</td>
                  <td><b>{ACTION_LABEL[r.action] || r.action}</b></td>
                  <td>{r.reference || '-'}</td>
                  <td className="muted small-text">{r.details || '-'}</td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr><td colSpan={5} className="empty">Nothing recorded yet. Issue an invoice or record a payment and it will show here.</td></tr>
              )}
            </tbody>
          </table>
          <Pagination {...paged} />
        </>
      )}
    </div>
  );
}
