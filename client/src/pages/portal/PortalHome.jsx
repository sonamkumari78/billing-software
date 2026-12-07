import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { inr } from '../../utils/format';

export default function PortalHome() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [companies, setCompanies] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/portal/companies')
      .then((res) => {
        setCompanies(res.data.data);
        // Only one company? Go straight in
        if (res.data.data.length === 1) navigate(`/portal/${res.data.data[0].slug}`, { replace: true });
      })
      .catch((err) => setError(err.response?.data?.message || 'Cannot load your companies'));
  }, []);

  function signOut() {
    logout();
    navigate('/login');
  }

  return (
    <div>
      <div className="portal-bar no-print">
        <div className="portal-bar-in">
          <h3>My accounts</h3>
          <div className="who">
            <span>{user?.name}</span>
            <button type="button" onClick={signOut}><LogOut size={16} /> Logout</button>
          </div>
        </div>
      </div>

      <div className="portal-wrap">
        <h2>Companies you buy from</h2>
        <p className="muted">Choose a company to see your invoices and payments.</p>

        {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}
        {companies && companies.length === 0 && (
          <div className="card">No company has given you access yet.</div>
        )}

        <div className="grid" style={{ marginTop: 16 }}>
          {(companies || []).map((c) => (
            <Link key={c.slug} to={`/portal/${c.slug}`} className="company-card"
              style={{ '--brand': c.theme.brandColor }}>
              <h3 style={{ margin: 0 }}>{c.name}</h3>
              <p className="muted small-text">{c.invoices} invoice(s)</p>
              <div className="stat-label">Amount due</div>
              <div className="stat-value">{inr(c.outstanding)}</div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}