import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { applyTheme, resetTheme } from '../../utils/theme';
import { inr, formatDate, invoiceStatus, modeLabel } from '../../utils/format';

export default function PortalCompany() {
  const { slug } = useParams();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [company, setCompany] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [tab, setTab] = useState('invoices');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.get(`/portal/${slug}/invoices`),
      api.get(`/portal/${slug}/payments`),
    ])
      .then(([inv, pay]) => {
        setCompany(inv.data.workspace);
        setInvoices(inv.data.data);
        setPayments(pay.data.data);
        applyTheme(inv.data.workspace.theme); // paint the page in the company's colors
      })
      .catch((err) => setError(err.response?.data?.message || 'Cannot load'));
    return () => resetTheme();
  }, [slug]);

  function signOut() {
    logout();
    navigate(`/login/${slug}`);
  }

  const due = invoices
    .filter((i) => i.status !== 'paid')
    .reduce((sum, i) => sum + (Number(i.grandTotal) - Number(i.amountPaid)), 0);
  const paidTotal = invoices.reduce((sum, i) => sum + Number(i.amountPaid), 0);

  return (
    <div>
      <div className="portal-bar no-print">
        <div className="portal-bar-in">
          <h3>{company?.name || 'Loading...'}</h3>
          <div className="who">
            <Link to="/portal" className="link" style={{ color: '#fff' }}>All companies</Link>
            <span>{user?.name}</span>
            <button type="button" onClick={signOut}><LogOut size={16} /> Logout</button>
          </div>
        </div>
      </div>

      <div className="portal-wrap">
        {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}

        <div className="stat-grid">
          <div className="stat-card warn">
            <div className="stat-label">Amount due</div>
            <div className="stat-value">{inr(due)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Total paid</div>
            <div className="stat-value">{inr(paidTotal)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Invoices</div>
            <div className="stat-value">{invoices.length}</div>
          </div>
        </div>

        <div className="tabs">
          <button type="button" className={`tab ${tab === 'invoices' ? 'active' : ''}`} onClick={() => setTab('invoices')}>Invoices</button>
          <button type="button" className={`tab ${tab === 'payments' ? 'active' : ''}`} onClick={() => setTab('payments')}>Payments</button>
        </div>

        {tab === 'invoices' && (
          <table>
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Date</th>
                <th>Due date</th>
                <th>Status</th>
                <th className="right">Total</th>
                <th className="right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((i) => {
                const st = invoiceStatus(i);
                return (
                  <tr key={i.id}>
                    <td><Link className="link" to={`/portal/${slug}/invoices/${i.id}`}><b>{i.number}</b></Link></td>
                    <td>{formatDate(i.invoiceDate)}</td>
                    <td>{formatDate(i.dueDate)}</td>
                    <td><span className={`badge ${st.key}`}>{st.label}</span></td>
                    <td className="right">{inr(i.grandTotal)}</td>
                    <td className="right">{inr(Number(i.grandTotal) - Number(i.amountPaid))}</td>
                  </tr>
                );
              })}
              {invoices.length === 0 && (
                <tr><td colSpan={6} className="empty">No invoices yet.</td></tr>
              )}
            </tbody>
          </table>
        )}

        {tab === 'payments' && (
          <table>
            <thead>
              <tr>
                <th>Receipt #</th>
                <th>Date</th>
                <th>Invoice</th>
                <th>Mode</th>
                <th className="right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.number}</b></td>
                  <td>{formatDate(p.paymentDate)}</td>
                  <td>{p.invoiceNumber || '-'}</td>
                  <td>{modeLabel(p.mode)}</td>
                  <td className="right">{inr(p.amount)}</td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr><td colSpan={5} className="empty">No payments yet.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}