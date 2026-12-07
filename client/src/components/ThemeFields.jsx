import { useEffect, useMemo, useState } from 'react';
import { isLight, loadFont } from '../utils/theme';
import { useFontCatalogue } from '../utils/fonts';

const PRESETS = [
  { name: 'Indigo', brandColor: '#4f46e5', sidebarColor: '#0f172a', backgroundColor: '#f8fafc', fontFamily: 'Inter' },
  { name: 'Red', brandColor: '#e23744', sidebarColor: '#1c1c1c', backgroundColor: '#fff8f8', fontFamily: 'Poppins' },
  { name: 'Green', brandColor: '#16a34a', sidebarColor: '#052e16', backgroundColor: '#f6fbf7', fontFamily: 'Nunito' },
  { name: 'Orange', brandColor: '#f97316', sidebarColor: '#1c1917', backgroundColor: '#fffaf5', fontFamily: 'Montserrat' },
  { name: 'Blue', brandColor: '#2563eb', sidebarColor: '#0b1b3a', backgroundColor: '#f5f8ff', fontFamily: 'Roboto' },
  { name: 'Light menu', brandColor: '#0ea5e9', sidebarColor: '#ffffff', backgroundColor: '#f1f5f9', fontFamily: 'Open Sans' },
];

const SIZES = [{ v: 13, t: 'Small' }, { v: 14, t: 'Normal' }, { v: 15, t: 'Large' }, { v: 16, t: 'Extra large' }];
const CORNERS = [{ v: 0, t: 'Sharp' }, { v: 4, t: 'Slightly rounded' }, { v: 8, t: 'Rounded' }, { v: 12, t: 'More rounded' }, { v: 16, t: 'Very rounded' }];
const WEIGHTS = [{ v: 300, t: 'Light' }, { v: 400, t: 'Regular' }, { v: 500, t: 'Medium' }, { v: 600, t: 'Semi-bold' }, { v: 700, t: 'Bold' }];
const CATEGORIES = [
  { v: 'all', t: 'All styles' }, { v: 'italic', t: 'Has italic' }, { v: 'sans-serif', t: 'Sans-serif' }, { v: 'serif', t: 'Serif' },
  { v: 'display', t: 'Display' }, { v: 'handwriting', t: 'Handwriting' }, { v: 'monospace', t: 'Monospace' },
];
const MAX_SHOWN = 80;

const HEX = /^#[0-9a-fA-F]{6}$/;
const safe = (c) => (HEX.test(c) ? c : '#000000');

// A color box + a text box for typing a color code like #e23744
function ColorField({ label, value, onChange }) {
  return (
    <div>
      <label>{label}</label>
      <div className="color-row">
        <input type="color" value={safe(value)} onChange={(e) => onChange(e.target.value)} />
        <input type="text" value={value} maxLength={7} placeholder="#e23744" onChange={(e) => onChange(e.target.value)} />
      </div>
    </div>
  );
}

// Search + pick from every Google font, then choose weight and italic
function FontPicker({ theme, onChange }) {
  const fonts = useFontCatalogue();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');

  const weight = theme.fontWeight || 400;
  const italic = theme.fontStyle === 'italic';
  const current = fonts.find((f) => f.family === theme.fontFamily);
  const weightOptions = current ? WEIGHTS.filter((w) => current.weights.includes(w.v)) : WEIGHTS;
  const canItalic = !!current && current.styles.includes('italic');

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return fonts.filter((f) => {
      const inCategory = category === 'all'
        || (category === 'italic' ? f.styles.includes('italic') : f.category === category);
      return inCategory && f.family.toLowerCase().includes(q);
    });
  }, [fonts, query, category]);

  // Choosing a font: keep weight/italic only if the new font has them, then close the list
  const pick = (f) => {
    onChange({
      fontFamily: f.family,
      fontWeight: f.weights.includes(weight) ? weight : (f.weights.includes(400) ? 400 : f.weights[0]),
      fontStyle: italic && f.styles.includes('italic') ? 'italic' : 'normal',
    });
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="tf-field">
      <label>Font — {fonts.length ? `${fonts.length} fonts available` : 'loading…'}</label>

      <button type="button" className="font-current" onClick={() => setOpen(!open)}>
        <span>{theme.fontFamily}</span>
        <span>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="font-panel">
          <div className="font-filters">
            <input type="text" autoFocus placeholder="Search fonts… (e.g. Lora)" value={query} onChange={(e) => setQuery(e.target.value)} />
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c.v} value={c.v}>{c.t}</option>)}
            </select>
          </div>

          <div className="font-list">
            {matches.slice(0, MAX_SHOWN).map((f) => (
              <button
                key={f.family}
                type="button"
                className={`font-item ${f.family === theme.fontFamily ? 'active' : ''}`}
                onClick={() => pick(f)}
              >
                {f.family}<span>{f.styles.includes('italic') ? 'italic ✓ · ' : ''}{f.category}</span>
              </button>
            ))}
            {matches.length === 0 && <p className="muted small-text" style={{ padding: 10 }}>No font found</p>}
            {matches.length > MAX_SHOWN && (
              <p className="muted small-text" style={{ padding: 10 }}>Showing {MAX_SHOWN} of {matches.length} — type to search</p>
            )}
          </div>
        </div>
      )}

      <div className="font-filters">
        <div style={{ flex: 1 }}>
          <label>Text weight</label>
          <select value={weight} onChange={(e) => onChange({ fontWeight: Number(e.target.value) })}>
            {weightOptions.map((w) => <option key={w.v} value={w.v}>{w.t}</option>)}
          </select>
        </div>
        <label className="check-row">
          <input
            type="checkbox"
            checked={italic && canItalic}
            disabled={!canItalic}
            onChange={(e) => onChange({ fontStyle: e.target.checked ? 'italic' : 'normal' })}
          />
          Italic {canItalic ? '' : '(not available for this font)'}
        </label>
      </div>
    </div>
  );
}

// Props: theme (object), onChange(partialTheme)  e.g. onChange({ brandColor: '#fff000' })
export default function ThemeFields({ theme, onChange }) {
  const italic = theme.fontStyle === 'italic';
  useEffect(() => { loadFont(theme.fontFamily, italic); }, [theme.fontFamily, italic]);

  const brand = safe(theme.brandColor);
  const side = safe(theme.sidebarColor);
  const brandText = isLight(brand) ? '#0f172a' : '#ffffff';
  const sideText = isLight(side) ? '#334155' : '#cbd5e1';
  const fontStyle = {
    fontFamily: `'${theme.fontFamily}', sans-serif`,
    fontWeight: theme.fontWeight || 400,
    fontStyle: theme.fontStyle || 'normal',
  };

  return (
    <div>
      <label>Quick looks</label>
      <div className="swatches">
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            className="swatch"
            title={p.name}
            style={{ background: p.brandColor }}
            onClick={() => onChange({
              brandColor: p.brandColor, sidebarColor: p.sidebarColor,
              backgroundColor: p.backgroundColor, fontFamily: p.fontFamily,
              fontWeight: 400, fontStyle: 'normal',
            })}
          />
        ))}
      </div>

      <ColorField label="Brand color (buttons, highlights)" value={theme.brandColor} onChange={(v) => onChange({ brandColor: v })} />
      <ColorField label="Sidebar color" value={theme.sidebarColor} onChange={(v) => onChange({ sidebarColor: v })} />
      <ColorField label="Page background color" value={theme.backgroundColor} onChange={(v) => onChange({ backgroundColor: v })} />

      <FontPicker theme={theme} onChange={onChange} />

      <div className="tf-field">
        <label>Text size</label>
        <select value={theme.fontSize} onChange={(e) => onChange({ fontSize: Number(e.target.value) })}>
          {SIZES.map((s) => <option key={s.v} value={s.v}>{s.t}</option>)}
        </select>
      </div>

      <div className="tf-field">
        <label>Corners</label>
        <select value={theme.radius} onChange={(e) => onChange({ radius: Number(e.target.value) })}>
          {CORNERS.map((c) => <option key={c.v} value={c.v}>{c.t}</option>)}
        </select>
      </div>

      <div className="tf-field">
        <label>Logo link (optional, starts with https://)</label>
        <input value={theme.logoUrl} placeholder="https://example.com/logo.png" onChange={(e) => onChange({ logoUrl: e.target.value })} />
      </div>

      <label>Preview</label>
      <div className="brand-preview" style={{ ...fontStyle, fontSize: theme.fontSize, borderRadius: theme.radius }}>
        <div className="bp-side" style={{ background: side, color: sideText }}>
          {theme.logoUrl ? (
            <img src={theme.logoUrl} alt="" className="logo-img" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          ) : (
            <div className="bp-logo" style={{ background: brand, color: brandText, borderRadius: theme.radius }}>A</div>
          )}
          <div className="bp-item" style={{ background: brand, color: brandText, borderRadius: theme.radius / 2 }}>Dashboard</div>
          <div className="bp-item">Invoices</div>
          <div className="bp-item">Payments</div>
        </div>
        <div className="bp-main" style={{ background: safe(theme.backgroundColor) }}>
          <div className="bp-card" style={{ borderRadius: theme.radius }}>
            <b>₹12,500</b><br />Sales this month
          </div>
          <button type="button" style={{ background: brand, color: brandText, borderRadius: theme.radius }}>Save</button>
        </div>
      </div>
      <p className="font-sample" style={{ ...fontStyle, fontSize: theme.fontSize }}>
        The quick brown fox — Invoice #INV-0001 — <b>Total ₹12,500</b>
      </p>
    </div>
  );
}