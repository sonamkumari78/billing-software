import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import api from '../../api/axios';

// Settings tab: the company's own list of payment modes and units
export default function OptionsTab({ slug, canEdit, onSaved, onError }) {
  const [lists, setLists] = useState(null); // { paymentModes: [...], units: [...] }

  async function load() {
    try {
      const res = await api.get(`/w/${slug}/settings/options`);
      setLists(res.data.data);
    } catch (err) {
      onError(err);
    }
  }

  useEffect(() => { load(); }, [slug]);

  if (!lists) return <p className="muted">Loading...</p>;

  return (
    <div>
      <OptionList
        slug={slug} kind="payment_mode" title="Payment modes"
        help="Shown in the Record payment popup, e.g. Cash, UPI, Card."
        placeholder="e.g. Net banking" rows={lists.paymentModes}
        canEdit={canEdit} reload={load} onSaved={onSaved} onError={onError}
      />
      <OptionList
        slug={slug} kind="unit" title="Units"
        help="Shown as suggestions when you add an item, e.g. pcs, kg, box."
        placeholder="e.g. tray" rows={lists.units}
        canEdit={canEdit} reload={load} onSaved={onSaved} onError={onError}
      />
    </div>
  );
}

function OptionList({ slug, kind, title, help, placeholder, rows, canEdit, reload, onSaved, onError }) {
  const [label, setLabel] = useState('');

  async function add(e) {
    e.preventDefault();
    try {
      await api.post(`/w/${slug}/settings/options`, { kind, label });
      setLabel('');
      await reload();
      onSaved(`${title}: added ✅`);
    } catch (err) {
      onError(err);
    }
  }

  async function toggle(o) {
    try {
      await api.put(`/w/${slug}/settings/options/${o.id}`, { isActive: !o.isActive });
      await reload();
      onSaved(o.isActive ? `${o.label} turned off` : `${o.label} turned on`);
    } catch (err) {
      onError(err);
    }
  }

  async function remove(o) {
    if (!window.confirm(`Delete "${o.label}"?`)) return;
    try {
      await api.delete(`/w/${slug}/settings/options/${o.id}`);
      await reload();
      onSaved(`${o.label} deleted`);
    } catch (err) {
      onError(err);
    }
  }

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      <p className="muted small-text">{help}</p>

      {canEdit && (
        <form className="inline-form" onSubmit={add}>
          <input placeholder={placeholder} value={label} onChange={(e) => setLabel(e.target.value)}
            maxLength={kind === 'unit' ? 20 : 30} required />
          <button type="submit"><Plus size={16} /> Add</button>
        </form>
      )}

      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Status</th>
            {canEdit && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => (
            <tr key={o.id}>
              <td>{o.label}</td>
              <td>
                <span className={`badge ${o.isActive ? 'active' : 'inactive'}`}>{o.isActive ? 'Active' : 'Off'}</span>
              </td>
              {canEdit && (
                <td>
                  <div className="actions">
                    <button className="small secondary" onClick={() => toggle(o)}>
                      {o.isActive ? 'Turn off' : 'Turn on'}
                    </button>
                    <button className="small danger" onClick={() => remove(o)} title="Delete">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}