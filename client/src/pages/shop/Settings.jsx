import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Building2, Percent, Hash, Plus, Trash2, FileText, ListChecks, History, SlidersHorizontal } from 'lucide-react';
import InvoiceTemplateTab from './InvoiceTemplateTab';
import OptionsTab from './OptionsTab';
import AuditTab from './AuditTab';
import CustomFieldsTab from './CustomFieldsTab';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';

const DOC_LABELS = {
  invoice: 'Invoice',
  quotation: 'Quotation',
  payment: 'Payment receipt',
  credit_note: 'Credit note',
};

export default function Settings() {
  const { slug } = useParams();
  const { can } = useShop();
  const canEdit = can('settings', 'edit'); // view-only users see disabled boxes

  const [tab, setTab] = useState('profile');
  const [data, setData] = useState(null); // { profile, taxRates, series, states }
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    try {
      const res = await api.get(`/w/${slug}/settings`);
      setData(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot load settings');
    }
  }

  useEffect(() => { load(); }, [slug]);

  // Children call these after saving
  function onSaved(msg) {
    setError('');
    setMessage(msg);
    load();
  }
  function onError(err) {
    setMessage('');
    setError(err.response?.data?.message || 'Something went wrong');
  }

  function switchTab(name) {
    setTab(name);
    setError('');
    setMessage('');
  }

  if (!data) return <p className="muted">{error || 'Loading...'}</p>;

  return (
    <div>
      <h2>Settings</h2>
      <p className="muted">Your business details, GST rates, document numbering, invoice design, payment modes and units.</p>

      <div className="tabs">
        <button className={tab === 'profile' ? 'tab active' : 'tab'} onClick={() => switchTab('profile')}>
          <Building2 size={16} /> Business profile
        </button>
        <button className={tab === 'tax' ? 'tab active' : 'tab'} onClick={() => switchTab('tax')}>
          <Percent size={16} /> Tax rates
        </button>
        <button className={tab === 'series' ? 'tab active' : 'tab'} onClick={() => switchTab('series')}>
          <Hash size={16} /> Numbering
        </button>
        <button className={tab === 'template' ? 'tab active' : 'tab'} onClick={() => switchTab('template')}>
          <FileText size={16} /> Invoice template
        </button>
        <button className={tab === 'lists' ? 'tab active' : 'tab'} onClick={() => switchTab('lists')}>
          <ListChecks size={16} /> Payment modes &amp; units
        </button>
        <button className={tab === 'custom' ? 'tab active' : 'tab'} onClick={() => switchTab('custom')}>
          <SlidersHorizontal size={16} /> Custom fields
        </button>
        <button className={tab === 'audit' ? 'tab active' : 'tab'} onClick={() => switchTab('audit')}>
          <History size={16} /> Activity log
        </button>
      </div>

      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}
      {message && <div className="success" style={{ marginBottom: 16 }}>{message}</div>}

      {tab === 'profile' && (
        <ProfileTab slug={slug} profile={data.profile} states={data.states}
          canEdit={canEdit} onSaved={onSaved} onError={onError} />
      )}
      {tab === 'tax' && (
        <TaxTab slug={slug} taxRates={data.taxRates}
          canEdit={canEdit} onSaved={onSaved} onError={onError} />
      )}
      {tab === 'series' && (
        <SeriesTab slug={slug} series={data.series}
          canEdit={canEdit} onSaved={onSaved} onError={onError} />
      )}
      {tab === 'template' && (
        <InvoiceTemplateTab slug={slug} canEdit={canEdit} onSaved={onSaved} onError={onError} />
      )}
      {tab === 'lists' && (
        <OptionsTab slug={slug} canEdit={canEdit} onSaved={onSaved} onError={onError} />
      )}
      {tab === 'custom' && (
        <CustomFieldsTab slug={slug} canEdit={canEdit} onSaved={onSaved} onError={onError} />
      )}
      {tab === 'audit' && (
        <AuditTab slug={slug} onError={onError} />
      )}
    </div>
  );
}

/* ================= TAB 1: Business profile ================= */
function ProfileTab({ slug, profile, states, canEdit, onSaved, onError }) {
  const [form, setForm] = useState({
    legalName: profile.legalName || '',
    gstin: profile.gstin || '',
    address: profile.address || '',
    city: profile.city || '',
    stateCode: profile.stateCode || '',
    pincode: profile.pincode || '',
    phone: profile.phone || '',
    email: profile.email || '',
    invoiceTerms: profile.invoiceTerms || '',
  });
  const [saving, setSaving] = useState(false);

  // set('city') → a function that updates form.city
  function set(field) {
    return (e) => setForm({ ...form, [field]: e.target.value });
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put(`/w/${slug}/settings/profile`, form);
      onSaved('Business profile saved ✅');
    } catch (err) {
      onError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card" onSubmit={save}>
      <div className="form-grid">
        <div className="field full">
          <label>Business name *</label>
          <input value={form.legalName} onChange={set('legalName')} required disabled={!canEdit} />
        </div>

        <div className="field">
          <label>GSTIN</label>
          <input
            value={form.gstin}
            onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
            maxLength={15}
            placeholder="33ABCDE1234F1Z5"
            disabled={!canEdit}
          />
          <span className="hint">Leave empty if the business is not GST registered</span>
        </div>

        <div className="field">
          <label>State *</label>
          <select value={form.stateCode} onChange={set('stateCode')} required disabled={!canEdit}>
            <option value="">Select state</option>
            {states.map((s) => (
              <option key={s.code} value={s.code}>{s.code} - {s.name}</option>
            ))}
          </select>
          <span className="hint">Decides CGST + SGST (same state) or IGST (other state)</span>
        </div>

        <div className="field full">
          <label>Address</label>
          <input value={form.address} onChange={set('address')} disabled={!canEdit} />
        </div>

        <div className="field">
          <label>City</label>
          <input value={form.city} onChange={set('city')} disabled={!canEdit} />
        </div>

        <div className="field">
          <label>Pincode</label>
          <input value={form.pincode} onChange={set('pincode')} maxLength={6} disabled={!canEdit} />
        </div>

        <div className="field">
          <label>Phone</label>
          <input value={form.phone} onChange={set('phone')} maxLength={15} disabled={!canEdit} />
        </div>

        <div className="field">
          <label>Email</label>
          <input type="email" value={form.email} onChange={set('email')} disabled={!canEdit} />
        </div>

        <div className="field full">
          <label>Invoice terms &amp; conditions</label>
          <textarea
            value={form.invoiceTerms}
            onChange={set('invoiceTerms')}
            placeholder="e.g. Goods once sold will not be taken back. Payment due in 15 days."
            disabled={!canEdit}
          />
        </div>
      </div>

      {canEdit && (
        <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save profile'}</button>
      )}
    </form>
  );
}

/* ================= TAB 2: Tax rates ================= */
function TaxTab({ slug, taxRates, canEdit, onSaved, onError }) {
  const [name, setName] = useState('');
  const [rate, setRate] = useState('');

  async function add(e) {
    e.preventDefault();
    try {
      await api.post(`/w/${slug}/settings/tax-rates`, { name, rate });
      setName('');
      setRate('');
      onSaved('Tax rate added ✅');
    } catch (err) {
      onError(err);
    }
  }

  async function toggle(t) {
    try {
      await api.put(`/w/${slug}/settings/tax-rates/${t.id}`, { name: t.name, rate: t.rate, isActive: !t.isActive });
      onSaved(t.isActive ? `${t.name} turned off` : `${t.name} turned on`);
    } catch (err) {
      onError(err);
    }
  }

  async function remove(t) {
    if (!window.confirm(`Delete "${t.name}"?`)) return;
    try {
      await api.delete(`/w/${slug}/settings/tax-rates/${t.id}`);
      onSaved('Tax rate deleted');
    } catch (err) {
      onError(err);
    }
  }

  return (
    <div className="card">
      {canEdit && (
        <form className="inline-form" onSubmit={add}>
          <input placeholder="Name, e.g. GST 3%" value={name} onChange={(e) => setName(e.target.value)} required />
          <input type="number" placeholder="Rate %" min="0" max="100" step="0.01"
            value={rate} onChange={(e) => setRate(e.target.value)} required style={{ maxWidth: 140 }} />
          <button type="submit"><Plus size={16} /> Add rate</button>
        </form>
      )}

      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Rate</th>
            <th>Status</th>
            {canEdit && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {taxRates.map((t) => (
            <tr key={t.id}>
              <td>{t.name}</td>
              <td>{Number(t.rate)}%</td>
              <td>
                <span className={`badge ${t.isActive ? 'active' : 'inactive'}`}>
                  {t.isActive ? 'Active' : 'Off'}
                </span>
              </td>
              {canEdit && (
                <td>
                  <div className="actions">
                    <button className="small secondary" onClick={() => toggle(t)}>
                      {t.isActive ? 'Turn off' : 'Turn on'}
                    </button>
                    <button className="small danger" onClick={() => remove(t)} title="Delete">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <p className="muted small-text" style={{ marginTop: 12 }}>
        Rates that are off will not show when making invoices. On an invoice, GST is split into
        CGST + SGST (customer in the same state) or charged fully as IGST (customer in another state).
      </p>
    </div>
  );
}

/* ================= TAB 3: Numbering ================= */
function SeriesTab({ slug, series, canEdit, onSaved, onError }) {
  return (
    <div className="card">
      <table>
        <thead>
          <tr>
            <th>Document</th>
            <th>Prefix</th>
            <th>Next number</th>
            <th>Digits</th>
            <th>Preview</th>
            {canEdit && <th></th>}
          </tr>
        </thead>
        <tbody>
          {series.map((s) => (
            <SeriesRow key={s.id} slug={slug} s={s} canEdit={canEdit} onSaved={onSaved} onError={onError} />
          ))}
        </tbody>
      </table>
      <p className="muted small-text" style={{ marginTop: 12 }}>
        Tip: many businesses use the financial year in the prefix, e.g. <b>INV/26-27/</b>
      </p>
    </div>
  );
}

// One row = its own small form
function SeriesRow({ slug, s, canEdit, onSaved, onError }) {
  const [prefix, setPrefix] = useState(s.prefix);
  const [nextNumber, setNextNumber] = useState(s.nextNumber);
  const [padding, setPadding] = useState(s.padding);

  // prefix "INV-" + 1 padded to 4 digits → "INV-0001"
  const preview = prefix + String(nextNumber || 1).padStart(Number(padding) || 1, '0');

  async function save() {
    try {
      await api.put(`/w/${slug}/settings/series/${s.id}`, {
        prefix,
        nextNumber: Number(nextNumber),
        padding: Number(padding),
      });
      onSaved(`${DOC_LABELS[s.docType]} numbering saved ✅`);
    } catch (err) {
      onError(err);
    }
  }

  return (
    <tr>
      <td><b>{DOC_LABELS[s.docType]}</b></td>
      <td><input value={prefix} onChange={(e) => setPrefix(e.target.value)} disabled={!canEdit} style={{ width: 130 }} /></td>
      <td><input type="number" min="1" value={nextNumber} onChange={(e) => setNextNumber(e.target.value)} disabled={!canEdit} style={{ width: 110 }} /></td>
      <td><input type="number" min="1" max="8" value={padding} onChange={(e) => setPadding(e.target.value)} disabled={!canEdit} style={{ width: 80 }} /></td>
      <td><span className="badge active">{preview}</span></td>
      {canEdit && <td><button className="small" onClick={save}>Save</button></td>}
    </tr>
  );
}