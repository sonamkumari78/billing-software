import { useEffect, useState } from 'react';
import { X, Trash2, UserPlus } from 'lucide-react';
import api from '../../api/axios';

// Popup (Super Admin): the admins of one company. Add and remove.
export default function AdminsModal({ workspace, onClose, onChanged }) {
  const [admins, setAdmins] = useState(null);
  const [form, setForm] = useState({ email: '', name: '', password: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const res = await api.get(`/platform/workspaces/${workspace.id}/admins`);
      setAdmins(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot load admins');
    }
  }

  useEffect(() => { load(); }, [workspace.id]);

  function set(field) {
    return (e) => setForm({ ...form, [field]: e.target.value });
  }

  async function add(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const res = await api.post(`/platform/workspaces/${workspace.id}/admins`, form);
      setNotice(res.data.message);
      setForm({ email: '', name: '', password: '' });
      await load();
      onChanged();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not add admin');
    } finally {
      setSaving(false);
    }
  }

  async function remove(a) {
    if (!window.confirm(`Remove ${a.name} (${a.email}) from ${workspace.name}?`)) return;
    setError('');
    setNotice('');
    try {
      const res = await api.delete(`/platform/workspaces/${workspace.id}/admins/${a.memberId}`);
      setNotice(res.data.message);
      await load();
      onChanged();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not remove admin');
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ maxWidth: 560 }}>
        <div className="modal-head">
          <h3>Admins of {workspace.name}</h3>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}
        {notice && <div className="success" style={{ marginBottom: 8 }}>{notice}</div>}

        {/* Current admins */}
        {!admins ? (
          <p className="muted">Loading...</p>
        ) : (
          <table style={{ marginBottom: 16 }}>
            <thead>
              <tr><th>Name</th><th>Email</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.memberId}>
                  <td><b>{a.name}</b></td>
                  <td>{a.email}</td>
                  <td><span className={`badge ${a.isActive ? 'active' : 'inactive'}`}>{a.isActive ? 'Active' : 'Off'}</span></td>
                  <td>
                    <button className="small danger" title="Remove admin" onClick={() => remove(a)}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
              {admins.length === 0 && (
                <tr><td colSpan={4} className="empty">No admins yet. Add one below.</td></tr>
              )}
            </tbody>
          </table>
        )}

        {/* Add an admin */}
        <form onSubmit={add}>
          <h3 style={{ marginTop: 0 }}>Add an admin</h3>
          <div className="form-grid">
            <div className="field full">
              <label>Email *</label>
              <input type="email" value={form.email} onChange={set('email')} required />
              <span className="hint">If this person already has a login, only the email is needed.</span>
            </div>
            <div className="field">
              <label>Name (new person)</label>
              <input value={form.name} onChange={set('name')} />
            </div>
            <div className="field">
              <label>Password (new person)</label>
              <input type="password" value={form.password} onChange={set('password')} placeholder="8+ characters, letters and numbers" />
            </div>
          </div>
          <div className="modal-foot">
            <button type="button" className="secondary" onClick={onClose}>Close</button>
            <button type="submit" disabled={saving}><UserPlus size={16} /> {saving ? 'Adding...' : 'Add admin'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}