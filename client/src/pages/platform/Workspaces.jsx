import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Pencil, Trash2, Link2, Power, Search, Plus, UserCog } from 'lucide-react';
import api from '../../api/axios';
import ThemeFields from '../../components/ThemeFields';
import AdminsModal from './AdminsModal';

function Avatar({ name, color, logo }) {
  return (
    <div className="co-avatar" style={{ background: color || '#4f46e5' }}>
      {logo ? (
        <img src={logo} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </div>
  );
}

export default function Workspaces() {
  const [list, setList] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Search + filter
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // all | active | suspended

  // Edit popup
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', theme: {} });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Admins popup (the company whose admins are shown)
  const [adminsOf, setAdminsOf] = useState(null);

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
    setNotice('');
    load();
  }

  // Copy the company's own login link, e.g. http://localhost:5173/login/zomato
  function copyLink(w) {
    const link = `${window.location.origin}/login/${w.slug}`;
    navigator.clipboard.writeText(link);
    setError('');
    setNotice(`Login link of ${w.name} copied: ${link}`);
  }

  function openEdit(w) {
    setEditing(w);
    setForm({ name: w.name, theme: w.theme });
    setFormError('');
  }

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
    if (typed === null) return;
    try {
      await api.delete(`/platform/workspaces/${w.id}`, { data: { confirmSlug: typed.trim() } });
      setError('');
      setNotice('');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete');
    }
  }

  const counts = {
    all: list.length,
    active: list.filter((w) => w.status === 'active').length,
    suspended: list.filter((w) => w.status === 'suspended').length,
  };

  const q = search.trim().toLowerCase();
  const shown = list.filter((w) =>
    (filter === 'all' || w.status === filter) &&
    (!q || w.name.toLowerCase().includes(q) || w.slug.toLowerCase().includes(q))
  );

  return (
    <div>
      <div className="topbar">
        <div style={{ display: 'block' }}>
          <h2>Workspaces</h2>
          <p className="muted small-text">Every company on the platform. Share its login link with the client.</p>
        </div>
        <div>
          <Link to="/platform/workspaces/new"><button><Plus size={16} /> Create workspace</button></Link>
        </div>
      </div>

      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}
      {notice && <div className="success" style={{ marginBottom: 16 }}>{notice}</div>}

      <div className="toolbar">
        <div className="tabs">
          {['all', 'active', 'suspended'].map((f) => (
            <button key={f} className={filter === f ? 'tab active' : 'tab'} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : f === 'active' ? 'Active' : 'Suspended'} ({counts[f]})
            </button>
          ))}
        </div>
        <div className="search-box">
          <Search size={16} />
          <input placeholder="Search name or URL" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Company</th><th>Users</th><th>Status</th><th>Created</th><th className="right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {shown.length === 0 && (
            <tr><td colSpan="5" className="muted">No companies found</td></tr>
          )}
          {shown.map((w) => (
            <tr key={w.id}>
              <td>
                <div className="co-cell">
                  <Avatar name={w.name} color={w.theme?.brandColor} logo={w.theme?.logoUrl} />
                  <div>
                    <div className="co-name">{w.name}</div>
                    <div className="co-sub">/login/{w.slug}</div>
                  </div>
                </div>
              </td>
              <td>{w.memberCount}</td>
              <td><span className={`badge dot-badge ${w.status}`}>{w.status}</span></td>
              <td>{new Date(w.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
              <td>
                <div className="row-actions" style={{ justifyContent: 'flex-end' }}>
                  <button className="small secondary" title="Copy login link" onClick={() => copyLink(w)}><Link2 size={15} /></button>
                  <button className="small secondary" title="Admins" onClick={() => setAdminsOf(w)}><UserCog size={15} /></button>
                  <button className="small secondary" title="Edit" onClick={() => openEdit(w)}><Pencil size={15} /></button>
                  <button className="small secondary" title={w.status === 'active' ? 'Suspend' : 'Activate'} onClick={() => toggleStatus(w)}>
                    <Power size={15} />
                  </button>
                  <button className="small danger" title="Delete" onClick={() => remove(w)}><Trash2 size={15} /></button>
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

      {/* ---------- Admins popup ---------- */}
      {adminsOf && (
        <AdminsModal workspace={adminsOf} onClose={() => setAdminsOf(null)} onChanged={load} />
      )}
    </div>
  );
}