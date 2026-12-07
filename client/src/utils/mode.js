// Light / dark mode (saved in the browser)
const KEY = 'mode';

export function getMode() {
  return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
}

export function setMode(mode) {
  localStorage.setItem(KEY, mode);
  document.documentElement.dataset.mode = mode;
}

// Call once when the app starts
export function initMode() {
  document.documentElement.dataset.mode = getMode();
}