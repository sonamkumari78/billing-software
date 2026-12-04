import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import ThemeFields from '../../components/ThemeFields';
import { DEFAULT_THEME } from '../../utils/theme';

export default function CreateWorkspace() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '', adminName: '', adminEmail: '', adminPassword: '',
    theme: { ...DEFAULT_THEME },
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // One function for all inputs: uses the input's "name"
  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  // Change some theme fields (safe to call many times in a row)
  function changeTheme(partial) {
    setForm((f) => ({ ...f, theme: { ...f.theme, ...partial } }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.post('/platform/workspaces', form);
      navigate('/platform/workspaces');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create workspace');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <div className="topbar">
        <h2>Create Workspace</h2>
        <Link to="/platform/workspaces" className="link">← Back</Link>
      </div>

      <form className="card form-card" onSubmit={handleSubmit}>
        {error && <div className="error">{error}</div>}

        <h3>Business</h3>
        <label>Business name *</label>
        <input name="name" value={form.name} onChange={handleChange} required placeholder="Sharma Electronics" />

        <h3>Business admin</h3>
        <label>Admin name *</label>
        <input name="adminName" value={form.adminName} onChange={handleChange} required />

        <label>Admin email *</label>
        <input type="email" name="adminEmail" value={form.adminEmail} onChange={handleChange} required />

        <label>Admin password (min 8 characters)</label>
        <input type="password" name="adminPassword" value={form.adminPassword} onChange={handleChange} minLength={8} />
        <p className="muted small-text">Leave empty if this email already has an account.</p>

        <h3 style={{ marginTop: 16 }}>Look and feel (client's brand)</h3>
        <ThemeFields theme={form.theme} onChange={changeTheme} />

        <button type="submit" disabled={saving} style={{ marginTop: 16 }}>
          {saving ? 'Creating...' : 'Create Workspace'}
        </button>
      </form>
    </div>
  );
}