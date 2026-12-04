import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';

export default function Workspaces() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [list, setList] = useState([]);
  const [error, setError] = useState('');

  async function load() {
    try {
      const res = await api.get('/platform/workspaces');
      setList(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load workspaces');
    }
  }

  useEffect(() => { load(); }, []);

  async function toggleStatus(w) {
    const status = w.status === 'active' ? 'suspended' : 'active';
    if (!window.confirm(`Change "${w.name}" to ${status}?`)) return;
    await api.patch(`/platform/workspaces/${w.id}/status`, { status });
    load();
  }

  return (
    <div className="page">
      <div className="topbar">
        <h2>Workspaces</h2>
        <div>
          <Link to="/platform/workspaces/new"><button>+ Create Workspace</button></Link>
          <button className="secondary" onClick={() => { logout(); navigate('/login'); }}>Logout</button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      <table>
        <thead>
          <tr>
            <th>#</th><th>Business name</th><th>URL name</th><th>Users</th><th>Status</th><th>Created</th><th>Action</th>
          </tr>
        </thead>
        <tbody>
          {list.length === 0 && (
            <tr><td colSpan="7" className="muted">No workspaces yet</td></tr>
          )}
          {list.map((w, i) => (
            <tr key={w.id}>
              <td>{i + 1}</td>
              <td>{w.name}</td>
              <td>{w.slug}</td>
              <td>{w.memberCount}</td>
              <td><span className={`badge ${w.status}`}>{w.status}</span></td>
              <td>{new Date(w.createdAt).toLocaleDateString()}</td>
              <td>
                <button className="small secondary" onClick={() => toggleStatus(w)}>
                  {w.status === 'active' ? 'Suspend' : 'Activate'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}