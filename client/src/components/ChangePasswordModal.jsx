import { useState } from 'react';
import { X } from 'lucide-react';
import api from '../api/axios';

// Popup: change my own password (needs the old one)
export default function ChangePasswordModal({ onClose }) {
  const [form, setForm] = useState({ oldPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  function set(field) {
    return (e) => setForm({ ...form, [field]: e.target.value });
  }

  async function save(e) {
    e.preventDefault();
    setError('');

    if (form.newPassword.length < 8 || !/[A-Za-z]/.test(form.newPassword) || !/[0-9]/.test(form.newPassword)) {
      setError('New password must be at least 8 characters with letters and numbers');
      return;
    }
    if (form.newPassword !== form.confirm) {
      setError('New password and confirm password do not match');
      return;
    }

    setSaving(true);
    try {
      await api.put('/auth/change-password', {
        oldPassword: form.oldPassword,
        newPassword: form.newPassword,
      });
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not change password');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="modal" onSubmit={save} style={{ maxWidth: 440 }}>
        <div className="modal-head">
          <h3>Change password</h3>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        {done ? (
          <>
            <div className="success" style={{ marginBottom: 12 }}>Password changed ✅ Use the new password next time you log in.</div>
            <div className="modal-foot">
              <button type="button" onClick={onClose}>Close</button>
            </div>
          </>
        ) : (
          <>
            {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}

            <div className="form-grid">
              <div className="field full">
                <label>Current password *</label>
                <input type="password" value={form.oldPassword} onChange={set('oldPassword')} required autoFocus />
              </div>
              <div className="field full">
                <label>New password *</label>
                <input type="password" value={form.newPassword} onChange={set('newPassword')} required minLength={8} />
                <span className="hint">At least 8 characters, with letters and numbers</span>
              </div>
              <div className="field full">
                <label>Confirm new password *</label>
                <input type="password" value={form.confirm} onChange={set('confirm')} required />
              </div>
            </div>

            <div className="modal-foot">
              <button type="button" className="secondary" onClick={onClose}>Cancel</button>
              <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Change password'}</button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}