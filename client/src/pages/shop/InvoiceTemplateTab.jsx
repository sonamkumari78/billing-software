import { useEffect, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import api from '../../api/axios';

const LAYOUTS = [
  { value: 'classic', title: 'Classic', text: 'Simple lines, easy to read' },
  { value: 'modern', title: 'Modern', text: 'Coloured header band' },
  { value: 'minimal', title: 'Minimal', text: 'Clean and light' },
];

const IMAGES = [
  { key: 'headerImage', label: 'Header image (letterhead or logo banner)', hint: 'Wide picture, PNG or JPG, under 350 KB', maxKb: 350 },
  { key: 'footerImage', label: 'Footer image (optional)', hint: 'PNG or JPG, under 350 KB', maxKb: 350 },
  { key: 'signatureImage', label: 'Signature image (optional)', hint: 'Transparent PNG is best, under 150 KB', maxKb: 150 },
];

export default function InvoiceTemplateTab({ slug, canEdit, onSaved, onError }) {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    api.get(`/w/${slug}/invoice-template`)
      .then((res) => setForm(res.data.data))
      .catch(onError);
  }, [slug]);

  function change(partial) {
    setForm((f) => ({ ...f, ...partial }));
  }

  // Read a picture from the computer and keep it as text (data URL)
  function pickFile(item, file) {
    setLocalError('');
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setLocalError('Please choose a PNG, JPG or WEBP picture');
      return;
    }
    if (file.size > item.maxKb * 1024) {
      setLocalError(`${item.label}: the file is bigger than ${item.maxKb} KB`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => change({ [item.key]: reader.result });
    reader.readAsDataURL(file);
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put(`/w/${slug}/invoice-template`, form);
      setForm(res.data.data);
      onSaved('Invoice template saved ✅ Open any invoice to see it.');
    } catch (err) {
      onError(err);
    } finally {
      setSaving(false);
    }
  }

  if (!form) return <p className="muted">Loading...</p>;

  return (
    <form className="card" onSubmit={save}>
      <h3>Layout</h3>
      <div className="layout-cards">
        {LAYOUTS.map((l) => (
          <button
            key={l.value}
            type="button"
            disabled={!canEdit}
            className={`layout-card ${form.layout === l.value ? 'active' : ''}`}
            onClick={() => change({ layout: l.value })}
          >
            <b>{l.title}</b>
            <span>{l.text}</span>
          </button>
        ))}
      </div>

      <h3 style={{ marginTop: 20 }}>Your design (upload)</h3>
      {localError && <div className="error" style={{ marginBottom: 10 }}>{localError}</div>}
      <div className="upload-grid">
        {IMAGES.map((item) => (
          <div key={item.key} className="field">
            <label>{item.label}</label>
            <div className="upload-box">
              {form[item.key] ? (
                <img src={form[item.key]} alt="" className="upload-preview" />
              ) : (
                <span className="muted small-text">No picture yet</span>
              )}
            </div>
            <span className="hint">{item.hint}</span>
            {canEdit && (
              <div className="actions">
                <label className="upload-btn">
                  <ImagePlus size={15} /> Choose picture
                  <input type="file" accept="image/png,image/jpeg,image/webp" hidden
                    onChange={(e) => { pickFile(item, e.target.files[0]); e.target.value = ''; }} />
                </label>
                {form[item.key] && (
                  <button type="button" className="small secondary" onClick={() => change({ [item.key]: null })}>
                    <Trash2 size={14} /> Remove
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <h3 style={{ marginTop: 20 }}>Texts</h3>
      <div className="form-grid">
        <div className="field full">
          <label>Line under the business name (optional)</label>
          <input value={form.headerNote} disabled={!canEdit} maxLength={255}
            onChange={(e) => change({ headerNote: e.target.value })} placeholder="e.g. Fresh food, delivered fast" />
        </div>
        <div className="field full">
          <label>Bank details (shown on the invoice)</label>
          <textarea value={form.bankDetails} disabled={!canEdit} maxLength={1000}
            onChange={(e) => change({ bankDetails: e.target.value })}
            placeholder={'Bank: HDFC\nA/C No: 1234567890\nIFSC: HDFC0001234'} />
        </div>
        <div className="field full">
          <label>Footer note</label>
          <input value={form.footerNote} disabled={!canEdit} maxLength={500}
            onChange={(e) => change({ footerNote: e.target.value })} placeholder="e.g. This is a computer generated invoice" />
        </div>
        <div className="field">
          <label>Text under the signature</label>
          <input value={form.signatureLabel} disabled={!canEdit} maxLength={60}
            onChange={(e) => change({ signatureLabel: e.target.value })} />
        </div>
        <label className="check-row">
          <input type="checkbox" checked={form.showHsn} disabled={!canEdit}
            onChange={(e) => change({ showHsn: e.target.checked })} />
          Show HSN/SAC column
        </label>
      </div>

      {canEdit && (
        <div className="modal-foot">
          <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save template'}</button>
        </div>
      )}
    </form>
  );
}