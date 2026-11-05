import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'collaborative-ai-theme';
const choices = ['light', 'dark', 'system'];
const media = window.matchMedia('(prefers-color-scheme: dark)');
let preference = readPreference();
const listeners = new Set();

function readPreference() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return choices.includes(saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}

function applyTheme() {
  document.documentElement.dataset.theme = preference === 'system'
    ? (media.matches ? 'dark' : 'light') : preference;
}

export function setTheme(value) {
  if (!choices.includes(value)) return;
  preference = value;
  try { localStorage.setItem(STORAGE_KEY, value); } catch { /* Session-only if storage is unavailable. */ }
  applyTheme();
  listeners.forEach(listener => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme() {
  return useSyncExternalStore(subscribe, () => preference, () => 'system');
}

media.addEventListener('change', applyTheme);
window.addEventListener('storage', event => {
  if (event.key === STORAGE_KEY || event.key === null) {
    preference = readPreference();
    applyTheme();
    listeners.forEach(listener => listener());
  }
});
applyTheme();
