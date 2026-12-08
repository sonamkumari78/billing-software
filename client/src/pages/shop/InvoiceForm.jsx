import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Plus, Trash2, ArrowLeft } from 'lucide-react';
import api from '../../api/axios';
import SearchSelect from '../../components/SearchSelect';
import { useShop } from '../../context/ShopContext';
import { inr, today, addDays } from '../../utils/format';
import { calculateInvoice } from '../../utils/gst';

const NEW_LINE = { itemId: '', description: '', hsnCode: '', unit: '', quantity: 1, rate: '', taxRate: 0, discountPercent: 0 };

export default function InvoiceForm() {
  const { slug, id } = useParams(); // id exists → editing a draft
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const { branches, branchId: activeBranch, lockedBranchId } = useShop();

  // Branch to start with: my locked branch, else the one chosen in the sidebar, else the only branch
  const startBranch = lockedBranchId
    ? String(lockedBranchId)
    : (activeBranch || (branches.length === 1 ? String(branches[0].id) : ''));

  const [customers, setCustomers] = useState([]);
  const [items, setItems] = useState([]);
  const [taxRates, setTaxRates] = useState([]);
  const [shopState, setShopState] = useState('');
  const [form, setForm] = useState({
    customerId: '', branchId: startBranch, invoiceDate: today(), dueDate: addDays(today(), 15), notes: '',
  });
  const [lines, setLines] = useState([{ ...NEW_LINE }]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  // Load customers, items, GST rates, shop state (+ the draft when editing)
  useEffect(() => {
    async function load() {
      try {
        const [c, i, t, s] = await Promise.all([
          api.get(`/w/${slug}/customers`),
          api.get(`/w/${slug}/items`),
          api.get(`/w/${slug}/tax-rates`),
          api.get(`/w/${slug}/states`),
        ]);
        setCustomers(c.data.data);
        setItems(i.data.data);
        setTaxRates(t.data.data);
        setShopState(s.data.data.defaultStateCode);

        if (isEdit) {
          const res = await api.get(`/w/${slug}/invoices/${id}`);
          const inv = res.data.data.invoice;
          if (inv.status !== 'draft') {
            navigate(`/w/${slug}/invoices/${id}`, { replace: true }); // issued invoices can't be edited
            return;
          }
          setForm({
            customerId: inv.customerId,
            branchId: inv.branchId ? String(inv.branchId) : startBranch,
            invoiceDate: inv.invoiceDate,
            dueDate: inv.dueDate || '',
            notes: inv.notes || '',
          });
          setLines(inv.lines.map((l) => ({
            itemId: l.itemId || '',
            description: l.description,
            hsnCode: l.hsnCode || '',
            unit: l.unit || '',
            quantity: Number(l.quantity),
            rate: Number(l.rate),
            taxRate: Number(l.taxRate),
            discountPercent: Number(l.discountPercent) || 0,
          })));
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Cannot load data');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug, id]);

  // ---------- Line helpers ----------
  function updateLine(index, changes) {
    setLines(lines.map((l, i) => (i === index ? { ...l, ...changes } : l)));
  }

  // When an item is picked → fill name, HSN, unit, price, GST automatically
  function pickItem(index, itemId) {
    const item = items.find((i) => String(i.id) === String(itemId));
    if (!item) return updateLine(index, { itemId: '' });
    updateLine(index, {
      itemId: item.id,
      description: item.name,
      hsnCode: item.hsnCode || '',
      unit: item.unit,
      rate: Number(item.salePrice),
      taxRate: item.TaxRate ? Number(item.TaxRate.rate) : 0,
    });
  }

  function addLine() {
    setLines([...lines, { ...NEW_LINE }]);
  }

  function removeLine(index) {
    setLines(lines.length === 1 ? [{ ...NEW_LINE }] : lines.filter((_, i) => i !== index));
  }

  // ---------- Live totals ----------
  const customer = customers.find((c) => String(c.id) === String(form.customerId));
  const isInterState = Boolean(customer && shopState && customer.stateCode !== shopState);
  const calc = calculateInvoice(
    lines.map((l) => ({
      ...l,
      quantity: Number(l.quantity) || 0,
      rate: Number(l.rate) || 0,
      taxRate: Number(l.taxRate) || 0,
      discountPercent: Number(l.discountPercent) || 0,
    })),
    isInterState
  );

  // GST % choices: active rates + any rate already used on a line
  const rateOptions = [...new Set([0, ...taxRates.map((t) => Number(t.rate)), ...lines.map((l) => Number(l.taxRate) || 0)])]
    .sort((a, b) => a - b);

  // ---------- Save (issue = true → gets an invoice number) ----------
  async function save(issue) {
    setError('');

    // Check in the browser first (quick, clear messages)
    if (!form.customerId) {
      setError('Please click a customer from the list (typing the name alone does not select it)');
      window.scrollTo(0, 0);
      return;
    }
    if (branches.length > 0 && !form.branchId) {
      setError('Please select a branch');
      window.scrollTo(0, 0);
      return;
    }
    const filledLines = lines.filter((l) => l.itemId || String(l.description).trim()); // skip empty rows
    if (filledLines.length === 0) {
      setError('Please add at least one item');
      window.scrollTo(0, 0);
      return;
    }

    setSaving(true);
    const body = { ...form, issue, lines: filledLines };
    try {
      const res = isEdit
        ? await api.put(`/w/${slug}/invoices/${id}`, body)
        : await api.post(`/w/${slug}/invoices`, body);
      navigate(`/w/${slug}/invoices/${res.data.data.id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot save invoice');
      window.scrollTo(0, 0);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Loading...</p>;

  return (
    <div>
      <Link to={`/w/${slug}/invoices`} className="link back-link"><ArrowLeft size={16} /> Back to invoices</Link>
      <h2 style={{ marginTop: 8 }}>{isEdit ? 'Edit draft invoice' : 'New invoice'}</h2>

      {!shopState && (
        <div className="error" style={{ marginTop: 12 }}>
          Your business state is not set. <Link to={`/w/${slug}/settings`} className="link">Open Settings</Link>
        </div>
      )}
      {error && <div className="error" style={{ marginTop: 12 }}>{error}</div>}

      {/* ---------- Customer + dates ---------- */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="form-grid three" style={{ marginBottom: 0 }}>
          <div className="field">
            <label>Customer *</label>
            <SearchSelect
              placeholder="Type to search customer..."
              value={form.customerId}
              onChange={(customerId) => setForm({ ...form, customerId })}
              options={customers.map((c) => ({
                value: c.id,
                label: c.name,
                sub: [c.phone, c.gstin].filter(Boolean).join(' · '),
              }))}
              emptyText="No customer found. Add one in Customers first."
            />
            {customer ? (
              <span className="hint" style={{ color: '#15803d' }}>
                ✓ {isInterState ? 'Other state → IGST will be charged' : 'Same state → CGST + SGST will be charged'}
              </span>
            ) : (
              <span className="hint">Click the box, then click a customer from the list</span>
            )}
          </div>

          <div className="field">
            <label>Invoice date *</label>
            <input
              type="date"
              value={form.invoiceDate}
              onChange={(e) => setForm({ ...form, invoiceDate: e.target.value })}
            />
          </div>

          <div className="field">
            <label>Due date</label>
            <input
              type="date"
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            />
          </div>
        </div>

        {/* Branch */}
        {branches.length > 0 && (
          <div className="field" style={{ marginTop: 14, maxWidth: 320 }}>
            <label>Branch *</label>
            <select
              value={form.branchId}
              disabled={Boolean(lockedBranchId)}
              onChange={(e) => setForm({ ...form, branchId: e.target.value })}
            >
              <option value="">— Select branch —</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
            </select>
            {lockedBranchId && <span className="hint">You work in this branch only.</span>}
          </div>
        )}
      </div>

      {/* ---------- Item lines ---------- */}
      <div className="card" style={{ marginTop: 16, padding: 0, overflowX: 'auto' }}>
        <table className="lines-table">
          <thead>
            <tr>
              <th style={{ minWidth: 240 }}>Item</th>
              <th style={{ width: 110 }}>HSN/SAC</th>
              <th style={{ width: 90 }}>Qty</th>
              <th style={{ width: 90 }}>Unit</th>
              <th style={{ width: 130 }}>Price</th>
              <th style={{ width: 90 }}>Disc %</th>
              <th style={{ width: 100 }}>GST %</th>
              <th className="right" style={{ width: 130 }}>Amount</th>
              <th style={{ width: 50 }}></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, index) => (
              <tr key={index}>
                <td>
                  <select value={l.itemId} onChange={(e) => pickItem(index, e.target.value)}>
                    <option value="">— Select item —</option>
                    {items.map((i) => (
                      <option key={i.id} value={i.id}>{i.name}</option>
                    ))}
                  </select>
                  <input
                    placeholder="Description"
                    value={l.description}
                    onChange={(e) => updateLine(index, { description: e.target.value })}
                    style={{ marginTop: 6 }}
                  />
                </td>
                <td>
                  <input
                    value={l.hsnCode}
                    onChange={(e) => updateLine(index, { hsnCode: e.target.value.replace(/\D/g, '') })}
                    maxLength={8}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={l.quantity}
                    onChange={(e) => updateLine(index, { quantity: e.target.value })}
                  />
                </td>
                <td>
                  <input
                    value={l.unit}
                    onChange={(e) => updateLine(index, { unit: e.target.value })}
                    maxLength={20}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={l.rate}
                    onChange={(e) => updateLine(index, { rate: e.target.value })}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={l.discountPercent}
                    onChange={(e) => updateLine(index, { discountPercent: e.target.value })}
                  />
                </td>
                <td>
                  <select
                    value={Number(l.taxRate) || 0}
                    onChange={(e) => updateLine(index, { taxRate: Number(e.target.value) })}
                  >
                    {rateOptions.map((r) => (
                      <option key={r} value={r}>{r}%</option>
                    ))}
                  </select>
                </td>
                <td className="right"><b>{inr(calc.lines[index].lineTotal)}</b></td>
                <td>
                  <button type="button" className="icon-btn" onClick={() => removeLine(index)} title="Remove line">
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ padding: 16 }}>
          <button type="button" className="small secondary" onClick={addLine}><Plus size={14} /> Add line</button>
        </div>
      </div>

      {/* ---------- Notes + totals ---------- */}
      <div className="invoice-bottom">
        <div className="card" style={{ flex: 1 }}>
          <div className="field">
            <label>Notes (shown on the invoice)</label>
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="e.g. Thank you for your business!"
            />
          </div>
        </div>

        <div className="card totals-card">
          <TotalRow label="Subtotal" value={calc.totals.subtotal} />
          {isInterState ? (
            <TotalRow label="IGST" value={calc.totals.igstTotal} />
          ) : (
            <>
              <TotalRow label="CGST" value={calc.totals.cgstTotal} />
              <TotalRow label="SGST" value={calc.totals.sgstTotal} />
            </>
          )}
          <TotalRow label="Round off" value={calc.totals.roundOff} />
          <div className="totals-row grand">
            <span>Total</span>
            <span>{inr(calc.totals.grandTotal)}</span>
          </div>
        </div>
      </div>

      {/* ---------- Buttons ---------- */}
      <div className="form-actions">
        <button type="button" className="secondary" disabled={saving} onClick={() => save(false)}>
          Save as draft
        </button>
        <button type="button" disabled={saving} onClick={() => save(true)}>
          {saving ? 'Saving...' : 'Save & issue'}
        </button>
      </div>
    </div>
  );
}

function TotalRow({ label, value }) {
  return (
    <div className="totals-row">
      <span>{label}</span>
      <span>{inr(value)}</span>
    </div>
  );
}