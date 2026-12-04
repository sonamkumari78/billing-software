import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function WorkspacePicker() {
  const { user, workspaces, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="page">
      <div className="topbar">
        <h2>Welcome, {user?.name}</h2>
        <button className="secondary" onClick={() => { logout(); navigate('/login'); }}>Logout</button>
      </div>

      <p className="muted">Choose your business:</p>

      {workspaces.length === 0 && <p>You are not added to any business yet.</p>}

      <div className="grid">
        {workspaces.map((w) => (
          <Link key={w.slug} to={`/w/${w.slug}/dashboard`} className="card ws-card">
            <h3>{w.name}</h3>
            <p className="muted">Role: {w.role}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}