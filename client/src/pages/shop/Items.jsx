import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, Search, Pencil, Trash2, X } from 'lucide-react';
import api from '../../api/axios';
import { useShop } from '../../context/ShopContext';
import { inr } from '../../utils/format';
import Pagination, { usePaged } from '../../components/Pagination';
import CustomFieldsInputs, { useCustomFields, missingRequired } from '../../components/CustomFieldsInputs';

const DEFAULT_UNITS = ['pcs', 'nos', 'kg', 'g', 'litre', 'ml', 'box', 'pack', 'dozen', 'metre', 'hour', 'job'];
const EMPTY = { name: '', type: 'goods', hsnCode: '', unit: 'pcs', salePrice: '', taxRateId: '', description: '' };

export default function Items() {
  const { slug } = useParams();
  const { can } = useShop();

  const [items, setItems] = useState([]);
  const [taxRates, setTaxRates] = useState([]);
  const [units, setUnits] = useState(DEFAULT_UNITS); // replaced by the company's own list
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null = closed, {} = new, {id...} = edit

  // 10 items per page
  const paged = usePaged(items, search);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get(`/w/${slug}/items`, { params: { q: search } });
      setItems(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot load items');
    } finally {
      setLoading(false);
    }
  }

  // GST rates for the dropdown
  useEffect(() => {
    api.get(`/w/${slug}/tax-rates`).then((res) => setTaxRates(res.data.data));
  }, [slug]);

  // Units from Settings → Payment modes & units
  useEffect(() => {
    api.get(`/w/${slug}/options`).then((res) => {
      if (res.data.data.units.length > 0) setUnits(res.data.data.units);
    }).catch(() => {}); // if it fails we keep the default list
  }, [slug]);

  // Search 300 ms after typing stops
  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [slug, search]);

  async function remove(item) {
    if (!window.confirm(`Delete item "${item.name}"?`)) return;
    try {
      await api.delete(`/w/${slug}/items/${item.id}`);
      setError('');
      setMessage('Item deleted');
      load();
    } catch (err) {
      setMessage('');
      setError(err.response?.data?.message || 'Cannot delete');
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
          <h2>Items</h2>
          <p className="muted small-text">{items.length} item(s) — products and services you sell</p>
        </div>
        <div>
          <div className="search-box">
            <Search size={16} />
            <input placeholder="Search name or HSN" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {can('items', 'create') && (
            <button onClick={() => setEditing({})}><Plus size={16} /> Add item</button>
          )}
        </div>
      </div>

      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}
      {message && <div className="success" style={{ marginBottom: 16 }}>{message}</div>}

      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>HSN / SAC</th>
            <th>Unit</th>
            <th>Price (excl. GST)</th>
            <th>GST</th>
            <th>Price + GST</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {paged.rows.map((i) => {
            const rate = i.TaxRate ? Number(i.TaxRate.rate) : 0;
            const withTax = Number(i.salePrice) * (1 + rate / 100);
            return (
              <tr key={i.id}>
                <td>
                  <b>{i.name}</b> <span className={`badge ${i.type}`}>{i.type}</span>
                  {i.description && <div className="muted small-text">{i.description}</div>}
                </td>
                <td>{i.hsnCode || '-'}</td>
                <td>{i.unit}</td>
                <td>{inr(i.salePrice)}</td>
                <td>{i.TaxRate ? `${rate}%` : <span className="muted">None</span>}</td>
                <td><b>{inr(withTax)}</b></td>
                <td>
                  <div className="actions">
                    {can('items', 'edit') && (
                      <button className="small secondary" onClick={() => setEditing(i)} title="Edit"><Pencil size={14} /></button>
                    )}
                    {can('items', 'delete') && (
                      <button className="small danger" onClick={() => remove(i)} title="Delete"><Trash2 size={14} /></button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
          {!loading && items.length === 0 && (
            <tr>
              <td colSpan={7} className="empty">
                {search ? 'No item matches your search.' : 'No items yet. Click "Add item" to create one.'}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <Pagination {...paged} />

      {editing && (
        <ItemForm slug={slug} item={editing} taxRates={taxRates} units={units} onClose={() => setEditing(null)} onSaved={onSaved} />
      )}
    </div>
  );
}

/* ============ Popup: add / edit item ============ */
function ItemForm({ slug, item, taxRates, units, onClose, onSaved }) {
  const isEdit = Boolean(item.id);

  // New item → GST 18% selected by default (most common rate)
  const gst18 = taxRates.find((t) => Number(t.rate) === 18);
  const [form, setForm] = useState(
    isEdit
      ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, item[k] ?? '']))
      : { ...EMPTY, taxRateId: gst18 ? gst18.id : '', unit: units[0] || 'pcs' }
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // The company's own extra fields
  const [customFields, setCustomFields] = useState([]);
  const [customValues, setCustomValues] = useState({});
  useCustomFields(slug, 'item', item.id, setCustomFields, setCustomValues);

  function set(field) {
    return (e) => setForm({ ...form, [field]: e.target.value });
  }

  // Live preview: price + GST
  const selected = taxRates.find((t) => String(t.id) === String(form.taxRateId));
  const rate = selected ? Number(selected.rate) : 0;
  const price = Number(form.salePrice) || 0;
  const gstAmount = (price * rate) / 100;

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
      let savedId = item.id;
      if (isEdit) {
        await api.put(`/w/${slug}/items/${item.id}`, form);
      } else {
        const res = await api.post(`/w/${slug}/items`, form);
        savedId = res.data.data.id;
      }
      if (customFields.length > 0) {
        await api.put(`/w/${slug}/custom-values/item/${savedId}`, { values: customValues });
      }
      onSaved(isEdit ? 'Item updated ✅' : 'Item added ✅');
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
          <h3>{isEdit ? 'Edit item' : 'New item'}</h3>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}

        <div className="form-grid">
          <div className="field full">
            <label>Item name *</label>
            <input value={form.name} onChange={set('name')} required autoFocus />
          </div>

          <div className="field">
            <label>Type</label>
            <select value={form.type} onChange={set('type')}>
              <option value="goods">Goods (product)</option>
              <option value="service">Service</option>
            </select>
          </div>

          <div className="field">
            <label>{form.type === 'service' ? 'SAC code' : 'HSN code'}</label>
            <input value={form.hsnCode} onChange={(e) => setForm({ ...form, hsnCode: e.target.value.replace(/\D/g, '') })}
              maxLength={8} placeholder={form.type === 'service' ? 'e.g. 998314' : 'e.g. 3304'} />
          </div>

          <div className="field">
            <label>Unit</label>
            <input list="unit-list" value={form.unit} onChange={set('unit')} maxLength={20} />
            <datalist id="unit-list">
              {units.map((u) => <option key={u} value={u} />)}
            </datalist>
          </div>

          <div className="field">
            <label>Price (without GST) *</label>
            <input type="number" min="0" step="0.01" value={form.salePrice} onChange={set('salePrice')} required />
          </div>

          <div className="field">
            <label>GST rate</label>
            <select value={form.taxRateId} onChange={set('taxRateId')}>
              <option value="">No GST</option>
              {taxRates.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Price with GST</label>
            <input value={`${inr(price + gstAmount)}  (GST ${inr(gstAmount)})`} disabled />
          </div>

          <div className="field full">
            <label>Description</label>
            <input value={form.description} onChange={set('description')} maxLength={255} />
          </div>
          <CustomFieldsInputs fields={customFields} values={customValues} setValues={setCustomValues} />
        </div>

        <div className="modal-foot">
          <button type="button" className="secondary" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={saving}>{saving ? 'Saving...' : isEdit ? 'Save changes' : 'Add item'}</button>
        </div>
      </form>
    </div>
  );
}