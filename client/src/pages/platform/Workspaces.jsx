import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { X, Pencil, Trash2, Copy } from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import ThemeFields from '../../components/ThemeFields';

export default function Workspaces() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [list, setList] = useState([]);
  const [error, setError] = useState('');

  // Edit popup
  const [editing, setEditing] = useState(null); // the workspace being edited, or null
  const [form, setForm] = useState({ name: '', theme: {} });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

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

  // Copy the company's own login link, e.g. http://localhost:5173/login/zomato
  function copyLink(slug) {
    const link = `${window.location.origin}/login/${slug}`;
    navigator.clipboard.writeText(link);
    alert(`Login link copied:\n${link}`);
  }

  function openEdit(w) {
    setEditing(w);
    setForm({ name: w.name, theme: w.theme });
    setFormError('');
  }

  // Change some theme fields (safe to call many times in a row)
  function changeTheme(partial) {
    setForm((f) => ({ ...f, theme: { ...f.theme, ...partial } }));
  }

  async function saveEdit(e) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      await api.put(`/platform/workspaces/${editing.id}`, form);
      setEditing(null);
      load();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  async function remove(w) {
    const typed = window.prompt(
      `This will PERMANENTLY delete "${w.name}" with all its customers, invoices and payments.\n\nType  ${w.slug}  to confirm:`
    );
    if (typed === null) return; // cancelled
    try {
      await api.delete(`/platform/workspaces/${w.id}`, { data: { confirmSlug: typed.trim() } });
      setError('');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete');
    }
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

      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}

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
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="small secondary" onClick={() => copyLink(w.slug)}><Copy size={14} /> Login link</button>
                  <button className="small secondary" onClick={() => openEdit(w)}><Pencil size={14} /> Edit</button>
                  <button className="small secondary" onClick={() => toggleStatus(w)}>
                    {w.status === 'active' ? 'Suspend' : 'Activate'}
                  </button>
                  <button className="small danger" onClick={() => remove(w)}><Trash2 size={14} /> Delete</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* ---------- Edit popup ---------- */}
      {editing && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={saveEdit}>
            <div className="modal-head">
              <h3>Edit workspace</h3>
              <button type="button" className="icon-btn" onClick={() => setEditing(null)}><X size={18} /></button>
            </div>

            {formError && <div className="error" style={{ marginBottom: 8 }}>{formError}</div>}

            <label>Business name *</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus />
            <p className="hint">URL name <b>{editing.slug}</b> never changes.</p>

            <h3 style={{ marginTop: 14 }}>Look and feel</h3>
            <ThemeFields theme={form.theme} onChange={changeTheme} />

            <div className="modal-foot" style={{ marginTop: 16 }}>
              <button type="button" className="secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save changes'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}