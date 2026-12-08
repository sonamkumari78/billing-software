import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Plus, Search, Pencil, Trash2, X, KeyRound } from 'lucide-react';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';
import Pagination, { usePaged } from '../../components/Pagination';
import CustomFieldsInputs, { useCustomFields, missingRequired } from '../../components/CustomFieldsInputs';

const EMPTY = { name: '', gstin: '', phone: '', email: '', address: '', city: '', stateCode: '', pincode: '' };

export default function Customers() {
  const { slug } = useParams();
  const { can } = useShop();

  const [customers, setCustomers] = useState([]);
  const [states, setStates] = useState([]);
  const [defaultState, setDefaultState] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null = popup closed, {} = new, {id...} = edit

  // 10 customers per page
  const paged = usePaged(customers, search);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get(`/w/${slug}/customers`, { params: { q: search } });
      setCustomers(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot load customers');
    } finally {
      setLoading(false);
    }
  }

  // Load states once (for the dropdown + default state)
  useEffect(() => {
    api.get(`/w/${slug}/states`).then((res) => {
      setStates(res.data.data.states);
      setDefaultState(res.data.data.defaultStateCode);
    });
  }, [slug]);

  // Search: wait 300 ms after the user stops typing, then load
  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [slug, search]);

  function stateName(code) {
    return states.find((s) => s.code === code)?.name || '-';
  }

  async function remove(c) {
    if (!window.confirm(`Delete customer "${c.name}"?`)) return;
    try {
      await api.delete(`/w/${slug}/customers/${c.id}`);
      setError('');
      setMessage('Customer deleted');
      load();
    } catch (err) {
      setMessage('');
      setError(err.response?.data?.message || 'Cannot delete');
    }
  }

  async function givePortalAccess(c) {
    if (!c.email) {
      setMessage('');
      setError('Add an email to this customer first.');
      return;
    }
    const password = window.prompt(
      `Set a portal password for ${c.email} (at least 8 characters).\nIf they already have a login, leave it empty and press OK.`
    );
    if (password === null) return; // pressed Cancel
    try {
      const res = await api.post(`/w/${slug}/customers/${c.id}/portal-access`, { password });
      setError('');
      setMessage(res.data.message);
    } catch (err) {
      setMessage('');
      setError(err.response?.data?.message || 'Cannot give access');
    }
  }

  function onSaved(msg) {
    setEditing(null);
    setError('');
    setMessage(msg);
    load();
  }

  return (
    <div>
      <div className="topbar">
        <div style={{ display: 'block' }}>
          <h2>Customers</h2>
          <p className="muted small-text">{customers.length} customer(s)</p>
        </div>
        <div>
          <div className="search-box">
            <Search size={16} />
            <input placeholder="Search name, phone or GSTIN" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {can('customers', 'create') && (
            <button onClick={() => setEditing({})}><Plus size={16} /> Add customer</button>
          )}
        </div>
      </div>

      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}
      {message && <div className="success" style={{ marginBottom: 16 }}>{message}</div>}

      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Phone</th>
            <th>GSTIN</th>
            <th>State</th>
            <th>City</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {paged.rows.map((c) => (
            <tr key={c.id}>
              <td>
                <Link className="link" to={`/w/${slug}/customers/${c.id}`}><b>{c.name}</b></Link>
                {c.email && <div className="muted small-text">{c.email}</div>}
              </td>
              <td>{c.phone || '-'}</td>
              <td>{c.gstin || <span className="muted">Unregistered</span>}</td>
              <td>{stateName(c.stateCode)}</td>
              <td>{c.city || '-'}</td>
              <td>
                <div className="actions">
                  {can('customers', 'edit') && (
                    <button className="small secondary" onClick={() => givePortalAccess(c)} title="Give portal access"><KeyRound size={14} /></button>
                  )}
                  {can('customers', 'edit') && (
                    <button className="small secondary" onClick={() => setEditing(c)} title="Edit"><Pencil size={14} /></button>
                  )}
                  {can('customers', 'delete') && (
                    <button className="small danger" onClick={() => remove(c)} title="Delete"><Trash2 size={14} /></button>
                  )}
                </div>
              </td>
            </tr>
          ))}
          {!loading && customers.length === 0 && (
            <tr>
              <td colSpan={6} className="empty">
                {search ? 'No customer matches your search.' : 'No customers yet. Click "Add customer" to create one.'}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <Pagination {...paged} />

      {editing && (
        <CustomerForm
          slug={slug}
          customer={editing}
          states={states}
          defaultState={defaultState}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}

/* ============ Popup: add / edit customer ============ */
function CustomerForm({ slug, customer, states, defaultState, onClose, onSaved }) {
  const isEdit = Boolean(customer.id);

  // Edit: fill from the customer (null → ''). New: empty + shop's state
  const [form, setForm] = useState(
    isEdit
      ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, customer[k] ?? '']))
      : { ...EMPTY, stateCode: defaultState }
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // The company's own extra fields
  const [customFields, setCustomFields] = useState([]);
  const [customValues, setCustomValues] = useState({});
  useCustomFields(slug, 'customer', customer.id, setCustomFields, setCustomValues);

  function set(field) {
    return (e) => setForm({ ...form, [field]: e.target.value });
  }

  async function save(e) {
    e.preventDefault();
    setError('');

    const missing = missingRequired(customFields, customValues);
    if (missing) {
      setError(`"${missing}" is required`);
      return;
    }

    setSaving(true);
    try {
      let savedId = customer.id;
      if (isEdit) {
        await api.put(`/w/${slug}/customers/${customer.id}`, form);
      } else {
        const res = await api.post(`/w/${slug}/customers`, form);
        savedId = res.data.data.id;
      }
      if (customFields.length > 0) {
        await api.put(`/w/${slug}/custom-values/customer/${savedId}`, { values: customValues });
      }
      onSaved(isEdit ? 'Customer updated ' : 'Customer added ');
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="modal" onSubmit={save}>
        <div className="modal-head">
          <h3>{isEdit ? 'Edit customer' : 'New customer'}</h3>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}

        <div className="form-grid">
          <div className="field full">
            <label>Customer name *</label>
            <input value={form.name} onChange={set('name')} required autoFocus />
          </div>
          <div className="field">
            <label>Phone</label>
            <input value={form.phone} onChange={set('phone')} maxLength={15} />
          </div>
          <div className="field">
            <label>Email</label>
            <input type="email" value={form.email} onChange={set('email')} />
          </div>
          <div className="field">
            <label>GSTIN</label>
            <input
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
              maxLength={15}
              placeholder="Leave empty if not registered"
            />
          </div>
          <div className="field">
            <label>State *</label>
            <select value={form.stateCode} onChange={set('stateCode')} required>
              <option value="">Select state</option>
              {states.map((s) => (
                <option key={s.code} value={s.code}>{s.code} - {s.name}</option>
              ))}
            </select>
          </div>
          <div className="field full">
            <label>Address</label>
            <input value={form.address} onChange={set('address')} />
          </div>
          <div className="field">
            <label>City</label>
            <input value={form.city} onChange={set('city')} />
          </div>
          <div className="field">
            <label>Pincode</label>
            <input value={form.pincode} onChange={set('pincode')} maxLength={6} />
          </div>
          <CustomFieldsInputs fields={customFields} values={customValues} setValues={setCustomValues} />
        </div>

        <div className="modal-foot">
          <button type="button" className="secondary" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={saving}>{saving ? 'Saving...' : isEdit ? 'Save changes' : 'Add customer'}</button>
        </div>
      </form>
    </div>
  );
}