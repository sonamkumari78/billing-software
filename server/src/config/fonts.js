// Font catalogue: the whole Google Fonts list (from Fontsource), refreshed every day.
// If the download fails we use the small built-in list below.
const BUILT_IN = [
  'Inter', 'Poppins', 'Roboto', 'Montserrat', 'Open Sans', 'Lato', 'Nunito', 'Raleway',
  'Work Sans', 'DM Sans', 'Manrope', 'Rubik', 'Karla', 'Mulish', 'Source Sans 3', 'Noto Sans',
  'PT Sans', 'Fira Sans', 'Barlow', 'Outfit', 'Plus Jakarta Sans', 'Urbanist', 'Sora',
  'Lexend', 'Figtree', 'Cabin', 'Quicksand', 'Josefin Sans', 'Ubuntu', 'Hind',
  'Playfair Display', 'Merriweather', 'Lora', 'PT Serif', 'Libre Baskerville', 'Crimson Text',
  'EB Garamond', 'Cormorant Garamond', 'Source Serif 4', 'Bitter', 'Noto Serif', 'DM Serif Display',
  'Oswald', 'Bebas Neue', 'Anton', 'Abril Fatface', 'Righteous', 'Archivo Black',
  'Pacifico', 'Dancing Script', 'Caveat', 'Satisfy',
  'Roboto Mono', 'Fira Code', 'JetBrains Mono', 'Source Code Pro',
];

let catalogue = BUILT_IN.map((family) => ({ family, category: 'other', weights: [400, 700], styles: ['normal'] }));
let known = new Set(BUILT_IN);

async function refreshFonts() {
  try {
    const res = await fetch('https://api.fontsource.org/v1/fonts', { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const all = await res.json();
    const list = all
      .filter((f) => f.type === 'google' && f.category !== 'icons')
      .map((f) => ({ family: f.family, category: f.category, weights: f.weights, styles: f.styles }));
    if (list.length > 100) {
      catalogue = list;
      known = new Set(list.map((f) => f.family));
      console.log(`Fonts ready: ${list.length}`);
    }
  } catch (err) {
    console.log('Font list not refreshed, using built-in fonts:', err.message);
  }
}

function startFontRefresh() {
  refreshFonts();
  setInterval(refreshFonts, 24 * 60 * 60 * 1000).unref();
}

const isKnownFont = (name) => typeof name === 'string' && known.has(name);
const getCatalogue = () => catalogue;

module.exports = { startFontRefresh, isKnownFont, getCatalogue };