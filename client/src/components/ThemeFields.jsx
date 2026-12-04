import { useEffect } from 'react';
import { FONTS, isLight, loadFont } from '../utils/theme';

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

// Props: theme (object), onChange(partialTheme)  e.g. onChange({ brandColor: '#fff000' })
export default function ThemeFields({ theme, onChange }) {
  useEffect(() => { loadFont(theme.fontFamily); }, [theme.fontFamily]);

  const brand = safe(theme.brandColor);
  const side = safe(theme.sidebarColor);
  const brandText = isLight(brand) ? '#0f172a' : '#ffffff';
  const sideText = isLight(side) ? '#334155' : '#cbd5e1';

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
            })}
          />
        ))}
      </div>

      <ColorField label="Brand color (buttons, highlights)" value={theme.brandColor} onChange={(v) => onChange({ brandColor: v })} />
      <ColorField label="Sidebar color" value={theme.sidebarColor} onChange={(v) => onChange({ sidebarColor: v })} />
      <ColorField label="Page background color" value={theme.backgroundColor} onChange={(v) => onChange({ backgroundColor: v })} />

      <label>Font</label>
      <select value={theme.fontFamily} onChange={(e) => onChange({ fontFamily: e.target.value })}>
        {FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
      </select>

      <label>Text size</label>
      <select value={theme.fontSize} onChange={(e) => onChange({ fontSize: Number(e.target.value) })}>
        {SIZES.map((s) => <option key={s.v} value={s.v}>{s.t}</option>)}
      </select>

      <label>Corners</label>
      <select value={theme.radius} onChange={(e) => onChange({ radius: Number(e.target.value) })}>
        {CORNERS.map((c) => <option key={c.v} value={c.v}>{c.t}</option>)}
      </select>

      <label>Logo link (optional, starts with https://)</label>
      <input value={theme.logoUrl} placeholder="https://example.com/logo.png" onChange={(e) => onChange({ logoUrl: e.target.value })} />

      <label>Preview</label>
      <div
        className="brand-preview"
        style={{ fontFamily: `'${theme.fontFamily}', sans-serif`, fontSize: theme.fontSize, borderRadius: theme.radius }}
      >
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
    </div>
  );
}