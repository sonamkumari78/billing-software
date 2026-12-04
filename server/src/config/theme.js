// What a workspace's look can contain. Keep the FONTS list the same as client/src/utils/theme.js
const FONTS = ['Inter', 'Poppins', 'Roboto', 'Montserrat', 'Open Sans', 'Lato', 'Nunito', 'Raleway', 'Playfair Display', 'Merriweather'];
const FONT_SIZES = [13, 14, 15, 16];
const RADIUS = [0, 4, 8, 12, 16];

const COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;        // #e23744
const URL_REGEX = /^https?:\/\/[^\s"'<>]+$/;    // https://site.com/logo.png

const DEFAULT_THEME = {
  brandColor: '#4f46e5',
  sidebarColor: '#0f172a',
  backgroundColor: '#f8fafc',
  fontFamily: 'Inter',
  fontSize: 14,
  radius: 8,
  logoUrl: '',
};

const COLOR_NAMES = {
  brandColor: 'Brand color',
  sidebarColor: 'Sidebar color',
  backgroundColor: 'Background color',
};

// Saved theme + defaults for anything missing
function getTheme(saved) {
  let theme = saved || {};
  if (typeof theme === 'string') {
    try { theme = JSON.parse(theme); } catch { theme = {}; }
  }
  return { ...DEFAULT_THEME, ...theme };
}

// Check the theme sent by the Super Admin. Returns { theme } or { error }
function readTheme(input, current) {
  const theme = getTheme(current);
  if (!input || typeof input !== 'object') return { theme };

  for (const key of Object.keys(COLOR_NAMES)) {
    if (input[key] !== undefined) {
      const value = String(input[key]).trim();
      if (!COLOR_REGEX.test(value)) return { error: `${COLOR_NAMES[key]} must look like #e23744` };
      theme[key] = value.toLowerCase();
    }
  }

  if (input.fontFamily !== undefined) {
    if (!FONTS.includes(input.fontFamily)) return { error: 'Font is not in the list' };
    theme.fontFamily = input.fontFamily;
  }

  if (input.fontSize !== undefined) {
    if (!FONT_SIZES.includes(Number(input.fontSize))) return { error: 'Font size must be 13, 14, 15 or 16' };
    theme.fontSize = Number(input.fontSize);
  }

  if (input.radius !== undefined) {
    if (!RADIUS.includes(Number(input.radius))) return { error: 'Corner roundness must be 0, 4, 8, 12 or 16' };
    theme.radius = Number(input.radius);
  }

  if (input.logoUrl !== undefined) {
    const value = String(input.logoUrl).trim();
    if (value && (value.length > 500 || !URL_REGEX.test(value))) {
      return { error: 'Logo must be a link starting with https://' };
    }
    theme.logoUrl = value;
  }

  return { theme };
}

module.exports = { DEFAULT_THEME, FONTS, getTheme, readTheme };