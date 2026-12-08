import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, Pencil, Trash2, X } from 'lucide-react';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';

const EMPTY = { name: '', code: '', phone: '', address: '', city: '', stateCode: '', gstin: '', isActive: true };

export default function Branches() {
  const { slug } = useParams();
  const { can, reloadBranches } = useShop();

  const [branches, setBranches] = useState([]);
  const [states, setStates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null = closed, {} = new, {id...} = edit
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const res = await api.get(`/w/${slug}/branches`);
      setBranches(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot load branches');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    api.get(`/w/${slug}/states`).then((res) => setStates(res.data.data.states));
  }, [slug]);

  const stateName = (code) => states.find((s) => s.code === code)?.name || '-';

  function openNew() {
    setEditing({});
    setForm(EMPTY);
    setFormError('');
  }

  function openEdit(b) {
    setEditing(b);
    setForm({
      name: b.name, code: b.code, phone: b.phone || '', address: b.address || '',
      city: b.city || '', stateCode: b.stateCode || '', gstin: b.gstin || '', isActive: b.isActive,
    });
    setFormError('');
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (editing.id) await api.put(`/w/${slug}/branches/${editing.id}`, form);
      else await api.post(`/w/${slug}/branches`, form);
      setEditing(null);
      setMessage(editing.id ? 'Branch updated' : 'Branch added');
      setError('');
      load();
      reloadBranches(); // update the sidebar switcher and the invoice branch dropdown
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  async function remove(b) {
    if (!window.confirm(`Delete branch "${b.name}"?`)) return;
    try {
      await api.delete(`/w/${slug}/branches/${b.id}`);
      setError('');
      setMessage('Branch deleted');
      load();
      reloadBranches();
    } catch (err) {
      setMessage('');
      setError(err.response?.data?.message || 'Could not delete');
    }
  }

  return (
    <div>
      <div className="topbar">
        <div>
          <h2>Branches</h2>
          <p className="muted small-text">Every shop location of your company</p>
        </div>
        {can('settings', 'edit') && <button onClick={openNew}><Plus size={16} /> Add branch</button>}
      </div>

      {message && <div className="success" style={{ marginBottom: 12 }}>{message}</div>}
      {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}

      <table>
        <thead>
          <tr>
            <th>Code</th><th>Branch</th><th>City</th><th>State</th><th>GSTIN</th>
            <th>Users</th><th>Invoices</th><th>Status</th><th>Action</th>
          </tr>
        </thead>
        <tbody>
          {loading && <tr><td colSpan="9" className="muted">Loading...</td></tr>}
          {!loading && branches.length === 0 && (
            <tr><td colSpan="9" className="empty">No branches yet. Click "Add branch".</td></tr>
          )}
          {branches.map((b) => (
            <tr key={b.id}>
              <td><b>{b.code}</b></td>
              <td>{b.name}</td>
              <td>{b.city || '-'}</td>
              <td>{stateName(b.stateCode)}</td>
              <td>{b.gstin || '-'}</td>
              <td>{b.userCount}</td>
              <td>{b.invoiceCount}</td>
              <td><span className={`badge ${b.isActive ? 'active' : 'inactive'}`}>{b.isActive ? 'active' : 'inactive'}</span></td>
              <td>
                {can('settings', 'edit') && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="small secondary" onClick={() => openEdit(b)}><Pencil size={14} /> Edit</button>
                    <button className="small danger" onClick={() => remove(b)}><Trash2 size={14} /></button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {editing && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={save}>
            <div className="modal-head">
              <h3>{editing.id ? 'Edit branch' : 'Add branch'}</h3>
              <button type="button" className="icon-btn" onClick={() => setEditing(null)}><X size={18} /></button>
            </div>

            {formError && <div className="error" style={{ marginBottom: 8 }}>{formError}</div>}

            <div className="form-grid">
              <div className="field">
                <label>Branch name *</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Andheri Branch" required autoFocus />
              </div>
              <div className="field">
                <label>Branch code *</label>
                <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="AND" maxLength={20} required />
              </div>
              <div className="field">
                <label>Phone</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="field">
                <label>City</label>
                <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </div>
              <div className="field">
                <label>State</label>
                <select value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })}>
                  <option value="">Select state</option>
                  {states.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Branch GSTIN (optional)</label>
                <input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} maxLength={15} />
              </div>
              <div className="field full">
                <label>Address</label>
                <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              {editing.id && (
                <label className="check-row">
                  <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                  Branch is active
                </label>
              )}
            </div>

            <div className="modal-foot">
              <button type="button" className="secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save branch'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}