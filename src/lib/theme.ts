// Appearance: follow the device (default), or force light or dark. A per-device choice like the course,
// kept in localStorage (not synced), so a phone can be dark while a laptop stays light.
// The inline script in Base.astro applies it before the page paints; keep the two in step.
export type Theme = 'system' | 'light' | 'dark';
export const THEME_KEY = 'istikan:theme';

export function getTheme(): Theme {
  try { const t = localStorage.getItem(THEME_KEY); return t === 'light' || t === 'dark' ? t : 'system'; } catch { return 'system'; }
}

/** Sets color-scheme through data-theme (tokens use light-dark()) and points the browser bar colour at the same scheme. */
export function applyTheme(t: Theme = getTheme()) {
  const root = document.documentElement;
  if (t === 'system') delete root.dataset.theme; else root.dataset.theme = t;
  document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color][data-tc]').forEach((m) => {
    m.media = t === 'system' ? `(prefers-color-scheme: ${m.dataset.tc})` : m.dataset.tc === t ? 'all' : 'not all';
  });
}

export function setTheme(t: Theme) {
  try { if (t === 'system') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, t); } catch {}
  applyTheme(t);
}
