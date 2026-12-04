// Keep the FONTS list the same as server/src/config/theme.js
export const FONTS = ['Inter', 'Poppins', 'Roboto', 'Montserrat', 'Open Sans', 'Lato', 'Nunito', 'Raleway', 'Playfair Display', 'Merriweather'];

export const DEFAULT_THEME = {
  brandColor: '#4f46e5',
  sidebarColor: '#0f172a',
  backgroundColor: '#f8fafc',
  fontFamily: 'Inter',
  fontSize: 14,
  radius: 8,
  logoUrl: '',
};

const VARS = [
  '--primary', '--primary-dark', '--primary-soft', '--on-primary', '--sidebar', '--bg',
  '--font-family', '--font-size', '--radius', '--radius-lg',
  '--sidebar-text', '--sidebar-strong', '--sidebar-muted', '--sidebar-hover', '--sidebar-border',
];

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(rgb) {
  return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

// Mix a color with another one: amount 0 = same color, 1 = the other color
function mix(hex, withHex, amount) {
  const a = hexToRgb(hex);
  const b = hexToRgb(withHex);
  return rgbToHex(a.map((v, i) => v * (1 - amount) + b[i] * amount));
}

// Is this a light color? (then text on it must be dark)
export function isLight(hex) {
  const [r, g, b] = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 160;
}

// Load a Google Font once ("Inter" is already loaded by index.css)
export function loadFont(name) {
  if (!name || name === 'Inter') return;
  const id = `font-${name.replace(/ /g, '-')}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${name.replace(/ /g, '+')}:wght@400;500;600;700&display=swap`;
  document.head.appendChild(link);
}

// Paint the whole app in the shop's look
export function applyTheme(theme) {
  const t = { ...DEFAULT_THEME, ...theme };
  const style = document.documentElement.style;

  loadFont(t.fontFamily);

  style.setProperty('--primary', t.brandColor);
  style.setProperty('--primary-dark', mix(t.brandColor, '#000000', 0.15));
  style.setProperty('--primary-soft', mix(t.brandColor, '#ffffff', 0.9));
  style.setProperty('--on-primary', isLight(t.brandColor) ? '#0f172a' : '#ffffff');
  style.setProperty('--bg', t.backgroundColor);

  style.setProperty('--font-family', `'${t.fontFamily}', system-ui, 'Segoe UI', sans-serif`);
  style.setProperty('--font-size', `${t.fontSize}px`);
  style.setProperty('--radius', `${t.radius}px`);
  style.setProperty('--radius-lg', `${Math.round(t.radius * 1.5)}px`);

  // Sidebar: dark text on a light sidebar, light text on a dark one
  const light = isLight(t.sidebarColor);
  style.setProperty('--sidebar', t.sidebarColor);
  style.setProperty('--sidebar-text', light ? '#334155' : '#cbd5e1');
  style.setProperty('--sidebar-strong', light ? '#0f172a' : '#ffffff');
  style.setProperty('--sidebar-muted', light ? '#64748b' : '#94a3b8');
  style.setProperty('--sidebar-hover', light ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.08)');
  style.setProperty('--sidebar-border', light ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.1)');
}

// Back to the default look (when leaving the shop)
export function resetTheme() {
  VARS.forEach((v) => document.documentElement.style.removeProperty(v));
}