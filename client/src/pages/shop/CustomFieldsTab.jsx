import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import api from '../../api/axios';

const TYPE_LABEL = { text: 'Text', number: 'Number', date: 'Date', dropdown: 'Dropdown', checkbox: 'Checkbox' };
const ENTITY_LABEL = { customer: 'Customers', item: 'Items' };
const EMPTY = { entity: 'customer', label: '', type: 'text', options: '', required: false };

// Settings tab: extra fields the company adds to customers and items
export default function CustomFieldsTab({ slug, canEdit, onSaved, onError }) {
  const [fields, setFields] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const res = await api.get(`/w/${slug}/settings/custom-fields`);
      setFields(res.data.data);
    } catch (err) {
      onError(err);
    }
  }

  useEffect(() => { load(); }, [slug]);

  async function add(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post(`/w/${slug}/settings/custom-fields`, form);
      setForm({ ...EMPTY, entity: form.entity });
      onSaved(res.data.message);
      load();
    } catch (err) {
      onError(err);
    } finally {
      setSaving(false);
    }
  }

  async function toggle(f) {
    try {
      await api.put(`/w/${slug}/settings/custom-fields/${f.id}`, { isActive: !f.isActive });
      load();
    } catch (err) {
      onError(err);
    }
  }

  async function remove(f) {
    if (!window.confirm(`Delete the field "${f.label}"? The answers already saved for it are deleted too.`)) return;
    try {
      const res = await api.delete(`/w/${slug}/settings/custom-fields/${f.id}`);
      onSaved(res.data.message);
      load();
    } catch (err) {
      onError(err);
    }
  }

  if (!fields) return <p className="muted">Loading...</p>;

  return (
    <div>
      <div className="card" style={{ marginBottom: 20 }}>
        <h3 style={{ marginTop: 0 }}>Your custom fields</h3>
        <p className="muted small-text">Extra fields that appear in the Customer and Item forms, for example "Warranty (months)" on items.</p>
        <table>
          <thead>
            <tr><th>Used in</th><th>Field</th><th>Type</th><th>Required</th><th>Status</th>{canEdit && <th></th>}</tr>
          </thead>
          <tbody>
            {fields.map((f) => (
              <tr key={f.id}>
                <td>{ENTITY_LABEL[f.entity]}</td>
                <td>
                  <b>{f.label}</b>
                  {f.type === 'dropdown' && <div className="muted small-text">{f.options}</div>}
                </td>
                <td>{TYPE_LABEL[f.type]}</td>
                <td>{f.required ? 'Yes' : 'No'}</td>
                <td>
                  <span className={`badge ${f.isActive ? 'active' : 'inactive'}`}>{f.isActive ? 'On' : 'Off'}</span>
                </td>
                {canEdit && (
                  <td>
                    <div className="actions">
                      <button className="small secondary" onClick={() => toggle(f)}>{f.isActive ? 'Turn off' : 'Turn on'}</button>
                      <button className="small danger" title="Delete" onClick={() => remove(f)}><Trash2 size={14} /></button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {fields.length === 0 && (
              <tr><td colSpan={6} className="empty">No custom fields yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {canEdit && (
        <form className="card" onSubmit={add}>
          <h3 style={{ marginTop: 0 }}>Add a field</h3>
          <div className="form-grid">
            <div className="field">
              <label>Used in</label>
              <select value={form.entity} onChange={(e) => setForm({ ...form, entity: e.target.value })}>
                <option value="customer">Customers</option>
                <option value="item">Items</option>
              </select>
            </div>
            <div className="field">
              <label>Field name *</label>
              <input value={form.label} maxLength={60} required onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="e.g. Warranty (months)" />
            </div>
            <div className="field">
              <label>Type</label>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {Object.entries(TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            {form.type !== 'checkbox' && (
              <div className="field">
                <label>Required?</label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                  <input type="checkbox" style={{ width: 'auto' }} checked={form.required}
                    onChange={(e) => setForm({ ...form, required: e.target.checked })} /> Must be filled
                </label>
              </div>
            )}
            {form.type === 'dropdown' && (
              <div className="field full">
                <label>Choices (separated by commas) *</label>
                <input value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} placeholder="e.g. Gold, Silver, Bronze" />
              </div>
            )}
          </div>
          <div className="modal-foot">
            <button type="submit" disabled={saving}><Plus size={16} /> {saving ? 'Adding...' : 'Add field'}</button>
          </div>
        </form>
      )}
    </div>
  );
}
